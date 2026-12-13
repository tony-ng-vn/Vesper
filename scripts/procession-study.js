import assert from 'node:assert/strict'
import { rankPayoffs } from '../server/bots-duels.js'
import { mixture } from '../server/bots-mix.js'
import { firstRisk, maxRisk, streak, procession } from '../server/procession.js'

const progress = (...s) => {
  if (process.argv.includes('--progress')) console.error(...s)
}
const close = (x, y) => assert(Math.abs(x - y) < 1e-8, x + ' vs ' + y)
function normalize(p) {
  const total = p.reduce((a, b) => a + b, 0)
  close(total, 1)
  return p.map((x) => x / total)
}
const ranks = [1, 2, 3, 4, 5, 6, 7, 8]
const hand = Array.from({ length: 256 }, (_, m) => ranks.filter((x) => m & (1 << (x - 1))))
const key = (a, b, d) => ((a << 8) + b) * 64 + d + 24
const unpack = (id) => [id >> 14, (id >> 6) & 255, (id & 63) - 24]
const gap = (x, y) => (x === y ? 0 : Math.abs(x - y) === 1 ? (x < y ? 3 : -3) : x > y ? 2 : -2)
const after = (a, b, d, x, y) => key(a - 2 ** (x - 1), b - 2 ** (y - 1), d + gap(x, y))
const trend = (g, n) => (g[0] === 9 - n ? 1 : g[n - 1] === n ? -1 : 0)
const input = (g, n) => (trend(g, n) === 1 ? ranks.slice(0, 8 - n) : ranks.slice(n).reverse())
const tracked = (b, n) => n >= 2 && n <= 6 && !!trend(hand[b], n)
// A score difference and two hands describe the rules. The earlier
// policy also needed to know if the opponent had spent its entire
// prefix in order. For two to six cards, a contiguous hand at one end
// can arise with or without such a streak. Store both cases together.
function graph() {
  const sets = Array.from({ length: 9 }, () => new Set())
  const begin = key(255, 255, 0)
  sets[8].add(begin)
  for (let n = 8; n; n--)
    for (const id of sets[n]) {
      const [a, b, d] = unpack(id)
      for (const x of hand[a]) for (const y of hand[b]) sets[n - 1].add(after(a, b, d, x, y))
    }
  let size = 0
  const index = new Int32Array(1 << 22)
  for (const [n, set] of sets.entries())
    for (const id of set) {
      index[id] = ++size
      if (tracked((id >> 6) & 255, n)) size++
    }
  const root = index[begin]
  const old = new Float64Array((size + 1) * 8),
    house = old.slice()
  const reach = new Int32Array((size + 1) * 64)
  const early = new Float64Array(size + 1)
  const metadata = new Int32Array(size + 1)
  const hCache = new Map(),
    oCache = new Map()
  for (const [n, set] of sets.entries()) {
    progress(n, set.size)
    for (const id of set) {
      const [a, b, d] = unpack(id),
        h = hand[a],
        g = hand[b],
        s = index[id]
      const keep = tracked(b, n)
      // Cache each small subgame as used by the former 32-update
      // recursion. Compare with the original nested calculation below.
      const next = h.map((x) => g.map((y) => index[after(a, b, d, x, y)]))
      let matrix
      if (n === 2) matrix = rankPayoffs(h, g, d, 0, true, true)
      if (n === 3 || n === 4) matrix = next.map((r) => r.map((u) => early[u]))
      if (n === 2 || n === 3) early[s] = mixture(matrix, 32).value
      for (let mode = 0; mode <= Number(keep); mode++) {
        const node = s + mode
        metadata[node] = id
        const t = mode || n === 7 ? trend(g, n) : 0
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const child = next[i][j]
            assert(child > 0 && child < node)
            const passed = n > 2 && ((t === 1 && j === 0) || (t === -1 && j === n - 1))
            reach[node * 64 + i * 8 + j] = child + Number(passed)
          }
        if (n === 0) continue
        if (n === 1) {
          old[node * 8] = house[node * 8] = 1
          continue
        }
        const mask = a * 256 + b
        if (!hCache.has(mask)) hCache.set(mask, mixture(rankPayoffs(h, g, 0, 0, false, true)).policy)
        house.set(normalize(hCache.get(mask)), node * 8)
        let policy
        if (n > 4) {
          const k = mask * 2 + mode
          if (!oCache.has(k))
            oCache.set(k, mixture(rankPayoffs(h, g, 0, 0, true, true, mode ? input(g, n) : [])).policy)
          policy = oCache.get(k)
        } else {
          let payoff = matrix
          if (mode) {
            const weight = 0.72
            payoff = matrix.map((row) =>
              row.map((v) => v * (1 - weight) + (t === 1 ? row[0] : row.at(-1)) * weight),
            )
          }
          if (id % 257 === 0)
            assert.deepEqual(payoff, rankPayoffs(h, g, d, 0, true, true, mode ? input(g, n) : []))
          policy = mixture(payoff).policy
        }
        old.set(normalize(policy), node * 8)
      }
    }
  }
  return { size, root, states: sets.map((s) => s.size), index, metadata, reach, old, house }
}
const pack = (a) => Array.from(a)
// A reply can depend on all earlier public pairs and the known
// decision policy, never on the current private sample.
function counter({ size, root, metadata, reach }, p) {
  const low = new Float64Array(size + 1),
    high = low.slice(),
    uniform = low.slice(),
    choice = new Int8Array(size + 1)
  const floor = [],
    ceiling = [],
    opening = []
  for (let k = 1; k <= size; k++) {
    const [a, b, d] = unpack(metadata[k])
    const n = hand[a].length
    if (!n) {
      low[k] = high[k] = uniform[k] = 0.5 + Math.sign(d) * 0.5
      continue
    }
    let worst = 2,
      best = -1,
      probability = 0
    for (let j = 0; j < n; j++) {
      let min = 0,
        max = 0,
        mean = 0
      for (let i = 0; i < n; i++) {
        const u = reach[k * 64 + i * 8 + j]
        const w = p[k * 8 + i]
        min += w * low[u]
        max += w * high[u]
        mean += w * uniform[u]
      }
      if (k === root) {
        floor.push(min)
        ceiling.push(max)
      }
      if (min < worst) {
        worst = min
        choice[k] = j
      }
      best = Math.max(best, max)
      probability += mean / n
    }
    low[k] = worst
    high[k] = best
    uniform[k] = probability
  }
  assert(Math.abs(uniform[root] - 0.5) < 1e-8)
  let k = root
  while (true) {
    const [a, b, d] = unpack(metadata[k]),
      h = hand[a],
      g = hand[b],
      n = h.length
    if (!n) {
      opening.push({ d })
      break
    }
    const odds = pack(p.slice(k * 8, k * 8 + n))
    const max = odds.indexOf(Math.max(...odds)),
      j = choice[k]
    opening.push({ h: h.join(''), g: g.join(''), d, odds, x: h[max], y: g[j], points: low[k] })
    k = reach[k * 64 + max * 8 + j]
  }
  return {
    low: low[root],
    high: high[root],
    uniform: uniform[root],
    floor,
    ceiling,
    mostLikelyPath: opening,
  }
}
// Forward probabilities for all 8! fixed rival orders. Share common
// prefixes. When two cards remain the final pair is forced.
function scan({ size, root, metadata, reach }, p) {
  const mass = Array.from({ length: 9 }, () => new Float64Array(size + 1))
  const live = Array.from({ length: 9 }, () => new Int32Array(size + 1))
  const orders = []
  mass[8][root] = 1
  live[8][0] = root
  function walk(b, n, count, prefix) {
    const active = live[n],
      m = mass[n]
    const child = live[n - 1],
      r = mass[n - 1],
      g = hand[b]
    for (let j = 0; j < n; j++) {
      let total = 0,
        points = 0
      const word = prefix + g[j]
      for (let ix = 0; ix < count; ix++) {
        const k = active[ix],
          prob = m[k]
        const at = k * 64 + j
        for (let i = 0; i < n; i++) {
          const w = p[k * 8 + i]
          if (!w) continue
          const next = reach[at + i * 8]
          if (n === 2) {
            const terminal = reach[next * 64]
            const d = (metadata[terminal] & 63) - 24
            points += prob * w * (Math.sign(d) + 1) * 0.5
          } else {
            if (!r[next]) child[total++] = next
            r[next] += prob * w
          }
        }
      }
      if (n === 2) orders.push({ order: word + g[1 - j], points })
      else {
        walk(b - 2 ** (g[j] - 1), n - 1, total, word)
        for (let i = 0; i < total; i++) r[child[i]] = 0
      }
    }
  }
  walk(255, 8, 1, '')
  assert.equal(orders.length, 40320)
  assert(Math.abs(orders.reduce((v, x) => v + x.points, 0) / 40320 - 0.5) < 1e-8)
  orders.sort((a, b) => a.points - b.points)
  return orders
}
// Shuffle values computed independently of the table player. Order
// my remaining hand from left to right and average every rival reply.
// Check each alternative first rank and the reverse orientation.
function shuffled({ size, metadata, reach }) {
  const out = new Float64Array(size + 1)
  for (let k = 1; k <= size; k++) {
    const [a, , d] = unpack(metadata[k])
    const n = hand[a].length
    if (!n) out[k] = (1 + Math.sign(d)) / 2
    else {
      for (let j = 0; j < n; j++) out[k] += out[reach[64 * k + j]] / n
      for (let i = 0; i < n; i++) {
        let row = 0,
          col = 0
        for (let j = 0; j < n; j++) {
          row += out[reach[64 * k + 8 * i + j]] / n
          col += out[reach[64 * k + 8 * j + i]] / n
        }
        close(row, out[k])
        close(col, out[k])
      }
    }
  }
  return out
}
function oldAgainstHouse({ size, index, metadata, reach, old, house }) {
  const out = new Float64Array(size + 1)
  for (let k = 1; k <= size; k++) {
    const [a, b, d] = unpack(metadata[k]),
      n = hand[a].length
    if (!n) out[k] = (1 + Math.sign(d)) / 2
    else {
      const opponent = index[key(b, a, -d)]
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          out[k] += old[8 * k + i] * house[8 * opponent + j] * out[reach[k * 64 + i * 8 + j]]
    }
  }
  return out[size]
}

// The new policy can depend on the order of both hands. Retain every
// history through the first broken prediction, including zero-probability
// play. Once the streak breaks the rest is uniformly shuffled. A single
// number then suffices against any continuation, even an adaptive one.
function assess(board, fair, start, cap, verify = false) {
  const { root, index, metadata, reach, house, old } = board
  const classes = new Map()
  let visited = 0,
    biggestLoss = 0,
    worstTurn = 0
  const byRound = Array(9).fill(0)
  const onTrack = (cards) =>
    cards.length >= 2 && (cards.every((x, k) => x === k + 1) || cards.every((x, k) => x === 8 - k))
  function walk(node, ours, theirs, budget, weight) {
    const [a, b, d] = unpack(metadata[node]),
      h = hand[a],
      g = hand[b],
      n = h.length
    const rival = index[key(b, a, -d)] + Number(onTrack(ours))
    const target = theirs[0] === 1 ? 0 : n - 1
    const choice =
      n > 6 ? { policy: new Float64Array(n).fill(1 / n), earned: 0 } : streak(h, g, d, target, budget)
    const p = normalize(choice.policy)
    if (verify) {
      const actual = procession(h, g, d, ours, theirs)
      p.forEach((x, i) => close(x, actual[i]))
    }
    visited++
    byRound[9 - n]++
    let low = 1,
      high = 0,
      againstHouse = 0,
      againstEarlier = 0
    for (let j = 0; j < n; j++) {
      const continuing = n > 2 && (n === 8 ? j === 0 || j === 7 : j === target)
      const prefix = theirs.join('') + g[j]
      let average = 0,
        down = 0,
        up = 0,
        peer = 0,
        regular = 0
      for (let i = 0; i < n; i++) {
        const k = reach[64 * node + 8 * i + j]
        average += p[i] * fair[k]
        if (continuing) {
          const child = walk(
            k,
            [...ours, h[i]],
            [...theirs, g[j]],
            Math.min(cap, budget + choice.earned),
            weight * p[i],
          )
          down += p[i] * child.low
          up += p[i] * child.high
          peer += p[i] * child.againstEarlier
          regular += p[i] * child.againstHouse
        } else if (verify && n > 2 && i === 0) {
          const [l, r, e] = unpack(metadata[k])
          const after = procession(hand[l], hand[r], e, [...ours, h[i]], [...theirs, g[j]])
          for (const q of after) close(q, 1 / (n - 1))
        }
      }
      if (n <= 6 && j === target) close(average - fair[node], choice.earned)
      if (!continuing) {
        down = up = peer = regular = average
        classes.set(prefix, (classes.get(prefix) || 0) + weight * average)
      }
      low = Math.min(low, down)
      high = Math.max(high, up)
      againstEarlier += peer * old[8 * rival + j]
      againstHouse += regular * house[8 * rival + j]
      worstTurn = Math.max(worstTurn, fair[node] - average)
    }
    biggestLoss = Math.max(biggestLoss, fair[node] - low)
    assert(fair[node] - low <= budget + 1e-8)
    return { low, high, againstHouse, againstEarlier }
  }
  const result = walk(root, [], [], start, 1)
  const score = (order) => {
    for (let n = 1; n <= 7; n++)
      if (classes.has(order.slice(0, n))) return classes.get(order.slice(0, n))
    throw Error('Missing order ' + order)
  }
  return { start, cap, visited, byRound, worstTurn, biggestLoss, ...result, classes, score }
}

function describe(orders) {
  const round = 1e-8
  const fewer = orders.filter((o) => o.points < 0.5 - round).length
  const more = orders.filter((o) => o.points > 0.5 + round).length
  const ties = orders.length - fewer - more
  close(orders.reduce((s, o) => s + o.points, 0) / 40320, 0.5)
  const markers = ['12345678', '87654321', '87635214', '87635412', '12348765', '87651234', '12436587']
  return {
    fewer,
    ties,
    more,
    worst: orders.slice(0, 4),
    best: orders.slice(-4),
    markers: markers.map((order) => orders.find((o) => o.order === order)),
  }
}
const board = graph()
const neutral = shuffled(board)
const previous = counter(board, board.old)
const fixed = scan(board, board.old)
const oldPoints = oldAgainstHouse(board)
progress('Earlier Expert', previous.low, oldPoints)
const variants = []
for (const [start, cap] of [
  [0.02, 0.02],
  [0.01, 0.2],
  [0.04, 0.2],
  [0.02, 1],
]) {
  const alt = assess(board, neutral, start, cap)
  variants.push({
    start,
    cap,
    low: alt.low,
    rising: alt.score('12345678'),
    falling: alt.score('87654321'),
    break: alt.score('87635214'),
    worstTurn: alt.worstTurn,
  })
  progress('Cost limit', start, 'cap', cap, alt.low)
}
const { classes, score, ...current } = assess(board, neutral, firstRisk, maxRisk, true)
const guarded = fixed
  .map(({ order }) => ({ order, points: score(order) }))
  .sort((a, b) =>
    Math.abs(a.points - b.points) < 1e-13 ? Number(a.order) - Number(b.order) : a.points - b.points,
  )
const report = {
  states: board.states,
  nodes: board.size,
  earlier: { ...previous, againstHouse: oldPoints, orders: describe(fixed) },
  current: { ...current, orders: describe(guarded), firstBreak: Object.fromEntries(classes) },
  variants,
}
assert(current.low >= 0.5 - firstRisk - 1e-8)
assert(current.biggestLoss <= maxRisk + 1e-8 && current.worstTurn <= maxRisk + 1e-8)
console.log(JSON.stringify(report, (_, x) => (typeof x === 'number' ? +x.toPrecision(10) : x), 2))
