import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, bot, play, view } from '../server/games.js'

function draw(r, fn) {
  const old = Math.random
  try {
    Math.random = () => r
    return fn()
  } finally {
    Math.random = old
  }
}
function seal(s, a, b) {
  assert.ok(play(s, 0, String(a)))
  assert.ok(play(s, 1, String(b)))
}

test('An unopposed last coin waits for a more valuable lot or a matching jewel', () => {
  const sale = start('bid')
  sale.lots = [2, 3, 1, 4, 6, 5]
  const gems = start('gems')
  gems.lots = [0, 1, 0, 2, 1, 1, 2, 0]
  for (const [s, budget, bids] of [
    [sale, 15, [0, 0, 1, 0]],
    [gems, 18, [0, 0, 0, 0, 0, 1]],
  ]) {
    seal(s, budget - 1, 0)
    seal(s, 0, budget)
    assert.deepEqual(s.money, [1, 0])
    for (const bid of bids) {
      const chosen = bot(s, 0, 'expert')
      assert.equal(chosen, String(bid))
      seal(s, chosen, 0)
    }
    assert.ok(s.over)
    assert.equal(s.winner, 0)
  }
})

test('Over / Under adapts to previously revealed blocks and ignores sealed predictions', () => {
  const s = start('small')
  for (const dealer of [2, 3]) {
    s.dealer = dealer
    seal(s, 2 * dealer, 2 * dealer + 1)
  }
  s.dealer = 7
  const choice = () => draw(0.5, () => bot(s, 0, 'expert'))
  assert.equal(choice(), '15')
  const before = JSON.stringify(view(s, 0))
  for (const a of view(s, 1).actions) {
    const clone = structuredClone(s)
    assert.ok(play(clone, 1, a.id))
    assert.equal(JSON.stringify(view(clone, 0)), before)
    assert.equal(
      draw(0.5, () => bot(clone, 0, 'expert')),
      choice(),
    )
  }
})

test('A challenge teaches the witness to stop repeating a risky bluff', () => {
  const s = start('claim')
  s.h[0] = [2]
  const witness = () => draw(0.3, () => bot(s, 0, 'expert'))
  const offer = witness()
  assert.ok(+offer > 2)
  assert.ok(play(s, 0, offer))
  assert.ok(play(s, 1, 'check'))
  s.h[1] = [8]
  assert.ok(play(s, 1, '8'))
  assert.ok(play(s, 0, 'check'))
  s.h[0] = [2]
  assert.equal(witness(), '2')
})

test('A safe high bid in Liar’s Dice holds regardless of hidden opposing dice', () => {
  const s = start('doubt')
  s.h[0] = [3, 3, 2]
  for (const hand of [
    [1, 1, 1],
    [3, 3, 3],
    [4, 5, 6],
  ]) {
    s.h[1] = hand
    const copy = structuredClone(s)
    const claim = bot(copy, 0, 'expert')
    assert.equal(claim, '9')
    assert.ok(play(copy, 0, claim))
    assert.ok(play(copy, 1, 'check'))
    assert.deepEqual(copy.score, [1, 0])
  }
})

test('Relaxed banks a visible win, keeps a triple and completes a winning line', () => {
  for (const [id, round] of [
    ['twenty', 1],
    ['race', 12],
    ['draw', 4],
    ['risk', 3],
  ]) {
    const s = start(id)
    s.turn = 1
    s.score = [5, 0]
    s.pot = 6
    s.round = round
    s.rolls = [2, 4]
    const result = draw(0, () => bot(s, 1, 'relaxed'))
    assert.equal(result, 'bank')
    assert.ok(play(s, 1, result))
    assert.equal(s.winner, 1)
  }
  const dice = start('dice')
  dice.d[0] = [3, 3, 3, 4]
  assert.equal(
    draw(0, () => bot(dice, 0, 'relaxed')),
    '3',
  )
  const five = start('five')
  for (const k of [10, 22, 9, 33, 8, 44, 7, 55]) assert.ok(play(five, five.turn, String(k)))
  const win = draw(0, () => bot(five, 0, 'relaxed'))
  assert.equal(win, '6')
  assert.ok(play(five, 0, win))
  assert.equal(five.winner, 0)
})
