// Test codec options against the full locally-served cold-start module set.
// Always compare decoded bytes. Pressure rows are measurements, not targets.
import { brotliCompressSync, gzipSync, brotliDecompressSync, gunzipSync, constants } from 'node:zlib'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const directory = process.env.SOURCE_DIR || process.cwd()
const all = (dir) =>
  readdirSync(join(directory, dir))
    .filter((f) => /^[a-z][a-z0-9.-]*\.(js|css|svg|html|json)$/.test(f))
    .map((f) => join(dir, f))
const files = [
  ...all('public'),
  ...all('public/lessons'),
  'node_modules/three/build/three.core.min.js',
  'node_modules/three/build/three.module.min.js',
]
const set = files.map((f) => readFileSync(join(directory, f)))
console.log(
  files.length,
  'files, raw',
  set.reduce((n, b) => n + b.length, 0),
)
for (const [enc, q] of [
  ['gzip', 1],
  ['gzip', 6],
  ['br', 1],
  ['br', 4],
  ['br', 5],
  ['br', 6],
  ['br', 8],
  ['br', 11],
]) {
  const timings = []
  let total = 0,
    peak = 0
  for (let r = 0; r < 3; r++) {
    const cpu = process.cpuUsage()
    const batch = set.map((data) => {
      const before = process.cpuUsage()
      const out =
        enc === 'gzip'
          ? gzipSync(data, { level: q })
          : brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: q } })
      const elapsed = process.cpuUsage(before)
      peak = Math.max(peak, elapsed.user + elapsed.system)
      return out
    })
    const elapsed = process.cpuUsage(cpu)
    timings.push(elapsed.user + elapsed.system)
    total = batch.reduce((n, b) => n + b.length, 0)
    for (const [i, b] of batch.entries())
      assert.deepEqual(enc === 'gzip' ? gunzipSync(b) : brotliDecompressSync(b), set[i])
  }
  console.log(
    enc,
    q,
    total,
    'bytes',
    timings.sort((a, b) => a - b)[1] / 1000,
    'ms cpu',
    peak / 1000,
    'ms peak file',
  )
}
