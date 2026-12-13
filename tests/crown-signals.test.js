import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crownPlace } from '../public/programme.js'
import { crownWinner } from '../public/scoring.js'
import { start, view, play } from '../server/games.js'
import { base, offer, keep, join, signal } from '../scripts/crown-signals.js'

const prizes = [-4, -2, 1, 2, 3, 4, 5]
const plans = []
function generate(prefix = '') {
  if (prefix.length === 7) plans.push(prefix)
  else for (const card of '1234567') if (!prefix.includes(card)) generate(prefix + card)
}
generate()
assert.equal(plans.length, 5040)

function direct(mode, seat, alternative) {
  const table = base.slice()
  if (mode & 1) table[0] = offer
  if (seat !== undefined) table[seat] = alternative
  if (mode & 2 && seat !== 1) table[1] = table[0][4] === '4' ? join : keep
  const score = [0, 0, 0, 0]
  for (const [slot, value] of prizes.entries()) {
    const who = crownWinner(
      table.map((p) => p[slot]),
      value < 0,
    )
    if (who !== -1) score[who] += Math.abs(value)
  }
  return { score, pieces: score.map((_, i) => crownPlace(score, i)) }
}
test('Opening pieces admit a four-player equilibrium and a profitable two-player departure', () => {
  const earned = [
    [1, 4, 6, 1],
    [1, 4, 1, 6],
    [1, 4, 6, 1],
    [4, 6, 1, 1],
  ]
  const best = [
    [1, 4, 6, 1],
    [1, 6, 1, 6],
    [4, 4, 6, 3],
    [4, 6, 4, 4],
  ]
  for (let mode = 0; mode < 4; mode++) {
    assert.deepEqual(direct(mode).pieces, earned[mode])
    // The other three policies are deterministic. Any unilateral
    // adaptive departure realizes one of these 5,040 schedules.
    for (let seat = 0; seat < 4; seat++) {
      const values = plans.map((p) => direct(mode, seat, p).pieces[seat])
      assert.equal(Math.max(...values), best[mode][seat])
      if (!mode)
        assert.equal(values.filter((v) => v === earned[mode][seat]).length, [960, 984, 240, 360][seat])
    }
  }
})

test('The opening signal lets B retain four alone and give A four together', () => {
  const possible = [0, 0, 0, 0, 0, 0, 0]
  let safe = 0
  for (const fixed of plans) {
    const alone = direct(0, 1, fixed).pieces
    const together = direct(1, 1, fixed).pieces
    if (together[0] === 4 && together[1] === 6) possible[alone[1]]++
    if (alone[1] === 4 && together[1] === 6) {
      assert.equal(together[0], 2)
      safe++
    }
  }
  assert.deepEqual(possible, [0, 18, 24, 0, 0, 0, 0])
  assert.equal(safe, 24)
})

test('Both continuations open with six. No sealed offer or name can change that card', () => {
  for (const card of '1234567') {
    const s = start('crown', ['A', 'B', 'C', 'D'])
    s.pots = [3, -4, -2, 1, 2, 4, 5]
    const choice = () => signal(view(s, 1), s.recalled || [], 1, true, 0)
    assert.equal(choice(), '6')
    s.names[0] = 'Another name'
    assert(play(s, 0, card))
    assert.equal(choice(), '6')
    for (const [i, bid] of ['6', '3', '4'].entries()) assert(play(s, i + 1, bid))
    assert.equal(choice(), '2')
    for (const [i, bid] of [card === '1' ? '2' : '1', '2', '1', '2'].entries()) assert(play(s, i, bid))
    for (const [i, bid] of [card === '3' ? '4' : '3', '1', '2', '1'].entries()) assert(play(s, i, bid))
    for (const [i, bid] of [card === '5' ? '6' : '5', '3', '5', '5'].entries()) assert(play(s, i, bid))
    assert.equal(choice(), card === '4' ? '4' : '7')
  }
})

test('The live dealer agrees in every seating order when either or both adopt', () => {
  for (const order of plans.filter((p) => p.endsWith('567'))) {
    const roles = Array.from(order.slice(0, 4), (x) => Number(x) - 1)
    const seatA = roles.indexOf(0)
    for (let mode = 0; mode < 4; mode++) {
      const s = start(
        'crown',
        roles.map((i) => 'ABCD'[i]),
      )
      s.pots = mode % 2 ? [3, 4, -2, 5, 1, 2, -4] : [3, -4, 2, 1, 5, -2, 4]
      while (!s.over)
        for (const [i, role] of roles.entries()) {
          const bid = signal(view(s, i), s.recalled || [], role, Boolean(mode & (1 << role)), seatA)
          assert(play(s, i, bid))
        }
      assert.deepEqual(
        s.score,
        roles.map((i) => direct(mode).score[i]),
      )
    }
  }
})

test('After the first public reveal D can still answer the signal, while C needs a different opening', () => {
  for (const seat of [2, 3]) {
    const continuations = plans.filter((p) => p[4] === base[seat][4])
    assert.equal(continuations.length, 720)
    const awards = continuations.map((p) => direct(3, seat, p).pieces[seat])
    const best = Math.max(...awards)
    assert.equal(best, seat === 3 ? 4 : 2)
    assert.equal(awards.filter((v) => v === best).length, 144)
  }
  assert.deepEqual(direct(3, 3, '2176453'), { score: [0, 7, 0, 1], pieces: [1, 6, 1, 4] })
})

test('Once only the crowns for one and four remain, the leader and D have four stable endings', () => {
  const table = [offer, join, base[2], base[3]]
  // Each bit swaps a seat’s last two cards. In the original order B
  // plays three and D plays five. Every other card was already exposed.
  const payoffs = Array.from({ length: 16 }, (_, swaps) => {
    const s = start('crown', ['A', 'B', 'C', 'D'])
    s.pots = [3, -4, -2, 5, 2, 1, 4]
    for (const prize of s.pots) {
      const original = prizes.indexOf(prize)
      for (const [seat, plan] of table.entries()) {
        const reverse = swaps & (1 << seat) && (prize === 1 || prize === 4)
        const slot = reverse ? prizes.indexOf(5 - prize) : original
        assert(play(s, seat, plan[slot]))
      }
    }
    assert(s.over)
    return s.score.map((_, seat) => crownPlace(s.score, seat))
  })
  const stable = []
  for (const [swaps, row] of payoffs.entries()) {
    const bSeven = Boolean(swaps & 2)
    const dSeven = Boolean(swaps & 8)
    if (!bSeven) assert.equal(row[1], 6)
    if (bSeven && !dSeven) assert.equal(row[1], 5)
    // For every order by the other two, D's best response to one of
    // the leader's cards is the opposite of the response to the other.
    assert.equal(row[3] > payoffs[swaps ^ 8][3], bSeven !== dSeven)
    if (row.every((award, seat) => award >= payoffs[swaps ^ (1 << seat)][seat])) stable.push(swaps)
  }
  assert.deepEqual(stable, [8, 9, 12, 13])
})

test('D answers only the two exposed ranks, regardless of seating or sealed bids', () => {
  for (const order of plans.filter((p) => p.endsWith('567'))) {
    const [a, b, c, d] = Array.from(order.slice(0, 4), (x) => Number(x) - 1)
    for (const first of '1234567')
      for (const second of '1234567') {
        const s = start('crown', ['West', 'South', 'East', 'North'])
        s.pots = [3, 1, 4, -4, -2, 5, 2]
        const choose = () => signal(view(s, d), s.recalled || [], 3, true, a, b)
        assert.equal(choose(), '4')
        assert(play(s, b, second))
        assert(play(s, a, first))
        assert.equal(choose(), '4')
        assert(play(s, d, '4'))
        assert(play(s, c, '3'))
        const answer = first === '4' && second === '6'
        assert.equal(choose(), answer ? '7' : '5')
        assert.equal(signal(view(s, d), s.recalled, 3, false, a, b), '5')
      }
  }
})
