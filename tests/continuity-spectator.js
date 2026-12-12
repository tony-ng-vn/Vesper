// Two live Socket.IO players and a browser watching their elimination duel.
// Reach that position through seven real tied rounds in an isolated house.
import { chromium } from 'playwright-core'
import { io } from 'socket.io-client'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { emptyHouse, house } from '../server/network.js'
import { openStore } from '../server/sqlite.js'

const file = join(mkdtempSync(join(tmpdir(), 'vesper-rail-')), 'standings.sqlite')
function startDuel() {
  const db = emptyHouse(),
    h = house(db, new Map())
  const players = ['Aster', 'Sylvie', 'Orion'].map((name) => {
    const guest = {
      emit() {},
      send(verb, opts = {}) {
        h.receive(guest, { verb, ...opts })
      },
    }
    h.connect(guest, {})
    guest.send('name', { name })
    return guest
  })
  const [first, ...rest] = players
  first.send('move', { x: 0, z: 4, yaw: 0 })
  first.send('create', {
    game: 'crown',
    mode: 'private',
    config: { count: 3, exile: false, duel: 'crown' },
  })
  const key = db.users[first.user].lobby
  for (const p of rest) p.send('join', { code: key })
  first.send('launch', { key })
  for (const p of players) p.send('ready')
  const match = db.users[first.user].match
  for (let j = 0; j < 7; j++)
    for (const p of players) p.send('act', { key: match, id: String(7 - j), rev: j })
  for (const p of players) p.send('dismiss')
  const t = db.seasons[key]
  assert.equal(t.phase, 'duel')
  const save = openStore(file)
  save.commit(db, h.completed)
  save.close()
  return {
    seats: t.bottom.map((id) => db.users[id]),
    watcher: t.members.map((m) => db.users[m.id]).find((u) => !t.bottom.includes(u.id)),
  }
}
const { seats, watcher } = startDuel()
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, DATABASE_URL: '', VESPER_SAVE: file, VESPER_PREVIEW: '0', PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const host =
  'http://127.0.0.1:' +
  String((await once(server.stdout, 'data'))[0])
    .trim()
    .split(' ')
    .at(-1)
const guests = seats.map(({ token }) => {
  const c = io(host, { auth: { token }, transports: ['websocket'], reconnection: false })
  c.on('state', (s) => (c.s = s))
  c.sendAction = (verb, opts = {}) => c.emit('do', { verb, owner: c.s.me.id, ...opts })
  c.act = (id) =>
    c.sendAction('act', { id, key: c.s.match.key, rev: c.s.match.rev, seat: c.s.match.seat })
  return c
})
async function until(f) {
  const end = Date.now() + 10000
  while (!f()) {
    assert.ok(Date.now() < end, 'Timeout ' + f)
    await delay(20)
  }
}
async function check(name) {
  await page.evaluate(async () => document.fonts.ready)
  assert.ok(
    await page.locator('.standings').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    name,
  )
  if (process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.SHOTS, name + '.png'), animations: 'disabled' })
  }
}
try {
  await page.addInitScript((token) => {
    sessionStorage.vesper = token
  }, watcher.token)
  await page.goto(host)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await until(() => guests.every((c) => c.s))
  await page.waitForSelector('.next-round')
  assert.ok(await page.locator('.standings [data-do=ready]').isDisabled())
  await check('standings-waiting')
  const [a, b] = guests
  a.sendAction('ready')
  b.sendAction('ready')
  await page.waitForSelector('.score-rail')
  const rail = page.locator('.pair-line')
  assert.deepEqual(await rail.locator('b').allTextContents(), ['0', '0'])
  const clock = await page.locator('[data-watch]').textContent()
  a.act('7')
  await until(() => a.s.match.sealed === '7')
  await page.waitForFunction(
    (text) => document.querySelector('[data-watch]')?.textContent !== text,
    clock,
  )
  assert.deepEqual(await rail.locator('b').allTextContents(), ['0', '0'])
  assert.equal(await page.locator('.hand').count(), 0)
  b.act('1')
  await page.waitForFunction(() => document.querySelector('.pair-head span')?.textContent === 'Round 2')
  assert.deepEqual(await rail.locator('b').allTextContents(), ['3', '0'])
  await check('spectator-phone')
  await page.setViewportSize({ width: 320, height: 710 })
  await check('spectator-narrow')
  await page.setViewportSize({ width: 1280, height: 800 })
  await check('spectator-desktop')
  b.sendAction('resign', { key: b.s.match.key })
  await until(() => a.s.match.over)
  a.sendAction('dismiss')
  a.sendAction('ready')
  await page.locator('.standings [data-do=ready]').click()
  await page.waitForSelector('.hand button')
  await page.locator('.hand button[data-v="7"]').click()
  await until(() => a.s.season.phase === 'final' && a.s.match?.play)
  a.act('3')
  await until(() => a.s.match.round === 2)
  assert.ok(a.s.match.score.includes(3))
  assert.deepEqual(errors, [])
  console.log(
    'Passed spectator readiness, clock, hidden commitment, public score, phone and desktop, transition to a final and first prize',
  )
} finally {
  guests.forEach((c) => c.close())
  await browser.close()
  const end = once(server, 'exit')
  server.kill()
  await end
}
