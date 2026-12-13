import assert from 'node:assert/strict'
import { test } from 'node:test'
import { exercise, hands, pots, prior } from '../public/crown-choice.js'
import { finish } from '../public/crown-ending.js'
import { settleHeat } from '../public/programme.js'
import { play, start, view } from '../server/games.js'

test('The small crown uses precisely the five reveals and all sixteen live endings', () => {
  const seats = [0, 1, 2, 3]
  const seeds = [1, 2, 3, 4]
  const s = start('crown', ['Iris', 'Sol', 'Mara', 'You'])
  s.pots = pots.slice()
  const deal = (table, row) => {
    for (const i of seats) assert(play(table, i, String(row[i])))
    assert.deepEqual(table.reveal.ranks, row)
  }
  for (const row of prior) deal(s, row)
  assert.equal(s.round, 6)
  assert.deepEqual(s.score, [0, 3, 0, 0])
  for (const i of seats) assert.deepEqual(view(s, i).hand, hands[i].map(String))
  const choices = []
  for (let mask = 0; mask < 16; mask++) {
    const t = structuredClone(s)
    const order = (offset) => hands.map((pair, i) => pair[((mask >> i) & 1) ^ offset])
    const sixth = order(0)
    deal(t, sixth)
    deal(t, order(1))
    assert(t.over)
    const winner = seeds[t.winner] || 0
    const pieces = Object.values(settleHeat([{ seeds, score: t.score, winner }]))
    const [iris, sol, mara, mine] = sixth
    if (sol === 3) {
      assert.equal(t.winner, 1)
      assert.equal(pieces[1], 6)
      if (mine === 7) assert.equal(pieces[3], 4)
      else assert(pieces[3] <= 2)
    }
    if (iris !== 6 || mara !== 5) continue
    const answer = finish(mine, sol === 7)
    assert.deepEqual(answer.rounds, t.recalled)
    assert.deepEqual(answer.score, t.score)
    assert.deepEqual(answer.pieces, pieces)
    choices.push([mine, sol, pieces[3]])
  }
  assert.deepEqual(choices, [
    [5, 3, 1],
    [5, 7, 5],
    [7, 3, 4],
    [7, 7, 2],
  ])
})

test('The acting player can change either order after choosing a card and start fresh', async () => {
  let page
  const pair = (a, b) => a + b
  const text = (x) => x
  function open() {
    exercise({
      show: (screen) => {
        page = screen
      },
      button: text,
      group: pair,
      txt: text,
      hint: text,
      split: pair,
      toast: assert.fail,
    })
  }
  open()
  const original = page
  assert.doesNotMatch(page.body, /Sol played|Joint third|Sol can guarantee|aria-pressed/)
  assert.match(page.body, /First five rounds/)
  assert.equal(page.body.match(/aria-label="Play /g).length, 2)
  assert.equal(page.foot, '')
  for (const invalid of ['swap', '5', 'rank-3', 'rank-7.1', 'rank-5x', 'bid-4', null, 5])
    await page.choose(invalid)
  assert.equal(page, original)
  await Promise.all([page.choose('rank-5'), page.choose('rank-7')])
  assert.match(page.body, /Joint third · 1 piece/)
  assert.match(page.body, /All seven rounds/)
  await page.choose('rank-7')
  assert.match(page.body, /Second · 4 pieces/)
  await page.choose('swap')
  assert.match(page.body, /Joint second · 2 pieces/)
  assert.match(page.body, /You played 7. Sol played 7./)
  await page.choose('rank-5')
  assert.match(page.body, /Joint first · 5 pieces/)
  assert.equal(page.body.match(/aria-pressed="true"/g).length, 1)
  await page.choose('swap')
  assert.match(page.body, /Joint third · 1 piece/)
  open()
  assert.equal(page.body, original.body)
})
