import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crownPlace, rankSeats, settleHeat } from '../public/programme.js'
import { crownPair } from '../public/crown-pair.js'
import { start, view, play, bot } from '../server/games.js'
import { prospects } from '../server/prospects.js'
import { appetite } from '../server/rivals.js'
import { dealFor, negotiate, prepareTable } from '../server/accords.js'
import { atRoll } from './fixtures.js'

const standings = [18, 15, 14, 13, 12, 10, 8, 7].map((pieces, i) => ({
  seed: i + 1,
  pieces,
  wins: Math.floor(pieces / 6),
}))
const pairs = [
  [2, 6],
  [1, 4],
  [5, 7],
  [8, 3],
]
const decide = (day) => {
  const field = day === 4 ? [] : pairs
  const forecast = prospects(standings, day, field, 'bingo')
  return (name, n, b, op, history = [], asking = false) =>
    appetite(name, n, b, op, standings, history, day, field, forecast, asking)
}

// Independently settle every combination of the four last heat tables.
// Everyone is still alive when the board decides the final cut.
test('Final cover can protect two qualifiers while another signature has only downside', () => {
  const forecast = prospects(standings, 5, pairs, 'bingo')
  const rating = decide(5)
  assert(Number.isFinite(appetite('Mara', 1, 5, 'cover', standings, [], 5, pairs)))
  const value = [1.1, 1, 0.62, 0.62, 0.38, 0.38, 0, 0]
  const form = standings.map((p) => 0.095 * Math.tanh((p.wins + p.pieces / 6 - 4) * 0.58))
  function check(me, partner) {
    let gain = 0,
      cost = 0
    for (let code = 0; code < 81; code++) {
      let chance = 1
      const games = pairs.map(([a, b], i) => {
        const w = Math.floor(code / 3 ** i) % 3
        const f = 0.5 + form[a - 1] - form[b - 1]
        chance *= w === 0 ? 0.18 : 0.82 * (w === 1 ? f : 1 - f)
        return { seeds: [a, b], winner: [0, a, b][w] }
      })
      function score(terms) {
        const award = settleHeat(games, [], terms)
        const rank = standings
          .map(({ seed, pieces, wins }) => ({
            seed,
            pieces: pieces + award[seed],
            wins: wins + Number(games.some((t) => t.winner === seed)),
          }))
          .sort(rankSeats)
        return value[rank.findIndex((p) => p.seed === me)]
      }
      const delta = score([[me, partner]]) - score([])
      gain += chance * Math.max(0, delta)
      cost -= chance * Math.min(0, delta)
    }
    const f = forecast(me, partner, 'cover')
    assert(Math.abs(gain - f.gain) < 1e-10 && Math.abs(cost - f.cost) < 1e-10)
    return { gain, cost }
  }
  const bad = check(6, 5),
    good = check(1, 5),
    other = check(5, 1)
  assert(bad.gain === 0 && bad.cost > 0)
  assert(good.gain > 0 && good.cost === 0 && other.gain > other.cost)
  for (const name of ['Edda', 'Sable', 'Mara']) {
    assert(rating(name, 6, 5, 'cover') < 0)
    assert(rating(name, 1, 5, 'cover') > 0)
    assert(rating(name, 5, 1, 'cover') > 0)
  }
})
test('My past signing can tip a close private offer. Another guest’s notebook cannot', () => {
  const rate = decide(4)
  assert(rate('Juno', 2, 4, 'partner') < 0)
  assert(rate('Juno', 2, 4, 'partner', [4]) > 0)
  // The same current teammate will be the next opponent.
  assert(rate('Mara', 7, 1, 'partner', [], true) < 0)
  assert(rate('Mara', 7, 8, 'partner', [], true) > 0)
  assert(rate('Mara', 8, 7, 'partner') > 0)
  const run = (mine, other) => {
    const t = {
      config: { edition: 3 },
      day: 4,
      seq: 5,
      ready: [],
      members: standings.map((p) => ({
        ...p,
        alive: true,
        id: 'id' + p.seed,
        resident: p.seed === 2,
        name: p.seed === 2 ? 'Juno' : 'G' + p.seed,
      })),
      draw: {
        pairs: [],
        rows: [
          { accounts: { 2: { signed: mine }, 4: { signed: other, report: { lines: ['private'] } } } },
        ],
        desk: { kind: 'partner', signed: [], swaps: [], used: [], offers: [], notes: {} },
      },
    }
    assert(negotiate(t, 4, { op: 'partner', target: 2 }) instanceof Set)
    return dealFor(t, 2)
  }
  assert.equal(run(null, null).signed, null)
  assert.equal(run(4, null).signed, 4)
  for (const own of [null, 4]) assert.deepEqual(run(own, null), run(own, 7))
  const report = decide(5)
  assert(report('Sable', 6, 8, 'swap') < 0)
  assert(report('Juno', 6, 8, 'swap') > 0)
})
function table(id, names) {
  const members = names.map((name, i) => ({ name, id: 's' + i, seed: i + 1, resident: true }))
  const s = start(id, names)
  prepareTable({ members, draw: {} }, { s, ids: members.map((p) => p.id) })
  return s
}
test('A seventh rank protects a place even though the lead and last place are both out of reach', () => {
  const s = table('crown', ['Juno', 'Mercer', 'Mara', 'Silas'])
  s.pots = [3, -2, -4, 5, 1, 4, 2]
  for (const cards of [
    [2, 3, 5, 4],
    [3, 6, 7, 1],
    [1, 7, 1, 2],
    [6, 4, 4, 7],
    [5, 2, 3, 3],
  ])
    cards.forEach((rank, i) => assert(play(s, i, String(rank))))
  const v = view(s, 0)
  assert.deepEqual(s.score, [1, 0, 3, 7])
  assert.deepEqual(v.hand, ['4', '7'])
  assert.equal(crownPair(v.score, 0, v.hand, v.strip, s.recalled).preferred, -1)
  assert.equal(v.prepared, undefined)
  assert.equal(v.recalled, undefined)
  let better = 0
  for (let m = 0; m < 8; m++) {
    const hidden = structuredClone(s)
    for (let i = 1; i < 4; i++) assert(play(hidden, i, String(s.hands[i][(m >> (i - 1)) & 1])))
    assert.deepEqual(view(hidden, 0), v)
    const awards = v.hand.map((rank) => {
      const end = structuredClone(hidden)
      assert(play(end, 0, rank))
      for (let j = 0; j < 4; j++) assert(play(end, j, view(end, j).hand[0]))
      return crownPlace(end.score, 0)
    })
    assert(awards[1] >= awards[0])
    if (awards[1] > awards[0]) better++
    for (const roll of [0, 0.5, 0.999999])
      assert.equal(
        atRoll(roll, () => bot(hidden, 0)),
        '7',
      )
  }
  assert.equal(better, 6)
})
test('A blocked guess discloses nothing. An earned pair of points changes the next evasion', () => {
  function prior(first, next) {
    const s = table('small', ['Mara', 'Iris'])
    s.dealer = 2
    assert(play(s, 0, '4') && play(s, 1, String(4 + first)))
    s.dealer = 2
    assert(play(s, 0, '0') && play(s, 1, String(20 + next)))
    s.dealer = 2
    return s
  }
  const a = prior(0, 0),
    b = prior(1, 0),
    c = prior(1, 1)
  assert.deepEqual(a.recalled, c.recalled)
  assert.deepEqual(view(a, 0), view(b, 0))
  assert.deepEqual(a.score, [1, 3])
  assert.deepEqual(c.score, [1, 1])
  const seal = (s) => atRoll(0.45, () => bot(s, 0))
  assert.equal(seal(a), seal(b))
  assert.equal(+seal(a) >> 1, 10)
  assert(+seal(c) >> 1 < 2)
  for (const choice of view(a, 1).actions) {
    const sealed = structuredClone(a)
    assert(play(sealed, 1, choice.id))
    assert.deepEqual(view(sealed, 0), view(a, 0))
    assert.equal(seal(sealed), seal(a))
  }
})

test('A repeated report can guide a resident, while a stale or inaccessible report cannot', () => {
  const s = table('small', ['Noor', 'Mara'])
  s.dealer = 5
  assert(play(s, 0, '10') && play(s, 1, '0'))
  s.dealer = 6
  assert(play(s, 0, '12') && play(s, 1, '2'))
  s.dealer = 7
  const seal = (facts, name = 'Noor') => {
    s.prepared[0] = { name, game: 'small', facts }
    return atRoll(0.7, () => bot(s, 0))
  }
  assert.equal(seal([]), '14')
  s.prepared[1].facts = [0, 1, 10]
  assert.equal(seal([]), '14')
  assert.equal(seal([0, 1, 10]), '15')
  assert.equal(seal([0, 1, 10], 'Iris'), '14')
  assert.equal(seal([0, 2, 10]), '14')
  assert.equal(seal([0, 1, 0]), '14')
})
