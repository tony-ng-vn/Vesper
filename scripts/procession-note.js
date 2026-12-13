// Conditional on a named resident having received a report of our own
// earlier ranks. The reply uses only those ranks and today's public reveals.
import assert from 'node:assert/strict'
import { reportedProcession, firstRisk, maxRisk, streak } from '../server/procession.js'
import { hands } from '../public/report-hand.js'
import { start, play } from '../server/games.js'

const ranks = [1, 2, 3, 4, 5, 6, 7, 8]
const bit = (x) => 1 << (x - 1)
const legal = Array.from({ length: 256 }, (_, m) => ranks.filter((x) => m & bit(x)))
const pair = Array.from(
  { length: 9 },
  (_, x) =>
    x && [
      null,
      ...ranks.map((y) => {
        const s = start('stairs')
        assert(play(s, 0, String(x)) && play(s, 1, String(y)))
        return s.score[0] - s.score[1]
      }),
    ],
)
const key = (a, b, d) => (a * 256 + b) * 49 + d + 24
const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320]
const ends = new Map()
// Twice the wins plus the draws across every matching of remaining hands.
function shuffled(a, b, d) {
  if (!a) return 1 + Math.sign(d)
  const id = key(a, b, d)
  if (!ends.has(id)) {
    const x = legal[a][0]
    let total = 0
    for (const y of legal[b]) total += shuffled(a ^ bit(x), b ^ bit(y), d + pair[x][y])
    ends.set(id, total)
  }
  return ends.get(id)
}
const first = ranks.map((x) => ranks.map((y) => shuffled(255 ^ bit(x), 255 ^ bit(y), pair[x][y])))
for (const row of first)
  assert.equal(
    row.reduce((sum, v) => sum + v),
    factorial[8],
  )
for (let j = 0; j < 8; j++)
  assert.equal(
    first.reduce((sum, row) => sum + row[j], 0),
    factorial[8],
  )
// If yesterday also started at an endpoint, a second consultation can
// precede a public streak. Price that entry using the independent shuffle
// counts, for every earlier resident card and every second prediction.
function guardSecond(weight) {
  let checked = 0
  for (const [x, entry] of [
    [1, 2],
    [8, 7],
  ])
    for (const y of ranks) {
      const a = 255 ^ bit(x)
      const b = 255 ^ bit(y)
      const fair = first[y - 1][x - 1] / (2 * factorial[7])
      const values = legal[b].map(
        (u) => shuffled(b ^ bit(u), a ^ bit(entry), pair[y][x] + pair[u][entry]) / (2 * factorial[6]),
      )
      assert(Math.abs(values.reduce((s, v) => s + v, 0) / 7 - fair) < 1e-10)
      for (const z of legal[a]) {
        const { mine, policy } = reportedProcession([y], [x], [x, z], weight)
        assert.deepEqual(mine, legal[b])
        const expected = policy.reduce((v, p, i) => v + p * values[i], 0)
        assert(expected >= fair - 1e-8)
        checked++
      }
    }
  return checked
}
// At each depth the prior multiplier is divided by 1 + the number of
// misses. Denominators therefore divide 100 times lcm(1,...,depth+1).
const ticks = [100, 200, 600, 1200]
const all = 2 * factorial[8] * ticks.reduce((a, b) => a * b)
assert(Number.isSafeInteger(all))
// Confirmed forecasts continue only on one public line. Each possible
// first disagreement represents every legal continuation of that prefix.
// Here a first disagreement leads to shuffling. The separate corners()
// calculation replaces the 1 and 8 branches with the ordinary streaks.
function confirmed(cards, weight, line, stopOnly) {
  const classes = new Map()
  let visited = 0
  function visit(a, b, d, ours, mass) {
    visited++
    const n = legal[a].length,
      i = 8 - n
    const predicted = cards[i]
    const spent = cards.slice(0, i)
    const model = stopOnly ? null : reportedProcession(ours, spent, cards, weight)
    const chance = Math.min(0.9, weight * (1 + i))
    if (model) {
      assert.deepEqual(model.mine, legal[b])
      assert.equal(model.chance, chance)
    }
    const policy = legal[b].map((y, j) => {
      const p = stopOnly
        ? legal[b].includes(predicted - 1)
          ? Number(y === predicted - 1)
          : 1 / n
        : model.policy[j]
      return (1 - chance) / n + chance * p
    })
    assert(Math.abs(policy.reduce((a, b) => a + b) - 1) < 1e-10)
    const choices = []
    for (const x of legal[a]) {
      const prefix = spent.join('') + x
      let points = 0,
        repeat = 0
      for (const [j, y] of legal[b].entries()) {
        const left = a ^ bit(x),
          right = b ^ bit(y),
          gap = d + pair[x][y]
        if (x === predicted && i < 3) {
          const next = visit(left, right, gap, [...ours, y], mass * policy[j])
          points += policy[j] * next.best
          repeat += policy[j] * next.repeat
        } else {
          const fair = shuffled(left, right, gap) / (2 * factorial[n - 1])
          points += policy[j] * fair
          repeat += policy[j] * fair
        }
      }
      if (x !== predicted || i === 3) classes.set(prefix, (classes.get(prefix) || 0) + mass * points)
      choices.push({ x, points, repeat })
    }
    const best = choices.reduce((a, b) => (a.points >= b.points ? a : b))
    return { best: best.points, opening: best.x, repeat: choices.find((r) => r.x === predicted).repeat }
  }
  const adaptive = visit(255, 255, 0, [], 1)
  assert.equal(visited, 401)
  let total = 0,
    weighted = 0,
    worst = -1,
    order
  for (const [prefix, points] of classes) {
    const count = factorial[8 - prefix.length]
    total += count
    weighted += count * points
    if (points > worst) {
      worst = points
      order = prefix
    }
  }
  // The two starts 1 and 8 here average all shuffled continuations.
  assert.equal(total, 40320)
  assert(Math.abs(weighted / total - 0.5) < 1e-9)
  const fixed = Array.from(classes).find(([prefix]) => line.join('').startsWith(prefix))[1]
  return { visited, adaptive, fixed, worst, order, classes: Object.fromEntries(classes) }
}
// Restore both ordinary streak openings. These reports start at six,
// so leading 1 or 8 always retires a strict note. The earlier rule could
// still mix its tip with the public streak player in rounds 2 through 4.
function corners(cards, weight, value) {
  const root = reportedProcession([], [], cards, weight)
  const classes = new Map()
  let visited = 0
  function walk(a, b, d, k, risk, trail, mass) {
    visited++
    const n = legal[a].length,
      i = 8 - n
    const target = trail[0] === '1' ? 0 : n - 1
    const next =
      n === 7
        ? { policy: Array(n).fill(1 / n), earned: 0 }
        : streak(legal[b], legal[a], -d, target, risk)
    const z = cards[i]
    const chance =
      i < 4 && a & bit(z) && z > 1 && b & bit(z - 1)
        ? Math.min(0.9, (weight * (k + 1)) / (1 + i - k))
        : 0
    let earlier = 0,
      mixed = 0
    for (const [j, x] of legal[a].entries()) {
      let before = 0,
        after = 0
      const carries = j === target && n > 2
      for (const [l, y] of legal[b].entries()) {
        const left = a ^ bit(x),
          right = b ^ bit(y),
          gap = d + pair[x][y],
          hits = k + Number(x === z)
        const p = next.policy[l],
          q = p * (1 - chance) + chance * Number(y === z - 1)
        const count = 2 * factorial[n - 1]
        if (carries) {
          const branch = walk(
            left,
            right,
            gap,
            hits,
            Math.min(maxRisk, risk + next.earned),
            trail + x,
            mass * p,
          )
          after += p * branch.mixed
          before += q * branch.earlier
        } else {
          const fair = shuffled(left, right, gap) / count
          after += p * fair
          before +=
            q *
            (i < 3
              ? value(left, right, gap, hits) / (count * ticks.slice(i + 1).reduce((m, t) => m * t, 1))
              : fair)
        }
      }
      earlier = Math.max(earlier, before)
      mixed = Math.max(mixed, after)
      if (!carries) classes.set(trail + x, (classes.get(trail + x) || 0) + mass * after)
    }
    return { mixed, earlier }
  }
  const starts = [1, 8].map((x) => {
    let earlier = 0,
      mixed = 0,
      stop = 0
    for (const [i, y] of ranks.entries()) {
      const p = (1 - weight) / 8 + weight * root.policy[i]
      const q = (1 - weight) / 8 + weight * Number(y === cards[0] - 1)
      const branch = walk(255 ^ bit(x), 255 ^ bit(y), pair[x][y], 0, firstRisk, String(x), p)
      mixed += p * branch.mixed
      earlier += q * branch.earlier
      stop += q * branch.mixed
    }
    return { x, earlier, mixed, stop }
  })
  assert.equal(visited, 57920)
  let count = 0,
    top = 0,
    prefix
  for (const [line, points] of classes) {
    count += factorial[8 - line.length]
    if (points > top) {
      top = points
      prefix = line
    }
  }
  assert.equal(count, 10080)
  return { visited, starts, count, top, prefix }
}
function solve({ names: [name], cards }) {
  assert.equal(cards[0], 6)
  const weight = { Noor: 72, Silas: 52 }[name]
  const nodes = new Map()
  function value(a, b, d, k, line = null) {
    const n = legal[a].length
    if (n === 4) return shuffled(a, b, d)
    const i = 8 - n
    const id = key(a, b, d) * 5 + k
    if (!line && nodes.has(id)) return nodes.get(id).points
    const z = cards[i]
    const target = z - 1
    const p =
      target > 0 && a & bit(z) && b & bit(target)
        ? Math.min((ticks[i] * 9) / 10, (weight * (ticks[i] / 100) * (1 + k)) / (1 + i - k))
        : 0
    assert(Number.isInteger(p))
    let pick,
      points = -1
    for (const x of line ? [line[i]] : legal[a]) {
      // Avoid the two prefixes that can activate the ordinary streak reader.
      if (n === 7 && ((a === 254 && x === 2) || (a === 127 && x === 7))) continue
      let sum = 0
      for (const y of legal[b]) {
        const factor = ticks[i] - p + (y === target ? n * p : 0)
        sum += factor * value(a ^ bit(x), b ^ bit(y), d + pair[x][y], k + Number(x === z), line)
      }
      if (sum > points) {
        points = sum
        pick = x
      }
    }
    assert(Number.isSafeInteger(points) && pick !== undefined)
    if (!line) nodes.set(id, { points, pick })
    return points
  }
  const best = value(255, 255, 0, 0)
  // Publish a playable witness to the adaptive result. Row i lists our
  // choices after i reveals in lexicographic order of the resident's
  // spent ranks. The next choice is fixed before their current draw.
  const responses = ['', '', '', '']
  function record(a, b, d, k) {
    const i = 8 - legal[a].length
    const x = nodes.get(key(a, b, d) * 5 + k).pick
    responses[i] += x
    if (i < 3)
      for (const y of legal[b])
        record(a ^ bit(x), b ^ bit(y), d + pair[x][y], k + Number(x === cards[i]))
  }
  record(255, 255, 0, 0)
  assert.deepEqual(
    responses.map((row) => row.length),
    [1, 8, 56, 336],
  )
  let fixed = -1,
    sample,
    count = 0
  function plans(a, line) {
    if (line.length === 4) {
      count++
      const points = value(255, 255, 0, 0, line)
      if (points > fixed) {
        fixed = points
        sample = line
      }
      return
    }
    for (const x of legal[a]) {
      if (line.length === 1 && ((line[0] === 1 && x === 2) || (line[0] === 8 && x === 7))) continue
      plans(a ^ bit(x), [...line, x])
    }
  }
  plans(255, [])
  assert.equal(count, 1620)
  assert(fixed <= best && best <= all)
  const reply = first.map((row) => (100 - weight) * factorial[7] + weight * row[cards[0] - 2])
  const total = 2 * 100 * factorial[7]
  const highest = Math.max(...reply)
  const stop = confirmed(cards, weight / 100, sample, true)
  const mixed = confirmed(cards, weight / 100, sample, false)
  const extra = corners(cards, weight / 100, value)
  const upper = (x, k) => Math.max(x, ...extra.starts.map((z) => z[k]))
  const adaptive = {
    earlier: upper(best / all, 'earlier'),
    stop: upper(stop.adaptive.best, 'stop'),
    mixed: upper(mixed.adaptive.best, 'mixed'),
  }
  assert(adaptive.mixed <= 0.52 + 1e-8)
  assert(extra.top <= adaptive.mixed + 1e-8)
  // Even an adaptive continuation starting at either end does worse
  // against the earlier advice than the best fixed interior opening.
  assert(extra.starts.every((r) => r.earlier < fixed / all))
  assert(extra.top > mixed.worst)

  return {
    name,
    cards,
    guardedSecond: guardSecond(weight / 100),
    unrestricted: { extra, adaptive },
    opening: {
      weight,
      points: reply,
      total,
      pick: reply.indexOf(highest) + 1,
      share: highest / total,
      repeat: reply[cards[0] - 1] / total,
    },
    four: {
      repeat: value(255, 255, 0, 0, cards) / all,
      stop,
      mixed,
      total: all,
      fixed: { count, points: fixed, line: sample, share: fixed / all },
      adaptive: { states: nodes.size, points: best, responses, share: best / all },
    },
  }
}
console.log(JSON.stringify({ first, total: 2 * factorial[7], cases: hands.map(solve) }, null, 2))
