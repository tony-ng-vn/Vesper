import { session, totals } from './swarm-journey.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
const read = (flag, fallback) =>
  process.argv
    .find((a) => a.startsWith('--' + flag + '='))
    ?.split('=')
    .slice(1)
    .join('=') ?? fallback
const seed = Number(read('seed', 20261212)),
  start = Number(read('case', 0)),
  count = Number(read('count', process.argv.some((a) => a.startsWith('--case=')) ? 1 : 10000))
if (![seed, start, count].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff) || !count)
  throw Error('Use non-negative integer seeds, cases and a positive count')
const write = (path, data) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n')
}
const stats = totals()
const out = read('report', '')
const failure = read('failures', 'captures/swarm')
const hash = createHash('sha256')
for (let i = start; i < start + count; i++) {
  try {
    session(seed, i, stats, (record) => hash.update(JSON.stringify(record) + '\n'))
    hash.update(
      [
        i,
        stats.moves,
        stats.matches,
        stats.steps,
        stats.gifts,
        stats.rewards,
        stats.championRewards,
      ].join('/') + '\n',
    )
  } catch (e) {
    const path = failure + '/failure-' + seed + '-' + i + '.json'
    const data = {
      seed,
      index: i,
      ...e.repro,
      replay: 'node tests/swarm.js --seed=' + seed + ' --case=' + i,
    }
    write(path, data)
    console.error(path, data.replay, JSON.stringify(data))
    throw e
  }
  if (stats.sessions % 500 === 0)
    console.log(stats.sessions, 'journeys', stats.matches, 'matches', stats.moves, 'decisions')
}
const result = { seed, start, count, checksum: hash.digest('hex'), ...stats }
if (out) write(out, result)
console.log(
  'PASS',
  result.sessions,
  'journeys',
  Object.keys(stats.games).length,
  'rulesets',
  Object.keys(stats.rooms).length,
  'rooms',
  result.checksum,
)
