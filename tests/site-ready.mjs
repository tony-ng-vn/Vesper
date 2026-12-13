// node site-ready.mjs <public-base-url> [--skip-twelve]
// GAME_URL can supply the base URL. CHROME selects the executable.
// Use a fresh guest, private practice and visible controls only. Never print a
// URL, page contents, browser messages, error stacks or a guest identifier.
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const base = args.find((arg) => !arg.startsWith('--')) || process.env.GAME_URL
const twelve = !args.includes('--skip-twelve')
const programme = ['twelve.js', 'twelve.css', 'programme.js']
const lesson = ['study-books.js', 'crown-choice.js', 'crown-ending.js']
const film = ['player.js', 'player.css', 'crown.mp4', 'chapters.json']
const known = new Set(['main.js', 'world.js', 'atelier.bin', ...programme, ...lesson, ...film])
const isChunk = (file) => /^play-[A-Z0-9]{8}\.js$/.test(file)
const requested = new Set(),
  loaded = new Set()
const cards = [7, 2, 4, 1, 5, 3, 6]
let browser,
  stage = 'configuration',
  errors = 0,
  failedAssets = 0
const started = performance.now()
let start = started
const stopped = Promise.withResolvers()

class Check extends Error {}
function check(ok, message) {
  if (!ok) throw new Check(message)
}
function deferred(files) {
  for (const file of files) check(!requested.has(file), file + ' requested too early')
}
function received(files) {
  for (const file of files) check(loaded.has(file), file + ' did not load')
}
// A packed entry hints the shared chunks it needs. Count distinct successful
// loads, so a page reload and cache revalidation cannot mimic a lazy import.
async function moduleChecks(page) {
  const hints = await page
    .locator('link[rel~="modulepreload"]')
    .evaluateAll((links) => links.map((link) => new URL(link.href).pathname.split('/').at(-1)))
  const packed = hints.length > 0
  check(
    hints.every((file) => isChunk(file) && loaded.has(file)),
    'Missing or invalid entry chunk',
  )
  let previous = new Set(hints).size
  const raw = [...programme, ...lesson].filter((file) => file.endsWith('.js'))
  function imports(files = []) {
    if (!packed) {
      received(files)
      return files.filter((file) => file.endsWith('.js')).length
    }
    deferred(raw)
    received(files.filter((file) => !file.endsWith('.js')))
    const chunks = [...requested].filter(isChunk)
    check(
      chunks.every((file) => loaded.has(file)),
      'Packed import did not load',
    )
    const added = chunks.length - previous
    // A single import can also pull in shared dependencies. Each action
    // must fetch new code, and revisiting the answer must reuse it.
    if (files.length) check(added > 0, 'Expected a new on-demand chunk')
    else check(added === 0, 'Unexpected extra chunk')
    previous = chunks.length
    return added
  }
  imports()
  return { packed, entryChunks: previous, imports }
}
function pass(extra = {}) {
  check(!errors, 'Uncaught browser exception')
  check(!failedAssets, 'Script or stylesheet request failed')
  const now = performance.now()
  console.log(JSON.stringify({ stage, ok: true, ms: Math.round(now - start), ...extra }))
  start = now
}

async function run() {
  const url = URL.canParse(base) && new URL(base)
  check(
    url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password,
    'Provide an HTTP or HTTPS base URL without credentials',
  )
  // Ignore deep links, including invitations, for a clean new visit.
  url.hash = ''
  stage = 'browser'
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: [
      '--no-sandbox',
      '--disable-webgl',
      '--disable-gpu',
      '--mute-audio',
      '--disable-background-networking',
    ],
  })
  // newPage creates an isolated, non-persistent context. Closing Chromium
  // discards this browser profile. Reloads below use the same tab.
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(45000)
  const asset = (req) => new URL(req.url()).pathname.split('/').at(-1)
  // A missing module can leave the next control absent forever. Stop at
  // its network error and report only an allowlisted public filename.
  function failed(req, status) {
    const file = asset(req)
    const code = ['script', 'stylesheet'].includes(req.resourceType())
    if (!code && !(status && known.has(file))) return
    failedAssets++
    const label = known.has(file) ? file : isChunk(file) ? 'Packed module' : 'Script or stylesheet'
    stopped.reject(new Check(label + (status ? ' returned HTTP ' + status : ' request failed')))
  }
  page.on('pageerror', () => {
    errors++
    stopped.reject(new Check('Uncaught browser exception'))
  })
  page.on('request', (req) => {
    const file = asset(req)
    if (known.has(file) || isChunk(file)) requested.add(file)
  })
  page.on('response', (res) => {
    const req = res.request(),
      file = asset(req)
    if (res.ok() || res.status() === 304) {
      if (known.has(file) || isChunk(file)) loaded.add(file)
    } else if (res.status() >= 400) failed(req, res.status())
  })
  page.on('requestfailed', (req) => failed(req))
  const click = (selector) => page.locator(selector).click()
  const visible = (selector, text) => page.locator(selector).filter({ hasText: text }).waitFor()
  const table = '#roomAccess [data-v=crown]'
  const ready = async () => {
    await page.locator('#loading[hidden]').waitFor({ state: 'attached' })
    await page.locator(table).waitFor()
    deferred(['world.js', 'atelier.bin'])
  }
  const reviewAt = async (i) => {
    await visible('.review-nav', 'Move ' + (i + 1) + ' of 7')
    await visible('.record-turn', 'You played ' + cards[i])
  }
  stage = 'room-entry'
  start = performance.now()
  const first = await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  check(first?.ok(), 'Entry page unavailable')
  await ready()
  received(['main.js'])
  deferred([...film, ...programme, ...lesson])
  const { packed, entryChunks, imports } = await moduleChecks(page)
  pass({ packed, entryChunks })

  stage = 'film-playback'
  await click(table)
  await click('.seating [data-do=watch]')
  const video = page.locator('dialog[open] video')
  await video.waitFor()
  const initial = await video.evaluate((v) => v.currentTime)
  await page.waitForFunction((from) => {
    const v = document.querySelector('dialog[open] video')
    return (
      v &&
      !v.paused &&
      !v.seeking &&
      v.readyState >= 2 &&
      v.videoWidth > 0 &&
      Number.isFinite(v.duration) &&
      v.currentTime > from + 0.5
    )
  }, initial)
  const advancedMs = Math.round(((await video.evaluate((v) => v.currentTime)) - initial) * 1000)
  await page.keyboard.press('c')
  await page.locator('.chapters nav button').nth(2).waitFor()
  const chapters = await page.locator('.chapters nav button').count()
  check(chapters === 3, 'Expected three chapters')
  received(film)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.locator('video').waitFor({ state: 'detached' })
  pass({ advancedMs, chapters })

  stage = 'practice'
  await click('.seating [data-v=practice]')
  for (const [i, rank] of cards.entries()) {
    stage = 'round-' + (i + 1)
    const card = page.locator('.hand button[data-v="' + rank + '"]')
    await card.waitFor()
    check((await page.locator('.hand button').count()) === 7 - i, 'Unexpected number of legal cards')
    await card.click()
    await visible('.royal-recap .recap-label', 'Round ' + (i + 1))
    check(
      (await page.locator('.royal-recap .shown-rank').first().textContent()) === String(rank),
      'Revealed card differs from the choice',
    )
  }
  await page.locator('.royal-result').waitFor()
  stage = 'practice'
  pass({ rounds: cards.length })

  stage = 'review-swap'
  await click('.royal-result [data-do=review]')
  await reviewAt(0)
  await visible('.record-turn .lesson-tip', /\S/)
  const swap = '[data-do=swapRank][data-v="1"]'
  await click(swap)
  await visible('.record-comparison', 'Swap with round 4')
  const trial = await page.locator('.record-comparison').innerText()
  check(trial.includes('R1 · Play 1') && trial.includes('R4 · Play 7'), 'Expected both exchanged cards')
  await click(swap)
  await page.locator('.record-comparison').waitFor({ state: 'hidden' })
  await page.getByRole('slider', { name: 'Go to move' }).press('End')
  await reviewAt(6)
  await click('.chronicle [data-do=interact]')
  await click('.royal-result [data-do=dismiss]')
  await page.locator(table).waitFor()
  pass({ swapped: true })

  stage = 'saved-history'
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready()
  await click('#profile')
  await click('[data-do=recordsPage]')
  await visible('.record-link', 'Crown & Ash')
  check((await page.locator('.record-link').count()) === 1, 'Expected one saved practice match')
  await click('.record-link')
  for (const i of cards.keys()) {
    if (i) await click('.review-nav [data-do=reviewStep][data-v="1"]')
    await reviewAt(i)
  }
  await page.keyboard.press('Escape')
  await page.locator(table).waitFor()
  imports()
  pass({ moves: cards.length })

  if (twelve) {
    stage = 'twelve-imports'
    await click(table)
    deferred([...programme, ...lesson])
    await click('[data-do=twelveSetup]')
    await click('[data-do=twelveEdition][data-v="3"]')
    await page.locator('[data-do=twelveEdition][data-v="3"][aria-pressed=true]').waitFor()
    const setup = imports(programme)
    deferred(lesson)
    pass({ setup })

    stage = 'twelve-crown'
    await click('[data-do=twelveStudy]')
    const crown = '[data-do=twelveTry][data-v="4"]'
    await page.locator(crown).waitFor()
    const book = imports(['study-books.js'])
    deferred(['crown-choice.js', 'crown-ending.js'])
    await click(crown)
    await page.locator('.xc-hand').waitFor()
    const question = imports(['crown-choice.js'])
    deferred(['crown-ending.js'])
    check((await page.locator('[data-crown-result]').count()) === 0, 'Answer visible before the choice')
    await page.locator('.xc-hand [data-v="rank-7"]').press('Enter')
    await visible('[data-crown-result]', 'Second · 4 pieces')
    const answer = imports(['crown-ending.js'])
    await click('.xii-foot [data-v=swap]')
    await visible('[data-crown-result]', 'Joint second · 2 pieces')
    await click('.xc-hand [data-v="rank-5"]')
    await visible('[data-crown-result]', 'Joint first · 5 pieces')
    await click('.xii-foot [data-v=swap]')
    await visible('[data-crown-result]', 'Joint third · 1 piece')
    imports()
    pass({ book, question, answer, outcomes: 4 })
  }
}

try {
  await Promise.race([run(), stopped.promise])
  const totalMs = Math.round(performance.now() - started)
  console.log(JSON.stringify({ stage: 'complete', ok: true, totalMs, twelve, errors, failedAssets }))
} catch (error) {
  const reason =
    error instanceof Check
      ? error.message
      : error?.name === 'TimeoutError'
        ? 'Timed out waiting for the expected action or view'
        : 'Browser operation failed'
  console.error(JSON.stringify({ stage, ok: false, reason, errors, failedAssets }))
  process.exitCode = 1
} finally {
  await browser?.close().catch(() => {
    process.exitCode = 1
  })
}
