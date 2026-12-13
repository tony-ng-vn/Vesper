// Read the standard output of two complete C++ runs. Keep the raw
// rotation counts as well as the probabilities' actual denominators.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const orders = ['ABABABABABAB', 'trailing']
const outcomes = ['first', 'draw', 'second']
const sum = (values) => values.reduce((x, y) => x + y, 0)
const gcd = (a, b) => (b ? gcd(b, a % b) : a)

// A rotation by r places fixes exactly 4^gcd(12,r) boards.
const classes = sum(Array.from({ length: 12 }, (_, r) => 4 ** gcd(12, r))) / 12
export function censusCSV(...reports) {
  assert.equal(reports.length, orders.length)
  const rows = ['order,outcome,rotation_classes,ordered_deals,example_clockwise']
  for (const [i, report] of reports.entries()) {
    const [header, ...body] = report.trim().split(/\r?\n/)
    assert.match(
      header,
      new RegExp('^' + orders[i] + ' stride 1 classes ' + classes + ' nodes [1-9][0-9]*$'),
    )
    assert.equal(body.length, outcomes.length)
    const classesByOutcome = [],
      deals = []
    for (const [j, line] of body.entries()) {
      const parts = line.split(' ')
      assert.equal(parts.length, 4)
      const [outcome, n, w, pits] = parts
      assert.equal(outcome, outcomes[j])
      assert.match(n, /^[1-9][0-9]*$/)
      assert.match(w, /^[1-9][0-9]*$/)
      assert.match(pits, /^[1234]{12}$/)
      assert(+n <= +w && +w <= 12 * Number(n))
      for (let r = 1; r < 12; r++) assert(pits <= pits.slice(r) + pits.slice(0, r))
      classesByOutcome.push(Number(n))
      deals.push(Number(w))
      rows.push([orders[i], ...parts].join(','))
    }
    assert.equal(sum(classesByOutcome), classes)
    assert.equal(sum(deals), 4 ** 12)
  }
  return rows.join('\n') + '\n'
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = process.argv.slice(2)
  assert.equal(files.length, 2, 'Expected the original and revised full-census outputs')
  process.stdout.write(censusCSV(...files.map((file) => readFileSync(file, 'utf8'))))
}
