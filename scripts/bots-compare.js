// Compare paired synthetic match reports generated with --paired=1.
// Every independent scenario contributes exactly two games with seats swapped.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const paths = process.argv.slice(2)
assert.equal(paths.length, 2, 'Expected earlier and later benchmark JSON files')
const [prior, next] = paths.map((path) => JSON.parse(readFileSync(path, 'utf8')))
for (const key of ['seed', 'pairs', 'skill', 'rival']) assert.equal(prior[key], next[key], key)
assert.ok(prior.pairs > 1)
assert.deepEqual(
  prior.games.map((g) => g.id),
  next.games.map((g) => g.id),
)

function scores(game) {
  assert.match(game.pairedScores, /^[01234]+$/, 'Regenerate both reports with --paired=1')
  assert.equal(game.pairedScores.length, prior.pairs)
  const values = Array.from(game.pairedScores, (z) => 25 * Number(z))
  assert.ok(Math.abs(mean(values) - game.score) < 1e-7)
  return values
}
function mean(values) {
  return values.reduce((a, b) => a + b, 0) / values.length
}
console.log(
  prior.skill,
  'against',
  prior.rival,
  'with',
  prior.pairs,
  'paired scenarios per game at seed',
  prior.seed,
)
console.log('Game          Before     After    Change     Approx. 95% interval (percentage points)')
prior.games.forEach((game, index) => {
  const a = scores(game),
    b = scores(next.games[index])
  const difference = a.map((v, k) => b[k] - v)
  const improvement = mean(difference)
  const variance =
    (mean(difference.map((d) => (d - improvement) ** 2)) * difference.length) / (difference.length - 1)
  const radius = 1.96 * Math.sqrt(variance / difference.length)
  const show = (n) => n.toFixed(2).padStart(9)
  console.log(
    game.id.padEnd(10),
    show(mean(a)),
    show(mean(b)),
    show(improvement),
    show(improvement - radius),
    show(improvement + radius),
  )
})
