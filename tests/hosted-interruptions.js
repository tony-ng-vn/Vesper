// Six synthetic guests, two concurrent private games and real 90 s deadlines.
// Pause inbound reads on the test clients only. Servers keep their real clock.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { seatRecovery } from '../public/renewal.js'
import { tableArrival } from '../public/plan.js'
import { placeById } from '../public/life.js'

const rank = (client, id) => {
  const { key, rev, seat } = client.s.match
  return { id, key, rev, seat }
}
const finishAt = (time) => sleep(Math.max(0, time - Date.now()))
const peer = (watcher, target) => watcher.people?.find((p) => p.id === target.s.me.id)

export async function interruptions({ clients, open, pg, until }) {
  const result = {}
  let [a, b, d, e, observer, stall] = clients
  const wait = (c, condition, label) => until(() => c.s && condition(c.s), label)
  const renew = async (c) => {
    open(c.i, c)
    const back = clients[c.i]
    await wait(back, () => true, 'renewal')
    assert.ok(c.s.me.id === back.s.me.id)
    return back
  }
  const retire = (c) => {
    c.retired = true
    c.close()
    c.tcp.destroy()
  }

  const spot = tableArrival('crown')
  for (const c of clients) c.sendCommand('move', spot)
  await until(() => observer.people.every((p) => p.x === spot.x && p.z === spot.z), 'approach')
  for (const host of [a, d]) host.sendCommand('create', { game: 'crown', mode: 'private' })
  await until(() => a.s.lobby && d.s.lobby, 'opening')
  for (const [host, visitor] of [
    [a, b],
    [d, e],
  ])
    visitor.sendCommand('join', { code: host.s.lobby.key })
  await until(() => [a, b, d, e].every((c) => c.s.match?.play), 'pairing')
  const deadline = a.s.match.deadline
  assert.ok(deadline > Date.now() + 80000)
  assert.ok(Math.abs(d.s.match.deadline - deadline) < 2000)
  a.sendCommand('sit', { id: 'crown-1' })
  stall.sendCommand('sit', { id: 'crown-6' })
  await until(() => a.s.me.rest === 'crown-1' && stall.s.me.rest === 'crown-6', 'chairs')
  const beforeStall = Date.now()
  stall.retired = true
  stall.tcp.pause()
  const heartbeat = once(stall, 'disconnect', { signal: AbortSignal.timeout(64000) }).then(
    ([reason]) => {
      result.stallDisconnect = reason
      result.stallMs = Date.now() - beforeStall
    },
  )

  // Withhold A's acknowledgment. A wave and B's updated view serve as a
  // commit barrier even though B may not know which rank was sealed.
  const accepted = rank(a, '7')
  const late = rank(b, '6')
  const before = a.s
  a.tcp.pause()
  a.sendCommand('act', accepted)
  a.sendCommand('gesture', { id: 'wave' })
  await until(() => peer(observer, a)?.motion?.id === 'wave', 'commit barrier')
  assert.equal(a.s.match.sealed, null)
  assert.equal(b.s.match.sealed, null)
  retire(a)
  await until(() => !peer(observer, a), 'first seat released')
  observer.sendCommand('sit', { id: 'crown-1' })
  await wait(observer, (s) => s.me.rest === 'crown-1', 'new occupant')
  a = await renew(a)
  assert.equal(a.s.match.sealed, '7')
  assert.equal(a.s.match.deadline, deadline)
  a.sendCommand('act', accepted)
  a.sendCommand('act', { ...accepted, id: '5' })
  const seat = seatRecovery()
  const request = seat.request(before, a.s, true)
  assert.equal(request?.id, 'crown-1')
  a.sendCommand('sit', request)
  await wait(a, (s) => s.me.rest, 'alternative chair')
  assert.equal(observer.s.me.rest, 'crown-1')
  assert.notEqual(a.s.me.rest, 'crown-1')
  assert.equal(placeById(a.s.me.rest).table, 'crown')
  assert.equal(a.s.match.sealed, '7')
  result.alternateChair = true
  await until(() => peer(observer, a)?.rest === a.s.me.rest, 'alternative chair visible')

  const seated = a.s
  seat.note('rise')
  a.tcp.pause()
  a.sendCommand('rise')
  await until(() => peer(observer, a)?.rest === null, 'stand committed')
  assert.ok(a.s.me.rest)
  retire(a)
  await until(() => !peer(observer, a), 'standing disconnect')
  a = await renew(a)
  assert.equal(seat.request(seated, a.s, true), null)
  assert.equal(a.s.me.rest, null)
  result.stood = true

  d.sendCommand('act', rank(d, '7'))
  await wait(d, (s) => s.match.sealed === '7', 'second table sealed')
  assert.equal(e.s.match.sealed, null)
  console.error('Awaiting missed heartbeat')
  await heartbeat
  await until(() => !peer(observer, stall), 'stalled guest released')
  retire(stall)
  stall = await renew(stall)
  assert.equal(stall.s.me.rest, null)
  assert.equal(stall.s.match, null)
  assert.equal(b.s.match.sealed, null)
  console.error('Heartbeat recovered, awaiting the original cutoff')

  // Before the first deadline, open a replacement connection for B but
  // withhold the entire welcome and first state until after the deadline.
  await finishAt(deadline - 7600)
  retire(b)
  await until(() => !peer(observer, b), 'late departure')
  const prior = b
  open(b.i, b, false, true)
  b = clients[b.i]
  await until(() => peer(observer, prior), 'renewal presence')
  assert.equal(b.s, undefined)
  b.onState = (s) => {
    b.onState = undefined
    assert.equal(s.me.id, prior.s.me.id)
    assert.equal(s.match.deadline, deadline)
    assert.ok(s.match.play && s.now < deadline)
    result.delayedSnapshotAgeMs = Date.now() - s.now
    result.submissionAfterDeadlineMs = Date.now() - deadline
    assert.ok(result.submissionAfterDeadlineMs > 0)
    b.sendCommand('act', late)
    b.sendCommand('act', late)
    b.sendCommand('resign', { key: late.key })
  }

  // E's submission commits in time, while its acknowledgment arrives after
  // the old cutoff. Its duplicate must not play a card in the next round.
  await finishAt(deadline - 4000)
  const valid = rank(e, '6')
  e.tcp.pause()
  e.sendCommand('act', valid)
  await wait(d, (s) => s.match.rev === 1, 'second table scored')
  assert.equal(e.s.match.rev, 0)
  const advanced = d.s.match.deadline
  assert.ok(advanced > deadline + 70000)

  await finishAt(deadline + 490)
  b.tcp.resume()
  e.tcp.resume()
  await until(() => a.s.match.over && b.s?.match?.over && e.s.match.rev === 1, 'late states')
  assert.equal(a.s.match.winner, 0)
  assert.equal(b.s.match.winner, 0)
  assert.equal(b.s.match.reveal, undefined)
  e.sendCommand('act', valid)
  e.sendCommand('act', { ...valid, id: '5' })
  e.sendCommand('gesture', { id: 'wave' })
  await wait(e, (s) => s.me.motion?.id === 'wave', 'second commit barrier')
  assert.equal(e.s.match.sealed, null)
  assert.equal(e.s.match.deadline, advanced)
  assert.equal(e.s.match.rev, 1)
  assert.equal(e.s.match.over, false)
  result.nextRoundIntact = true
  e.sendCommand('resign', { key: valid.key })
  await until(() => d.s.match.over && e.s.match.over, 'second result')

  async function review(c) {
    if (!pg) {
      await until(() => c.saved?.review?.id === c.s.match.key, 'preview review')
      assert.ok(c.saved.owner === c.s.me.id)
      return c.saved.review
    }
    const ready = once(c, 'records', { signal: AbortSignal.timeout(15000) })
    c.sendCommand('records', { key: c.s.match.key })
    const [page] = await ready
    assert.equal(page.rows.length, 1)
    return page.rows[0]
  }
  const records = await Promise.all([a, b, d, e].map(review))
  assert.ok(records[0].reason === 'timeout' && records[1].reason === 'timeout')
  assert.deepEqual(
    records[0].events.map((event) => event.id),
    ['7'],
  )
  assert.equal(records[0].events[0].after, undefined)
  assert.deepEqual(
    records[1].events.map((event) => event.type),
    ['timeout'],
  )
  assert.equal(a.s.me.ledger.crown.wins, 1)
  assert.equal(b.s.me.ledger.crown.losses, 1)
  assert.deepEqual(
    records[2].events.map((event) => event.id),
    ['7'],
  )
  assert.deepEqual(
    records[3].events.map((event) => event.type),
    ['move', 'resign'],
  )
  assert.equal(records[3].events[0].id, '6')
  assert.equal(d.s.me.ledger.crown.wins, 1)
  assert.equal(e.s.me.ledger.crown.losses, 1)
  if (pg) {
    const ready = once(observer, 'records', { signal: AbortSignal.timeout(15000) })
    observer.sendCommand('records', { key: late.key })
    const [page] = await ready
    assert.equal(page.rows.length, 0)
  } else assert.equal(observer.saved, undefined)
  result.ownerMoveCounts = records.map(
    (record) => record.events.filter((e) => e.type === 'move').length,
  )
  result.foreignReviewAbsent = true
  return result
}
