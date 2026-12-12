// Run only on a disposable local database created for this test.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { io } from 'socket.io-client'
const started = Date.now()
const duration = Number(process.env.MINUTES || 3) * 60_000
const file = join(mkdtempSync(join(tmpdir(), 'vesper-endurance-')), 'table.sqlite')
// Optional dual-worker version. Supply a fresh test cluster, never a
// production URL. Each seat stays on its own worker across every restart.
const distributed=process.env.ENDURANCE_PG==='1'
if(distributed && (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL===process.env.DATABASE_URL))throw new Error('Supply an isolated TEST_DATABASE_URL only')
const workers=new Set()
let hosts,
  guests = [],
  moves = 0,
  restarts = 0,
  rounds = 0,
  matches = 0,
  timeouts = 0
const keys = []
async function worker() {
  const processUnderTest = spawn(process.execPath, ['server/index.js'], {
    env: { ...process.env, DATABASE_URL: distributed ? process.env.TEST_DATABASE_URL : '', PORT: 0, VESPER_PREVIEW: '0', VESPER_SAVE: file },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  workers.add(processUnderTest)
  const port = String((await once(processUnderTest.stdout, 'data'))[0])
    .trim()
    .split(' ')
    .at(-1)
  return 'http://127.0.0.1:' + port
}
async function startServer(){
  hosts=[await worker()]
  if(distributed)hosts.push(await worker())
}
async function until(test, deadline = 15000) {
  const end = Date.now() + deadline
  while (!test()) {
    if (Date.now() > end) throw Error('Timeout ' + test)
    await sleep(12)
  }
}
async function connect(token,index=0) {
  const c = io(hosts[index%hosts.length], { auth: { token }, transports: ['websocket'], reconnection: false })
  c.on('welcome', (w) => (c.token = w.token))
  c.on('state', (s) => (c.state = s))
  c.on('records', (r) => (c.rows = r.rows))
  c.do = (verb, d) => c.emit('do', { verb, ...d })
  await until(() => c.state)
  return c
}
async function restart() {
  const tokens = guests.map((c) => c.token)
  await Promise.all([...workers].map(async child=>{
    const done=once(child,'exit')
    child.kill('SIGKILL')
    await done
    workers.delete(child)
  }))
  await startServer()
  guests = await Promise.all(tokens.map(connect))
  restarts++
}
function status() {
  return {
    workers:hosts.length,
    minutes: +((Date.now() - started) / 60000).toFixed(2),
    matches,
    moves,
    rounds,
    restarts,
    timeouts,
  }
}
try {
  await startServer()
  guests = await Promise.all([connect(), connect(undefined,1), connect()])
  do {
    const [a, b] = guests
    a.do('move', { x: 0, z: 4, yaw: 0 })
    a.do('create', { game: 'crown', mode: 'private' })
    await until(() => a.state.lobby)
    b.do('join', { code: a.state.lobby.key })
    await until(() => a.state.match && b.state.match)
    const key = a.state.match.key
    keys.push(key)
    const cards = [[], []]
    const breakTest = duration > 180000 && matches % 22 === 9 && started + duration - Date.now() > 96500
    for (let rev = 0; rev < 7; rev++) {
      const i = (matches + rev) % 2
      for (const index of [i, 1 - i]) {
        const p = guests[index],
          m = p.state.match
        assert.ok(m.play)
        const id = m.actions[Math.floor(Math.random() * m.actions.length)].id
        cards[index].push(id)
        p.do('act', { key, id, rev })
        p.do('act', { key, id, rev }) // repeat a delivered packet
        await until(() => p.state.match.rev > rev || !p.state.match.play)
        moves++
        if (index === i) {
          if (rev === matches % 7 && matches % 3 === 0) {
            await restart()
            assert.equal(guests[i].state.match.sealed, id)
            assert.ok(!guests[1 - i].state.match.sealed)
            assert.ok(guests[1 - i].state.match.play)
          }
          if (breakTest) {
            await until(() => guests[0].state.match.over && guests[1].state.match.over, 108000)
            timeouts++
            break
          }
        }
        if (duration > 60000) await sleep(850 + Math.floor(Math.random() * 750))
      }
      if (breakTest) break
      await until(() => guests.slice(0, 2).every((c) => c.state.match.rev === rev + 1))
      rounds++
      assert.deepEqual(
        guests[0].state.match.reveal.ranks,
        cards.map((hand) => +hand.at(-1)),
      )
    }
    const [one, two, outsider] = guests
    for (const c of guests) {
      c.rows = null
      c.do('records', { key })
      await until(() => c.rows)
    }
    assert.equal(outsider.rows.length, 0)
    for (const [seat, c] of [one, two].entries()) {
      const [record] = c.rows
      assert.equal(record.reason, breakTest ? 'timeout' : 'completed')
      assert.equal(record.moves, breakTest ? 1 : 14)
      const mine = record.events.filter((e) => e.type === 'move')
      assert.deepEqual(
        mine.map((e) => e.id),
        cards[seat],
      )
      assert.ok(mine.every((e) => e.seat === seat && e.before.legal.includes(e.id)))
      c.do('dismiss')
    }
    await until(() => !one.state.match && !two.state.match)
    matches++
    if (matches % 4 === 1 || breakTest) console.log(status())
  } while (Date.now() - started < duration)
  await restart()
  const player = guests[0],
    all = []
  for (let offset = 0; offset < keys.length; offset += 16) {
    player.rows = null
    player.do('records', { offset })
    await until(() => player.rows)
    all.push(...player.rows.map((r) => r.id))
  }
  assert.deepEqual(all, keys.reverse())
  console.log('Endurance passed', status())
} finally {
  for (const guest of guests) guest.close()
  for(const child of workers)child.kill()
}
