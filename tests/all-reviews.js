// Long integration sweep. A page-only helper walks the guest to each real
// table without waiting for camera travel. Every move is sent via its button.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tableArrival, clear } from '../public/plan.js'
import { catalog } from '../server/games.js'
const dir = process.env.SHOTS || 'captures/rounds'
mkdirSync(dir, { recursive: true })
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
const errors = [],
  report = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
page.setDefaultTimeout(45000)
await page.route('**/main.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
 window.visitTest=(id,x,z,yaw)=>{
   placeMe(x,z,yaw)
   sync()
   if(id==='seal')send('unlock',{code:'739'})
   else seat(id)
 }
 window.currentState=()=>data
 `,
  })
})
function move(m) {
  const legal = m.actions.filter((a) => !['back', 'reset', 'shuffle', 'undo'].includes(a.id))
  if (m.id === 'seven') {
    const target = m.cells.map(
      (_, k) => 1 + 7 * ((Math.floor(k / 7) + k - 3 + 7) % 7) + ((Math.floor(k / 7) + 2 * k + 1) % 7),
    )
    const j = target.findIndex((v, k) => +m.cells[k].text !== v)
    return String(m.cells.some((c) => c.lit) ? m.cells.findIndex((c) => +c.text === target[j]) : j)
  }
  return legal[Math.floor(Math.random() * legal.length)].id
}
async function visit(id) {
  const { x, z, yaw } = tableArrival(id)
  assert.ok(clear(x, z, id !== 'seal'), id)
  await page.evaluate((args) => visitTest(...args), [id, x, z, yaw])
}
const shot = async (file) => {
  if (process.env.NO_SHOTS) return
  await page.screenshot({ path: dir + '/' + file + '.jpg', quality: 92, animations: 'disabled' })
}
const waitReady = async () => page.waitForSelector('#loading[hidden]', { state: 'attached' })
const click = (sel) => page.locator(sel).first().click()
let game = ''
try {
  await page.goto(base)
  await waitReady()
  await visit('seal')
  await page.waitForFunction(() => currentState().me.open)
  const ids = process.argv.length > 2 ? process.argv.slice(2) : catalog().map((g) => g.id)
  // Run with 'oracle' first to exercise a cold, delayed analysis module.
  // The player must be able to scrub the record before the hint arrives.
  let resume
  if (ids[0] === 'oracle') {
    const ready = new Promise((resolve) => (resume = resolve))
    await page.route('**/coach.js', async (r) => {
      await ready
      await r.continue()
    })
  }
  for (const id of ids) {
    game = id
    const started = Date.now()
    await visit(id)
    await click('[data-v=practice]')
    await page.waitForSelector('.tabletop')
    const actions = []
    while (true) {
      await page.waitForFunction(() => currentState().match?.play || currentState().match?.over)
      let m = await page.evaluate(() => currentState().match)
      assert.equal(m.id, id)
      if (m.over) break
      if (m.id === 'memory') {
        assert.equal(m.memorize?.length, 6)
        assert.equal(m.strip, null)
        assert.deepEqual(m.actions.map((a) => a.id), ['turn'])
        const turn = page.locator('[data-do=act][data-v=turn]')
        if (actions.length === 1) {
          // Check the covered cards in the same task, before any server answer.
          const covered = await turn.evaluate((button) => {
            button.focus()
            button.click()
            return [...document.querySelectorAll('.memorize .card')].map((c) => c.innerText.trim())
          })
          assert.deepEqual(covered, ['1', '2', '3', '4', '5', '6'])
        } else await turn.press('Enter')
        await page.waitForSelector('[data-memory]')
        assert.equal(await page.evaluate(() => document.activeElement.dataset.memory), '1')
        const dealt = await page.evaluate(() => currentState().match)
        assert.equal(dealt.rev, m.rev)
        assert.equal(dealt.memorize, null)
        if (!actions.length) {
          await page.reload()
          await waitReady()
          await page.waitForSelector('[data-memory]')
        }
        m = await page.evaluate(() => currentState().match)
        assert.deepEqual(m.strip, dealt.strip)
        assert.equal(m.memorize, null)
      } else if (await page.locator('[data-do=hideCards]').count()) await click('[data-do=hideCards]')
      if (!actions.length) {
        await shot(id + '-play')
        await page.setViewportSize({ width: 1280, height: 800 })
        await shot(id + '-desk')
        await page.setViewportSize({ width: 390, height: 844 })
      }
      const selected = resume && actions.length < 2 ? 'q0' : move(m)
      assert.ok(actions.length < 650)
      if (m.overlapLow) {
        if (!actions.length) {
          const first = page.locator('[data-memory="1"]')
          await first.press('Space')
          await first.press('ArrowRight')
          await page.keyboard.press('Space')
          await click('[data-memory="3"]')
          await click('[data-do=rules]')
          await click('[data-do=rules]')
          assert.equal(await page.getAttribute('.position-seal', 'data-v'), '12')
          await click('[data-memory="2"]')
          await click('[data-memory="3"]')
          assert.ok(await page.isDisabled('.position-seal'))
        }
        await click('[data-memory="' + ((selected % 10) + 1) + '"]')
        await click('[data-memory="' + (Math.floor(selected / 10) + 1) + '"]')
      }
      const locator = page.locator('[data-do=act]').filter({ visible: true })
      const index = await locator.evaluateAll(
        (els, target) => els.findIndex((e) => e.dataset.v === target),
        selected,
      )
      assert.ok(index >= 0, id + ' ' + selected)
      await locator.nth(index).click()
      await page.waitForFunction(
        (rev) => currentState().match.rev !== rev || !currentState().match.play,
        m.rev,
      )
      actions.push(selected)
    }
    const request = resume && page.waitForRequest('**/coach.js')
    await click('[data-do=review]')
    await page.waitForSelector('.record-turn')
    if (resume) {
      await request
      const step = actions.length > 1 ? 2 : 1
      if (step === 2) await click('[data-do=reviewStep][data-v="1"]')
      assert.equal(await page.locator('.lesson-tip:visible').count(), 0)
      resume()
      resume = null
      await page.waitForSelector('.record-turn .lesson-tip:visible')
      assert.match(await page.innerText('.review-nav'), new RegExp('Move ' + step + ' of '))
      // First and second splits are different. Late advice must describe
      // this move's possibilities, never the previously selected move.
      const n = step === 2 ? 6 : 12
      assert.match(await page.innerText('.lesson-tip'), new RegExp(n + ' possibilities'))
      if (step === 2) await click('[data-do=reviewStep][data-v="-1"]')
    }
    if (id === 'memory') {
      await page.waitForSelector('.lesson-tip:visible')
      assert.equal(await page.locator('.memory-faces span').count(), 6)
      assert.equal(await page.locator('.memory-faces .chosen').count(), 2)
    }
    await shot(id + '-review')
    const get = page.waitForEvent('download')
    await click('[data-do=downloadReview]')
    const item = JSON.parse(readFileSync(await (await get).path()))
    const moves = item.events.filter((e) => e.type === 'move')
    assert.equal(item.game, id)
    assert.equal(moves.length, actions.length)
    assert.deepEqual(
      moves.map((e) => e.id),
      actions,
    )
    assert.ok(moves.every((e) => e.seat === item.seat && e.after && e.before.legal.includes(e.id)))
    assert.ok(!item.owners && !JSON.stringify(item).includes('Guest'))
    const layout = await page.evaluate(() => {
      const problems = []
      for (const e of document.querySelectorAll(
        '.chronicle,.record-turn,.record-choices,.record-board,.chronicle button',
      ))
        if (e.scrollWidth > e.clientWidth + 2) problems.push(e.className)
      return problems
    })
    if (moves.length > 1) await click('[data-do=reviewStep][data-v="1"]')
    await click('.chronicle [data-do=interact]')
    await click('[data-do=dismiss]')
    await page.waitForSelector('#hud:visible')
    report.push({ id, layout, moves: moves.length, ms: Date.now() - started })
    console.log(report.length, id, moves.length, layout)
    writeFileSync(dir + '/rounds.json', JSON.stringify({ report, errors }, null, 2))
    if (report.length % 10 === 0) {
      await page.reload()
      await waitReady()
    }
  }
  await page.reload()
  await waitReady()
  await click('#profile')
  await click('[data-do=recordsPage]')
  let count = 0
  do {
    await page.waitForSelector('.reviews')
    count += await page.locator('.record-link').count()
    const older = page.getByRole('button', { name: 'Older', exact: true })
    if (!(await older.count())) break
    await older.click()
  } while (count < ids.length)
  assert.ok(count >= ids.length)
  assert.deepEqual(errors, [])
  assert.ok(report.every((r) => !r.layout.length))
  console.log(
    'Verified',
    report.length,
    'games and',
    report.reduce((n, r) => n + r.moves, 0),
    'personal decisions',
  )
} catch (e) {
  console.error('Failed during', game, e.message)
  await shot('error-' + game)
  throw e
} finally {
  await browser.close()
}
