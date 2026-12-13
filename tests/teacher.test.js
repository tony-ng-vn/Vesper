// Tests use the real view and move validators. No hidden answers or shuffle
// contents cross into the teaching functions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classicStars, seeded } from './fixtures.js'
import { start, games, view, play } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { exchanges, swing, unspent } from '../public/counterplay.js'
import { formulaPlan, lightPlan, pathPairing } from '../public/deduction.js'
import { coach } from '../public/coach.js'

const users = { left: {}, right: {} }
function sample(game, ids, setup = () => {}) {
  return seeded(76354, () => {
    const m = { s: start(game), ids: Object.keys(users) }
    setup(m.s)
    m.record = beginRecord(m, users)
    for (const [j, id] of ids.entries())
      assert(recordMove(m, m.s.turn < 0 ? j % 2 : m.s.turn, String(id), 'human'))
    return playerRecord(completeRecord('example', m, users), 'left')
  })
}
const note = (r) => coach(r, r.events.at(-1))

test('Every circuit mask has one shortest legal solution, shared by two-seat and solo reviews', () => {
  const distinct = new Set()
  for (let mask = 0; mask < 512; mask++) {
    const s = { b: Array(9).fill(0) }
    for (let j = 0; j < 9; j++) if (mask & (1 << j)) games.relay.toggle(s, j)
    distinct.add(s.b.join(''))
    const plan = lightPlan(s.b.map((n) => (n ? '☀' : '·')))
    assert(Object.isFrozen(plan))
    assert.equal(
      plan.reduce((m, j) => m | (1 << j), 0),
      mask,
    )
    for (const j of plan) games.eclipse.toggle(s, j)
    assert(!s.b.some(Boolean))
  }
  assert.equal(distinct.size, 512)
})

test('Thread pairings prove wins against exhaustive play on every open 3×3 sub-board', () => {
  const cells = [6, 7, 8, 11, 12, 13, 16, 17, 18]
  const legal = (k, mask) => cells.filter((j, i) => mask & (1 << i) && [1, 5].includes(Math.abs(j - k)))
  const remove = (k, mask) => mask ^ (1 << cells.indexOf(k))
  const wins = (k, mask) => legal(k, mask).some((j) => !wins(j, remove(j, mask)))
  for (let mask = 1; mask < 512; mask++) {
    const open = Array(25).fill(false)
    cells.forEach((k, i) => (open[k] = !!(mask & (1 << i))))
    const candidate = pathPairing(open)
    for (const k of cells.filter((j) => open[j])) {
      const { winning, exits, partner } = candidate(k)
      const rest = remove(k, mask)
      assert.equal(winning, !wins(k, rest))
      if (winning)
        for (const j of exits) {
          const t = partner[j]
          assert(legal(j, remove(j, rest)).includes(t))
          assert.equal(partner[t], j)
          assert(!wins(t, remove(t, remove(j, rest))))
        }
    }
  }
})

test('Golden Mean uses each position once and respects a committed operation and the bank threshold', () => {
  const s = start('formula')
  assert(play(s, 0, 'pair' + s.offers[0]))
  assert(play(s, 1, 'pair' + s.offers[1]))
  s.h[0] = [9, 9, 9, 9, 9]
  s.target = 26
  let count = 0
  while (s.turn === 0) {
    const { hint, strip } = view(s, 0),
      proof = {}
    const action = formulaPlan(
      hint,
      strip.map((c) => +c.text),
      true,
      proof,
    )
    assert.equal(proof.value, 27)
    assert(play(s, 0, String(action)))
    assert(++count < 11)
  }
  assert.equal(s.val[0], 27)
  assert.equal(formulaPlan('Target 24  ·  Total 24 ', [1, 2]), 'bank')
  const proof = {}
  assert.equal(formulaPlan('Target 24  ·  Total 11 −', [7, 1], true, proof), 1)
  assert.equal(proof.line, '11 − 1 + 7')
  assert.equal(formulaPlan('Target 24  ·  Total — ', [1]), undefined)
})

test('Immediate score margins are the authoritative results for all rank and load combinations', () => {
  seeded(5371, () => {
    for (const game of ['stairs', 'weights']) {
      const n = game === 'stairs' ? 8 : 7
      for (let limit = 6; limit <= (game === 'stairs' ? 6 : 11); limit++)
        for (let i = 1; i <= n; i++)
          for (let j = 1; j <= n; j++) {
            const s = start(game)
            s.limit = limit
            assert(play(s, 0, String(i)))
            assert(play(s, 1, String(j)))
            assert.equal(swing(game, i, j, limit), s.score[0] - s.score[1])
          }
    }
  })
})

test('Spent ranks require complete earlier public notices, never a future card or another seat’s move', () => {
  for (const game of ['stairs', 'weights', 'small']) {
    const r = sample(game, [3, 2, 4, 5])
    const [first, e] = r.events
    const available = (prior) => unspent(game, e.before, r.seat, prior)
    assert(!available([first]).includes(game === 'small' ? 1 : 2))
    assert.equal(available([]), undefined)
    assert.equal(available([{ ...first, seat: 1 }]), undefined)
    assert.equal(available([{ ...first, after: { note: 'not a reveal' } }]), undefined)
    assert.equal(available([e]), undefined)
    const damaged = structuredClone(first)
    damaged.after.note = 'RSeat 1  ·  Seat 1 3  ·  Seat 2 4'
    assert.deepEqual(available([damaged]), available([first]))
    damaged.after.ruling.round++
    assert.equal(available([damaged]), undefined)
    delete damaged.after.ruling
    assert.equal(available([damaged]), undefined)
    damaged.after.note = first.after.note
    assert.deepEqual(available([damaged]), available([first]))
    const tip = note(r)
    assert.equal(tip, coach(r, { ...e, after: { score: [222, 111] } }))
    assert.equal('', coach(r, { ...e, after: undefined }))
  }
})

test('The Procession explains both final pairings before the opposing reveal', () => {
  const past = [1, 1, 2, 2, 3, 3, 4, 5, 5, 7, 6, 8]
  const tip = (r) => coach(r, r.events[6])
  const a = sample('stairs', [...past, 7, 4, 8, 6])
  const b = sample('stairs', [...past, 7, 6, 8, 4])
  assert.equal(a.score[0] - a.score[1], 3)
  assert.equal(b.score[0] - b.score[1], -2)
  assert.equal(tip(a), tip(b))
  assert.match(tip(a), /win by 3 against 4 then 6.*lose by 2 against 6 then 4/)
  const ahead = sample('stairs', [1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7, 5, 8, 8])
  assert.match(tip(ahead), /win by 8.*win by 11.*Only the margin/)
  const tied = sample('stairs', [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 8, 8, 7])
  assert.match(tip(tied), /either order.*draw/)
  tied.partial = true
  assert.doesNotMatch(tip(tied), /either order/)
})

test('Each two-turn exchange matches the engine’s legal highest reply, including blocked tiles and emptied pits', () => {
  seeded(635, () => {
    for (const game of ['garden', 'sow', 'walls']) {
      const s = start(game)
      for (let n = 0; n < 5; n++) assert(play(s, s.turn, view(s, s.turn).actions[0].id))
      const seat = s.turn
      const { cells, actions } = view(s, seat)
      const offers = exchanges(
        game,
        {
          round: s.round,
          harvestPick: s.harvestPick,
          score: s.score,
          cells: cells.map((c) => c.text),
          legal: actions.map((a) => a.id),
        },
        seat,
      )
      for (const { pick, reply, cost, gain, net } of offers) {
        const after = structuredClone(s)
        assert(play(after, seat, String(pick)))
        assert.equal(after.score[seat] - s.score[seat], gain)
        const response = new Map()
        const actor = after.turn
        for (const action of view(after, actor).actions) {
          const end = structuredClone(after)
          assert(play(end, actor, action.id))
          response.set(+action.id, end.score[actor] - after.score[actor])
        }
        assert.equal(cost, Math.max(0, ...response.values()))
        assert.equal(net, gain + (actor === seat ? cost : -cost))
        if (cost) assert.equal(response.get(reply), cost)
      }
    }
  })
})

test('A low stack cannot simply plug a winning line. Sealed and malformed positions give no advice', () => {
  const r = sample('stack', [1, 0, 7, 1, 8, 2, 3])
  assert.match(note(r), /covering D1.*stopped every/)
  const e = r.events.at(-1)
  assert.equal(coach(r, { ...e, before: { ...e.before, cells: [] } }), '')
  assert.equal(note(sample('gems', [1])), '')
})

test('Bluff lessons distinguish base rates from private knowledge and price a challenge in margin', () => {
  const dice = (shown) => sample('doubt', [8, 'check'], (s) => (s.h = [[1, 1, 1], shown]))
  assert.equal(note(dice([2, 2, 2])), note(dice([1, 1, 1])))
  assert.match(note(dice([2, 2, 2])), /Ignoring the bids, 16 of 216/)
  const claim = sample('claim', [4, 'check'], (s) => {
    s.turn = 1
    s.round = 2
    s.h = [[2], [4]]
  })
  assert.match(note(claim), /more than 4 in 14/)
})

test('The Oracle only names surviving candidates after that seat’s private answer', () => {
  const setup = (s) => {
    s.secret = [24, 4]
    s.possible[0] = [1, 4, 6, 11, 17]
  }
  const r = sample('oracle', ['q1'], setup)
  assert.match(note(r), /only 4 and 6/)
  r.events[0].after.note = undefined
  assert.doesNotMatch(note(r), /only 4 and 6|24/)
})

test('A banked point, an expiring bid and a repeated draw are different costs', () => {
  const draw = sample('draw', ['roll', 'roll', 'bank'], (s) => {
    s.deck = [0, 0, 0, 2, 3, 4, 5, 6, 7, 8, 1]
  })
  assert.match(note(draw), /3 in 9.*same as banking now/)
  const race = sample('race', ['bank'], (s) => {
    s.score[0] = 27
    s.pot = 3
    s.rolls = [3]
  })
  assert.match(note(race), /finish at 30/)
  const bells = sample('bells', [1, 2], (s) => {
    s.round = 7
    s.money = [4, 2]
  })
  assert.match(note(bells), /3 seconds.*last bell/)
  const marked = sample('bingo', [2, 3], (s) => {
    s.lots = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    s.round = 3
    s.b[0] = s.b[1] = 1
  })
  assert.match(note(marked), /1 point to you and 5 to your rival/)
})

test('Interference lessons cover a partner’s route, a public distance, a constrained set and a rival jewel', () => {
  const stars = sample('constellation', [1, 6, 11, 10], classicStars)
  assert.match(note(stars), /A3 cut the last route between the moons/)
  const hunt = sample('hunt', [0, 2], (s) => {
    s.turn = 1
    s.target = 7
  })
  assert.match(note(hunt), /At B2 every miss/)
  const bound = sample('bound', [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0], (s) => {
    delete s.splitLots // A pre-split review.
    s.lots = [
      [0, 5],
      [1, 6],
      [2, 9],
      [0, 6],
      [1, 8],
      [2, 9],
    ]
  })
  assert.match(note(bound), /set bonus above 10/)
  const gems = sample('gems', [0, 1, 0, 1], (s) => (s.lots = [1, 1, 2, 2, 0, 0, 0, 1]))
  assert.match(note(gems), /rival had 1 matching.*3-point gain/)
  assert.match(note(sample('pact', [1, 0, 1, 0, 0, 0, 0, 0, 0, 1])), /could only draw/)
})

test('The higher kicker, same-category dice ties and opponent budgets remain readable', () => {
  const hand = sample('river', [0, 0], (s) => (s.deck = [0, 13, 11, 12, 10, 1, 16, 18, 24]))
  assert.match(note(hand), /Discarding 2♠.*K over Q/)
  const dice = sample('dice', [3, 0], (s) => (s.d[0] = [3, 3, 4, 6]))
  assert.match(note(dice), /Discarding 4.*beats your total of 10/)
  const bid = sample('bid', [3, 1, 1, 6, 3, 1], (s) => (s.lots = [1, 3, 2, 6, 4, 5]))
  assert.match(note(bid), /next lot was worth 6/)
})

test('Historical Star Chart advice follows the trace budget even after an older Undo', () => {
  const r = sample('route', [1, 0, 1, 'undo', 1], (s) => s.b.fill(1))
  const e = r.events.at(-1)
  e.before.score[0] = 3
  assert.match(e.before.hint, /10 steps left/)
  assert.match(note(r), /shortest route.*9 more steps/)
  const late = sample('route', [1, 0, 1, 0, 1], (s) => s.b.fill(1))
  assert.match(note(late), /7 steps.*needing 9.*Undo/)
  const maze = sample('maze', [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], (s) => s.b.fill(0))
  assert.match(note(maze), /5 steps.*needing 7/)
})
