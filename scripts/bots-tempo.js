// Borrowed Time, second pass. Make progress against guests who distribute
// time evenly while preserving a floor against every possible counterbid.
// All calculations use the game rules and pre-existing synthetic policy.
// No match, player data, random stream, database or network is needed.
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { bellPolicy } from '../server/bots-bells.js'
import { range } from '../server/bots-common.js'

const budget = 0.15
const horizon = 7
const side = 21
const path = new URL('../server/bots-tempo.js', import.meta.url)

// Solve a small public payoff matrix. Maximize forecast reward while every
// possible rival action must still yield at least 'floor' in expectation.
// One column per action, one inequality per response, plus unit mass.
// With mass 1, Wp >= floor is equivalent to (1-W)p <= 1-floor. The
// latter admits an all-slack starting basis. Maximize probability mass
// first, reward second, so the reported policy always sums to one.
// If precision or the pivot budget fails, callers use their safe policy.
function robust(outcomes, reward, floor) {
  const choices = reward.length,
    constraints = outcomes[0].length + 1
  const count = choices + constraints
  const table = range(constraints + 2).map(() => new Float64Array(count + 1))
  const basic = range(constraints).map((k) => choices + k)
  const mass = table[constraints],
    utility = table[constraints + 1]
  for (let k = 0; k < constraints; k++) {
    const row = table[k]
    for (let i = 0; i < choices; i++) row[i] = k === 0 ? 1 : 1 - outcomes[i][k - 1]
    row[basic[k]] = 1
    row[count] = k === 0 ? 1 : 1 - floor
  }
  for (let i = 0; i < choices; i++) {
    mass[i] = -1
    utility[i] = -reward[i]
  }
  // Use the lowest-index improving variable and break ratio ties by basis ID.
  const eps = 1e-9
  for (let step = 0; step < 350; step++) {
    let enter = -1
    for (let j = 0; j < count; j++) {
      if (mass[j] < -eps || (Math.abs(mass[j]) < eps && utility[j] < -eps)) {
        enter = j
        break
      }
    }
    if (enter < 0) {
      if (mass[count] < 1 - 1e-7) return
      const policy = reward.map(() => 0)
      for (let k = 0; k < constraints; k++)
        if (basic[k] < choices) policy[basic[k]] = Math.max(0, table[k][count])
      return policy
    }
    let leave = -1,
      min = Infinity
    for (let k = 0; k < constraints; k++) {
      const row = table[k]
      if (row[enter] <= eps) continue
      const ratio = row[count] / row[enter]
      if (ratio < min - eps || (Math.abs(ratio - min) < eps && basic[k] < basic[leave])) {
        leave = k
        min = ratio
      }
    }
    if (leave < 0) return
    const pivot = table[leave],
      scale = pivot[enter]
    for (let j = 0; j <= count; j++) pivot[j] /= scale
    for (let k = 0; k < table.length; k++) {
      if (k === leave) continue
      const row = table[k],
        v = row[enter]
      if (v) for (let j = 0; j <= count; j++) row[j] -= v * pivot[j]
    }
    basic[leave] = enter
  }
}
const values = new Map(),
  offsets = [0],
  radii = [0],
  output = []
function key(n, d, x, y) {
  return ((n * 15 + d + 7) * 21 + x) * 21 + y
}
function continuation(n, d, x, y) {
  if (!n || Math.abs(d) > n) {
    const v = Math.sign(d)
    return { base: v, paced: v, baseline: v, worst: v }
  }
  return values.get(key(n, d, x, y))
}
const weighted = (a, b) => a.reduce((s, v, j) => s + v * b[j], 0)
const norm = (a) => {
  const total = a.reduce((s, v) => s + v, 0)
  return a.map((v) => v / total)
}
const minimum = (matrix, weights) => {
  let best = Infinity
  for (let j = 0; j < matrix[0].length; j++) {
    let result = 0
    for (let k = 0; k < weights.length; k++) result += matrix[k][j] * weights[k]
    best = Math.min(best, result)
  }
  return best
}
function equilibrium(n, d, x, y) {
  const length = Math.min(x, y + 1) + 1
  if (n === 1 || !x || !y) return range(length).map((i) => Number(i === length - 1))
  return norm(Array.from(bellPolicy(n, d, x, y).slice(0, length)))
}

// Bytes can place a rounded policy just outside its feasible region.
// Back off toward the previous policy until all counterbids satisfy the
// floor and the forecast has improved. If no such mix exists retain it.
function quantize(base, outcomes, reward, floor) {
  const initial = weighted(base, reward)
  const candidate = robust(outcomes, reward, floor)
  if (!candidate || weighted(candidate, reward) <= initial + 1e-8) return base
  let slope = 1
  for (let j = 0; j < outcomes[0].length; j++) {
    const y0 = base.reduce((s, v, k) => s + v * outcomes[k][j], 0)
    const y1 = candidate.reduce((s, v, k) => s + v * outcomes[k][j], 0)
    if (y1 < floor - 1e-10) slope = Math.min(slope, (y0 - floor) / (y0 - y1))
  }
  if (slope <= 0) return base
  for (const t of [
    slope,
    slope * 0.99,
    slope * 0.96,
    slope * 0.9,
    slope * 0.75,
    slope * 0.5,
    slope * 0.25,
  ]) {
    const trial = norm(base.map((z, k) => Math.round(255 * (z + t * (candidate[k] - z)))))
    if (weighted(trial, reward) > initial + 1e-10 && minimum(outcomes, trial) >= floor - 1e-10)
      return trial
  }
  return base
}

for (let n = 1; n <= horizon; n++) {
  const radius = Math.min(n, horizon - n)
  radii.push(radius)
  offsets.push(output.length)
  for (let d = -radius; d <= radius; d++)
    for (let x = 0; x < side; x++)
      for (let y = 0; y < side; y++) {
        const row = range(Math.min(x, y + 1) + 1),
          col = range(y + 1)
        // Estimate paced bids with a bell curve centred on the public balance
        // divided by the bells left. Include *all* rival bids in the safety check.
        const avg = y / n
        const paced =
          n === 1
            ? col.map((z) => Number(z === y))
            : norm(col.map((z) => Math.exp(-0.5 * ((z - avg) / (0.9 + avg * 0.15)) ** 2)))
        const minimax = equilibrium(n, -d, y, x)
        const pay = row.map((a) =>
          col.map((b) => continuation(n - 1, d + Math.sign(a - b), x - a, y - b)),
        )
        const base = equilibrium(n, d, x, y)
        const guaranteed = minimum(
          pay.map((p) => p.map((z) => z.base)),
          base,
        )
        const floor = guaranteed - (budget * n) / horizon
        const anticipated = pay.map((p) =>
          weighted(
            paced,
            p.map((z) => z.paced),
          ),
        )
        const outcomes = pay.map((p) => p.map((z) => z.worst))
        const policy = n > 1 && x && y ? quantize(base, outcomes, anticipated, floor) : base
        const bytes = range(side).map((j) => Math.round(255 * (policy[j] || 0)))
        assert.ok(bytes.some(Boolean))
        const weights = norm(bytes.slice(0, row.length))
        output.push(...bytes)
        values.set(key(n, d, x, y), {
          base: guaranteed,
          paced: weighted(weights, anticipated),
          baseline: weighted(
            weights,
            pay.map((p) =>
              weighted(
                minimax,
                p.map((z) => z.baseline),
              ),
            ),
          ),
          worst: minimum(outcomes, weights),
        })
      }
}
const initial = values.get(key(7, 0, 20, 20))
assert.ok(initial.worst >= initial.base - budget)
const data = deflateRawSync(Buffer.from(output), { level: 9 }).toString('base64')
const summary = {
  budget,
  states: values.size,
  ...Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, +v.toFixed(6)])),
}
console.log(summary)
const source = `// Generated by node scripts/bots-tempo.js from public budgets and the baseline policy.
// Each row holds relative weights across bids from 0 to 20.
import { inflateRawSync } from 'node:zlib'
export const training=${JSON.stringify(summary)}
const offsets=${JSON.stringify(offsets)}
const radii=${JSON.stringify(radii)}
const weights=inflateRawSync(Buffer.from([
${data
  .match(/.{1,92}/g)
  .map((x) => "  '" + x + "',")
  .join('\n')}
].join(''),'base64'))
export function tempo(n,d,x,y){
 if(!(n>=1&&n<=7&&Math.abs(d)<=radii[n]&&x>=0&&x<=20&&y>=0&&y<=20))return
 const start=offsets[n]+(((d+radii[n])*21+x)*21+y)*21
 return weights.slice(start,start+x+1)
}
`
if (process.argv.includes('--verify')) {
  assert.equal(source, readFileSync(path, 'utf8'))
  console.log('Exact calibrated bid policy verified')
} else writeFileSync(path, source)
