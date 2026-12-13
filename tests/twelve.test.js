import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crownPlace, rankSeats, settleHeat, editions } from '../public/programme.js'
import { residents } from '../public/plan.js'
import { negotiate, witnessReport, deskView, leaveDesk, prepareTable } from '../server/accords.js'
import { studyChoice } from '../server/rivals.js'
import {
  openTwelve,
  twelveStage,
  resolveTwelve,
  twelveGame,
  twelveBook,
  twelveSheet,
} from '../server/twelve.js'

const roster = residents.map((p) => p.name)
const people = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, name: 'Guest ' + i }))
function season(edition = 2) {
  return openTwelve(people, roster, edition)
}
function advance(t, winners = [], observed) {
  const { pairs, game } = twelveStage(t)
  assert.deepEqual(twelveStage(structuredClone(t)), { pairs, game })
  const rows = pairs.map((ids, k) => {
    const winner = winners[k] ?? 0
    return {
      ids,
      winner,
      score: ids.map((_, j) => Number(j === winner)),
      record: 'r' + t.seq + '-' + k,
      observed,
    }
  })
  resolveTwelve(t, rows)
  return t.draw.rows.at(-1).row
}
const follow = (t) => t.members.filter((a) => a.alive).sort(rankSeats)
const sum = (values) => values.reduce((a, b) => a + b, 0)
const points = (t) => sum(t.members.map((m) => m.pieces))

test('all possible weak orders of the opening Crown group conserve twelve pieces', () => {
  for (let m = 0; m < 256; m++) {
    const score = [0, 2, 4, 6].map((i) => (m >> i) & 3)
    const awards = score.map((_, i) => crownPlace(score, i))
    assert.equal(sum(awards), 12)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        assert.equal(Math.sign(score[i] - score[j]), Math.sign(awards[i] - awards[j]))
  }
  assert.equal(crownPlace([7, 7, 5, 2], 0), 5)
  assert.equal(crownPlace([8, 7, 7, 7], 3), 2)
})

test('cover redistributes two earned pieces only on a win and a loss', () => {
  for (const a of [0, 1, 2])
    for (const b of [0, 3, 4]) {
      const tables = [
        { seeds: [1, 2], winner: a },
        { seeds: [3, 4], winner: b },
      ]
      const plain = settleHeat(tables)
      const covered = settleHeat(tables, [], [[1, 3]])
      assert.equal(sum(Object.values(covered)), 12)
      assert.equal(covered[2], plain[2])
      assert.equal(covered[4], plain[4])
      assert.equal(covered[1] - plain[1], a === 1 && b === 4 ? -2 : a === 2 && b === 3 ? 2 : 0)
      const team = settleHeat(tables, [
        [1, 3],
        [2, 4],
      ])
      assert.equal(team[1], team[3])
      assert.equal(team[2], team[4])
      assert.equal(sum(Object.values(team)), 12)
      assert.equal(team[1], 3 + 3 * Math.sign(plain[1] + plain[3] - 6))
    }
})

test('three complete programmes recover at every barrier with balanced sides and one champion', () => {
  for (const edition of [1, 2, 3])
    for (const allDraw of [true, false]) {
      let t = season(edition)
      let prior, series
      for (let i = 1; t.phase !== 'complete'; i++) {
        assert.ok(i <= 11)
        t = JSON.parse(JSON.stringify(t))
        const { stage } = t.draw
        const paid = points(t)
        const alive = follow(t).length
        const draw = twelveStage(t)
        assert.ok(draw.game)
        assert.equal(new Set(draw.pairs.flat()).size, draw.pairs.flat().length)
        if (stage === 'heat') {
          assert.equal(draw.game, editions[edition - 1].heats[t.day - 1])
          assert.equal(draw.pairs.flat().length, alive)
          if ([3, 5].includes(t.day)) {
            for (const [a, b] of draw.pairs) {
              assert.ok(prior.some((pair) => pair[1] === a && pair[0] !== b))
              assert.ok(prior.some((pair) => pair[0] === b && pair[1] !== a))
            }
          }
          const row = advance(
            t,
            draw.pairs.map(() => (allDraw ? -1 : 0)),
          )
          assert.equal(points(t), paid + alive * 3)
          assert.equal(row.balances.length, 12)
          prior = draw.pairs
        } else {
          if (stage === 'final') series ??= t.draw.final[0].seed
          const leader = t.draw.pairs[0][0]
          const row = advance(
            t,
            draw.pairs.map(() => (allDraw ? -1 : stage === 'final' ? (t.draw.leg - 1) % 2 : 0)),
          )
          if (stage !== 'final') assert.equal(row.advanced[0], leader)
          assert.equal(points(t), paid)
        }
      }
      assert.equal(t.draw.leg, allDraw ? 3 : 2)
      assert.equal(follow(t).length, 1)
      assert.equal(t.members[series - 1].id, t.winner)
      assert.equal(twelveGame(t), null)
      assert.equal(twelveStage(t), null)
      assert.throws(() => resolveTwelve(t, []))
      assert.equal(twelveBook(t, 'stranger'), null)
      assert.equal(twelveBook(t, t.winner).rows.at(-1).final[0].points, allDraw ? 3 : 4)
      for (const guest of t.members) {
        const book = twelveBook(t, guest.id)
        assert.equal(book.winner, series)
        for (const row of book.rows) {
          const index = row.tables.findIndex((a) => a.seeds.includes(guest.seed))
          assert.equal(row.record, index < 0 ? undefined : 'r' + row.seq + '-' + index)
        }
      }
    }
})

test('an invitation is single-use, seat-specific and cannot bind opponents or duplicate a payout', () => {
  const t = season()
  advance(t)
  const [[a, b], [c, d], [e]] = t.draw.pairs
  const propose = (from, target) => negotiate(t, from, { op: 'cover', target })
  assert.equal(typeof propose(a, b), 'string')
  assert.equal(typeof propose(a, a), 'string')
  assert.equal(typeof propose(a, 99), 'string')
  assert.deepEqual(propose(a, d), new Set([a, d]))
  assert.deepEqual(propose(e, d), new Set([e, d]))
  const offer = deskView(t, a).offers[0].id
  assert.deepEqual(deskView(t, c).offers, [])
  assert.equal(typeof negotiate(t, c, { op: 'accept', offer }), 'string')
  assert.equal(typeof negotiate(t, d, { op: 'cancel', offer }), 'string')
  const reply = { op: 'accept', offer }
  assert.deepEqual(negotiate(t, d, reply), new Set([a, d, e]))
  assert.deepEqual(deskView(t, e).offers, [])
  assert.equal(typeof negotiate(t, d, reply), 'string')
  assert.equal(typeof propose(d, e), 'string')
  // An unrelated guest cannot tell whether a target is already committed.
  assert.ok(deskView(t, b).eligible.includes(d))
  const inbox = structuredClone(deskView(t, d))
  assert.deepEqual(propose(b, d), new Set([b]))
  assert.doesNotMatch(deskView(t, b).notes.at(-1), /declined|signed|agreed/i)
  assert.deepEqual(deskView(t, d), inbox)
  const before = t.members[a - 1].pieces
  advance(t)
  assert.equal(t.members[a - 1].pieces - before, 4)
  assert.equal(typeof negotiate(t, d, reply), 'string')
  assert.equal(twelveBook(t, t.members[c - 1].id).rows[1].desk.signed, null)
  assert.equal(twelveBook(t, t.members[a - 1].id).rows[1].desk.signed, d)
})

test('swapping reports discloses only witnessed reveals and remains separate from cover', () => {
  const t = season()
  advance(t)
  const seen = [
    [0, 8, 8, true],
    [1, 6, 2, false],
  ]
  advance(t, [], seen)
  const [[a, b], [c, d]] = t.draw.pairs
  const peer = deskView(t, a).peer
  assert.ok([c, d].includes(peer))
  assert.equal(deskView(t, peer).peer, a)
  const mine = t.members[a - 1].id
  assert.equal(deskView(t, a).report, null)
  const view = twelveSheet(t, mine)
  assert.ok(!JSON.stringify(view).includes('revealed'))
  negotiate(t, a, { op: 'swap', target: peer })
  negotiate(t, a, { op: 'cover', target: peer })
  const pending = deskView(t, a).offers
  assert.equal(pending.length, 2)
  for (const { id } of pending) negotiate(t, peer, { op: 'accept', offer: id })
  assert.equal(deskView(t, a).signed, peer)
  const result = deskView(t, a).report
  assert.equal(result.subject, b)
  assert.equal(result.source, peer)
  assert.equal(result.lines.length, 1)
  assert.equal(result.facts, undefined)
  assert.equal(deskView(t, b).report, null)
  assert.deepEqual(
    witnessReport('claim', [a, b], 1, seen),
    witnessReport('claim', [a, b], 1, [[0, 8, 8, false]]),
  )
  assert.equal(witnessReport('river', [a, b], 1, seen), null)
  const m = { ids: [mine, t.members[b - 1].id], s: { id: 'claim' } }
  prepareTable(t, m)
  assert.equal(m.s.prepared, undefined)
  t.members[a - 1].resident = true
  prepareTable(t, m)
  assert.deepEqual(m.s.prepared[0].facts, t.draw.samples[peer].facts)
  assert.equal(m.s.prepared[1], null)
})

test('signed partners work together, then meet across the table', () => {
  const t = season()
  for (let n = 0; n < 4; n++) advance(t)
  assert.equal(t.day, 4)
  const [a, b, c] = follow(t).map((p) => p.seed)
  negotiate(t, a, { op: 'partner', target: b })
  const offer = deskView(t, a).offers[0].id
  leaveDesk(t, b)
  assert.equal(deskView(t, a).offers.length, 0)
  assert.equal(typeof negotiate(t, b, { op: 'accept', offer }), 'string')
  negotiate(t, a, { op: 'partner', target: c })
  negotiate(t, c, { op: 'accept', offer: deskView(t, a).offers[0].id })
  twelveStage(t)
  assert.ok(!t.draw.pairs.some((p) => p.includes(a) && p.includes(c)))
  const row = advance(t)
  assert.ok(row.teams.some((team) => team.includes(a) && team.includes(c)))
  assert.ok(t.draw.pairs.some((p) => p.includes(a) && p.includes(c)))
  assert.equal(twelveBook(t, t.members[a - 1].id).rows.at(-1).desk.signed, c)
})

test('a malformed result cannot change an earlier table or issue a second award', () => {
  const t = season()
  const { pairs } = twelveStage(t)
  const before = JSON.stringify(t)
  const results = pairs.map((ids) => ({ ids, winner: 0, score: [5, 2, 1, 0] }))
  results[2].score[0] = NaN
  assert.throws(() => resolveTwelve(t, results))
  assert.equal(JSON.stringify(t), before)
  assert.throws(() => resolveTwelve(t, results.slice(0, 2)))
  assert.equal(JSON.stringify(t), before)
})

test('a stale exchanged report cannot override a new game or give an illegal rank', (t) => {
  t.mock.method(Math, 'random', () => 0.04)
  const actions = Array.from({ length: 8 }, (_, i) => ({ id: String(i + 1) }))
  const v = { id: 'stairs', names: ['A', 'B'], seat: 0, round: 1, actions }
  const plan = { name: 'Juno', game: 'stairs', facts: [4, 3, 2, 1] }
  assert.equal(studyChoice(v, [], plan), '3')
  assert.equal(studyChoice(v, [], { ...plan, game: 'small' }), undefined)
  assert.equal(studyChoice(v, [], { ...plan, facts: [9] }), undefined)
  assert.equal(studyChoice({ ...v, actions: [actions[0], actions[2]] }, [], plan), undefined)
  assert.equal(studyChoice(v, [[1, 4]], plan), undefined)
})

test('A final ends exactly when no possible remaining result can change its winner', () => {
  const root = season()
  while (root.phase !== 'final') advance(root)
  const [high, low] = root.draw.final.map(({ seed }) => root.members[seed - 1].id)
  // Enumerate all completions, including ties. A third dead rubber is
  // undesirable even if the trailing seat could still tie on points.
  const complete = (prefix) =>
    prefix.length === 3
      ? [prefix.reduce((sum, n) => sum + n, 0) >= 0 ? high : low]
      : [-1, 0, 1].flatMap((n) => complete([...prefix, n]))
  function play(t, line = []) {
    const possible = new Set(complete(line))
    if (possible.size === 1) {
      assert.equal(t.phase, 'complete', line.join(','))
      assert.equal(t.winner, [...possible][0])
      return
    }
    assert.equal(t.phase, 'final')
    for (const point of [-1, 0, 1]) {
      const next = structuredClone(t)
      const ids = twelveStage(next).pairs[0]
      advance(next, [point === 0 ? -1 : ids.indexOf(point === 1 ? high : low)])
      play(next, [...line, point])
    }
  }
  play(root)
})
