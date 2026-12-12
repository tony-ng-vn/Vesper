// Compare the final 3840x2160 game buffer, restricted to actual shadow
// pixels so the unchanged floor and walls cannot inflate the score.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.argv[2]
const report = JSON.parse(readFileSync(join(dir, 'report.json'))).report
const width = 3840,
  height = 2160
const canvas = createCanvas(width, height),
  c = canvas.getContext('2d')
for (const { id, atlas } of report) {
  const load = async (size) => {
    const image = await loadImage(join(dir, id + (size === atlas ? '' : '-' + size) + '.png'))
    assert.equal(image.width, width)
    assert.equal(image.height, height)
    c.drawImage(image, 0, 0)
    return c.getImageData(0, 0, width, height).data
  }
  const ref = await load(384)
  const off = await load(0)
  const pts = []
  for (let j = 4 * width * 500; j < ref.length; j += 4) {
    const shift = (off[j] + off[j + 1] + off[j + 2] - ref[j] - ref[j + 1] - ref[j + 2]) / 3
    if (shift > 4) pts.push(j)
  }
  assert(pts.length > 1000, id + ' has no receiving surface')
  for (const size of [0, 128, 192, 256]) {
    const d = size ? await load(size) : off
    const hist = new Uint32Array(256)
    let mae = 0,
      peak = 0,
      energy = 0,
      control = 0
    for (const j of pts) {
      const e =
        (Math.abs(ref[j] - d[j]) + Math.abs(ref[j + 1] - d[j + 1]) + Math.abs(ref[j + 2] - d[j + 2])) /
        3
      mae += e
      peak = Math.max(e, peak)
      hist[Math.round(e)]++
      energy += off[j] + off[j + 1] + off[j + 2] - d[j] - d[j + 1] - d[j + 2]
      control += off[j] + off[j + 1] + off[j + 2] - ref[j] - ref[j + 1] - ref[j + 2]
    }
    const percentile = (q) => {
      let sum = 0
      return hist.findIndex((v) => (sum += v) >= q * pts.length)
    }
    console.log(
      JSON.stringify({
        id,
        size,
        pixels: pts.length,
        mae: +(mae / pts.length).toFixed(3),
        p90: percentile(0.9),
        p99: percentile(0.99),
        peak,
        energy: +(energy / control).toFixed(4),
      }),
    )
  }
}
