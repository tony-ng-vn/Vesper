// Each orientation is written top / north / east. Rolling right brings
// the west face up, and rolling down brings the north face up.
export const rollHouseDepth = 4
export const dieFaces = (d) => [Math.floor(d / 100), Math.floor(d / 10) % 10, d % 10]

const nodes = new Map()
function route(at, code) {
  const key = 1000 * at + code
  if (nodes.has(key)) return nodes.get(key)
  const [top, n, e] = dieFaces(code)
  const next = []
  if (at % 5 < 4) next.push(route(at + 1, (7 - e) * 100 + n * 10 + top))
  if (at < 20) next.push(route(at + 5, n * 100 + (7 - top) * 10 + e))
  const node = { at, code, top, bit: 1 << at, next }
  nodes.set(key, node)
  return node
}

const orientations = new Set()
function visit(d) {
  if (orientations.has(d)) return
  orientations.add(d)
  for (const child of route(0, d).next) visit(child.code)
}
visit(123)
export const dieCodes = Object.freeze([...orientations].sort((a, b) => a - b))

export function courseMoves({ at, dice }, seat = 0) {
  return route(at[seat], dice[seat]).next
}

export function rollGain(at, tops, gold) {
  const a = tops[0] * (gold.includes(at[0]) ? 2 : 1)
  const b = tops[1] * (gold.includes(at[1]) ? 2 : 1)
  if (at[0] !== at[1] || a === b) return [a, b]
  return a < b ? [a + b, 0] : [0, a + b]
}

// Evaluate only the lead inside the search, avoiding transient pairs
// of score arrays. Two dice on the same square get the same multiplier.
function change(x, y, mask) {
  const a = mask & x.bit ? x.top * 2 : x.top
  const b = mask & y.bit ? y.top * 2 : y.top
  if (x.at !== y.at || a === b) return a - b
  return a < b ? a + b : -a - b
}

const eps = 1e-12
function value(a, b, c, d) {
  const low = Math.max(Math.min(a, b), Math.min(c, d))
  const high = Math.min(Math.max(a, c), Math.max(b, d))
  if (high - low < eps) return low
  return (a * d - b * c) / (a - b - c + d)
}

// Rows and columns each have one or two possible destinations.
// If a die is at the edge, repeat its sole choice in the matrix.
function visitPair(x, y, lead, mask, depth) {
  if (x.at === 24) return Math.sign(lead)
  if (!depth) return lead
  const u = x.next[0],
    v = x.next[1],
    l = y.next[0],
    r = y.next[1]
  const a = visitPair(u, l, lead + change(u, l, mask), mask, depth - 1)
  const b = r ? visitPair(u, r, lead + change(u, r, mask), mask, depth - 1) : a
  if (!v) return Math.min(a, b)
  const c = visitPair(v, l, lead + change(v, l, mask), mask, depth - 1)
  if (!r) return Math.max(a, c)
  const d = visitPair(v, r, lead + change(v, r, mask), mask, depth - 1)
  return value(a, b, c, d)
}

const pair = (a, f) => Array.isArray(a) && a.length === 2 && a.every(f)
const step = (k) => (k % 5) + Math.floor(k / 5)
function valid(course) {
  const { at, dice, gold } = course || {}
  return (
    pair(at, (k) => Number.isInteger(k) && k >= 0 && k < 24) &&
    step(at[0]) === step(at[1]) &&
    pair(dice, (k) => orientations.has(k)) &&
    Array.isArray(gold) &&
    (gold.length === 2 || gold.length === 1) &&
    gold.every((k) => Number.isInteger(k) && k > 0 && k < 24) &&
    gold[0] !== gold[1]
  )
}
function pure(a, b) {
  return Math.abs(a - b) < eps ? 0.5 : Number(a > b)
}

// The value is wins minus losses at the full horizon. On a shorter
// House search, an unfinished leaf instead values its score margin.
// In a saddle point choose either pure guarantee with equal probability
// when both suffice. Otherwise use the unique equalising frequencies.
export function rollPlan(course, margin, depth = 8) {
  if (!valid(course) || !Number.isInteger(margin) || !Number.isInteger(depth) || depth < 1) return
  const [x, y] = courseMoves(course, 0),
    [u, v] = courseMoves(course, 1)
  const [j, k = j] = course.gold
  const mask = (1 << j) | (1 << k)
  const payoff = (r, s) => visitPair(r, s, margin + change(r, s, mask), mask, depth - 1)
  const a = payoff(x, u),
    b = v ? payoff(x, v) : a,
    c = y ? payoff(y, u) : a,
    d = !y ? b : !v ? c : payoff(y, v)
  const low = Math.max(Math.min(a, b), Math.min(c, d))
  const high = Math.min(Math.max(a, c), Math.max(b, d))
  const mixed = high - low >= eps
  const den = a - b - c + d
  const p = !y ? 1 : mixed ? (d - c) / den : pure(Math.min(a, b), Math.min(c, d))
  const q = !v ? 1 : mixed ? (d - b) / den : pure(Math.max(b, d), Math.max(a, c))
  return {
    rows: y ? [x.at, y.at] : [x.at],
    cols: v ? [u.at, v.at] : [u.at],
    payoffs: [a, b, c, d],
    p,
    q,
    mixed,
    value: value(a, b, c, d),
  }
}
