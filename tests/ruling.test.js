import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, play, view, finish } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord, decisions } from '../server/records.js'
import { guildQuestion, scoreQuestion } from '../public/ruling.js'
import { cardNumber, guildMark } from '../public/scoring.js'
import { seeded } from './fixtures.js'

const answer = (s, seat = 0, r = s.ruling) =>
  scoreQuestion(s.id, seat, s.over ? s.round : s.round - 1, r, String)
function settle(s, left, right) {
  const prior = structuredClone(view(s, 1))
  assert.ok(play(s, 0, String(left)))
  assert.deepEqual(view(s, 1), prior)
  assert.ok(play(s, 1, String(right)))
  assert.deepEqual(
    s.ruling.gain,
    s.score.map((x, i) => x - prior.score[i]),
  )
  for (const i of [0, 1]) {
    const text = answer(s, i)
    assert.match(text, /^<details/)
    assert.doesNotMatch(text, /NaN|undefined|Infinity/)
    assert.match(text, new RegExp('You[^+]*\\+' + s.ruling.gain[i]))
  }
  return answer(s)
}

test('A Spy hit and a Keeper bonus are independent in both seat orders', () => {
  for (const round of [1, 2]) {
    for (let seal = 0; seal < 3; seal++)
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const s = start('veil', ['Moon', 'Sun'])
          s.round = round
          s.seal = seal
          s.declaration = 1
          const spy = round % 2
          const hit = [a, b][spy] === seal
          const result = settle(s, a, b)
          assert.equal(s.ruling.spy, spy)
          assert.equal(s.ruling.seal, seal)
          assert.equal(s.ruling.gain[spy], hit ? 3 : 0)
          assert.equal(s.ruling.gain[1 - spy], Number(!hit) + Number(a === b))
          assert.equal(result.includes('both of us score'), hit && a === b)
          assert.equal(result.includes('Keeper earn 2'), !hit && a === b)
          assert.equal(result.includes('missed the bonus'), a !== b)
          // The new deal and a private lock cannot alter the previous ruling.
          const shown = structuredClone(view(s, 1 - spy).ruling)
          const prior = answer(s, 1 - spy)
          s.seal = (s.seal + 1) % 3
          assert.ok(play(s, spy, '2'))
          assert.deepEqual(view(s, 1 - spy).ruling, shown)
          assert.equal(answer(s, 1 - spy), prior)
        }
  }
})

test('All 4,356 prediction pairs expose only ranks, even when an exact card blocks a guess', () => {
  for (let dealer = 1; dealer <= 9; dealer++)
    for (let a = 0; a < 22; a++)
      for (let b = 0; b < 22; b++) {
        const s = start('small')
        s.dealer = dealer
        const [left, right] = [a >> 1, b >> 1]
        const gain = (mine, other, up) =>
          Number(mine === dealer) + 2 * Number(up ? other > dealer : other < dealer)
        const text = settle(s, a, b)
        assert.deepEqual(s.ruling, {
          v: 1,
          round: 1,
          shown: [left, right],
          dealer,
          gain: [gain(left, right, a % 2), gain(right, left, b % 2)],
        })
        assert.equal(text.includes('blocked their prediction'), left === dealer)
        assert.equal(text.includes('blocked your prediction'), right === dealer)
      }
})

test('A winning bid, an all-pay tie, and an unpaid tie keep separate point and cost records', () => {
  for (const id of ['bid', 'gems', 'bells', 'bingo']) {
    const s = start(id)
    const both = id === 'bells' || id === 'bingo'
    const text = settle(s, 3, 3)
    assert.deepEqual(s.ruling.gain, [0, 0])
    assert.deepEqual(s.ruling.paid, both ? [3, 3] : [0, 0])
    assert.equal(text.includes('Neither of you paid'), !both)
    const money = s.money.slice()
    settle(s, 1, 2)
    assert.deepEqual(s.ruling.paid, both ? [1, 2] : [0, 2])
    assert.deepEqual(
      s.ruling.paid,
      money.map((n, i) => n - s.money[i]),
    )
  }
  const tiles = start('bingo')
  tiles.lots = [0, 1, 2, 3, 5, 6, 7, 8, 4]
  for (let i = 0; i < 9; i++) settle(tiles, 0, 1)
  assert.equal(tiles.over, true)
  assert.deepEqual(tiles.score, [0, 41])
  assert.deepEqual(tiles.ruling.gain, [0, 17])
  assert.match(answer(tiles, 1), /4–5–6, 2–5–8, 1–5–9, 3–5–7/)
  const stones = start('gems')
  stones.lots.sort()
  for (let i = 0; i < 3; i++) settle(stones, 1, 0)
  assert.deepEqual(stones.ruling.gain, [5, 0])
  assert.equal(stones.ruling.earlier, 2)
})

test('Overloads, consecutive ranks and split odd prices use the resolved deal', () => {
  const s = start('weights')
  s.limit = 8
  assert.match(settle(s, 5, 3), /exactly the limit.*heavier/)
  s.limit = 8
  assert.match(settle(s, 3, 6), /above the limit.*lighter/)
  const stairs = start('stairs')
  assert.match(settle(stairs, 5, 4), /lower card/)
  assert.match(settle(stairs, 3, 3), /Equal ranks/)
  assert.match(settle(stairs, 7, 2), /higher card/)
  const stocks = start('stock')
  delete stocks.warrants
  stocks.prices = [
    [5, 9, 2],
    [9, 2, 5],
    [2, 5, 9],
  ]
  assert.match(settle(stocks, 1, 1), /Salt at 9.*down to 4/)
  assert.match(settle(stocks, 0, 1), /Silk at 9.*Salt at 2/)
})

test('The exact poker kicker is public, both discards and unused memory cards stay out', () => {
  const river = (a, b) => {
    const s = start('river')
    s.deck = ['A♠', 'A♥', 'K♠', a, 'Q♣', 'J♣', b, 'Q♦', 'T♦'].map(cardNumber)
    assert.match(settle(s, 0, 0), /a pair.*J over 10/)
    return s.ruling
  }
  assert.deepEqual(river('2♦', '3♦'), river('3♠', '5♠'))
  const s = start('memory')
  s.deck = ['A♠', '2♣', '3♥', '4♦', '5♥', '6♣', '7♠', '8♠', '9♥'].map(cardNumber)
  const same = settle(s, 1, 1)
  assert.match(same, /Both hands had a straight/)
  assert.doesNotMatch(same, /6♣|7♠|8♠|9♥/)
  s.deck = ['A♠', '2♣', '3♥', '4♦', '5♥', '6♣', '7♠', '8♠', '9♥'].map(cardNumber)
  assert.match(settle(s, 1, 23), /straight.*high card/)
})

test('Only resolved turns get a ruling in a seat review. No training, old edition or concession leaks', () => {
  const users = { left: { training: true }, right: { training: true } }
  seeded(3001, () => {
    for (const id of [
      'veil',
      'weights',
      'small',
      'stairs',
      'stock',
      'gems',
      'bingo',
      'bells',
      'bid',
      'river',
      'memory',
    ]) {
      const s = start(id, ['A♠', 'Seal'])
      const m = { s, ids: Object.keys(users) }
      m.record = beginRecord(m, users)
      const lock = (i) => assert.ok(recordMove(m, i, view(s, i).actions[0].id, 'human'))
      lock(1)
      assert.equal(view(s, 0).ruling, undefined)
      assert.equal(m.record.events[0].after, undefined)
      lock(0)
      const known = structuredClone(s.ruling)
      const receipt = answer(s, 1)
      assert.equal(answer(s, 1, null), '')
      assert.equal(answer(s, 1, { ...known, v: 2 }), '')
      assert.equal(answer(s, 1, { ...known, shown: undefined }), '')
      assert.equal(answer(s, 1, { ...known, round: 2 }), '')
      assert.equal(answer(s, 1, { ...known, gain: ['2', 0] }), '')
      delete s.ruling
      assert.equal(answer(s), '')
      lock(0)
      lock(1)
      lock(1)
      finish(s, 0, 'Turn timed out')
      assert.equal(answer(s), '')
      s.ruling.gain[1] = 999
      const row = JSON.parse(JSON.stringify(completeRecord('id', m, users)))
      const r = playerRecord(row, 'right')
      const [first, second, last] = r.events
      assert.equal(scoreQuestion(id, 1, first.round, first.after.ruling, String), receipt)
      assert.deepEqual(first.after.ruling, known)
      assert.equal(second.after.ruling.round, 2)
      assert.notEqual(second.after.ruling.gain[1], 999)
      assert.equal(last.after, undefined)
      assert.equal(playerRecord(row, 'absent'), null)
      assert.doesNotMatch(JSON.stringify([...decisions(row)]), /ruling/)
    }
  })
})

test('Every Guild Marks tile against all 3⁸ public mark patterns scores each line once', () => {
  const board = Array(9).fill(-1)
  for (let tile = 0; tile < 9; tile++) {
    for (let pattern = 0; pattern < 3 ** 8; pattern++) {
      let x = pattern
      for (let k = 0; k < 9; k++) {
        if (k === tile) continue
        board[k] = (x % 3) - 1
        x = Math.floor(x / 3)
      }
      for (const seat of [0, 1]) {
        // Count complete rows and columns geometrically, independent of
        // the dealer's line table. Diagonals only cross the middle.
        const y = Math.floor(tile / 3),
          col = tile % 3
        const complete = (a, d) => [a, a + d, a + 2 * d].every((k) => k === tile || board[k] === seat)
        const lines =
          Number(complete(3 * y, 1)) +
          Number(complete(col, 3)) +
          Number(col === y && complete(0, 4)) +
          Number(col + y === 2 && complete(2, 2))
        assert.equal(guildMark(board, tile, seat).points, 1 + 4 * lines)
      }
    }
  }
})

test('The live example uses the available bids, both marks and no sealed choices or future lots', () => {
  const s = start('bingo')
  s.lots = [0, 1, 2, 3, 5, 6, 7, 8, 4]
  for (const tile of s.lots.slice(0, 8)) settle(s, tile % 2, 1 - (tile % 2))
  const m = view(s, 0)
  const example = guildQuestion(m, String)
  assert.match(example, /If you bid 1 against 0, you earn 9 points by closing 4–5–6, 2–5–8/)
  assert.match(example, /rival bids 1 against 0, they earn 9 points by closing 1–5–9, 3–5–7/)
  for (const edit of [
    { over: true },
    { play: false },
    { previousRules: 'old' },
    { cells: [] },
    { rivalCoins: undefined },
  ])
    assert.equal(guildQuestion({ ...m, ...edit }, String), '')
  s.money[0] = 0
  assert.doesNotMatch(guildQuestion(view(s, 0), String), /If you bid|At 1 each/)
  assert.doesNotMatch(guildQuestion(view(s, 1), String), /If your rival bids|At 1 each/)
  s.money[1] = 0
  assert.equal(guildQuestion(view(s, 1), String), '')
  s.money = [1, 1]
  for (const k of [0, 1]) {
    const round = structuredClone(s)
    assert.ok(play(round, 1, String(k)))
    assert.equal(guildQuestion(view(round, 0), String), example)
    assert.equal(guildQuestion(view(round, 1), String), '')
    assert.ok(play(round, 0, String(1 - k)))
    assert.equal(round.ruling.gain[k], 9)
  }
})
