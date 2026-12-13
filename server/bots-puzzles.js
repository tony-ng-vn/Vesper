import { pairOffer } from '../public/formula-pairs.js'
import { claimPair } from './formula-strategy.js'
import { twinRisk } from '../public/twins.js'
import { lanternPlan } from '../public/lantern.js'
import { formulaPlan, lightPlan } from '../public/deduction.js'
// All arithmetic and memory tests start from the displayed problem, not the
// engine's answer, solution bits, private number or randomized code.
import { lineTotals, seenTiles, oracleTests } from '../public/patterns.js'
import { nextProbe } from '../public/code-probes.js'
import { starEnds, starRoutes } from '../public/stars.js'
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
function pairs(v, { expert, relaxed, prior }) {
  const allowed = ids(v)
  const seen = expert ? seenTiles(v.log, prior) : seenTiles(v.log.slice(0, relaxed ? 2 : 5))
  const shown = v.cells.find((c) => c.lit)
  const mate = allowed.find(
    (k) =>
      seen.has(k) &&
      (shown
        ? seen.get(k) === shown.text
        : allowed.some((j) => j !== k && seen.get(k) === seen.get(j))),
  )
  if (mate != null) return mate
  if (expert && shown) {
    const risk = twinRisk(allowed, seen, v.cells.indexOf(shown), shown.text, v.score, v.seat, v.round)
    if (risk) return choose(risk.known)
  }
  return choose(allowed.filter((k) => !seen.has(k))) ?? choose(allowed)
}

const taxi = (a, b, n) => Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))
function hunt(v, { expert }) {
  const plan = lanternPlan(tiles(v))
  if (plan) return choose(expert ? plan.picks : plan.possible)
}

function pathToExit(v) {
  const board = tiles(v)
  const stars = v.id === 'constellation',
    route = v.id === 'route'
  const pos = stars || route ? v.cells.findIndex((c) => c.lit) : board.indexOf('♟')
  const end = stars ? starEnds(board)[v.seat ? 3 : 1] : board.length - 1
  if (stars && !v.seat) {
    // A shortest sun path can leave the partner no route at all. Compare
    // complete pairs. On equal length favour more ways to finish.
    const routes = starRoutes(board, pos, 0)
    const viable = ids(v).filter((k) => routes[k]?.count)
    if (viable.length)
      return viable.sort(
        (a, b) => routes[a].steps - routes[b].steps || routes[b].count - routes[a].count,
      )[0]
  }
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
      const tests = oracleTests(possible)
      const available = range(4).filter((j) => {
        const yes = possible.filter(tests[j][1]).length
        return ctx.relaxed ? yes > 0 && yes < possible.length : Math.abs(2 * yes - possible.length) <= 1
      })
      return 'q' + choose(available)
    }
    case 'formula': {
      const offer = pairOffer(
        v.hint,
        v.actions.map((a) => a.id),
      )
      if (offer) return claimPair(v, offer, ctx.expert)
      return formulaPlan(
        v.hint,
        v.strip.map((c) => +c.text),
        ctx.expert,
      )
    }
    case 'cipher':
    case 'lock':
    case 'order':
      return nextProbe(v)
    case 'relay':
    case 'eclipse':
      return choose(lightPlan(tiles(v)))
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
