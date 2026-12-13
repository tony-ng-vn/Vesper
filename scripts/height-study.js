// Compare protection rules on the same board and with the same search.
// Production uses the middle setting. The alternatives change only which
// top the next player may cover and how the policy forecasts that reply.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { keyed } from './bot-tools.js'
import { start, play, view, bot } from '../server/games.js'
import { highGround } from '../server/bots-height.js'

const slots = Array.from({ length: 25 }, (_, i) => i),
  rows = [],
  lines = slots.map(() => [])
for (const i of slots)
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ]) {
    const x = (i % 5) + 3 * dx,
      y = Math.floor(i / 5) + 3 * dy
    if (x > 4 || y < 0 || y > 4) continue
    const line = [0, 1, 2, 3].map((j) => i + j * (dx + 5 * dy))
    for (const k of line) lines[k].push(rows.length)
    rows.push(line)
  }
assert.equal(rows.length, 28)

function one(guard, profiles, seed, n, opening, live) {
  const old = Math.random
  try {
    Math.random = keyed(['stack', seed, n, 'deal'])
    const s = start('stack')
    // The archived rule allows all covers. Restrict that action list
    // for the extra experiment that protects even the first layer.
    if (guard !== 2) delete s.stackGuard
    const random = [0, 1].map((j) => keyed(['stack', seed, n, j]))
    const trace = []
    let covered = 0,
      permanent = 0
    while (!s.over) {
      const i = s.turn
      const v = view(s, i)
      if (guard === 1) {
        v.stackGuard = guard
        if (s.last >= 0 && s.stack[s.last].length >= guard && s.stack[s.last].length < 3) {
          v.actions = v.actions.filter((a) => Number(a.id) !== s.last)
        }
      }
      if (!v.actions.length) return { winner: -1, trace, covered, permanent }
      Math.random = random[i]
      const [depth, extra] = profiles[i]
      const k =
        trace.length === 0 && opening != null
          ? opening
          : live
            ? Number(bot(s, i, depth === 6 ? 'expert' : 'house'))
            : highGround(v, { rows, lines }, depth, extra)
      assert(v.actions.some((a) => +a.id === k))
      assert(play(s, i, String(k)))
      covered += s.stack[k].length === 2
      permanent += s.stack[k].length === 3
      trace.push(k)
      assert(trace.length <= 75)
    }
    return { winner: s.winner, trace, covered, permanent }
  } finally {
    Math.random = old
  }
}

function compare(guard, profiles, seed, trials, fixed, live) {
  const score = [0, 0, 0],
    traces = new Set(),
    first = new Set()
  let plies = 0,
    covers = 0,
    locked = 0
  for (let n = 0; n < trials; n++) {
    const r = one(guard, profiles, seed, n, fixed ? n % 25 : null, live)
    score[r.winner + 1]++
    plies += r.trace.length
    covers += r.covered
    locked += r.permanent
    first.add(r.trace[0])
    traces.add(r.trace.join())
  }
  return {
    guard,
    profiles: profiles.map((q) => q.join('+')).join('/'),
    opening: fixed ? 'all 25' : 'chosen',
    first: score[1],
    ties: score[0],
    second: score[2],
    plies,
    covers,
    locked,
    openings: first.size,
    traces: traces.size,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const live = process.argv.includes('--holdout')
  const seed = live ? 623839 : 258373
  const trials = live ? 400 : 100
  const expert = [6, 2],
    house = [3, 0]
  const profiles = live
    ? [
        [expert, expert],
        [expert, house],
        [house, expert],
      ]
    : [4, 5, 6].map((d) => [
        [d, 2],
        [d, 2],
      ])
  const guards = live ? [2] : [0, 1, 2]
  console.log({ seed, trials, live })
  for (const guard of guards)
    for (const pair of profiles)
      for (const fixed of [false, true]) {
        console.log(JSON.stringify(compare(guard, pair, seed, trials, fixed, live)))
      }
}
