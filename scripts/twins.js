// Perfect public recall for Twins. Count a win as 1, a tie as 0 and a
// loss as -1, before converting to win plus half-draw points for display.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { seenTiles } from '../public/patterns.js'
import { start, view, play, bot } from '../server/games.js'
import { keyed, options } from './bot-tools.js'

const factorial = [1]
for (let k = 1; k <= 16; k++) factorial.push(k * factorial.at(-1))

// u complete unknown pairs, s known singles and p complete known pairs.
// m = 2u+s unknown positions are exchangeable under perfect public memory.
// Multiply payoffs by m! so a new flip multiplies a child's scaled value
// by the number of cards giving that result. 16! fits a safe JS integer.
// d is the current score lead. r counts attempts, each with two flips.
// Free permits any move, greedy always plays the first available class.
// Progress forbids only misses with two known tiles. Collect additionally
// takes any known pair and otherwise opens an unseen tile.
export function twinSolver(rules = ['free', 'free']) {
  const memo = new Map()
  function solve(u, s, p, d, r, seat, inspect) {
    const m = 2 * u + s
    const rule = rules[seat]
    if (!r || !(u + s + p)) return Math.sign(d) * factorial[m]
    const key = ((((r * 9 + u) * 9 + s) * 9 + p) * 17 + d + 8) * 2 + seat
    if (!inspect && memo.has(key)) return memo.get(key)
    const pass = (a, b, c) => -solve(a, b, c, -d, r - 1, 1 - seat)
    const take = (a, b, c) => solve(a, b, c, d + 1, r - 1, seat)
    // Here the first card is already included in the seen counts. With a
    // known mate one can take the pair. A miss gives the next player all
    // the same evidence, including any other newly revealed pair.
    function second(u, s, p, mate, newTile) {
      const options = {}
      if (mate) options.match = take(u, s, p - 1)
      if (2 * u + s > 0) {
        const other = s - Number(!mate)
        let wins = mate ? 0 : take(u, s - 1, p)
        if (other) wins += other * pass(u, s - 1, p + 1)
        if (u) wins += 2 * u * pass(u - 1, s + 1, p)
        options.unknown = wins
      }
      if ((rule === 'free' || rule === 'greedy' || newTile) && s + 2 * p > 1 + Number(mate))
        options.pass = pass(u, s, p)
      return options
    }
    // Greedy choices go in preferred order: match, reveal, known miss.
    const pick = (choices, opening = false) => {
      if (rule === 'greedy' || (rule === 'collect' && (opening || choices.match != null)))
        return Object.values(choices)[0]
      return Math.max(...Object.values(choices))
    }
    const first = {}
    if (p) first.pair = pick(second(u, s, p, true, false))
    if (m) {
      let wins = 0
      if (s) wins += s * pick(second(u, s - 1, p + 1, true, true))
      if (u) wins += 2 * u * pick(second(u - 1, s + 1, p, false, true))
      first.unknown = wins
    }
    if (s) first.single = pick(second(u, s, p, false, false))
    if (inspect) {
      inspect.first = first
      if (p) inspect.pair = second(u, s, p, true, inspect.newTile)
      if (s) inspect.single = second(u, s, p, false, inspect.newTile)
    }
    const value = pick(first, true)
    assert(Number.isSafeInteger(value) && Math.abs(value) <= factorial[m])
    memo.set(key, value)
    return value
  }
  function assess(u, s, p, d, r, seat = 0, newTile = false) {
    const choices = { newTile }
    const scale = factorial[2 * u + s]
    const value = solve(u, s, p, d, r, seat, choices)
    return { value, scale, points: (1 + value / scale) / 2, choices }
  }
  return { assess, states: () => memo.size }
}

// Independent forward probability accounting under two identical rules.
// Prefer a match, then a reveal, when several actions have equal value.
// A different tie break can change duration without changing payoffs.
export function twinDuration(rule, solver) {
  const memo = new Map()
  function visit(u, s, p, d, r, seat) {
    const key = [u, s, p, d, r, seat].join()
    if (memo.has(key)) return memo.get(key)
    if (!r || !(u + s + p))
      return [(1 + (seat ? -1 : 1) * Math.sign(d)) / 2, 0, 0, 0, Number(!!(u + s + p)), Number(!d)]
    const result = [0, 1, 0, 0, 0, 0]
    function step(a, b, c, hit, w) {
      const next = hit ? visit(a, b, c, d + 1, r - 1, seat) : visit(a, b, c, -d, r - 1, 1 - seat)
      for (let j = 0; j < next.length; j++) result[j] += w * next[j]
    }
    function pick(a, b, c, stage, fresh) {
      const values = solver.assess(a, b, c, d, r, seat, fresh).choices[stage]
      const kinds = Object.keys(values)
      if (rule === 'greedy' || (rule === 'collect' && stage !== 'single')) return kinds[0]
      return kinds.reduce((x, y) => (values[y] > values[x] ? y : x))
    }
    function second(a, b, c, mate, fresh, w) {
      const action = pick(a, b, c, mate ? 'pair' : 'single', fresh)
      if (action === 'match') step(a, b, c - 1, true, w)
      else if (action === 'pass') {
        result[fresh ? 2 : 3] += w
        step(a, b, c, false, w)
      } else {
        const m = 2 * a + b
        assert(m > 0)
        if (!mate) step(a, b - 1, c, true, w / m)
        if (b > Number(!mate)) step(a, b - 1, c + 1, false, (w * (b - Number(!mate))) / m)
        if (a) step(a - 1, b + 1, c, false, (w * 2 * a) / m)
      }
    }
    const first = pick(u, s, p, 'first', false)
    if (first === 'pair') second(u, s, p, true, false, 1)
    else if (first === 'single') second(u, s, p, false, false, 1)
    else {
      const m = 2 * u + s
      if (u) second(u - 1, s + 1, p, false, true, (2 * u) / m)
      if (s) second(u, s - 1, p + 1, true, true, s / m)
    }
    memo.set(key, result)
    return result
  }
  const [points, attempts, withheld, repeated, capped, draw] = visit(8, 0, 0, 0, 90, 0)
  return { points, attempts, withheld, repeated, capped, draw }
}

export function twinPlay(count, seed) {
  assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(seed))
  const saved = Math.random
  const results = {}
  try {
    for (const seats of [
      ['expert', 'expert'],
      ['expert', 'house'],
      ['house', 'expert'],
    ]) {
      let max = 0,
        caps = 0,
        total = 0,
        withheld = 0,
        missed = 0
      const outcomes = [0, 0, 0]
      for (let trial = 0; trial < count; trial++) {
        const stream = (tag) => keyed([seed, 'pairs', trial, tag])
        Math.random = stream('deal')
        const s = start('pairs', ['North', 'South'])
        const rolls = [stream(0), stream(1)]
        const known = new Map()
        let attempts = 0
        while (!s.over) {
          const i = s.turn
          Math.random = rolls[i]
          const v = view(s, i)
          const id = bot(s, i, seats[i])
          const first = v.cells.findIndex((c) => c.lit)
          const before = s.score[i]
          assert(play(s, i, id))
          if (first < 0) continue
          attempts++
          if (seats[i] === 'expert') {
            const hidden = !known.has(first)
            const mate = v.actions.some((a) => known.get(+a.id) === v.cells[first].text)
            if (s.score[i] === before) {
              assert(hidden || !known.has(+id))
              if (mate) missed++
              if (known.has(+id)) withheld++
            }
          }
          for (const [k, symbol] of seenTiles(s.log)) known.set(k, symbol)
        }
        max = Math.max(max, attempts)
        total += attempts
        if (s.done.length < 16) caps++
        outcomes[s.winner === -1 ? 1 : s.winner === 0 ? 0 : 2]++
      }
      results[seats.join('/')] = { outcomes, mean: total / count, max, caps, withheld, missed }
    }
  } finally {
    Math.random = saved
  }
  return { seed, count, results }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  for (const rule of ['free', 'greedy', 'progress', 'collect']) {
    const solver = twinSolver([rule, rule])
    const { points, value, scale } = solver.assess(8, 0, 0, 0, 90)
    const duration = twinDuration(rule, solver)
    assert(Math.abs(duration.points - points) < 1e-11)
    console.log({ rule, value, scale, ...duration })
    if (rule === 'free' || rule === 'collect') {
      console.log(
        'One hidden pair, four singles and a one-point lead',
        solver.assess(1, 4, 0, 1, 84, 1, true).choices.single,
      )
    }
  }
  for (const rules of [
    ['free', 'greedy'],
    ['greedy', 'free'],
    ['progress', 'free'],
    ['free', 'progress'],
  ]) {
    const { points } = twinSolver(rules).assess(8, 0, 0, 0, 90)
    console.log({ rules, points })
  }
  if (args.count) console.log(JSON.stringify(twinPlay(Number(args.count), Number(args.seed ?? 390112))))
}
