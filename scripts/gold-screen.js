// Rules experiment. Use identical lots, simultaneous policies and random
// streams for all candidates. This measures the incentive structure in a
// two-sale lookahead model. gold-trials.js measures the live dealer instead.
import { keyed, options } from './bot-tools.js'
import { mixture, sample } from '../server/bots-mix.js'
import { deal, count } from '../server/gold-opening.js'

const opt = options()
const n = Number(opt.count || 128),
  seed = Number(opt.seed || 86455)
const law = {
  full: (a, b) => (a > b ? a : 0),
  next: (a, b) => (a > b ? b + 1 : 0),
  all: (a) => a,
  gap: (a, b) => Math.max(0, a - b),
  split: (a, b) => (a === b ? a : Math.max(0, a - b)),
}
const fresh = () => ({ held: [0, 0, 0], cash: 12, lots: 0 })
function screen(model, price, credit = 0, share = false) {
  const cost = law[price]
  const advance = (p, [color, size], mine, other) => {
    const held = p.held.slice()
    held[color] += mine > other ? size : share && mine === other ? size / 2 : 0
    return { held, cash: p.cash - cost(mine, other), lots: p.lots + Number(mine > other) }
  }
  const score = (p, rest = [0, 0, 0], cash = 1) =>
    p.cash + p.lots * credit + 2 * Math.min(...p.held.map((v, j) => v + (rest[j] * p.cash) / cash))
  const legal = (p) => Math.min(4, p.cash) + 1
  const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i))
  let wins = 0,
    draws = 0,
    inactive = 0,
    completed = 0,
    stuck = 0,
    spent = 0
  const distinct = new Set()
  for (let i = 0; i < n; i++) {
    const lots = deal(Math.floor(count * keyed([seed, i, 'lots'])()))
    const remaining = seq(7, (k) =>
      lots.slice(k).reduce(
        (v, [j, q]) => {
          v[j] += q
          return v
        },
        [0, 0, 0],
      ),
    )
    function matrix(p, q, k, deep) {
      return seq(legal(p), (a) =>
        seq(legal(q), (b) => {
          const u = advance(p, lots[k], a, b),
            v = advance(q, lots[k], b, a)
          if (deep && k < 5) return mixture(matrix(u, v, k + 1, false), 24).value
          const total = 2 + u.cash + v.cash
          const d = score(u, remaining[k + 1], total) - score(v, remaining[k + 1], total)
          return k === 5 ? Math.sign(d) * 12 + d : d
        }),
      )
    }
    let p = fresh(),
      q = fresh()
    const sides = [keyed([seed, i, 'one']), keyed([seed, i, 'two'])]
    const transcript = []
    for (let k = 0; k < 6; k++) {
      if (k === 5 && (!p.cash || !q.cash)) stuck++
      Math.random = sides[0]
      const a = sample(mixture(matrix(p, q, k, true), 72).policy)
      Math.random = sides[1]
      const b = sample(mixture(matrix(q, p, k, true), 72).policy)
      transcript.push(10 * a + b)
      p = advance(p, lots[k], a, b)
      q = advance(q, lots[k], b, a)
    }
    wins += Number(score(p) > score(q))
    draws += Number(score(p) === score(q))
    inactive += Number(!p.lots && !q.lots)
    completed += Number(Math.min(...p.held) > 0 || Math.min(...q.held) > 0)
    distinct.add(transcript.join(','))
    spent += 24 - p.cash - q.cash
  }
  return {
    model,
    n,
    seed,
    wins,
    draws,
    inactive,
    completed,
    stuck,
    distinct: distinct.size,
    spent: spent / n,
  }
}
const original = Math.random
try {
  for (const variant of [
    ['full', 'full'],
    ['full + two points', 'full', 2],
    ['one above the lower offer', 'next'],
    ['both pay', 'all'],
    ['pay the gap', 'gap'],
    ['gap + two points', 'gap', 2],
    ['gap, equal bids share free', 'gap', 0, true],
    ['gap, equal bids both pay and share', 'split', 0, true],
  ])
    console.log(JSON.stringify(screen(...variant)))
} finally {
  Math.random = original
}
