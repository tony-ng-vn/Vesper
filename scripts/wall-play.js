// Current Ramparts through legal play. Each pairing uses the same boards.
// node scripts/wall-play.js --count=512 --seed=217109
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, play, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { keyed, options } from './bot-tools.js'

function match(seed, trial, skills, classic) {
  Math.random = keyed([seed, 'walls', trial, 'deal'])
  const s = start('walls', ['North', 'South'])
  if (classic) {
    delete s.wallCredit
    s.score[1] = 0
  }
  const policies = skills.map((skill, seat) =>
    keyed([seed, 'walls', trial, skill, skills[0] === skills[1] ? seat : 0]),
  )
  let changes = 0
  const moves = []
  while (!s.over) {
    const i = s.turn
    Math.random = policies[i]
    const v = view(s, i)
    const pick = decide(v, skills[i])
    const high = Math.max(...v.actions.map((a) => +v.cells[a.id].text))
    if (+v.cells[pick].text < high) changes++
    moves.push(+pick)
    assert(play(s, i, pick))
    const free = s.b.reduce((sum, x, j) => (x === -1 ? sum + s.value[j] : sum), 0)
    if (!classic) assert.equal(s.score[0] + s.score[1] + free, 107)
  }
  return { margin: s.score[0] - s.score[1], changes, moves }
}

export function wallPlay(count, seed) {
  assert(Number.isSafeInteger(count) && count > 1 && Number.isSafeInteger(seed))
  const saved = Math.random
  const results = []
  try {
    for (const classic of [true, false])
      for (const skills of [
        ['expert', 'expert'],
        ['house', 'house'],
        ['expert', 'house'],
        ['house', 'expert'],
      ]) {
        const outcomes = [0, 0, 0]
        let margin = 0,
          moves = 0,
          changes = 0
        const scores = []
        for (let trial = 0; trial < count; trial++) {
          const run = match(seed, trial, skills, classic)
          outcomes[1 - Math.sign(run.margin)]++
          margin += run.margin
          moves += run.moves.length
          changes += run.changes
          scores.push(Math.sign(run.margin))
        }
        results.push({ classic, skills, outcomes, margin, moves, changes, scores })
      }
    const summaries = []
    for (const offset of [0, 4]) {
      const a = results[offset + 2].scores,
        b = results[offset + 3].scores
      const paired = a.map((x, i) => (2 + x - b[i]) / 4)
      const mean = paired.reduce((u, v) => u + v) / count
      const se = Math.sqrt(paired.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (count * (count - 1)))
      summaries.push({ classic: offset === 0, expert: mean, halfWidth: 1.96 * se })
    }
    return { seed, count, results: results.map(({ scores, ...row }) => row), summaries }
  } finally {
    Math.random = saved
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  console.log(JSON.stringify(wallPlay(Number(args.count ?? 512), Number(args.seed ?? 217109))))
}
