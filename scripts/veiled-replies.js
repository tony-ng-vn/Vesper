// Pin public placements, then let both seats use independent streams.
// node scripts/veiled-replies.js --opening=B5
// node scripts/veiled-replies.js --opening=E5 [--before=/path/to/earlier/tree]
// node scripts/veiled-replies.js --opening=D2
// node scripts/veiled-replies.js --opening=C5 [--challenger=house]
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { cellName } from '../public/patterns.js'
import { options } from './bot-tools.js'
import { continueBoard } from './board-openings.js'

const args = options()
const opening = args.opening ?? 'B5'
const studies = {
  B5: { base: [37], replies: [40, 39], seed: 567897, count: 8, guests: 128 },
  E5: { base: [40], replies: [39, 38], seed: 294613, count: 16, guests: 256 },
  C5: { base: [40], replies: [38], seed: 1893789, count: 8, guests: 128 },
  D2: { base: [40, 38, 12], replies: [30, 42], seed: 1028311, count: 16, guests: 128 },
}
assert(Object.hasOwn(studies, opening))
const study = studies[opening]
const seed = Number(args.seed ?? study.seed)
const count = Number(args.count ?? study.count)
const guests = Number(args.guests ?? study.guests)
assert(Number.isSafeInteger(seed))
for (const n of [count, guests]) assert(Number.isSafeInteger(n) && n > 0 && n % 8 === 0)
const challenger = args.challenger ?? 'expert'
assert(['expert', 'house'].includes(challenger))
const earlier = args.before
  ? (await import(pathToFileURL(resolve(args.before, 'server/bots.js')))).decide
  : undefined

function outcomes(prefix, n, first) {
  const tally = [0, 0, 0]
  for (let i = 0; i < n; i++)
    tally[2 - continueBoard('blind', prefix, 'expert', seed, i, first, earlier)]++
  return tally
}

for (const reply of study.replies) {
  const prefix = [...study.base, reply]
  const house = outcomes(prefix, guests, 'house')
  const expert = outcomes(prefix, guests, 'expert')
  // Reflection across row 5 fixes both two-stone starts. Once D2 is
  // occupied that reflection changes the position, so test all 77 replies.
  // The independent C5 trial checks both halves as a further control.
  const limit = prefix.length === 2 && opening !== 'C5' ? 45 : 81
  const attacks = [0, 0, 0]
  let branches = 0,
    worst = 0,
    strongest
  for (let k = 0; k < limit; k++) {
    if (prefix.includes(k)) continue
    const result = outcomes([...prefix, k], count, challenger)
    result.forEach((n, i) => (attacks[i] += n))
    if (result[0] > worst) {
      worst = result[0]
      strongest = cellName(k, 9)
    }
    branches++
  }
  assert.equal(branches, limit - prefix.length)
  console.log(
    JSON.stringify({
      seed,
      prefix,
      guests,
      house,
      expert,
      count,
      challenger,
      branches,
      attacks,
      worst,
      strongest,
    }),
  )
}
