import test from 'node:test'
import assert from 'node:assert/strict'
import { start, play, view, bot } from '../server/games.js'
import { afterimagePlan } from '../server/bots-memory.js'
import { beginRecord, completeRecord, recordMove, playerRecord, decisions } from '../server/records.js'
import { poker, cardNumber } from '../public/scoring.js'
import { scoreQuestion } from '../public/ruling.js'
import { coach } from '../public/coach.js'
import { seeded, atRoll } from './fixtures.js'

const lesson = 'Q♥ 2♣ 8♠ Q♠ 3♣ 7♥ Q♦ 9♠ K♦'
function table(layout = lesson) {
  const s = start('memory')
  const front = layout.split(' ').map(cardNumber)
  s.deck = [...front, ...s.deck.filter((n) => !front.includes(n))]
  return s
}

// Derive the comparison directly from the two selected position sets, not
// the dealer's card-identity shortcut. Include the zero-valued ace of spades.
test('All 225 replies on both boards agree with the dealer and bound the final-hand policy', () => {
  for (const layout of [lesson, '2♠ 3♠ 4♠ A♠ 5♠ 5♣ A♥ 3♣ 8♣']) {
    const s = table(layout)
    s.round = 5
    const actions = view(s, 0).actions
    assert.equal(actions.length, 15)
    const positions = actions.map(({ label }) => label.split(' + ').map(Number))
    const cards = positions.map((pick) => pick.map((n) => s.deck[n + 2]))
    const ranks = cards.map((pick) => poker(s.deck.slice(0, 3).concat(pick)))
    const outcomes = positions.map((a, i) =>
      positions.map((b, j) => {
        const shared = a.some((n) => b.includes(n))
        const winner = ranks[i] === ranks[j] ? -1 : ranks[i] < ranks[j] === shared ? 0 : 1
        const t = structuredClone(s)
        assert.ok(play(t, 1, actions[j].id))
        assert.ok(play(t, 0, actions[i].id))
        assert.equal(t.winner, winner)
        assert.deepEqual(t.score, [Number(winner === 0), Number(winner === 1)])
        assert.deepEqual(t.ruling.shown, [cards[i], cards[j]])
        return t.score[0] - t.score[1]
      }),
    )
    // With a one-point lead, a tied hand and a won hand both secure victory.
    // One behind, only winning the hand saves the draw.
    for (const lead of [-1, 0, 1]) {
      const { policy, expected } = afterimagePlan(cards, ranks, 1, lead)
      const other = afterimagePlan(cards, ranks, 1, -lead)
      assert.ok(Math.abs(expected + other.expected) < 1e-8)
      assert.ok(Math.abs(policy.reduce((a, b) => a + b, 0) - 1) < 1e-8)
      assert.ok(policy.every((p) => p >= 0))
      for (let j = 0; j < 15; j++) {
        const value = policy.reduce((v, p, i) => v + p * (outcomes[i][j] || lead), 0)
        assert.ok(value >= expected - 1e-8)
      }
    }
  }
})

test('The lesson pair beats three queens. A high-only save and its private review still follow the old rule', () => {
  const users = { a: { training: true }, b: {} }
  for (const modern of [true, false]) {
    const m = { s: table(), ids: Object.keys(users), human: true }
    if (!modern) delete m.s.overlapLow
    m.record = beginRecord(m, users)
    const other = structuredClone(view(m.s, 1))
    for (const bad of ['0', '01', '11', '16', '21', '55', '56'])
      assert.equal(recordMove(m, 0, bad, 'human'), false)
    assert.ok(recordMove(m, 0, '1', 'human'))
    assert.equal(m.record.events.length, 1)
    assert.equal(m.record.events[0].after, undefined)
    assert.equal(view(m.s, 0).sealedLabel, '1 + 2')
    assert.equal(view(m.s, 0).memorize, undefined)
    assert.deepEqual(view(m.s, 1), other)
    m.s = JSON.parse(JSON.stringify(m.s))
    assert.ok(recordMove(m, 1, '3', 'human'))
    const clue = scoreQuestion('memory', 0, 1, m.s.ruling, String)
    assert.deepEqual(m.s.score, modern ? [1, 0] : [0, 1])
    assert.doesNotMatch(clue, /7♥|9♠|K♦/)
    if (modern) assert.match(clue, /weaker hand.*a pair.*three of a kind.*Q♠/)
    else {
      assert.match(clue, /Which hand ranked higher/)
      assert.match(view(m.s, 0).previousRules, /Stronger hand/)
    }
    for (let round = 2; round <= 5; round++) {
      assert.equal(!!view(m.s, 0).overlapLow, modern)
      for (const seat of [0, 1]) assert.ok(recordMove(m, seat, '45', 'human'))
    }
    assert.equal(m.s.winner, modern ? 0 : 1)
    const row = completeRecord('test', m, users)
    const samples = [...decisions(row)]
    assert.equal(samples.length, 5)
    assert.ok(
      samples.every(
        ({ seat, observation }) =>
          seat === 0 && !!observation.overlapLow === modern && !observation.ruling,
      ),
    )
    for (const name of m.ids) {
      const review = playerRecord(row, name)
      assert.equal(review.events.length, 5)
      const first = review.events[0]
      const text = coach(review, first, 0)
      if (modern) {
        assert.match(text, /of 15 possible replies.*could have won with positions/)
        const partial = { ...first, after: { ...first.after, ruling: undefined } }
        assert.equal(coach(review, partial, 0), '')
      } else assert.match(text, /three of a kind/)
    }
  }
})

test('Only completed hands can teach a resident to counter a repeated high hand', () => {
  const s = table()
  for (let j = 0; j < 2; j++) {
    s.deck = table().deck
    assert.ok(play(s, 0, '3'))
    assert.equal(s.recalled?.length ?? 0, j)
    assert.ok(play(s, 1, '1'))
  }
  s.deck = table().deck
  const before = structuredClone(view(s, 1))
  const habits = structuredClone(s.recalled)
  const levels = ['relaxed', 'house', 'expert']
  const answer = () => levels.map((skill) => seeded(836, () => bot(s, 1, skill)))
  const choices = answer()
  assert.ok(play(s, 0, '45'))
  s.deck.splice(9, 43, ...s.deck.slice(9).reverse())
  assert.deepEqual(view(s, 1), before)
  assert.deepEqual(s.recalled, habits)
  assert.deepEqual(answer(), choices)
  const trap = atRoll(0, () => bot(s, 1, 'expert'))
  const replay = table()
  assert.ok(play(replay, 0, '3') && play(replay, 1, trap))
  assert.deepEqual(replay.score, [0, 1])
})
