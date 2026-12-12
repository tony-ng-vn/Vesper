// All arithmetic and memory tests start from the displayed problem, not the
// engine's answer, solution bits, private number or randomized code.
import { lineTotals } from '../public/patterns.js'
import { best, choose, ids, numbers, range, sum, tiles } from './bots-common.js'
const countries = new Intl.DisplayNames('en', { type: 'region' })
function flagName(glyph) {
  const code = Array.from(glyph, (c) => String.fromCharCode(c.codePointAt(0) - 0x1f1e6 + 65)).join('')
  if (!/^[A-Z]{2}$/.test(code)) return
  return code === 'KR' ? 'Korea' : countries.of(code)
}
function rectangles(a, target) {
  let total = 0
  for (let top = 0; top < 4; top++)
    for (let left = 0; left < 4; left++)
      for (let bottom = top; bottom < 4; bottom++) {
        let s = 0
        for (let col = left; col < 4; col++) {
          for (let row = top; row <= bottom; row++) s += a[row * 4 + col]
          if (s === target) total++
          if (s >= target) break
        }
      }
  return total
}
const magic = []
let square = [8, 1, 6, 3, 5, 7, 4, 9, 2]
for (let i = 0; i < 4; i++) {
  magic.push(square)
  square = square.map((_, k) => square[(k % 3) * 3 + 2 - Math.floor(k / 3)])
}
// The transposed orientations provide the other four symmetries.
magic.push(...magic.map((q) => q.map((_, k) => q[(k % 3) * 3 + Math.floor(k / 3)])))
export function solveQuestion(v) {
  const b = tiles(v),
    n = b.map(Number),
    target = numbers(v.hint)[0]
  switch (v.id) {
    case 'rect':
      return rectangles(n, target)
    case 'cubes':
      return sum(n)
    case 'flags':
      return flagName(b[0])
    case 'word': {
      const key = b.sort().join('')
      return v.actions.find((a) => [...a.label].sort().join('') === key)?.id
    }
    case 'sum':
      return lineTotals(n).filter((x) => x === target).length
    case 'pyramid': {
      const j = b.indexOf('?')
      return n[j + 6] + n[j + 8]
    }
    case 'scale':
      return (n[2] + n[8] - n[5]) / 2
    case 'mirror':
      return 1 + Math.floor(b.findIndex((x, i) => x !== b[i + 5 - 2 * (i % 6)]) / 6)
    case 'difference':
      return b.find((c, j) => b.indexOf(c) < j)
    case 'recall':
      return v.memorize[target - 1]
    case 'tower':
      return (n[3] + numbers(b[2])[0]) * numbers(b[1])[0] - numbers(b[0])[0]
    case 'magic':
      return magic.find((a) => a.every((x, i) => !n[i] || n[i] === x))?.[b.indexOf('?')]
  }
}
function question(v, ctx) {
  const target = String(solveQuestion(v))
  const odds = ctx.expert ? 0.92 : ctx.relaxed ? 0.43 : 0.72
  if (Math.random() < odds) return target
  // On a lapse, prefer a near miss when the answers have a numeric order.
  const others = v.actions.map((a) => a.id).filter((k) => k !== target)
  return Number.isFinite(+target) ? best(others, (k) => -Math.abs(+k - target), 2.5) : choose(others)
}
function pairs(v, { expert }) {
  const allowed = ids(v)
  const seen = new Map()
  for (const line of v.log.slice(0, expert ? 6 : 4)) {
    for (const [, x, y, mark] of line.matchAll(/([A-D])([1-4]) (\S+)/gu))
      seen.set(x.charCodeAt(0) - 65 + 4 * (y - 1), mark)
  }
  const shown = v.cells.find((c) => c.lit)
  const mate = allowed.find(
    (k) =>
      seen.has(k) &&
      (shown
        ? seen.get(k) === shown.text
        : allowed.some((j) => j !== k && seen.get(k) === seen.get(j))),
  )
  return mate ?? choose(allowed.filter((k) => !seen.has(k))) ?? choose(allowed)
}

const taxi = (a, b, n) =>
  Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))
const distances = range(36).map((a) => range(36).map((b) => taxi(a, b, 6)))
// An untouched board has exactly the same distance tree for every hidden
// target. Reuse its scores only. Each seat still breaks ties afresh.
let openingOdds
function hunt(v, { expert }) {
  if (expert && openingOdds && v.actions.length === distances.length)
    return best(v.actions, (a) => openingOdds[a.id]).id
  const revealed = v.cells.flatMap((c, k) => (c.text !== '' ? [[k, +c.text]] : []))
  const valid = ids(v).filter((k) => revealed.every(([j, d]) => distances[k][j] === d))
  if (!expert || valid.length <= 2) return choose(valid)
  // Each miss partitions the shared possibilities. Avoid giving the next
  // guest a unique location. Compare replies recursively over viable probes.
  const memo = new Map()
  function success(set, pick) {
    const partitions = []
    for (const q of set) if (pick !== q) (partitions[distances[pick][q]] ??= []).push(q)
    let losses = 0
    for (const group of partitions)
      if (group) {
        const key = group.join(',')
        if (!memo.has(key))
          memo.set(key, group.length === 1 ? 1 : Math.max(...group.map((k) => success(group, k))))
        losses += group.length * memo.get(key)
      }
    return 1 - losses / set.length
  }
  if (valid.length === distances.length) {
    openingOdds = distances.map((_, k) => success(valid, k))
    return best(valid, (k) => openingOdds[k])
  }
  return best(valid, (k) => success(valid, k))
}

function formula(v, { expert }) {
  const h = v.strip.map((c) => +c.text)
  const [_, t, total, op] = v.hint.match(/Target (\d+)\s+·\s+Total (—|-?\d+)\s*([+−×]?)/) || []
  const target = +t
  const operations = ['+', '−', '×']
  const evaluate = (current, op, next) =>
    op === '×' ? current * next : op === '−' ? current - next : current + next
  // Iterative deepening prefers reaching the target with fewer steps.
  const minLength = Math.max(0, h.length - 2)
  const maxLength = expert ? h.length : Math.min(h.length, Math.max(2, minLength))
  let first,
    bestDist = Infinity
  function visit(mask, remaining, value, action, initialOp) {
    if (!remaining) {
      const d = Math.abs(target - value)
      if (d < bestDist) {
        first = action ?? 'bank'
        bestDist = d
      }
      return
    }
    let used = 0
    for (let k = 0; k < h.length; k++)
      if (mask & (1 << k) && !(used & (1 << h[k]))) {
        used |= 1 << h[k]
        for (const operation of initialOp ? [initialOp] : operations) {
          visit(
            mask ^ (1 << k),
            remaining - 1,
            evaluate(value, operation, h[k]),
            action ?? (initialOp ? k : operation),
            '',
          )
          if (!bestDist) return
        }
      }
  }
  const value = total === '—' ? 0 : +total,
    pending = total === '—' ? '+' : op
  for (let length = Math.max(minLength, pending ? 1 : 0); length <= maxLength && bestDist; length++)
    visit((1 << h.length) - 1, length, value, undefined, pending)
  return first
}

function* sequences(length, range, repeat, chosen = []) {
  if (chosen.length === length) {
    yield chosen
    return
  }
  for (const digit of range)
    if (repeat || !chosen.includes(digit)) yield* sequences(length, range, repeat, [...chosen, digit])
}
const codeBooks = new Map()
function feedback(a, b, strict) {
  let exact = 0,
    count = 0
  for (let k = 0; k < a.length; k++) {
    if (a[k] === b[k]) exact++
    if (strict) continue
    let x = 0,
      y = 0
    for (let j = 0; j < a.length; j++) {
      if (j <= k && a[j] === a[k]) x++
      if (b[j] === a[k]) y++
    }
    if (x <= y) count++
  }
  return 10 * exact + (strict ? 0 : count - exact)
}
function code(v) {
  const order = v.id === 'order',
    current = v.strip.map((c) => +c.text).filter(Boolean)
  if (!codeBooks.has(v.id))
    codeBooks.set(v.id, [
      ...sequences(v.strip.length, order ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6], v.id === 'lock'),
    ])
  const history = v.log.map((line) => {
    const nums = numbers(line)
    const result = order
      ? 10 * nums.pop()
      : 10 * (line.match(/●/g)?.length || 0) + (line.match(/○/g)?.length || 0)
    return [nums, result]
  })
  let possible = codeBooks
    .get(v.id)
    .filter((c) => history.every(([a, n]) => feedback(a, c, order) === n))
  const allowed = possible.filter((c) => current.every((x, i) => c[i] === x))
  if (!allowed.length) return ids(v)[0]
  if (!history.length) {
    const start = v.id === 'lock' ? [1, 2, 3] : allowed[0]
    return start[current.length]
  }
  const move = best(allowed, (c) => {
    const freq = new Uint16Array(55)
    for (const other of possible) freq[feedback(c, other, order)]++
    return -freq.reduce((t, n) => t + n * n, 0)
  })
  return move[current.length]
}
const flips = range(9).map((k) =>
  sum(
    range(9)
      .filter((j) => taxi(k, j, 3) <= 1)
      .map((j) => 1 << j),
  ),
)
const presses = new Map()
for (let mask = 0; mask < 512; mask++) {
  const moves = range(9).filter((k) => mask & (1 << k))
  presses.set(
    moves.reduce((lit, k) => lit ^ flips[k], 0),
    moves,
  )
}
function lights(v) {
  const visible = sum(v.cells.map((c, k) => (c.text === '☀' ? 1 << k : 0)))
  return choose(presses.get(visible) || [])
}
function pathToExit(v) {
  const board = tiles(v)
  const stars = v.id === 'constellation',
    route = v.id === 'route'
  const pos = stars || route ? v.cells.findIndex((c) => c.lit) : board.indexOf('♟')
  const end = stars ? (v.seat ? 24 : 19) : board.length - 1
  const queue = [pos],
    steps = new Map([[pos, null]])
  const cells = range(board.length)
  for (const current of queue) {
    const moves = cells.filter((j) => {
      if (steps.has(j)) return false
      if (route)
        return (
          (j % 6 === current % 6 || Math.floor(j / 6) === Math.floor(current / 6)) &&
          taxi(current, j, 6) === +board[current]
        )
      return (!board[j] || j === end) && taxi(current, j, 5) === 1
    })
    for (const k of moves) {
      steps.set(k, current === pos ? k : steps.get(current))
      if (k === end) return steps.get(k)
      queue.push(k)
    }
  }
  return route && v.actions.some((a) => a.id === 'undo') ? 'undo' : choose(ids(v))
}
const leaps = range(25).map((a) =>
  range(25).filter((b) => {
    const dx = (a % 5) - (b % 5),
      dy = Math.floor(a / 5) - Math.floor(b / 5)
    return dx * dx + dy * dy === 5
  }),
)
function tour(v) {
  const board = tiles(v),
    already = board.reduce((m, x, i) => (x ? m | (1 << i) : m), 0)
  const options = ids(v),
    depth = 25 - board.filter(Boolean).length
  let budget = 15000
  function next(moves, mask, n) {
    if (--budget < 0) return
    const ordered = moves
      .map((k) => [k, leaps[k].filter((j) => !(mask & (1 << j)))])
      .sort((a, b) => a[1].length - b[1].length)
    for (const [k, choices] of ordered) {
      if (n === 1 || next(choices, mask | (1 << k), n - 1) !== undefined) return k
      if (budget < 0) return
    }
  }
  return next(options, already, depth) ?? choose(options)
}
function seven(v) {
  const board = tiles(v).map(Number)
  const goal = range(49).map(
    (k) => 1 + 7 * ((Math.floor(k / 7) + k + 4) % 7) + ((Math.floor(k / 7) + 2 * k + 1) % 7),
  )
  const first = v.cells.findIndex((c) => c.lit)
  return first < 0 ? goal.findIndex((x, i) => x !== board[i]) : board.indexOf(goal[first])
}
export function puzzle(v, ctx) {
  switch (v.id) {
    case 'pairs':
      return pairs(v, ctx)
    case 'hunt':
      return hunt(v, ctx)
    case 'oracle': {
      const possible = ids(v)
      // With three candidates a direct guess can finish this turn. Guessing
      // twice covers two candidates, exactly as many as asking then guessing.
      if (possible.length <= (ctx.expert ? 3 : 2) || v.round >= 23) return choose(possible)
      // Different questions can give equally informative partitions. Use
      // the seat's candidate list, never either player's private number.
      const tests = [
        (k) => k <= possible[Math.floor((possible.length - 1) / 2)],
        (k) => k % 2 === 0,
        (k) => k % 3 === 0,
        (k) => [2, 3, 5, 7, 11, 13, 17, 19, 23].includes(k),
      ]
      const available = range(4).filter(
        (j) => Math.abs(2 * possible.filter(tests[j]).length - possible.length) <= 1,
      )
      return 'q' + choose(available)
    }
    case 'formula':
      return formula(v, ctx)
    case 'cipher':
    case 'lock':
    case 'order':
      return code(v)
    case 'relay':
    case 'eclipse':
      return lights(v)
    case 'maze':
    case 'route':
    case 'constellation':
      return pathToExit(v)
    case 'tour':
      return tour(v)
    case 'seven':
      return seven(v)
    default:
      if (v.of === 5 && v.cells) return question(v, ctx)
  }
}
