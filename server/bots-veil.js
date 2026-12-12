import { signalTruth, seals } from '../public/seals.js'

// Use coordinates 0 = declared symbol, 1 and 2 = the alternatives. With
// no public claim, use a uniform prior and any origin. Values are expected
// win minus loss from the current Spy's side.
export function forecastPolicy(q, pay) {
  const hit = pay[3],
    miss = pay[-1]
  const good = Math.max(0, hit - pay[2]),
    bad = Math.max(0, miss - pay[-2])
  // In a symmetric Spy mix the chance of following is z, with w=(1-z)/2
  // on each alternative. Once the Keeper sees the seal, each forecast
  // denies its probability times the cost of reading that guess. Compare
  // the claim to the better alternative for both true and false signals.
  const plans = []
  for (const onTrue of [0, 1])
    for (const onFalse of [0, 1]) {
      function reward(z) {
        const w = (1 - z) / 2
        const chance = q * z + (1 - q) * w
        return (
          chance * hit +
          (1 - chance) * miss -
          q * (onTrue ? z * good : w * bad) -
          (1 - q) * (onFalse ? z * bad : w * Math.max(good, bad))
        )
      }
      plans.push({ onTrue, onFalse, reward, slope: reward(1) - reward(0) })
    }
  const valueAt = (z) => Math.min(...plans.map((row) => row.reward(z)))
  // The lower envelope can peak only at an endpoint or where a Keeper
  // switches forecast. Prefer the uniform Spy when several mixtures tie.
  const pivot = (x, y) => (x + 2 * y > 1e-12 ? x / (x + 2 * y) : 0)
  let z = 1 / 3
  for (const p of [pivot(bad, good), pivot(Math.max(good, bad), bad), 0, 1])
    if (valueAt(p) > valueAt(z) + 1e-12) z = p
  const value = valueAt(z)
  const active = plans.filter((row) => row.reward(z) <= value + 1e-10).sort((a, b) => a.slope - b.slope)
  // Mix extreme active slopes. At an interior optimum this equalizes the
  // values of following and choosing either alternative.
  const lo = active[0],
    hi = active.at(-1)
  const w = lo.slope >= 0 ? 1 : hi.slope <= 0 ? 0 : hi.slope / (hi.slope - lo.slope)
  const a = w * lo.onTrue + (1 - w) * hi.onTrue
  const b = w * lo.onFalse + (1 - w) * hi.onFalse
  const yes = good >= bad ? 1 - b : 0
  const no = good >= bad ? 0 : 1 - b
  return {
    value,
    spy: [z, (1 - z) / 2, (1 - z) / 2],
    keeper: [
      [a, (1 - a) / 2, (1 - a) / 2],
      [b, yes, no],
      [b, no, yes],
    ],
  }
}

// Only public score differences, role order and availability of generated
// claims enter this cache. A set bit indicates that seat generates a claim.
const cache = new Map()
export function sealPlan(mask, round, d) {
  const key = mask + '/' + round + '/' + d
  if (cache.has(key)) return cache.get(key)
  const payoff = (change) =>
    round === 6 ? Math.sign(d + change) : -sealPlan(mask, round + 1, -d - change).value
  const q = mask & (1 << ((round - 1) % 2)) ? signalTruth : 1 / 3
  const pay = { 3: payoff(3), 2: payoff(2), '-1': payoff(-1), '-2': payoff(-2) }
  const result = { ...forecastPolicy(q, pay), pay, beliefs: [q, (1 - q) / 2, (1 - q) / 2] }
  cache.set(key, result)
  return result
}

const symbols = [0, 1, 2]
const plans = []
for (const a of symbols) for (const b of symbols) for (const c of symbols) plans.push([a, b, c])
const mean = (p, f) => p[0] * f(0) + p[1] * f(1) + p[2] * f(2)
const blend = (a, b, f) =>
  a.map((x, i) => (Array.isArray(x) ? blend(x, b[i], f) : x * (1 - f) + b[i] * f))
function strongest(values) {
  const max = Math.max(...values)
  const best = values.map((v) => Number(max - v < 1e-12))
  const count = best[0] + best[1] + best[2]
  return best.map((k) => k / count)
}

// Start at the security strategy. Try a response to this rival's past
// choices in the same role. Limit the change against every pure counter
// by the advantage already earned from earlier public reveals.
export function guardedSeal(mask, round, d, seat, counts, credit) {
  const spy = round % 2 === seat
  const root = sealPlan(mask, round, d)
  const { pay, beliefs } = root
  const gain = (x, t, y) => pay[(x === t ? 3 : -1) - (x === y ? 1 : 0)]
  // Smooth a tiny history. Start with equal weights and one extra vote
  // for following a public claim. Only actual rounds can add more.
  const prior = counts.map((n, i) => n + 1 + Number(!i && beliefs[0] !== 1 / 3))
  const rival = prior.map((n) => n / (prior[0] + prior[1] + prior[2]))
  const aim = spy
    ? strongest(symbols.map((x) => mean(beliefs, (t) => mean(rival, (y) => gain(x, t, y)))))
    : symbols.map((t) => strongest(symbols.map((y) => -mean(rival, (x) => gain(x, t, y)))))
  // A Keeper may forecast differently on each of the three seals. A Spy
  // must commit to a single guess across all three possibilities.
  const score = (mix, t) => symbols.map((y) => mean(mix, (x) => gain(x, t, y)))
  const versusSpy = (mix) =>
    symbols.map((x) => -mean(beliefs, (t) => mean(mix[t], (y) => gain(x, t, y))))
  function responses(mix) {
    if (!spy) return versusSpy(mix)
    const matrix = symbols.map((t) => score(mix, t))
    return plans.map((row) => mean(beliefs, (t) => matrix[t][row[t]]))
  }
  const base = spy ? root.spy : root.keeper
  const value = spy ? root.value : -root.value
  const from = responses(base),
    to = responses(aim)
  let fraction = 1
  for (let i = 0; i < from.length; i++) {
    const cost = from[i] - to[i]
    if (cost > 1e-12) fraction = Math.min(fraction, Math.max(0, (credit + from[i] - value) / cost))
  }
  const weights = blend(base, aim, fraction)
  const floor = Math.min(...blend(from, to, fraction))
  function remaining(move, seal) {
    // As Spy, charge the rival for a bad forecast conditional on the
    // revealed seal. As Keeper, average across all seals the Spy could
    // have faced. A lucky guess alone can never create this credit.
    const outcomes = spy ? score(weights, seal) : versusSpy(weights)
    const extra = outcomes[move] - Math.min(...outcomes)
    return Math.max(0, credit + floor - value + extra)
  }
  return { weights, remaining, floor, fraction }
}

const relative = (k, claim) => (k + 3 - (claim < 0 ? 0 : claim)) % 3

export function sealWeights(v, prior = []) {
  const { round, seat } = v
  const spy = round % 2
  const d = v.score[spy] - v.score[1 - spy]
  const claim = v.declaration ?? -1
  // Assume residents generate claims until a round shows otherwise.
  let mask = 3
  for (const [j, row] of prior.entries()) if (row[2] === -1) mask &= ~(1 << (j % 2))
  if (claim === -1) mask &= ~(1 << (1 - spy))
  const root = sealPlan(mask, round, d)
  let weights = seat === spy ? root.spy : root.keeper
  // Earlier saves recorded only two locks per round. They can still use
  // the score strategy. Learn only from complete, consistent reveals.
  if (prior.length === round - 1 && prior.every((row) => row.length === 4 && row[3] >= 0)) {
    const history = [
      [0, 0, 0],
      [0, 0, 0],
    ]
    let credit = 0,
      lead = 0
    for (const [j, row] of prior.entries()) {
      const actor = (j + 1) % 2
      const choice = relative(row[1 - seat], row[2])
      // If the second seat turned out to be silent, the first round was
      // planned under a different model. Carry no credit from that turn.
      if (j > 0 || mask & 2) {
        const plan = guardedSeal(mask, j + 1, lead, seat, history[actor], credit)
        credit = plan.remaining(choice, relative(row[3], row[2]))
      }
      history[actor][choice]++
      lead = -lead - (row[actor] === row[3] ? 3 : -1) + (row[0] === row[1] ? 1 : 0)
    }
    if (lead === d) weights = guardedSeal(mask, round, d, seat, history[spy], credit).weights
  }
  if (seat !== spy) {
    const seal = seals.findIndex((name) => v.hint.includes('True seal ' + name))
    if (seal < 0) return [1 / 3, 1 / 3, 1 / 3]
    weights = weights[relative(seal, claim)]
  }
  return symbols.map((k) => weights[relative(k, claim)])
}
