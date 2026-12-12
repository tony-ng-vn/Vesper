import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const [a, b] = process.argv.slice(2)
assert.ok(a && b, 'Pass two result directories')
function read(dir) {
  const rows = new Map()
  for (const f of readdirSync(dir).sort()) {
    if (!/^(?:party-\d+|desktop|gardens|phone|rooms|fallback)-\d+\.json$/.test(f)) continue
    const r = JSON.parse(readFileSync(join(dir, f), 'utf8'))
    const name = r.name || 'party-' + r.n
    assert.deepEqual(r.alarms || r.errors, [], f)
    if (!rows.has(name)) rows.set(name, [])
    rows.get(name).push(r)
  }
  return rows
}
const median = (values) => {
  const v = values.slice().sort((a, b) => a - b)
  return (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2
}
function row(name, before, after) {
  if (!before.every(Number.isFinite) || !after.every(Number.isFinite)) return
  const x = median(before),
    y = median(after)
  console.log(
    [
      name,
      x.toFixed(2),
      y.toFixed(2),
      x ? ((1 - y / x) * 100).toFixed(1) : '—',
      y ? (x / y).toFixed(2) : '—',
    ].join('\t'),
  )
}
function settings(s) {
  return s.n
    ? [s.n, s.steps, s.interval]
    : [
        s.engine || 'chromium',
        s.version,
        s.latency,
        s.mbps,
        s.preview,
        s.lights,
        Boolean(s.cold.sampledMs),
      ]
}
const control = read(a),
  candidate = read(b)
assert.ok(candidate.size, 'No measurements')
console.log('metric\tcontrol\tcandidate\treduction%\tfactor')
for (const [name, current] of candidate) {
  const old = control.get(name)
  assert.ok(old, 'Missing control for ' + name)
  for (const s of [...old, ...current]) assert.deepEqual(settings(s), settings(old[0]), name)
  const report = (k, select) => row(name + ' ' + k, old.map(select), current.map(select))
  console.log('# ' + name + ' · n=' + old.length + ' vs ' + current.length)
  report('total B', (s) => s.total.total)
  for (const phase in old[0].phases) report(phase + ' B', (s) => s.phases[phase]?.total)
  if (old[0].n) {
    for (const op of ['joins', 'seenByNext', 'responses'])
      for (const q of ['p50', 'p95', 'max']) report(op + ' ' + q + ' ms', (s) => s[op]?.[q])
    report('walk elapsed ms', (s) => s.walkMs)
    report('observed moves', (s) => s.seenByNext?.count)
  } else {
    for (const nav of ['cold', 'warm']) {
      for (const k of [
        'response',
        'fcp',
        'dcl',
        'ready',
        'firstRoomTarget',
        'firstWorldTarget',
        'interactive',
      ])
        report(nav + ' ' + k + ' ms', (s) => s[nav][k])
    }
    report('long tasks', (s) => s.first.longTasks.length)
    for (const op in old[0].metrics) {
      report(op + ' ms', (s) => s.metrics[op])
      for (const k of ['nextFrame', 'presentInDOM', 'followingFrame'])
        report(op + ' ' + k + ' ms', (s) => (s.first.outcomes?.[op] || s.second.outcomes?.[op])?.[k])
    }
  }
}
