import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { games } from '../server/games.js'

function document(name) {
  return readFileSync(new URL('../docs/' + name, import.meta.url), 'utf8')
}

const archive = new Map(
  document('checks/opening-study.ndjson')
    .trimEnd()
    .split('\n')
    .map((line) => {
      const result = JSON.parse(line)
      return [result.id, result]
    }),
)
const rows = document('STUDY.md')
  .split('\n')
  .filter((line) => line.startsWith('| `'))
  .map((line) =>
    line
      .split('|')
      .slice(1, -1)
      .map((text) => text.trim()),
  )

test('All 61 original entries have an individual assessment and consistent opening evidence', () => {
  assert.equal(rows.length, 61)
  assert.equal(archive.size, 61)
  const covered = new Set()
  for (const [game, source, mirror, changed, decision, lesson] of rows) {
    const [, id, name] = game.match(/^`([a-z]+)` (.+)$/)
    assert(!covered.has(id))
    covered.add(id)
    const g = games[id],
      r = archive.get(id)
    assert.equal(g.name, name)
    assert.equal(r.seed, 241213)
    assert.equal(r.count, 64)
    assert.equal(r.outcomes.join('/'), mirror)
    assert.equal(
      r.outcomes.reduce((x, y) => x + y),
      64,
    )
    const [worse, same, better] = r.alternatives
    assert.equal(worse + '/' + better, changed)
    assert.equal(r.matches, 64 + worse + same + better)
    assert.equal(r.matches + r.skipped, 64 * (g.solo ? 2 : 3))
    assert.equal(typeof r.digest, 'string')
    assert(source && decision && lesson)
  }
  assert.deepEqual(covered, new Set(archive.keys()))
  for (const [metric, value] of Object.entries({ matches: 11175, decisions: 204603, checked: 30720 }))
    assert.equal(
      [...archive.values()].reduce((n, r) => n + r[metric], 0),
      value,
    )
})

test('The coverage crosswalk separates table links from explicit gaps and additional mentions', () => {
  const refs = new Map()
  let part, number
  for (const line of document('RESEARCH.md').split('\n')) {
    if (line.startsWith('## Season ')) {
      part = Number(line.at(-1)) + '.'
      number = 0
    }
    if (line.startsWith('## Other mentions')) {
      part = 'M'
      number = 0
    }
    if (line.startsWith('| [') || /^\| S[123] /.test(line))
      refs.set(part + ++number, line.replaceAll('’', "'"))
  }
  assert.equal(refs.size, 61)
  const mapped = new Set(),
    adjacent = new Set()
  let linked = 0
  for (const [game, column] of rows) {
    const name = game.split('` ')[1].replaceAll('’', "'")
    let some = false
    if (column === 'House') continue
    for (const token of column.split(', ')) {
      const code = token.replace(/^×/, '')
      const source = refs.get(code)
      assert(source && source.includes(name), game + ' ' + code)
      if (token.startsWith('×')) {
        assert(source.includes('—'))
        adjacent.add(code)
      } else {
        assert(!source.includes('| —'))
        mapped.add(code)
        some = true
      }
    }
    if (some) linked++
  }
  assert.equal(linked, 49)
  assert.equal(mapped.size, 47)
  assert.equal([...mapped].filter((k) => k.startsWith('M')).length, 9)
  assert.deepEqual(adjacent, new Set(['3.5', '3.9', '3.10', '3.13']))
  assert.deepEqual(
    [...refs.keys()].filter((k) => !mapped.has(k) && !adjacent.has(k)),
    ['1.7', '2.1', '2.2', '2.5', '3.15', 'M1', 'M2', 'M3', 'M6', 'M8'],
  )
})
