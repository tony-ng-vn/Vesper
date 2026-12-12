// Exercise the actual browser history panel against disposable SQLite servers.
// Keep the page open throughout. Rejoin the same guest, then a new guest.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { openStore } from '../server/sqlite.js'
import { start } from '../server/games.js'
import { beginRecord, completeRecord, recordMove } from '../server/records.js'

const dir = mkdtempSync(join(tmpdir(), 'vesper-history-test-'))
const file = join(dir, 'house.sqlite')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const click = (q) => page.locator(q).first().click()
let server,
  port = 0
async function launch(path = file) {
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      VESPER_SAVE: path,
      VESPER_PREVIEW: '0',
      DATABASE_URL: '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const line = String((await once(server.stdout, 'data'))[0]).trim()
  assert.match(line, /^Vesper listening \d+$/)
  port = Number(line.split(' ').at(-1))
}
async function stop() {
  if (server && server.exitCode === null && !server.killed) {
    const end = once(server, 'exit')
    server.kill('SIGKILL')
    await end
  }
}
async function crash() {
  await page.waitForFunction(() => !document.getElementById('toast').classList.contains('visible'))
  await stop()
  await page.waitForFunction(() =>
    document.querySelector('#toast.visible')?.textContent.includes('Reconnecting'),
  )
}
function populate() {
  const store = openStore(file)
  try {
    const db = store.data
    const [owner] = Object.values(db.users)
    const base = Date.now()
    const rows = Array.from({ length: 17 }, (_, j) => {
      const match = { ids: [owner.id, 'bot0'], s: start('crown', [owner.name, 'Mara']) }
      match.record = beginRecord(match, db.users)
      for (let rank = 7; rank > 0; rank--) {
        assert.ok(recordMove(match, 0, String(rank), 'human'))
        assert.ok(recordMove(match, 1, String(8 - rank), 'bot'))
      }
      const row = completeRecord(randomUUID(), match, db.users)
      row.header.ended = base - 1000 * j
      return row
    })
    store.commit(db, rows)
    return rows.map((row) => row.header.id)
  } finally {
    store.close()
  }
}
async function download() {
  const event = page.waitForEvent('download')
  await click('[data-do=downloadReview]')
  return JSON.parse(readFileSync(await (await event).path()))
}
async function loadedCount(n) {
  await page.waitForFunction((n) => document.querySelectorAll('.record-link').length === n, n)
}
try {
  await launch()
  await page.goto('http://127.0.0.1:' + port)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await click('#profile')
  await crash()
  const keys = populate()
  await click('[data-do=recordsPage]')
  await page.getByText('Opening records…').waitFor()
  await launch()
  await loadedCount(15)
  console.log('Recovered an offline first page')
  // Drop one live page request at the browser transport and let normal
  // Socket.IO reconnection retry that specific page.
  await page.evaluate(() => {
    const send = WebSocket.prototype.send
    window.dropped = false
    WebSocket.prototype.send = function (message) {
      if (!window.dropped && typeof message === 'string' && message.includes('"verb":"records"')) {
        window.dropped = true
        this.close()
        return
      }
      return send.call(this, message)
    }
  })
  await click('[data-do="recordsPage"][data-v="15"]')
  await loadedCount(2)
  assert.ok(await page.evaluate(() => window.dropped))
  assert.equal(await page.locator('.record-link').first().getAttribute('data-v'), keys[15])
  console.log('Recovered a lost request on page two')
  await crash()
  await click('.record-link')
  await page.getByText('Opening records…').waitFor()
  await launch()
  await page.waitForSelector('.record-turn')
  const original = await download()
  assert.equal(original.id, keys[15])
  assert.equal(original.events.length, 7)
  await click('[data-do=reviewStep][data-v="1"]')
  assert.match(await page.innerText('.record-turn'), /You played 6/)
  await crash()
  // A changed profile name is visible only after a new authoritative state.
  const renamed = openStore(file)
  try {
    Object.values(renamed.data.users)[0].name = 'Reconnected'
    renamed.commit(renamed.data)
  } finally {
    renamed.close()
  }
  await launch()
  await page.waitForFunction(() => document.getElementById('player').textContent === 'Reconnected')
  assert.match(await page.innerText('.record-turn'), /You played 6/)
  assert.deepEqual(await download(), original)
  await click('[data-do="recordsPage"][data-v="15"]')
  await loadedCount(2)
  await click('.record-link')
  await page.waitForSelector('.record-turn')
  console.log('Recovered details and preserved the selected move across a reload of server state')
  await crash()
  await launch(join(dir, 'different-guest.sqlite'))
  await page.waitForSelector('.reviews p')
  assert.equal(await page.locator('[data-do=downloadReview]').count(), 0)
  assert.equal(await page.locator('.record-link').count(), 0)
  assert.deepEqual(errors, [])
  console.log('A new guest never inherited the previous private review')
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(0, 600))
  throw e
} finally {
  await browser.close()
  await stop()
}
