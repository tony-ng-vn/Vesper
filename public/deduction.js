// Solvers for visible positions only. Each caller supplies a flat projection,
// never a match, record, account or random seed.
const indices = (n) => Array.from({ length: n }, (_, k) => k)
const adjacent = (n) =>
  indices(n * n).map((k) =>
    [k + 1, k - 1, k + n, k - n].filter((j) => j >= 0 && j < n * n && Math.abs((k % n) - (j % n)) <= 1),
  )
const thread = adjacent(5)

// On the open 5×5 board a winning first step is a vertex a maximum
// matching can omit. Afterwards each opposing step has a paired reply.
// An unmatched reachable endpoint would give an augmenting path.
export function pathPairing(open) {
  function pairs(skip) {
    const partner = Array(25).fill(-1)
    function augment(k, visited) {
      for (const j of thread[k]) {
        if (j === skip || !open[j] || visited[j]) continue
        visited[j] = true
        if (partner[j] < 0 || augment(partner[j], visited)) {
          partner[j] = k
          partner[k] = j
          return true
        }
      }
      return false
    }
    let size = 0
    for (let k = 0; k < 25; k += 2) if (k !== skip && open[k] && augment(k, [])) size++
    return { size, partner }
  }
  const all = pairs(-1).size
  return (k) => {
    const { size, partner } = pairs(k)
    const exits = thread[k].filter((j) => open[j])
    return { winning: size === all, exits, partner }
  }
}

// Every 3×3 board has exactly one solution if a tile is pressed at
// most once. Flips commute. Repetition only adds cancelling pairs.
let lights
export function lightPlan(cells) {
  if (cells.length !== 9 || !cells.every((c) => c === '☀' || c === '·')) return []
  if (!lights) {
    const masks = adjacent(3).map((ns, k) => ns.reduce((m, n) => m | (1 << n), 1 << k))
    lights = []
    for (let mask = 0; mask < 512; mask++) {
      let lit = 0
      const presses = []
      for (let i = 0; i < 9; i++)
        if (mask & (1 << i)) {
          lit ^= masks[i]
          presses.push(i)
        }
      lights[lit] = Object.freeze(presses)
    }
  }
  const visible = cells.reduce((m, c, i) => (c === '☀' ? m | (1 << i) : m), 0)
  return lights[visible]
}

// Try the shortest bankable sequence before the longer ones. Digits are
// positions in the remaining hand. A committed operator cannot be changed.
// The optional proof records one witness, not a tree of all arithmetic.
const operations = ['+', '−', '×']
export function formulaPlan(hint, h, expert = true, proof, forced) {
  const match = hint.match(/^Target (\d+)\s+·\s+Total (—|-?\d+)\s*([+−×]?)(?:\s+·\s+(\d) of ([35]))?$/)
  if (!match || !h.length || h.length > 5 || !h.every((x) => Number.isInteger(x) && x >= 1 && x <= 9))
    return
  const [, t, total, op, spent, size] = match
  const used = Number(size || 5) - h.length
  if (used < 0 || (spent != null && used !== Number(spent)) || (total === '—') !== (used === 0)) return
  const target = +t
  if (!Number.isSafeInteger(target) || (total !== '—' && !Number.isSafeInteger(+total))) return
  const value = total === '—' ? 0 : +total,
    pending = total === '—' ? '+' : op
  // A review can hold the chosen first action fixed. Equal digits are
  // interchangeable, but a specific recorded position is still legal.
  const locked = forced == null ? undefined : /^\d$/.test(forced) ? h.indexOf(h[+forced]) : forced
  const minLength = Math.max(pending || (locked != null && locked !== 'bank') ? 1 : 0, 3 - used)
  const maxLength = expert ? h.length : Math.min(h.length, Math.max(2, minLength))
  let first,
    bestDist = Infinity
  function visit(mask, remaining, v, action, initialOp, line, digit) {
    if (!remaining) {
      const d = Math.abs(target - v)
      if (d < bestDist) {
        first = action ?? 'bank'
        bestDist = d
        if (proof) Object.assign(proof, { target, value: v, line, digit })
      }
      return
    }
    let used = 0
    for (let k = 0; k < h.length; k++) {
      const x = h[k]
      if (!(mask & (1 << k)) || used & (1 << x)) continue
      used |= 1 << x
      for (const o of initialOp ? [initialOp] : operations) {
        const firstAction = action ?? (initialOp ? k : o)
        if (locked != null && locked !== firstAction) continue
        const next = o === '×' ? v * x : o === '−' ? v - x : v + x
        const expr = proof ? (line ? line + ' ' + o + ' ' + x : String(x)) : undefined
        visit(mask ^ (1 << k), remaining - 1, next, firstAction, '', expr, digit ?? x)
        if (!bestDist) return
      }
    }
  }
  for (let n = minLength; n <= maxLength && bestDist; n++) {
    const previous = bestDist
    visit((1 << h.length) - 1, n, value, undefined, pending, total === '—' ? '' : total)
    if (proof && size && bestDist < previous) proof.digits = used + n
  }
  return first
}

// The board sizes are fixed. Keep one copy of their unbroken five-square
// lines for both the dealer's draw check and the two-way threat search.
const spans = new Map()
function windows(n) {
  if (spans.has(n)) return spans.get(n)
  const lines = []
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
  ]) {
    const step = dx + n * dy
    for (let k = 0; k < n * n; k++) {
      const x = (k % n) + 4 * dx
      if (x >= 0 && x < n && k + 4 * step < n * n) lines.push({ k, step })
    }
  }
  spans.set(n, lines)
  return lines
}

// Only for alternating placements without captures or covers. A player
// needs an unmixed line and enough remaining turns to fill every gap.
// If both conditions hold, a cooperating rival can play elsewhere.
export function openFive(board, n, next) {
  let free = 0
  for (const p of board) if (p === -1) free++
  const white = Math.floor((free + 1 - next) / 2)
  const black = free - white
  scan: for (const { k, step } of windows(n)) {
    let a = 0,
      b = 0
    for (let j = k; j <= k + 4 * step; j += step) {
      if (board[j] === 0) a++
      if (board[j] === 1) b++
      if (a && b) continue scan
    }
    if ((!b && a + white >= 5) || (!a && b + black >= 5)) return [k, k + 4 * step]
  }
}

// On a five-in-a-row board each unblocked three defines a pair of gaps.
// Playing one threatens the other. Two different windows may point to
// the same gap, so a double threat needs two distinct finishing cells.
// Use after checking both sides for an immediate win.
export function fiveThreats(board, n, seat) {
  const gaps = new Map()
  function connect(a, b) {
    if (!gaps.has(a)) gaps.set(a, new Set())
    gaps.get(a).add(b)
  }
  scan: for (const { k, step } of windows(n)) {
    let a = -1,
      b = -1
    for (let j = k; j <= k + 4 * step; j += step) {
      if (board[j] === seat) continue
      if (board[j] !== -1 || b !== -1) continue scan
      if (a < 0) a = j
      else b = j
    }
    if (b < 0) continue
    connect(a, b)
    connect(b, a)
  }
  // The guest can occupy a gap, or create a threat that forces the
  // rival's fork to double as a block. Neither requires a hidden stone.
  function fork(occupied = -1, forced = -1) {
    for (const [k, ends] of gaps) {
      if (k === occupied || (forced >= 0 && forced !== k)) continue
      if (ends.size - Number(ends.has(occupied)) >= 2)
        return [k, ...[...ends].filter((j) => j !== occupied).slice(0, 2)]
    }
  }
  const finish = (k) => gaps.get(k)?.values().next().value
  return { fork, finish }
}
