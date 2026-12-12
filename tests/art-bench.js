// No game navigation. Isolate the actual Canvas painters and compare pixels.
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const src = (file) =>
  readFileSync(file, 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '')
const names = process.argv.slice(2)
const files = Object.fromEntries(
  (names.length ? names : ['public/art.js']).map((file) => [file, src(file)]),
)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--no-first-run',
    '--renderer-process-limit=1',
  ],
})
const results = []
try {
  const page = await browser.newPage({ viewport: { width: 256, height: 256 } })
  for (let run = 0; run < Number(process.env.RUNS || 4); run++) {
    for (const file of run % 2 ? Object.keys(files).reverse() : Object.keys(files)) {
      const verify = run === 0 || !!process.env.VERIFY
      const result = await page.evaluate(
        ({ code, verify, off }) => {
          const canvases = [],
            timings = []
          const T = {
            CanvasTexture: class {
              constructor(image) {
                this.image = image
                canvases.push(image)
              }
            },
            NoColorSpace: 0,
            SRGBColorSpace: 1,
          }
          if (off)
            code = code.replaceAll("document.createElement('canvas')", 'new OffscreenCanvas(1,1)')
          code = code.replace(
            'paint(c, w, h)',
            'const started=performance.now();paint(c,w,h);timings.push([w,h,performance.now()-started])',
          )
          const lib = new Function('T', 'timings', code + '\nreturn {textures,sign,rand}')(T, timings)
          const start = performance.now()
          const t = lib.textures()
          const generated = performance.now() - start
          const hashes = []
          for (const n of ['carpet', 'spades', 'hearts', 'rug', 'wheel', 'stars'])
            if (!t[n]) throw Error('missing ' + n)
          lib.sign('Grand Arena')
          const all = performance.now() - start
          if (verify) {
            for (const a of canvases) {
              const pixels = new Uint32Array(
                a.getContext('2d').getImageData(0, 0, a.width, a.height).data.buffer,
              )
              let h = 0x811c9dc5
              for (const p of pixels) h = Math.imul(h ^ p, 16777619)
              hashes.push([a.width, a.height, h >>> 0])
            }
          }
          for (const a of canvases) a.width = 1
          return { generated, all, timings, hashes, cursor: lib.rand() }
        },
        { code: files[file], verify, off: !!process.env.OFFSCREEN },
      )
      if (verify) assert.deepEqual(result.hashes, results[0]?.hashes ?? result.hashes, 'pixel mismatch')
      assert.equal(result.cursor, results[0]?.cursor ?? result.cursor, 'random stream changed')
      results.push({ file, run, ...result })
      console.log(file, run, result.generated.toFixed(1), result.all.toFixed(1))
    }
  }
} finally {
  await browser.close()
}
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(results, null, 2))
