// Use the same mix of neutral, must-win and draw-protected openings for both paths.
import { goldGame } from '../public/gold.js'
import { goldOpening } from '../server/gold-prices.js'
import { deal, count } from '../server/gold-opening.js'
import { stream, options, cpu } from './bot-tools.js'
import { sample } from '../server/bots-mix.js'

const opt = options()
const n = +(opt.count || 96)
const cases = Array.from({ length: n }, (_, i) => [deal((401 * i + 6267) % count), (i % 3) - 1])
const prices = (lots, cut) => sample(goldOpening(lots, cut))
const solve = (lots, cut) => sample(goldGame(lots, cut).solve(0, [0, 0, 0], 12, 12).policy)
const prior = Math.random
function bench(choose, replay) {
  const times = []
  let total = 0
  Math.random = stream(37182)
  const q = (p) => +times[Math.ceil(p * times.length) - 1].toFixed(4)
  const c = cpu()
  for (const [lots, cut] of cases) {
    const begin = performance.now()
    for (let i = 0; i < replay; i++) total += choose(lots, cut)
    times.push(((performance.now() - begin) * 1000) / replay)
  }
  const used = cpu() - c
  times.sort((a, b) => a - b)
  return {
    replay,
    p50: q(0.5),
    p95: q(0.95),
    mean: times.reduce((a, b) => a + b, 0) / n,
    cpu: used / n / replay,
    total,
  }
}
try {
  // Separate first-use compilation and steady state. The time for a
  // batch of lookups is normalized per selection, never a frame time.
  const cold = performance.now()
  solve(...cases[0])
  const first = (performance.now() - cold) * 1000
  for (const [lots, cut] of cases.slice(0, 6)) {
    solve(lots, cut)
    for (let i = 0; i < 2000; i++) prices(lots, cut)
  }
  for (let k = 0; k < 3; k++) {
    const run =
      k % 2
        ? { lookup: bench(prices, 1000), direct: bench(solve, 1) }
        : { direct: bench(solve, 1), lookup: bench(prices, 1000) }
    console.log(JSON.stringify({ n, first, ...run, ratio: run.direct.cpu / run.lookup.cpu }))
  }
} finally {
  Math.random = prior
}

// Compare a guest trying all five opening bids on the same record with
// a fresh independent review of each. The clone work stays outside timing.
if ('review' in opt) {
  const { bidLesson } = await import('../public/gold-review.js')
  const { default: assert } = await import('node:assert/strict')
  const time = [0, 0]
  for (let i = 0; i < n; i++) {
    const [lots, stakes] = cases[i]
    const record = {
      round: 1,
      splitLots: true,
      stakes,
      score: [12, 12],
      hint: 'Red / Blue / Yellow   ·   0  /  0  /  0',
      prompt: 'Your coins  12  ·  Rival  12',
      strip: lots.map(([color, amount]) => ({ text: 'RBY'[color] + amount })),
      legal: ['0', '1', '2', '3', '4'],
    }
    function run(reuse) {
      const inputs = record.legal.map(() => (reuse ? record : { ...record }))
      const start = cpu()
      const out = inputs.map((b, bid) => bidLesson(b, 0, bid))
      time[+reuse] += cpu() - start
      assert(out.every(Boolean))
      return out
    }
    assert.deepEqual(run(i % 2), run(1 - (i % 2)))
  }
  console.log(JSON.stringify({ n, offers: n * 5, freshUs: time[0], sharedUs: time[1] }))
}
