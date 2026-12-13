// Input: --winners=yes from full/probe and no-study matched runs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

function read(path, policy) {
  const rows = readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .map((row) => JSON.parse(row))
  const total = rows.pop()
  assert.equal(total.streams, 'matched')
  assert.equal(total.policy, policy)
  assert.equal(total.count, rows.length)
  for (const [i, row] of rows.entries()) {
    assert.equal(row.seed, total.first + i)
    assert.ok(row.final.some((place) => place.seed === row.winner))
    assert.equal(
      row.pieces.reduce((a, b) => a + b, 0),
      156,
    )
  }
  return { rows, total }
}
const full = read(process.argv[2], 'full')
const muted = read(process.argv[3], 'no-study')
assert.equal(full.total.count, muted.total.count)
const tables = {},
  sum = {}
for (const [id, row] of Object.entries(full.total.interventions)) {
  const { reports, changed, better, same, worse, with: kept, without } = row
  assert.equal(better + same + worse, reports)
  assert.ok(better + worse <= changed && changed <= reports)
  tables[id] = { reports, changed, better, same, worse, with: kept, without }
  for (const [k, v] of Object.entries(tables[id])) sum[k] = (sum[k] || 0) + v
}
assert.equal(sum.reports, full.total.reports)

const editions = {}
function compare(row, other) {
  assert.equal(row.seed, other.seed)
  assert.equal(row.edition, other.edition)
  const pair = (x) =>
    x.final
      .map((p) => p.seed)
      .sort((a, b) => a - b)
      .join(',')
  for (const key of [row.edition, 'all']) {
    const record = (editions[key] ??= {
      count: 0,
      piecesChanged: 0,
      finalistsChanged: 0,
      championChanged: 0,
    })
    record.count++
    record.piecesChanged += Number(row.pieces.some((n, i) => n !== other.pieces[i]))
    record.finalistsChanged += Number(pair(row) !== pair(other))
    record.championChanged += Number(row.winner !== other.winner)
  }
}
full.rows.forEach((row, i) => compare(row, muted.rows[i]))
console.log(
  JSON.stringify(
    {
      first: full.total.first,
      count: full.total.count,
      sha256: { full: full.total.sha256, noStudy: muted.total.sha256 },
      tables,
      sum,
      editions,
    },
    null,
    2,
  ),
)
