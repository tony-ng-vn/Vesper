import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { servers, until as waitFor } from './continuity-fixture.js'
const until = (read) => waitFor(read, 7000)

for (const mode of ['sqlite', 'pg']) {
  test(
    mode + ' direct private invite and recovery after immediate hard stop',
    { skip: mode === 'pg' && !process.env.TEST_DATABASE_URL },
    async (t) => {
      const server = servers(t, mode, { legacy: true })
      const one = await server(),
        two = mode === 'pg' ? await server() : one
      const a = await one.open(),
        b = await two.open(),
        c = await two.open()
      a.sendAction('move', { x: 0, z: 4, yaw: 0 })
      a.sendAction('create', { game: 'crown', mode: 'private' })
      await until(() => a.s.lobby)
      const code = a.s.lobby.key
      a.sendAction('invite', { to: c.s.me.id })
      await until(() => c.s.invitations.length)
      assert.equal(c.s.invitations[0].capacity, 2)
      c.sendAction('decline', { code })
      await until(() => !c.s.invitations.length)
      await sleep(1300)
      a.sendAction('invite', { to: b.s.me.id })
      await until(() => b.s.invitations.length)
      assert.equal(c.s.invitations.length, 0)
      assert.equal(
        c.s.available.some((l) => l.key === code),
        false,
      )
      assert.equal(b.s.invitations[0].from, a.s.me.name)
      b.sendAction('inspectInvite', { code })
      await until(() => b.preview?.host === a.s.me.name)
      b.sendAction('join', { code, invited: true })
      await until(() => a.s.match && b.s.match)
      a.act('7')
      await until(() => !a.s.match.play)
      await one.crash()
      if (mode === 'pg') await two.crash()
      const again = await server()
      const aa = await again.open({ token: a.token }),
        bb = await again.open({ token: b.token })
      assert.equal(aa.s.match.play, false)
      assert.equal(aa.s.match.key, bb.s.match.key)
      bb.act('3')
      await until(() => aa.s.match.round === 2)
      assert.deepEqual(aa.s.match.score, [3, 0])
      const matchKey = aa.s.match.key
      aa.sendAction('records', { key: matchKey })
      await until(() => aa.records)
      assert.deepEqual(aa.records.rows, [])
      aa.act('1')
      await until(() => !aa.s.match.play)
      bb.sendAction('resign')
      await until(() => aa.s.match.over)
      aa.sendAction('dismiss')
      bb.sendAction('dismiss')
      await until(() => !aa.s.match && !bb.s.match)
      await again.crash()
      const recovered = await server()
      const owner = await recovered.open({ token: a.token }),
        other = await recovered.open()
      owner.sendAction('records')
      await until(() => owner.records)
      assert.equal(owner.records.rows[0].moves, 3)
      owner.sendAction('records', { key: matchKey })
      other.sendAction('records', { key: matchKey })
      await until(() => owner.records.key && other.records)
      assert.deepEqual(other.records.rows, [])
      const [own] = owner.records.rows
      assert.deepEqual(
        own.events.map((e) => e.id),
        ['7', '1'],
      )
      assert.equal(own.reason, 'resigned')
      assert.equal(own.events[1].after, undefined)
    },
  )
}
test('preview receipts survive instance loss, reject edits and bind to the original guest', async (t) => {
  const server = servers(t, 'preview', { legacy: true })
  const one = await server()
  const a = await one.open()
  a.sendAction('move', { x: 0, z: 4, yaw: 0 })
  a.sendAction('create', { game: 'crown', mode: 'practice' })
  await until(() => a.s.match)
  a.act('7')
  await until(() => a.s.match.round === 2)
  const {
    token,
    s: { receipt, match },
  } = a
  await one.crash()
  const two = await server()
  const fake = await two.open({
    token,
    receipt: (receipt.startsWith('A') ? 'B' : 'A') + receipt.slice(1),
  })
  assert.notEqual(fake.token, token)
  const wrong = await two.open({ token: fake.token, receipt })
  assert.equal(wrong.s.match, null)
  const back = await two.open({ token, receipt })
  assert.equal(back.token, token)
  assert.equal(back.s.match.key, match.key)
  assert.equal(back.s.match.round, 2)
  assert.deepEqual(back.s.match.score, match.score)
})
test('preview bot tournament recovers on the first day before a pairing exists', async (t) => {
  const server = servers(t, 'preview', { legacy: true })
  const first = await server()
  const a = await first.open()
  a.sendAction('move', { x: 0, z: 4, yaw: 0 })
  a.sendAction('create', { game: 'crown', mode: 'practice', config: { count: 4, group: true } })
  await until(() => a.s.season)
  const {
    token,
    s: { receipt, season },
  } = a
  await first.crash()
  const second = await server()
  const restored = await second.open({ token, receipt })
  assert.equal(restored.s.season.key, season.key)
  restored.sendAction('ready')
  await until(() => restored.s.match)
  assert.equal(restored.s.match.names.length, 4)
})
