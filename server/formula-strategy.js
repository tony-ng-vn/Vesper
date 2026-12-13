// Every score distribution comes from visible offers, the shared target,
// and all possible rival hands with their independent draw probabilities.
import { formulaChart, formulaHandIndex, handRank } from '../public/formula-pairs.js'

export function responses({ base, left, right, weights }) {
  const n = weights.length
  const width = Math.max(...base, ...left, ...right) + 1
  const bucket = () => new Float64Array(width)
  const blockLeft = bucket(),
    blockRight = bucket(),
    addLeft = bucket(),
    addRight = bucket()
  const a = new Float64Array(n),
    b = new Float64Array(n)
  // Replace each bin by the gain against all ranks in this bucket.
  // A smaller rival rank is better for the rival. Equal ranks tie.
  function compare(box, mass, win, loss) {
    let better = 0
    for (let k = 0; k < width; k++) {
      const tie = box[k]
      box[k] = win * (mass - better - tie) - loss * better
      better += tie
    }
  }
  function against(other, win = 1, loss = 1) {
    // For each rival choice, two histograms describe the rival's
    // resulting hand when we match that claim or take the other pair.
    blockLeft.fill(0)
    blockRight.fill(0)
    addLeft.fill(0)
    addRight.fill(0)
    let first = 0
    for (let i = 0; i < n; i++) {
      const x = weights[i] * other[i],
        y = weights[i] - x
      first += x
      blockLeft[base[i]] += x
      blockRight[base[i]] += y
      addLeft[left[i]] += x
      addRight[right[i]] += y
    }
    compare(blockLeft, first, win, loss)
    compare(addLeft, first, win, loss)
    compare(blockRight, 1 - first, win, loss)
    compare(addRight, 1 - first, win, loss)
    for (let i = 0; i < n; i++) {
      a[i] = blockLeft[base[i]] + addRight[left[i]]
      b[i] = blockRight[base[i]] + addLeft[right[i]]
    }
  }
  function value() {
    let score = 0
    for (let i = 0; i < n; i++) score += weights[i] * Math.max(a[i], b[i])
    return score
  }
  return { a, b, against, value }
}

// Each hand has two possible claims. Accumulate positive regret for
// each, then use one extra copy of this step's regret to predict the
// next mix. Keep a quadratic-weighted mean of the played strategies.
// Check the residual error by best responses to the finished policies.
function player(n) {
  const array = () => new Float64Array(n)
  const mix = array().fill(0.5),
    avg = array(),
    first = array(),
    second = array()
  let sum = 0
  function update({ a, b }, step) {
    const weight = step * step
    sum += weight
    for (let i = 0; i < n; i++) {
      const p = mix[i],
        d = a[i] - b[i]
      avg[i] += weight * p
      const x = (1 - p) * d,
        y = -p * d
      first[i] = Math.max(0, first[i] + x)
      second[i] = Math.max(0, second[i] + y)
      const l = Math.max(0, first[i] + x),
        r = Math.max(0, second[i] + y)
      mix[i] = l + r > 1e-13 ? l / (l + r) : 0.5
    }
  }
  function policy() {
    return avg.map((x) => x / sum)
  }
  return { mix, update, policy }
}

export function solveOffers(chart, win = 1, loss = 1, steps = 128) {
  const n = chart.weights.length
  const symmetric = win === loss
  const one = player(n),
    two = symmetric ? one : player(n)
  const a = responses(chart),
    b = symmetric ? a : responses(chart)
  for (let k = 1; k <= steps; k++) {
    a.against(two.mix, win, loss)
    if (!symmetric) b.against(one.mix, loss, win)
    one.update(a, k)
    if (!symmetric) two.update(b, k)
  }
  const p = one.policy(),
    q = symmetric ? p : two.policy()
  a.against(q, win, loss)
  if (!symmetric) b.against(p, loss, win)
  const high = a.value(),
    low = -b.value()
  return { p, q, low, high }
}

// At equal scores only a win versus a loss matters by symmetry. With a
// lead of one on the last round, only losing the round changes the result.
// The study bounds that loss chance. A lead with two rounds left makes
// another point worth less than protecting the point already held.
const lossChance = 0.31764
export function stakes(round, margin) {
  if (!margin || Math.abs(margin) > 1) return 1
  return round === 3 ? 0 : lossChance / (1 - lossChance)
}
// This cache key has only public data. Both policies cover every possible
// hand, and neither side's actual digits enter the solver.
const cache = new Map()
export function pairPolicy(target, low, high, ratio) {
  const key = [target, low, high, ratio].join('/')
  let policy = cache.get(key)
  if (!policy) {
    const chart = formulaChart(target, low, high)
    const { p, q } = solveOffers(chart, ratio, 1)
    policy = { p, q }
    if (cache.size >= 128) cache.delete(cache.keys().next().value)
    cache.set(key, policy)
  }
  return policy
}
export function claimPair(v, offer, expert) {
  const { target, low, high } = offer
  const hand = v.strip.map((c) => +c.text)
  const index = formulaHandIndex(hand)
  if (index === undefined) return
  let probability
  if (expert) {
    const margin = v.score[v.seat] - v.score[1 - v.seat]
    const { p, q } = pairPolicy(target, low, high, stakes(v.round, margin))
    probability = (margin < 0 ? q : p)[index]
  } else {
    const a = handRank([...hand, low, low], target)
    const b = handRank([...hand, high, high], target)
    probability = a === b ? 0.5 : a < b ? 1 : 0
  }
  return 'pair' + (Math.random() < probability ? low : high)
}
