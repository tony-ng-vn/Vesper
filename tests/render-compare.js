// Use uncompressed screenshots, in sRGB at the actual buffer dimensions.
// A block structural-similarity score complements per-channel differences.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
const root = process.env.SHOTS || 'captures/render-lab'
const load = (name) => JSON.parse(readFileSync(join(root, name, 'profile.json')))
const ref = process.env.BASE || 'control'
const source = load(ref)
const labels = process.argv.slice(2)
async function pixels(name, file) {
  const img = await loadImage(join(root, name, file + '.png'))
  const ctx = createCanvas(img.width, img.height).getContext('2d')
  ctx.drawImage(img, 0, 0)
  return ctx.getImageData(0, 0, img.width, img.height)
}
const luminance = (data, i) => data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
function compare(a, b) {
  const { width: w, height: h } = a
  assert.equal(w, b.width)
  assert.equal(h, b.height)
  let mae = 0,
    ss = 0,
    tiles = 0,
    changed = 0,
    over = 0
  for (let y = 0; y < h; y += 8)
    for (let x = 0; x < w; x += 8) {
      let sx = 0,
        sy = 0,
        xx = 0,
        yy = 0,
        xy = 0,
        n = 0
      for (let i = y; i < y + 8 && i < h; i++)
        for (let j = x; j < x + 8 && j < w; j++) {
          const k = (i * w + j) * 4
          const ax = luminance(a.data, k),
            by = luminance(b.data, k)
          sx += ax
          sy += by
          xx += ax * ax
          yy += by * by
          xy += ax * by
          n++
          const error =
            Math.abs(a.data[k] - b.data[k]) +
            Math.abs(a.data[k + 1] - b.data[k + 1]) +
            Math.abs(a.data[k + 2] - b.data[k + 2])
          mae += error
          if (error) changed++
          if (error >= 3 * 24) over++
        }
      const mu = sx / n,
        nu = sy / n
      ss +=
        ((2 * mu * nu + 6.5025) * (2 * (xy / n - mu * nu) + 58.5225)) /
        ((mu * mu + nu * nu + 6.5025) * (xx / n - mu * mu + yy / n - nu * nu + 58.5225))
      tiles++
    }
  return {
    maePct: +(mae / (w * h * 3 * 2.55)).toFixed(4),
    ssim: +(ss / tiles).toFixed(6),
    changed,
    over24: over,
  }
}
function quantile(rows, field, q) {
  const vals = rows.map((row) => row[field]).sort((a, b) => a - b)
  return +vals[Math.ceil(vals.length * q) - 1].toFixed(2)
}
const result = []
for (const label of [ref, ...labels]) {
  const run = load(label)
  assert.deepEqual(run.problems, [])
  assert.equal(run.journal, true, label + ' missed journal')
  assert.deepEqual(
    run.results.map((r) => r.id),
    source.results.map((r) => r.id),
    label + ' room order differs',
  )
  const samples = run.results.flatMap((r) => r.frames)
  const rows = []
  for (const r of run.results) {
    const row = { id: r.id }
    const original = source.results.find((item) => item.id === r.id)
    // Never award a speedup for a different path, shading mode or resolution.
    const signature = (row) =>
      [row.atRest, ...row.frames, row.settled].map(
        ({ width, height, depth, moving, software, indirect }) => [
          width,
          height,
          depth,
          moving,
          software,
          indirect,
        ],
      )
    assert.deepEqual(signature(r), signature(original), label + ' settings differ in ' + r.id)
    for (const kind of ['travel', 'still']) {
      const file = r.id + '-' + kind + 'Image'
      row[kind] = compare(await pixels(ref, file), await pixels(label, file))
    }
    row.p50 = r.medians.elapsed
    row.draws = r.medians.calls
    row.triangles = r.medians.triangles
    rows.push(row)
  }
  const out = {
    label,
    sha256: run.sha256,
    journal: !!run.journal,
    loadMs: run.readyMs,
    n: samples.length,
    medianMs: quantile(samples, 'elapsed', 0.5),
    p95Ms: quantile(samples, 'elapsed', 0.95),
    cpuSubmitMs: quantile(samples, 'cpu', 0.5),
    steadyCaptureMs: quantile(
      run.results.map((r) => r.settled),
      'elapsed',
      0.5,
    ),
    avgCalls: Math.round(samples.reduce((a, b) => a + b.calls, 0) / samples.length),
    avgTriangles: Math.round(samples.reduce((a, b) => a + b.triangles, 0) / samples.length),
    maxHeapMiB: +(Math.max(...samples.map((x) => x.heap)) / 1048576).toFixed(2),
    stillSSIM: Math.min(...rows.map((x) => x.still.ssim)),
    travelSSIM: Math.min(...rows.map((x) => x.travel.ssim)),
    rooms: rows,
  }
  console.log(
    label,
    out.n,
    'frames',
    out.medianMs,
    out.p95Ms,
    'ms',
    out.avgTriangles,
    'triangles',
    out.stillSSIM,
    out.travelSSIM,
    'worst SSIM',
  )
  result.push(out)
}
writeFileSync(join(root, 'comparison.json'), JSON.stringify(result, null, 2) + '\n')
