// Run against a disposable server. Interact only through physical controls
// and accessible screens. Reject stuck turns even when the DOM is healthy.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const root = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    ...(process.env.WORLD
      ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
      : ['--disable-gpu', '--disable-webgl']),
  ],
})
const p = await browser.newPage({
  viewport: { width: +process.env.WIDTH || 393, height: +process.env.HEIGHT || 852 },
  reducedMotion: 'reduce',
})
p.setDefaultTimeout(60000)
const problems = []
p.on('pageerror', (e) => {
  problems.push(e.message)
  console.error(e)
})
const press = (selector) => p.locator(selector).first().click()
const shot = async (name) => {
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
}
const fit = async () => {
  await p.evaluate(() => document.fonts.ready)
  const issues = await p
    .locator('#modal>.panel, .xii-tabs, .xii-page, .xii-foot')
    .evaluateAll((areas) =>
      areas
        .filter((element) => element.scrollWidth > element.clientWidth + 2)
        .map((element) => [element.className, element.clientWidth, element.scrollWidth]),
    )
  assert.deepEqual(issues, [])
  const clipped = await p.locator('#modal > .twelve').evaluateAll((panels) =>
    panels.flatMap((panel) => {
      const button = panel.querySelector('.close').getBoundingClientRect()
      const top = panel.getBoundingClientRect().top
      return Array.from(panel.querySelectorAll(':scope > small,:scope > h2'))
        .filter((e) => {
          if (getComputedStyle(e).visibility === 'hidden') return false
          const range = document.createRange()
          range.selectNodeContents(e)
          return Array.from(range.getClientRects()).some(
            (rect) =>
              rect.top < top ||
              (rect.right > button.left && rect.bottom > button.top && rect.top < button.bottom),
          )
        })
        .map((el) => el.textContent)
    }),
  )
  assert.deepEqual(clipped, [], 'Keep the heading clear of the panel edge and close control')
}
const checkNarrowRanks = async () => {
  const viewport = p.viewportSize()
  await p.setViewportSize({ width: 320, height: 568 })
  await fit()
  const ranks = await p.locator('.xii-ranks tbody td:first-child').evaluateAll((cells) =>
    cells.map((cell) => {
      const text = document.createRange()
      text.selectNodeContents(cell)
      return text.getClientRects().length === 1 ? cell.textContent : null
    }),
  )
  assert.deepEqual(
    ranks,
    Array.from({ length: 12 }, (_, i) => String(i + 1)),
    'Each rank from 1 to 12 must fit on one line at 320px',
  )
  await p.setViewportSize(viewport)
}
try {
  const requests = []
  p.on('request', (r) => {
    if (
      /\/(twelve\.(css|js)|programme\.js|study-books\.js|report-(hand|noor|silas)\.js|juno-(bid|replay)\.js|crown-(choice|ending)\.js|final-table\.js)$/.test(
        r.url(),
      )
    )
      requests.push(r.url())
  })
  await p.goto(root)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  if (!process.env.WORLD) await press('#roomAccess [data-v=crown]')
  else await p.keyboard.press('e')
  await p.waitForSelector('[data-do=twelveSetup]')
  assert.equal(requests.length, 0)
  await fit()
  await shot('crown-invitation')
  await press('[data-do=twelveSetup]')
  const edition = String(process.env.EDITION || 2)
  await press('[data-do=twelveEdition][data-v="' + edition + '"]')
  await p.waitForSelector('[data-do=twelveEdition][aria-pressed=true][data-v="' + edition + '"]')
  await fit()
  await shot('invitation')
  assert.ok(!requests.some((r) => r.endsWith('/study-books.js')))
  await press('[data-do=twelveStudy]')
  await p.waitForSelector('[data-do=twelveTry][data-v="2"]')
  assert.ok(!requests.some((r) => r.endsWith('/report-hand.js')))
  await press('[data-do=twelveTry][data-v="2"]')
  await p.waitForSelector('.xr-hand')
  assert.doesNotMatch(await p.locator('.xii-page').innerText(), /repeats|switches|11–5|6–13/)
  assert.ok(!requests.some((r) => /report-(noor|silas)\.js$/.test(r)))
  await fit()
  await shot('report-before')
  // A scrolled click can pass even when the footer hides half of the choices.
  const checkOpening = async () => {
    const viewport = p.viewportSize()
    await p.setViewportSize({ width: 320, height: 568 })
    await fit()
    const targets = await p.locator('.xr-hand button').evaluateAll((cards) =>
      cards
        .filter((card) => {
          const r = card.getBoundingClientRect()
          return (
            r.height >= 44 &&
            r.width >= 44 &&
            [r.top + 5, r.bottom - 5].every((y) =>
              card.contains(document.elementFromPoint(r.x + r.width / 2, y)),
            )
          )
        })
        .map((card) => card.textContent),
    )
    assert.deepEqual(
      targets,
      ['1', '2', '3', '4', '5', '6', '7', '8'],
      'Show all eight openings above the footer',
    )
    await p.setViewportSize(viewport)
  }
  await checkOpening()
  await press('.xr-hand [data-v="5"]')
  await p.waitForSelector('[data-report-result]')
  assert.match(await p.locator('.xii-page').innerText(), /Win 11–5 · Play-in/)
  await press('.xr summary')
  assert.equal(await p.locator('.xr tbody tr').count(), 8)
  await fit()
  await press('.xr-hand [data-v="7"]')
  assert.match(await p.locator('.xii-page').innerText(), /Loss 6–13/)
  await press('[data-do=twelveDecide][data-v="next"]')
  assert.ok(!requests.some((r) => r.endsWith('/report-silas.js')))
  assert.doesNotMatch(await p.locator('.xii-page').innerText(), /Iris|switches|9–8/)
  await checkOpening()
  await p.locator('.xr-hand [data-v="6"]').focus()
  await p.keyboard.press('Enter')
  await p.waitForSelector('[data-report-result]')
  assert.match(await p.locator('.xii-page').innerText(), /Win 9–8 · Through to day 4/)
  await fit()
  await shot('report-after')
  assert(!requests.some((r) => r.includes('/juno-')))
  await press('[data-do=twelveTry][data-v="3"]')
  await p.waitForSelector('.xj-bids')
  assert(requests.some((r) => r.endsWith('/juno-bid.js')))
  assert(!requests.some((r) => r.endsWith('/juno-replay.js')))
  assert.doesNotMatch(await p.locator('.xii-page').innerText(), /10–10|Mara|Iona bid/)
  await fit()
  await shot('juno-before')
  await press('.xj summary')
  assert.equal(await p.locator('.xj tbody tr').count(), 5)
  await fit()
  await press('.xj summary')
  await p.locator('[data-v="bid-4"]').focus()
  await p.keyboard.press('Enter')
  await p.waitForSelector('[data-bid-result]')
  assert(requests.some((r) => r.endsWith('/juno-replay.js')))
  assert.match(await p.locator('.xii-page').innerText(), /10–10 · You advance/)
  await fit()
  await shot('juno-after')
  await press('.xj summary')
  assert.equal(await p.locator('.xj tbody tr').count(), 8)
  await fit()
  await press('.xii-foot [data-v="switch"]')
  assert.match(await p.locator('.xii-page').innerText(), /8–9 · Iona advances/)
  await press('[data-v="bid-3"]')
  assert.match(await p.locator('.xii-page').innerText(), /5–5 · You advance/)
  await fit()
  await press('.xii-foot [data-v="switch"]')
  assert.match(await p.locator('.xii-page').innerText(), /8–9 · Iona advances/)
  assert(!requests.some((r) => r.endsWith('/crown-choice.js') || r.endsWith('/crown-ending.js')))
  await press('[data-do=twelveTry][data-v="4"]')
  await p.waitForSelector('.xc-hand')
  assert(requests.some((r) => r.endsWith('/crown-choice.js')))
  assert(!requests.some((r) => r.endsWith('/crown-ending.js')))
  assert.doesNotMatch(await p.locator('.xii-page').innerText(), /Sol played|Sol can guarantee/)
  const checkCards = async () => {
    await fit()
    if (p.viewportSize().height < 568) return
    const visible = await p.locator('.xii-page').evaluate((area) => {
      const pane = area.getBoundingClientRect()
      const cards = [...area.querySelectorAll('.xc-hand button')]
      return (
        cards.length === 2 &&
        cards.every((card) => {
          const box = card.getBoundingClientRect()
          return box.width >= 44 && box.height >= 44 && box.top >= pane.top && box.bottom <= pane.bottom
        })
      )
    })
    assert(visible, 'Both Crown choices should fit without a scroll')
  }
  await checkCards()
  await shot('small-crown')
  await press('[data-fold="crown-rounds"] summary')
  assert.equal(await p.locator('[data-fold="crown-rounds"] tbody tr').count(), 5)
  await fit()
  await press('[data-fold="crown-rounds"] summary')
  await p.locator('[data-v="rank-7"]').focus()
  await p.keyboard.press('Enter')
  await p.waitForSelector('[data-crown-result]')
  assert(requests.some((r) => r.endsWith('/crown-ending.js')))
  assert.equal(await p.locator('[data-crown-result]:focus').count(), 1)
  assert.match(await p.locator('.xii-page').innerText(), /Second · 4 pieces/)
  await checkCards()
  await shot('small-crown-after')
  await press('[data-fold="crown-rounds"] summary')
  assert.equal(await p.locator('[data-fold="crown-rounds"] tbody tr').count(), 7)
  await fit()
  await press('[data-fold="crown-rounds"] summary')
  await press('[data-fold="crown-season"] summary')
  const story = p.locator('[data-fold="crown-season"]')
  assert.match(await story.innerText(), /Silas\s+Rook/)
  assert.match(await story.innerText(), /Out in play-off\s+Champion/)
  await fit()
  await p.waitForFunction(() => {
    const fold = document.querySelector('[data-fold="crown-season"]')
    const pane = fold.closest('.xii-page').getBoundingClientRect()
    const chart = fold.querySelector('table').getBoundingClientRect()
    return chart.bottom <= pane.bottom + 1 && chart.top >= pane.top - 1
  })
  await shot('three-pieces')
  await press('.xii-foot [data-v="swap"]')
  assert.equal(await story.count(), 0)
  assert.match(await p.locator('.xii-page').innerText(), /Joint second · 2 pieces/)
  await press('.xc-hand [data-v="rank-5"]')
  assert.match(await p.locator('.xii-page').innerText(), /Joint first · 5 pieces/)
  await fit()
  await press('.xii-foot [data-v="swap"]')
  assert.match(await p.locator('.xii-page').innerText(), /Joint third · 1 piece/)
  await press('[data-do=twelveTry][data-v="0"]')
  await p.waitForSelector('[data-do=twelveDecide][data-v=alone]')
  for (const [name, choice, result, other] of [
    ['Mercer', 'alone', '13 pieces · Through to Day 4', '11 pieces · Rank 5 · Play-in'],
    ['Iona', 'sign', '14 pieces · Play-off', '12 pieces · Rank 7 · Out'],
  ]) {
    await p.waitForSelector('[data-do=twelveDecide]')
    await fit()
    const prompt = await p.locator('.xii-page').innerText()
    assert.ok(prompt.includes(name))
    assert.doesNotMatch(prompt, /Recorded standings|Only this cut|Champion/i)
    await shot('before-' + name)
    await press('[data-do=twelveDecide][data-v=' + choice + ']')
    await p.waitForSelector('.xii-recut output')
    await fit()
    const solved = await p.locator('.xii-page').innerText()
    assert.ok(solved.includes(result), solved)
    assert.ok(solved.includes(other), solved)
    await shot('after-' + name)
    if (name === 'Mercer') await press('[data-do=twelveTry]')
  }
  await press('.xii-foot [data-do=twelveSetup]')
  await p.waitForSelector('[data-do=twelveEdition][aria-pressed=true][data-v="' + edition + '"]')
  await press('.xii-game[data-v=crown]')
  await p.waitForSelector('.vp-close')
  await shot('film')
  await press('.vp-close')
  await press('[data-do=twelveCreate][data-v=practice]')
  let stages = 0,
    turns = 0,
    meets = 0
  while (stages < 12) {
    await p.waitForSelector('.xii-foot [data-do=ready]:enabled, .xii-foot [data-do=end]')
    await fit()
    const done = await p.locator('.xii-foot [data-do=end]').count()
    console.log('Programme', await p.locator('#modal h2').first().innerText())
    await shot(done ? 'winner' : 'round-' + stages)
    if (done) break
    if (stages === 0) {
      for (const tab of ['standings', 'rules', 'today']) {
        await press('.xii-tabs [data-v=' + tab + ']')
        await fit()
        await shot(tab)
        if (tab === 'standings') await checkNarrowRanks()
      }
    }
    if (await p.locator('.xii-tabs [data-v=offers]').count()) {
      await press('.xii-tabs [data-v=offers]')
      await fit()
      await shot('offers-' + stages)
      const offer = p.locator('[data-do=twelveAccept], [data-do=twelvePropose]').first()
      if (await offer.count()) {
        const { verb, val } = await offer.evaluate((a) => ({ verb: a.dataset.do, val: a.dataset.v }))
        await offer.click()
        await p.waitForSelector('[data-do="' + verb + '"][data-v="' + val + '"]', { state: 'detached' })
        await shot('terms-' + stages)
      }
      await press('.xii-tabs [data-v=today]')
    }
    // A fully automated cut can return straight to the next round. Its
    // heading and fresh sheet identify that transition without a timer.
    const prior = await p.locator('.xii-tabs').getAttribute('data-sheet')
    await press('[data-do=ready]')
    stages++
    await p.waitForFunction(
      (before) => document.querySelector('.xii-tabs')?.dataset.sheet !== before,
      prior,
    )
    if (await p.locator('.xii-tabs').count()) continue
    for (let action = 0; ; action++) {
      assert.ok(action < 350, 'Unbounded turn')
      const live = p
        .locator(
          '[data-do=act]:visible:enabled, [data-do=dismiss]:visible:enabled, .xii-foot [data-do=ready]:enabled, .xii-foot [data-do=end]',
        )
        .first()
      await live.waitFor()
      const verb = await live.getAttribute('data-do')
      if (verb === 'ready' || verb === 'end') break
      if (verb === 'dismiss') {
        if (stages === 1) assert.match(await p.locator('.royal-world').innerText(), /day 1/i)
        await shot('settled-' + stages)
        await live.click()
        meets++
        break
      }
      if (!action) await shot('table-' + stages)
      const card = await live.elementHandle()
      await live.click()
      turns++
      // The last seal can advance directly into the next hand. Wait for
      // this card to retire, even when the others remain actionable.
      await p.waitForFunction((old) => !old.isConnected || old.disabled, card)
      if (turns === 1) {
        await p.reload()
        await p.waitForSelector('#loading[hidden]', { state: 'attached' })
        await shot('rejoined')
      }
      await card.dispose()
    }
  }
  assert.ok(stages === 10 || stages === 11)
  assert.ok(meets >= 3 && turns >= 9)
  await press('.xii-foot [data-do=end]')
  await p.waitForSelector('#hud:visible')
  await p.reload()
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await press('#profile')
  await press('[data-do=twelveBook]')
  await p.waitForSelector('.xii-jump')
  await fit()
  assert.equal(await p.locator('.xii-jump option').count(), stages)
  await shot('chronicle')
  assert.equal(requests.filter((x) => x.endsWith('final-table.js')).length, 0)
  const gameIndex = await p.locator('.xii-jump').inputValue()
  await press('[data-do=twelveGallery]')
  const progress = p.locator('.xf input')
  await progress.waitFor()
  await fit()
  await shot('last-game')
  await progress.press('ArrowRight')
  assert.equal(await progress.inputValue(), '2')
  assert.equal(await p.locator('.xii-jump').inputValue(), gameIndex)
  await press('[aria-label="Previous reveal"]')
  assert.equal(await progress.inputValue(), '1')
  await progress.press('End')
  assert.equal(await progress.inputValue(), await progress.getAttribute('max'))
  if (p.viewportSize().height >= 568) {
    const visible = await p.locator('.xii-page').evaluate((page) => {
      const box = page.getBoundingClientRect()
      return [
        ...page.querySelectorAll('.xf-counter,.xf-controls,.xf-face,.xf-card,.xf-player span'),
      ].every((el) => {
        const { top, bottom, left, right } = el.getBoundingClientRect()
        return left >= box.left && right <= box.right && top >= box.top && bottom <= box.bottom
      })
    })
    assert.equal(visible, true, 'Every reveal face, label and playback control stays in view')
  }
  await shot('last-reveal')
  await press('[data-do=twelveResult]')
  await p.waitForSelector('[data-do=twelveGallery]')
  assert.equal(await p.locator('.xii-jump').inputValue(), gameIndex)
  for (const i of [stages - 1, 1, 2]) {
    await p.selectOption('.xii-jump', String(i))
    const form = p.locator('.xii-recut')
    await press('.xii-recut summary')
    const pick = form.locator('select')
    await pick.waitFor()
    assert.ok((await pick.locator('option').count()) >= 1)
    const real = await form.locator('output span').innerText()
    await pick.selectOption({ index: (await pick.locator('option').count()) - 1 })
    assert.equal(await form.locator('output span').innerText(), real)
    await fit()
    await shot('change-' + i)
  }
  await p.selectOption('.xii-jump', '0')
  await press('[data-do=twelveRecord]')
  await p.waitForSelector('.review-nav')
  const history = p.locator('.chronicle')
  const roman = ['I', 'II', 'III'][Number(edition) - 1]
  assert.ok((await history.textContent()).includes('The Twelve · ' + roman + ' · Day 1'))
  const mine = history.locator('.record-total .your-score')
  assert.match(await mine.innerText(), /^-?\d+ \(you\)$/i)
  assert.ok(await mine.isVisible())
  const points = history.getByRole('table', { name: 'Score by seat' })
  assert.equal(await points.getByRole('columnheader').count(), 4)
  assert.equal(await points.getByRole('columnheader', { name: 'You' }).count(), 1)
  assert.equal(await points.locator('td.your-score').count(), 2)
  assert.ok(await points.evaluate((el) => el.scrollWidth <= el.parentElement.clientWidth))
  await shot('review')
  assert.deepEqual(problems, [])
  console.log(JSON.stringify({ stages, meets, turns, edition }))
} catch (error) {
  console.error((await p.locator('body').innerText()).slice(-850))
  await shot('failure')
  throw error
} finally {
  await browser.close()
}
