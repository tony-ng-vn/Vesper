import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, play } from '../server/games.js'
import { exercise, hands, rounds } from '../public/report-hand.js'
import { lines as noor } from '../public/report-noor.js'
import { lines as silas } from '../public/report-silas.js'

test('Both day-three exchanges expose one earlier hand. All 16 continuations replay through the dealer', () => {
  const cards = [1, 2, 3, 4, 5, 6, 7, 8]
  for (const [i, hand] of hands.entries()) {
    assert.deepEqual(Object.keys(hand).sort(), ['cards', 'names', 'pieces', 'rank', 'source'])
    assert.deepEqual([...hand.cards].sort(), cards)
    assert.equal(hand.cards[0], 6)
    const lines = i === 0 ? noor : silas
    assert.equal(lines.length, 8)
    const places = new Map()
    for (const [j, line] of lines.entries()) {
      assert.deepEqual(Object.keys(line).sort(), ['moves', 'pieces', 'rank', 'score'])
      const s = start('stairs', hand.names)
      const history = rounds(line)
      assert.equal(history.length, 8)
      assert.deepEqual([history[0].a, history[0].b], [j + 1, i === 0 ? 6 : 7])
      for (const { a, b, mine, theirs } of history) {
        assert(play(s, 0, String(a)) && play(s, 1, String(b)))
        assert.deepEqual([mine, theirs], s.score)
      }
      assert(s.over)
      assert.deepEqual(line.score, s.score)
      assert.equal(line.pieces, hand.pieces + (s.winner === 0 ? 6 : s.winner === 1 ? 0 : 3))
      if (places.has(s.winner)) assert.equal(line.rank, places.get(s.winner))
      places.set(s.winner, line.rank)
    }
    assert.deepEqual([places.get(0), places.get(-1), places.get(1)], i === 0 ? [6, 12, 12] : [1, 6, 11])
  }
})

test('A report offers a choice before any reveal. Changing seats clears the previous result', async () => {
  let screen
  const identity = (x) => x
  const pair = (a, b) => a + b
  exercise({
    show: (data) => {
      screen = data
    },
    button: identity,
    txt: identity,
    hint: identity,
    group: pair,
    split: pair,
    toast: assert.fail,
  })
  for (const [i, lines] of [noor, silas].entries()) {
    assert(screen.body.includes(hands[i].source))
    assert(screen.body.includes(hands[i].names[1]))
    assert.doesNotMatch(screen.body, /repeats|switches|After eight rounds|<table|Without the report/)
    assert.equal(screen.body.match(/aria-label="Play /g).length, 8)
    const question = screen
    for (const invalid of ['0', '9', '5.1', '-1', 'sign', 'alone']) await screen.choose(invalid)
    assert.equal(screen, question)
    for (const [j, line] of lines.entries()) {
      await screen.choose(String(j + 1))
      assert(screen.body.includes(line.score.join('–')))
      assert(screen.body.includes('Rank ' + line.rank + ' of 12'))
      assert(screen.body.includes(line.rank <= 4 ? 'Through to day 4' : 'Play-in'))
      assert(screen.body.includes(lines[4].score.join('–')))
      assert(screen.body.includes(lines[6].score.join('–')))
      assert.equal(screen.body.match(/aria-pressed="true"/g).length, 1)
    }
    await screen.choose('next')
  }
})

test('Against six or seven, the best one-round margin changes at exactly five chances in eight', () => {
  const margins = Array.from({ length: 8 }, (_, i) =>
    [6, 7].map((b) => {
      const s = start('stairs')
      assert(play(s, 0, String(i + 1)) && play(s, 1, String(b)))
      return s.score[0] - s.score[1]
    }),
  )
  assert.deepEqual(margins, [
    [-2, -2],
    [-2, -2],
    [-2, -2],
    [-2, -2],
    [3, -2],
    [0, 3],
    [-3, 0],
    [2, -3],
  ])
  for (let n = 0; n <= 8; n++) {
    const weighted = margins.map(([a, b]) => a * n + b * (8 - n))
    const choices = weighted.flatMap((v, i) => (v === Math.max(...weighted) ? [i + 1] : []))
    assert.deepEqual(choices, n < 5 ? [6] : n === 5 ? [5, 6] : [5])
  }
  for (const [index, reply, margin, place] of [
    [0, 4, 3, 1],
    [4, 3, 0, 11],
  ]) {
    const trace = rounds(silas[index])
    assert.deepEqual([trace[0].mine, trace[0].theirs], [0, 2])
    assert.deepEqual([trace[3].mine, trace[3].theirs], [4, 4])
    assert.deepEqual([trace[4].a, trace[4].b], [3, reply])
    assert.equal(trace[4].mine - trace[4].theirs, margin)
    assert.equal(trace[7].mine - trace[7].theirs, margin - 2)
    assert.equal(silas[index].rank, place)
  }
})
