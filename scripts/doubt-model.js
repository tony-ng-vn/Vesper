// Synthetic Liar's Dice. A policy only indexes its own roll and a public
// cue. A row has 37 weights, with zero denoting a challenge. For each
// private roll, row 0 opens, 1…36 are ordinary responses, 37…66 repeat
// a face and 67…102 answer the opening bid.
import { hands, n, match, trueBid as truth } from './doubt-game.js'
const k = 37,
  f = (r) => ((r - 1) % 6) + 1,
  q = (r) => Math.ceil(r / 6)
export const count = 103
export const next = new Uint8Array(37 * 37)
const modes = Array.from({ length: 37 }, (_, l) => [l])
for (let r = 1; r <= 36; r++) {
  if (r > 6) modes[r].push(r + 30)
  modes[r].push(r + 30 + 36)
  for (let l = 0; l < r; l++)
    next[37 * l + r] = !l ? r + 30 + 36 : l > 0 && (r - l) % 6 === 0 ? r + 30 : r
}
const choices = Uint8Array.from(modes.flat())
export const rank = Uint8Array.from({ length: count }, (_, s) =>
  s <= 36 ? s : s <= 36 + 30 ? s - 30 : s - 36 - 30,
)
export const num = n * count * k
export function flat(p) {
  const out = new Float64Array(num)
  for (let i = 0; i < n; i++)
    for (let s = 0; s < count; s++) {
      const off = (i * k + rank[s]) * k
      out.set(p.subarray(off, off + k), (i * count + s) * k)
    }
  return out
}
export function normalize(a, p) {
  for (let i = 0; i < n; i++)
    for (let s = 0; s < count; s++) {
      const l = rank[s],
        off = (i * count + s) * k
      let sum = a[off]
      for (let r = l + 1; r < k; r++) sum += a[off + r]
      p[off] = l ? (sum ? a[off] / sum : 1 / (k - l)) : 0
      for (let r = l + 1; r < k; r++) p[off + r] = sum ? a[off + r] / sum : 1 / (l ? k - l : k - 1)
    }
}

// Backward induction computes exact expectation for two fixed policies.
// Optional training then propagates reach probabilities in the other
// direction. Each own hand is fixed, hence only the hidden hand needs its
// multiplicity as a weight. Both possible opening seats are included.
// A policy update combines counterfactual action advantages from all
// histories reaching a row. This imperfect-recall update does not have
// a full-game convergence guarantee.
const x = new Float64Array(count),
  y = x.slice(),
  rx = x.slice(),
  ry = x.slice()
export function run(p, rival, d, avg, weight, replies) {
  if (d) d.fill(0)
  if (replies) replies.fill(0)
  let open = 0,
    answer = 0
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const off = (i * n + j) * k
      for (let z = count - 1; z >= 0; z--) {
        const s = choices[z],
          l = rank[s]
        const h = (i * count + s) * k,
          m = (j * count + s) * k
        let a = p[h] * (1 - truth[off + l]),
          b = rival[m] * (1 - truth[off + l])
        for (let r = l + 1; r < k; r++) {
          const dest = next[k * l + r]
          a += p[h + r] * (1 - y[dest])
          b += rival[m + r] * (1 - x[dest])
        }
        x[s] = a
        y[s] = b
        if (replies && l && s === next[l]) {
          const chance = hands[j].ways * rival[j * count * k + l]
          replies[h] += chance * (1 - truth[off + l])
          for (let r = l + 1; r < k; r++) replies[h + r] += chance * (1 - y[next[k * l + r]])
        }
        rx[s] = ry[s] = 0
      }
      open += hands[i].ways * hands[j].ways * x[0]
      answer += hands[i].ways * hands[j].ways * (1 - y[0])
      if (!d) continue
      rx[0] = ry[0] = hands[j].ways
      for (let z = 0; z < count; z++) {
        const s = choices[z],
          l = rank[s]
        const h = (i * count + s) * k,
          m = (j * count + s) * k,
          a = rx[s],
          b = ry[s]
        if (!a && !b) continue
        if (l) {
          d[h] += a * (1 - truth[off + l] - x[s])
          avg[h] += a * weight * p[h]
        }
        for (let r = l + 1; r < k; r++) {
          const dest = next[l * k + r]
          d[h + r] += a * (1 - y[dest] - x[s])
          const v = a * p[h + r],
            w = b * rival[m + r]
          ry[dest] += v
          rx[dest] += w
          avg[h + r] += v * weight
        }
      }
    }
  return match(open / 46656, answer / 46656)
}

// Frozen 7fe15bf resident styles at neutral nerve. Integrating their bid
// probabilities prevents the optimizer from chasing a lucky shuffle.
// Exact continuous independent argmax under the reference policy's uniform jitter.
// Center the integration interval at the strongest raw action. Trim rivals whose
// noise cannot span the gap. Each remaining CDF is piecewise affine in y.
function maxNoise(scores, wiggle) {
  const peak = Math.max(...scores.map((x) => x[1]))
  const costs = scores.map(([r, v]) => [r, (peak - v) / wiggle]).filter(([r, c]) => c < 1)
  const knots = [...new Set([0, ...costs.map((x) => 1 - x[1])])].sort((a, b) => a - b)
  const result = []
  for (const [r, c] of costs) {
    let p = 0
    for (let h = 1; h < knots.length && knots[h] <= 1 - c; h++) {
      const top = knots[h],
        base = knots[h - 1]
      const poly = [1]
      for (const [t, d] of costs)
        if (r !== t && 1 - d >= top) {
          for (let l = poly.length; l > 0; l--) poly[l] = (poly[l] ?? 0) * d + poly[l - 1]
          poly[0] *= d
        }
      for (let l = 0; l < poly.length; l++)
        p += (poly[l] * (top ** (l + 1) - base ** (l + 1))) / (l + 1)
    }
    result.push([r, p])
  }
  return result
}
export function reference(expert, nerve = 0) {
  const probs = new Float64Array(n * k * k)
  for (let i = 0; i < n; i++) {
    const count = hands[i].count
    const freq = (r) => count[f(r)]
    const chance = (r) => [1, 91 / 216, 16 / 216, 1 / 216][Math.max(0, q(r) - freq(r))] || 0
    for (let l = 0; l < k; l++) {
      const idx = (i * k + l) * k
      const raises = Array.from({ length: 36 - l }, (_, j) => l + 1 + j)
      const safe = raises.filter((r) => chance(r) === 1)
      let push = 1
      if (l) {
        const p = chance(l)
        if (!raises.length || !p || (expert && p < 0.1 && !safe.length)) push = 0
        if (p < 0.1) push *= p < 0.01 ? 0 : expert ? 0.08 : 0.24
        if (p < 0.5 && Math.max(...raises.map(chance)) < 0.25) push *= 0.25
      }
      probs[idx] = 1 - push
      if (!push) continue
      const bids =
        expert && safe.length
          ? maxNoise(
              safe.map((r) => [r, r]),
              2.5,
            )
          : maxNoise(
              raises.map((r) => [r, chance(r) - 0.022 * (r - l) + 0.07 * freq(r)]),
              0.2 + nerve * 0.07,
            )
      let mass = 0
      for (const [r, p] of bids) {
        mass += p
        probs[idx + r] = p * push
      }
      if (Math.abs(mass - 1) > 1e-10) throw Error('mass ' + mass)
    }
  }
  return probs
}
export function oneHot(bids) {
  const d = new Float64Array(n * k * k)
  for (let i = 0; i < n * k; i++) d[i * k + bids[i]] = 1
  return d
}
export const experts = flat(reference(true)),
  house = flat(reference(false))

// A best response against a *known* stochastic policy. At each public
// history, keep just the compatible hidden rolls and their relative
// likelihoods. One action must cover all surviving hidden worlds for each
// roll in the responder's own hand. The responder may remember the whole
// sequence even though the resident does not. Floating-point computation.
export function exploit(p, { limit = 80000, replay = false } = {}) {
  const memo = new Map()
  const moves = Array.from({ length: n * count }, (_, j) =>
    Array.from({ length: k - 1 }, (_, r) => [r + 1, p[j * k + r + 1]]).filter(([r, x]) => x > 0),
  )
  const firstCheck = hands.map((_, h) => {
    let end = 1
    for (let s = 1; s < count; s++) if (moves[h * count + s].length) end = Math.max(end, rank[s] + 1)
    return end
  })
  function best(hidden, last) {
    const key = last + ';' + hidden.join()
    let prior = memo.get(key)
    if (prior) return prior
    if (memo.size > limit) throw Error('too many states ' + memo.size)
    const score = new Float64Array(n),
      actions = new Uint8Array(n)
    let end = 1
    for (const [h, w] of hidden) {
      end = Math.max(end, firstCheck[h])
      if (last) for (let i = 0; i < n; i++) score[i] += w * (1 - truth[(i * n + h) * k + last])
    }
    // From end on every hidden hand challenges. The lowest count
    // of each remaining face weakly dominates higher ones of that face.
    const max = Math.min(k - 1, Math.max(last + 1, end) + 5)
    for (let proposal = last + 1; proposal <= max; proposal++) {
      const result = after(hidden, proposal, last)
      for (let i = 0; i < n; i++)
        if (result[i] > score[i] + 1e-14 || (!last && proposal === 1)) {
          score[i] = result[i]
          actions[i] = proposal
        }
    }
    const ret = { score, actions }
    memo.set(key, ret)
    return ret
  }
  function branch(hidden, last, score) {
    const mx = hidden.reduce((v, [h, x]) => Math.max(v, x), 0)
    if (!mx) return
    if (hidden.length === 1) hidden[0][1] = 1
    else for (const e of hidden) e[1] /= mx
    const v = best(hidden, last).score
    for (let i = 0; i < n; i++) score[i] += v[i] * mx
  }
  function after(hidden, proposal, last) {
    const score = new Float64Array(n),
      groups = new Map()
    for (const [h, x] of hidden) {
      const ix = h * count + next[last * k + proposal]
      const w = x * p[ix * k]
      if (w) for (let i = 0; i < n; i++) score[i] += w * truth[(i * n + h) * k + proposal]
      for (const [r, prob] of moves[ix]) {
        if (!groups.has(r)) groups.set(r, [])
        groups.get(r).push([h, x * prob])
      }
    }
    for (const [r, set] of groups) branch(set, r, score)
    return score
  }
  const all = hands.map((h, i) => [i, h.ways])
  const avg = (a) => a.reduce((sum, x, i) => sum + x * hands[i].ways, 0) / 46656
  const root = best(all, 0)
  const result = match(avg(root.score), avg(after(all, 0, 0)))
  if (!replay) return { ...result, nodes: memo.size, opening: [...root.actions] }

  // Execute the counter in a real match. Infer bids from the seat view,
  // remembering only one's own earlier choices and the opposing raises.
  let round = 0,
    history = []
  return (v) => {
    if (v.round !== round) {
      round = v.round
      history = []
    }
    const last = 36 - v.actions.filter((a) => a.id !== 'check').length
    if (last) history.push(last)
    let hidden = all
    for (let i = history.length % 2 ? 0 : 1; i < history.length; i += 2) {
      const state = i ? next[(history[i - 2] || 0) * k + history[i - 1]] : 0
      hidden = hidden
        .map(([h, w]) => [h, w * p[(h * count + state) * k + history[i]]])
        .filter(([, w]) => w > 0)
      const peak = hidden.reduce((m, [, w]) => Math.max(m, w), 0)
      if (!peak) throw Error('Observed a bid outside the model')
      for (const row of hidden) row[1] /= peak
    }
    const roll = v.strip
      .map((d) => d.text)
      .sort()
      .join('')
    const i = hands.findIndex((h) => h.dice.join('') === roll)
    const action = best(hidden, last).actions[i]
    if (action) history.push(action)
    return String(action || 'check')
  }
}
