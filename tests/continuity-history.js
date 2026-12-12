// Browser integration against disposable no-database preview processes.
// Keep the same origin and keys, discard all process memory at each restart.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright-core'

const secret = randomBytes(32).toString('hex')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.addInitScript(() => {
  const open = IDBFactory.prototype.open
  const put = IDBObjectStore.prototype.put
  window.failures = 0
  IDBFactory.prototype.open = function (name, ...args) {
    const mode = sessionStorage.historyTest
    if (name === 'vesper-reviews' && ['blocked', 'stall'].includes(mode)) {
      window.failures++
      const request = {}
      if (mode === 'blocked') queueMicrotask(() => request.onblocked())
      return request
    }
    return open.call(this, name, ...args)
  }
  IDBObjectStore.prototype.put = function (...args) {
    if (this.name === 'games' && sessionStorage.historyTest === 'full') {
      window.failures++
      throw new DOMException('Storage full', 'QuotaExceededError')
    }
    return put.apply(this, args)
  }
})
let server,
  port = 0
const click = (q) => page.locator(q).first().click()
async function stop() {
  if (server && server.exitCode === null && !server.killed) {
    const end = once(server, 'exit')
    server.kill('SIGKILL')
    await end
  }
}
async function restart(mode) {
  if (server) {
    await page.evaluate((m) => (sessionStorage.historyTest = m), mode)
    await page.goto('about:blank')
    await stop()
  }
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      DATABASE_URL: '',
      VESPER_PREVIEW: '1',
      VESPER_SAVE_KEY: secret,
      PORT: String(port),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const line = String((await once(server.stdout, 'data'))[0]).trim()
  assert.match(line, /^Vesper listening \d+$/)
  port = Number(line.split(' ').at(-1))
  await page.goto('http://127.0.0.1:' + port)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.evaluate((m) => (sessionStorage.historyTest = m), mode)
}
async function download() {
  await page.waitForSelector('.record-turn')
  const saved = page.waitForEvent('download')
  await click('[data-do=downloadReview]')
  return JSON.parse(readFileSync(await (await saved).path()))
}
try {
  await restart('full')
  await click('#roomAccess [data-v=crown]')
  await click('[data-v=practice]')
  const moves = ['7', '2', '4', '1', '5', '3', '6']
  for (const id of moves) {
    await click('.hand button[data-v="' + id + '"]')
    await page.waitForFunction((v) => !document.querySelector('.hand button[data-v="' + v + '"]'), id)
  }
  await page.waitForSelector('.royal-result')
  await click('[data-do=review]')
  const original = await download()
  assert.deepEqual(
    original.events.map((e) => e.id),
    moves,
  )
  assert.ok(original.events.every((e) => e.seat === original.seat))
  assert.ok(!original.owners && !JSON.stringify(original).includes('Guest'))
  assert.ok(await page.evaluate(() => window.failures))
  await click('.chronicle [data-do=interact]')
  await click('[data-do=dismiss]')
  await page.waitForSelector('#hud:visible')
  console.log('Passed refused write, personal JSON and dismissal')
  const initial = await page.evaluate(() => sessionStorage.vesperReceipt.length)
  for (const mode of ['blocked', 'stall', 'available', 'persisted']) {
    await restart(mode)
    await click('#profile')
    await click('[data-do=recordsPage]')
    await click('.record-link')
    assert.deepEqual(await download(), original)
    if (['blocked', 'stall'].includes(mode)) assert.ok(await page.evaluate(() => window.failures))
    else {
      await page.waitForFunction((n) => sessionStorage.vesperReceipt.length < n, initial)
      const rows = await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const request = indexedDB.open('vesper-reviews', 1)
            request.onerror = reject
            request.onsuccess = () => {
              const db = request.result
              const all = db.transaction('games').objectStore('games').getAll()
              all.onerror = reject
              all.onsuccess = () => {
                db.close()
                resolve(all.result)
              }
            }
          }),
      )
      assert.equal(rows.length, 1)
      assert.equal(rows[0].id, original.id)
    }
    console.log('Passed cold recovery with IndexedDB', mode)
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(0, 800))
  throw e
} finally {
  await browser.close()
  await stop()
}
