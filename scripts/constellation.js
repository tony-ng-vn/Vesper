// Enumerate disjoint Sun and Moon paths on 5×5. The public helper uses
// bit masks. Here each route marks and releases actual cell indices and
// the Moon search counts failures as well as successful connections.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { starDeals } from '../server/star-deals.js'
import { start, play, bot, view } from '../server/games.js'
import { starEnds, starRoutes } from '../public/stars.js'
import { cellName } from '../public/patterns.js'
import { options } from './bot-tools.js'

const cells = Array.from({ length: 25 }, (_, k) => k)
const distance = (a, b) => Math.abs((a % 5) - (b % 5)) + Math.abs(Math.floor(a / 5) - Math.floor(b / 5))
const steps = cells.map((a) => cells.filter((b) => distance(a, b) === 1))
export const card = ([a, b, c, d]) =>
  [a, b, c, d]
    .map((k) => cellName(k, 5))
    .join('-')
    .replace(/^(.{5})-/, '$1/')
const pairs = ([a, b, c, d]) => [Math.min(a, b), Math.max(a, b), Math.min(c, d), Math.max(c, d)]
const symmetries = Array.from({ length: 8 }, (_, n) =>
  cells.map((k) => {
    let x = k % 5,
      y = Math.floor(k / 5)
    if (n & 1) x = 4 - x
    if (n & 2) y = 4 - y
    if (n & 4) [x, y] = [y, x]
    return 5 * y + x
  }),
)

export function survey([a, b, c, d]) {
  const blocked = Array(25).fill(false)
  blocked[a] = blocked[c] = blocked[d] = true
  const path = []
  const doors = Array.from({ length: 4 }, () => new Set())
  const openings = cells.map(() => 0)
  let suns = 0,
    viable = 0,
    solutions = 0,
    short = 0,
    shortGood = 0
  let alone = Infinity,
    shared = Infinity,
    best = Infinity,
    minMoon = Infinity
  let forward = true,
    reverse = true,
    failed = false
  function trapped(k, goal) {
    if (k === goal) return false
    let stuck = true
    for (const j of steps[k])
      if (!blocked[j]) {
        blocked[j] = true
        const risk = trapped(j, goal)
        blocked[j] = false
        if (risk) return true
        stuck = false
      }
    return stuck
  }
  function moon(k, sunLength) {
    if (k === d) {
      solutions++
      openings[path[0]]++
      doors[2].add(path[sunLength])
      doors[3].add(path.at(-2))
      best = Math.min(best, path.length)
      return
    }
    let stuck = true
    for (const j of steps[k])
      if (!blocked[j]) {
        stuck = false
        blocked[j] = true
        path.push(j)
        moon(j, sunLength)
        path.pop()
        blocked[j] = false
      }
    if (stuck) failed = true
  }
  function sun(k) {
    if (k === b) {
      suns++
      const n = path.length
      if (n < alone) {
        alone = n
        short = shortGood = 0
      }
      if (n === alone) short++
      const previous = solutions
      failed = false
      blocked[d] = false
      moon(c, n)
      blocked[d] = true
      const count = solutions - previous
      if (!count) return
      viable++
      if (n === alone) shortGood++
      shared = Math.min(shared, n)
      doors[0].add(path[0])
      doors[1].add(path.at(-2))
      minMoon = Math.min(minMoon, count)
      // Reversing a successful path preserves its occupancy. Reversing
      // the starting moon can change whether an unsuccessful path exists.
      forward &&= failed
      if (reverse) {
        blocked[c] = false
        reverse = trapped(d, c)
        blocked[c] = true
      }
      return
    }
    for (const j of steps[k])
      if (!blocked[j]) {
        blocked[j] = true
        path.push(j)
        sun(j)
        path.pop()
        blocked[j] = false
      }
  }
  sun(a)
  return {
    suns,
    viable,
    solutions,
    alone,
    short,
    shortGood,
    shared,
    best,
    minMoon,
    doors: doors.map((set) => set.size),
    forward,
    reverse,
    openings,
  }
}

export function generate() {
  const seen = new Set(),
    deck = new Map()
  let placements = 0,
    distant = 0,
    solvable = 0,
    branching = 0,
    choice = 0,
    trap = 0,
    classes = 0
  for (const a of cells)
    for (const b of cells)
      if (b > a)
        for (const c of cells)
          if (c !== a && c !== b)
            for (const d of cells)
              if (d > c && d !== a && d !== b) {
                placements++
                const positions = symmetries.map((t) => [t[a], t[b], t[c], t[d]])
                const key = Math.min(
                  ...positions.map((layout) => pairs(layout).reduce((v, k) => 25 * v + k, 0)),
                )
                if (seen.has(key)) continue
                seen.add(key)
                if (distance(a, b) < 3 || distance(c, d) < 3 || distance(a, b) + distance(c, d) < 8)
                  continue
                distant++
                const r = survey([a, b, c, d])
                if (!r.solutions) continue
                solvable++
                if (Math.min(...r.doors) < 2) continue
                branching++
                if (r.minMoon < 2) continue
                choice++
                if (r.shortGood === r.short) continue
                trap++
                if (!r.forward && !r.reverse) continue
                classes++
                for (const position of positions) {
                  if (!(position[2] < position[3] ? r.forward : r.reverse)) continue
                  const layout = pairs(position)
                  deck.set(card(layout), layout)
                }
              }
  return {
    placements,
    orbits: seen.size,
    distant,
    solvable,
    branching,
    choice,
    trap,
    classes,
    deals: [...deck.keys()].sort().map((k) => deck.get(k)),
  }
}

export function deal(index) {
  const old = Math.random
  try {
    Math.random = () => (index + 0.5) / starDeals.length
    const s = start('constellation')
    assert.deepEqual(starEnds(s.b), starDeals[index])
    return s
  } finally {
    Math.random = old
  }
}

// A deliberately simple comparator finds a shortest path for the active
// pair alone. Lower board indices break ties, as in the old partner.
function shortest(s) {
  const [a, b, c, d] = starEnds(s.b)
  const route = (from, to) => {
    const paths = new Map([[from, []]])
    for (const [k, path] of paths) {
      if (k === to) return path
      for (const j of steps[k]) if (!paths.has(j) && (!s.b[j] || j === to)) paths.set(j, [...path, j])
    }
  }
  for (const [from, to] of [
    [a, b],
    [c, d],
  ]) {
    const path = route(from, to)
    if (!path) return false
    for (const k of path) assert(play(s, s.turn, String(k)))
  }
  return s.winner === 0
}

export function checkDeal(index) {
  const layout = starDeals[index]
  const result = survey(layout)
  assert(result.solutions && result.minMoon >= 2 && result.forward)
  assert(result.shortGood < result.short)
  assert(Math.min(...result.doors) >= 2)
  const s = deal(index)
  const direct = shortest(structuredClone(s))
  const rows = starRoutes(s.b, s.pos, 0)
  assert.deepEqual(
    rows.map((r) => r?.count || 0),
    result.openings,
  )
  const actions = view(s, 0).actions
  const badStart = actions.some((a) => rows[+a.id].count === 0)
  while (!s.over) {
    const i = s.turn
    assert(play(s, i, bot(s, i)))
  }
  assert.equal(s.winner, 0)
  assert.equal(s.score[0] + s.score[1], result.best)
  return { ...result, direct, badStart }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { deals, ...stages } = generate()
  if (options().generate) {
    const words = deals.map(card)
    while (words.length) console.log(words.splice(0, 8).join(' '))
  } else {
    assert.deepEqual(deals, starDeals)
    const rows = deals.map((_, i) => checkDeal(i))
    const total = (f) => rows.reduce((s, r) => s + f(r), 0)
    const average = (f) => total(f) / rows.length
    console.log(stages)
    console.log({
      deals: deals.length,
      detours: total((r) => Number(r.shared > r.alone)),
      firstCanLose: total((r) => Number(r.badStart)),
      direct: total((r) => Number(r.direct)),
      shortestAverage: average((r) => r.shortGood / r.short),
      anyAverage: average((r) => r.viable / r.suns),
      suns: total((r) => r.suns),
      viable: total((r) => r.viable),
      solutions: total((r) => r.solutions),
      shortest: Math.min(...rows.map((r) => r.best)),
      longestBest: Math.max(...rows.map((r) => r.best)),
    })
    for (const deal of [
      [0, 19, 5, 24],
      [2, 10, 0, 18],
    ])
      console.log(card(deal), survey(deal))
  }
}
