// Search all pairs of fresh champions for an opening worth risking a
// round to learn a rival's identity. Then check the selected example.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { view, start, play } from '../server/games.js'
import { options, keyed } from './bot-tools.js'
import { archivePair } from './doubt-read.js'
import { bid, compile, mean } from './doubt-evolve.js'
import { hands } from './doubt-game.js'

const opt = options()
const pairs = Number(opt.pairs ?? 4096),
  seed = Number(opt.seed ?? 514883)
assert(Number.isSafeInteger(pairs) && pairs >= 2 && Number.isSafeInteger(seed))
const file = opt.archive || new URL('../docs/checks/bluff-lab.json', import.meta.url)
const rivals = JSON.parse(readFileSync(file, 'utf8')).holdout.results.map((x) => ({
  seed: x.seed,
  genes: x.archive[x.champion],
}))
const book = rivals.map((r) => compile(r.genes))
let selected,
  tested = 0,
  trades = 0
for (let a = 0; a < book.length; a++)
  for (let b = a + 1; b < book.length; b++) {
    const pair = archivePair(book[a], book[b])
    const patient = pair.train(),
      greedy = pair.train(0, 'round')
    for (let i = 0; i < hands.length; i++) {
      tested++
      const risk = patient.opener.inspect(i, patient.opening(i))
      const safe = patient.opener.inspect(i, greedy.opening(i))
      // Same continuation after either opening. Giving the label away
      // after the round should reverse the preference between the two.
      const gain = risk.score - safe.score
      if (
        gain <= 0 ||
        risk.win >= safe.win ||
        risk.identified <= safe.identified ||
        risk.told >= safe.told
      )
        continue
      trades++
      if (gain > (selected?.gain ?? 0)) selected = { a, b, i, hand: hands[i].dice, gain, risk, safe }
    }
  }
assert(selected, 'No trade-off found in this archive')
const { a, b, i, hand, risk, safe } = selected
const pair = archivePair(book[a], book[b])
const choices = [rivals[a], rivals[b]]
const ids = choices.map((c) => c.seed)
const rank = (v) => 36 - v.actions.filter((a) => a.id !== 'check').length
function respond(genes, dice, last) {
  const count = Array(7).fill(0)
  for (const d of dice) count[d]++
  return String(bid(genes, count, last) || 'check')
}
const rival = (v, x) =>
  respond(
    choices[x].genes,
    v.strip.map((d) => d.text),
    rank(v),
  )

// Independent engine check on the selected pair. Use the actual public
// reveal and complete opposing action trace to test identifiability.
function verifyOpening(policy, r) {
  let wins = 0,
    identified = 0
  const misses = []
  for (let k = 0; k < 432; k++) {
    const use = +(k >= 216)
    const dice = [1, 6, 36].map((j) => 1 + (Math.floor(k / j) % 6))
    const s = start('doubt'),
      decide = policy.seat(r),
      trace = []
    s.h = [hand, dice]
    while (s.round === 1) {
      const v = view(s, s.turn)
      const id = s.turn ? rival(v, use) : decide(v)
      trace.push(id)
      assert(play(s, s.turn, id))
    }
    const actual = view(s, 0).log[0].split(' / ')[1].slice(0, 5).split(' ')
    const fits = choices.map(({ genes }) =>
      trace.every((x, j) => !(j % 2) || respond(genes, actual, +trace[j - 1]) === x),
    )
    assert(fits[use])
    identified += +!fits[1 - use]
    wins += s.score[0]
    if (!s.score[0] && misses.length < 2) misses.push({ seed: ids[use], dice, trace })
  }
  const expected = policy.opener.inspect(i, r)
  assert.equal(wins, Math.round(432 * expected.win))
  assert.equal(identified, Math.round(432 * expected.identified))
  return { wins, identified, misses }
}

// Deal the same dice and style changes with the reader in each seat.
function live(policy, refresh) {
  const points = []
  let decisions = 0
  for (let j = 0; j < pairs; j++) {
    const random = keyed([seed, j, 'style'])
    const styles = [+(random() < 0.5)]
    for (let h = 1; h < 3; h++) styles.push(random() < refresh ? +(random() < 0.5) : styles[h - 1])
    let result = 0
    for (const seat of [0, 1]) {
      Math.random = keyed([seed, j, 'dice'])
      const s = start('doubt'),
        decide = policy.seat()
      while (!s.over) {
        const v = view(s, s.turn)
        const id = seat === s.turn ? decide(v) : rival(v, styles[v.round - 1])
        assert(play(s, s.turn, id))
        decisions++
      }
      result += +(s.winner === seat)
    }
    points.push(result / 2)
  }
  const score = mean(points)
  return { decisions, score, se: Math.sqrt(mean(points.map((x) => (x - score) ** 2)) / (pairs - 1)) }
}

const original = Math.random
const receipt = { tested, trades, ids, selected, seed, pairs }
try {
  Math.random = keyed([seed, 'replay'])
  const greedy = pair.train(0, 'round')
  receipt.winsByOpening = Array.from({ length: 36 }, (_, j) => verifyOpening(greedy, j + 1).wins)
  const patient = pair.train()
  receipt.risk = verifyOpening(patient, risk.r)
  receipt.safe = verifyOpening(patient, safe.r)
  receipt.switching = [0, 0.25, 0.5, 1].map((refresh) => {
    const model = pair.train(refresh)
    return {
      refresh,
      open: model.opening(i),
      score: model.score,
      round: pair.train(refresh, 'round').score,
      reset: pair.train(refresh, 'reset').score,
      ...(refresh <= 0.25 ? { live: live(model, refresh) } : {}),
    }
  })
} finally {
  Math.random = original
}
const report = JSON.parse(
  JSON.stringify(receipt, (_, v) => (typeof v === 'number' ? +v.toFixed(12) : v)),
)
if (opt.verify) assert.deepEqual(report, JSON.parse(readFileSync(opt.verify, 'utf8')))
if (opt.output) writeFileSync(opt.output, JSON.stringify(report, null, 2) + '\n')
console.log(report)
