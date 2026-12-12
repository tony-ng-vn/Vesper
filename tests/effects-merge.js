// Combine two independent orders by pooling raw samples, never averaging
// the reported FPS. Keep all timing, startup and resource data per trial.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { summarize, writeReport } from './effects-report.js'
const dirs = process.argv.slice(2)
const output = process.env.SHOTS || 'captures/effects-combined'
assert.equal(dirs.length, 2, 'Pass the basic-first and pooled-first result directories')
assert.ok(!dirs.some((d) => resolve(d) === resolve(output)))
const [a, b] = dirs.map((d) => JSON.parse(readFileSync(join(d, 'metrics.json'), 'utf8')))
assert.deepEqual(a.errors, [])
assert.deepEqual(b.errors, [])
assert.deepEqual(a.adapter, b.adapter)
assert.deepEqual(a.source, b.source)
assert.deepEqual(a.limits, b.limits)
assert.deepEqual(a.config, { ...b.config, order: b.config.order.slice().reverse() })
assert.equal(a.runs.length, b.runs.length)
const combined = {
  adapter: a.adapter,
  limits: a.limits,
  source: a.source,
  errors: [],
  host: [a.host, b.host],
  config: { ...a.config, order: [a.config.order, b.config.order] },
  runs: [],
}
function hash(dir, filename) {
  assert.match(filename, /^\d+x\d+-\d+-(?:basic|pooled)-(?:release|assembled|scatter)\.jpg$/)
  return createHash('sha256')
    .update(readFileSync(join(dir, filename)))
    .digest('hex')
}
const images = new Map()
for (const r of a.runs) {
  const other = b.runs.find(
    (t) => r.count === t.count && r.mode === t.mode && r.w === t.w && r.h === t.h,
  )
  assert.ok(other)
  assert.deepEqual(r.measured, other.measured)
  const variants = [r, other]
  const run = {
    count: r.count,
    mode: r.mode,
    w: r.w,
    h: r.h,
    step: r.step,
    total: r.total,
    sparks: r.sparks,
    totalMs: r.totalMs + other.totalMs,
    measured: r.measured,
    resources: {
      simulationBytes: r.resources.simulationBytes,
      uploadBytes: r.resources.uploadBytes,
      attributeAndIndexBytes: r.resources.attributeAndIndexBytes,
    },
    samples: variants.flatMap((s, k) => s.samples.map((sample) => ({ trial: k + 1, ...sample }))),
    raf: variants.flatMap((v) => v.raf),
    trials: variants.map(({ samples, ...metadata }, k) => ({
      order: combined.config.order[k],
      ...metadata,
    })),
    stills: r.stills.map((s, k) => {
      const image = hash(dirs[0], s.file)
      const repeatSHA256 = hash(dirs[1], other.stills[k].file)
      const sharedImage = images.get(image)
      if (!sharedImage) images.set(image, s.file)
      const repeatRGBA = other.stills[k].rgbaSHA256
      return { ...s, imageSHA256: image, repeatSHA256, repeatRGBA, sharedImage }
    }),
  }
  run.summary = summarize(run)
  combined.runs.push(run)
}
mkdirSync(output, { recursive: true })
writeFileSync(join(output, 'metrics.json'), JSON.stringify(combined, null, 2))
writeReport(output, combined, dirs[0])
console.log(
  'Pooled',
  combined.runs.reduce((n, r) => n + r.samples.length, 0),
  'samples from',
  dirs.length,
  'trials',
)
