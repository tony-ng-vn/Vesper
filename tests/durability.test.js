import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { randomBytes } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const key = randomBytes(32).toString('hex')
async function until(predicate) {
  for (let i = 0; i < 350; i++) {
    if (predicate()) return
    await sleep(20)
  }
  assert.fail('Timed out on ' + predicate)
}
async function setup(t, mode) {
  const file = join(mkdtempSync(join(tmpdir(), 'vesper-')), 'progress.json')
  const processes = [],
    clients = []
  t.after(async () => {
    for (const c of clients) c.close()
    for (const p of processes) if (!p.killed) p.kill()
  })
  return async () => {
    const env = {
      ...process.env,
      DATABASE_URL: mode === 'pg' ? process.env.TEST_DATABASE_URL : '',
      VESPER_PREVIEW: mode === 'preview' ? '1' : '0',
      VESPER_SAVE_KEY: key,
      VESPER_SAVE: file,
      PORT: '0',
    }
    const p = spawn(process.execPath, ['server/index.js'], {
      env,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    processes.push(p)
    const port = String((await once(p.stdout, 'data'))[0])
      .trim()
      .split(' ')
      .at(-1)
    async function connect(auth = {}) {
      const c = io('http://localhost:' + port, { auth, transports: ['websocket'], reconnection: false })
      clients.push(c)
      c.on('welcome', (w) => (c.token = w.token))
      c.on('state', (s) => (c.s = s))
      c.on('previewInvite', (i) => (c.preview = i))
      c.on('records', (r) => (c.reviews = r))
      c.on('people', (p) => (c.people = p))
      c.do = (verb, d) => c.emit('do', { verb, ...d })
      c.play = (id) => c.do('act', { id, key: c.s.match.key, rev: c.s.match.rev })
      await until(() => c.s)
      return c
    }
    return {
      connect,
      crash: async () => {
        p.kill('SIGKILL')
        await once(p, 'exit')
      },
    }
  }
}
for (const mode of ['sqlite', 'pg']) {
  test(
    mode + ' direct private invite and recovery after immediate hard stop',
    { skip: mode === 'pg' && !process.env.TEST_DATABASE_URL },
    async (t) => {
      const server = await setup(t, mode)
      const one = await server(),
        two = mode === 'pg' ? await server() : one
      const a = await one.connect(),
        b = await two.connect(),
        c = await two.connect()
      a.do('move', { x: 0, z: 4, yaw: 0 })
      a.do('create', { game: 'crown', mode: 'private' })
      await until(() => a.s.lobby)
      const code = a.s.lobby.key
      a.do('invite', { to: c.s.me.id })
      await until(() => c.s.invitations.length)
      assert.equal(c.s.invitations[0].capacity, 2)
      c.do('decline', { code })
      await until(() => !c.s.invitations.length)
      await sleep(1300)
      a.do('invite', { to: b.s.me.id })
      await until(() => b.s.invitations.length)
      assert.equal(c.s.invitations.length, 0)
      assert.equal(
        c.s.available.some((l) => l.key === code),
        false,
      )
      assert.equal(b.s.invitations[0].from, a.s.me.name)
      b.do('inspectInvite', { code })
      await until(() => b.preview?.host === a.s.me.name)
      b.do('join', { code, invited: true })
      await until(() => a.s.match && b.s.match)
      a.play('7')
      await until(() => !a.s.match.play)
      await one.crash()
      if (mode === 'pg') await two.crash()
      const again = await server()
      const aa = await again.connect({ token: a.token }),
        bb = await again.connect({ token: b.token })
      assert.equal(aa.s.match.play, false)
      assert.equal(aa.s.match.key, bb.s.match.key)
      bb.play('3')
      await until(() => aa.s.match.round === 2)
      assert.deepEqual(aa.s.match.score, [3, 0])
      const matchKey=aa.s.match.key
      aa.do('records',{key:matchKey})
      await until(()=>aa.reviews)
      assert.deepEqual(aa.reviews.rows,[])
      aa.play('1')
      await until(()=>!aa.s.match.play)
      bb.do('resign')
      await until(()=>aa.s.match.over)
      aa.do('dismiss')
      bb.do('dismiss')
      await until(()=>!aa.s.match&&!bb.s.match)
      await again.crash()
      const recovered=await server()
      const owner=await recovered.connect({token:a.token}),other=await recovered.connect()
      owner.do('records')
      await until(()=>owner.reviews)
      assert.equal(owner.reviews.rows[0].moves,3)
      owner.do('records',{key:matchKey})
      other.do('records',{key:matchKey})
      await until(()=>owner.reviews.key&&other.reviews)
      assert.deepEqual(other.reviews.rows,[])
      const [own]=owner.reviews.rows
      assert.deepEqual(own.events.map(e=>e.id),['7','1'])
      assert.equal(own.reason,'resigned')
      assert.equal(own.events[1].after,undefined)
    },
  )
}
test('preview receipts survive instance loss, reject edits and bind to the original guest', async (t) => {
  const server = await setup(t, 'preview')
  const one = await server()
  const a = await one.connect()
  a.do('move', { x: 0, z: 4, yaw: 0 })
  a.do('create', { game: 'crown', mode: 'practice' })
  await until(() => a.s.match)
  a.play('7')
  await until(() => a.s.match.round === 2)
  const {
    token,
    s: { receipt, match },
  } = a
  await one.crash()
  const two = await server()
  const fake = await two.connect({
    token,
    receipt: (receipt.startsWith('A') ? 'B' : 'A') + receipt.slice(1),
  })
  assert.notEqual(fake.token, token)
  const wrong = await two.connect({ token: fake.token, receipt })
  assert.equal(wrong.s.match, null)
  const back = await two.connect({ token, receipt })
  assert.equal(back.token, token)
  assert.equal(back.s.match.key, match.key)
  assert.equal(back.s.match.round, 2)
  assert.deepEqual(back.s.match.score, match.score)
})
test('preview bot tournament recovers on the first day before a pairing exists', async (t) => {
  const server = await setup(t, 'preview')
  const first = await server()
  const a = await first.connect()
  a.do('move', { x: 0, z: 4, yaw: 0 })
  a.do('create', { game: 'crown', mode: 'practice', config: { count: 4, group: true } })
  await until(() => a.s.season)
  const {
    token,
    s: { receipt, season },
  } = a
  await first.crash()
  const second = await server()
  const restored = await second.connect({ token, receipt })
  assert.equal(restored.s.season.key, season.key)
  restored.do('ready')
  await until(() => restored.s.match)
  assert.equal(restored.s.match.names.length, 4)
})
