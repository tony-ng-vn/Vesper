// Local-only launcher. Uses a temporary loopback socket and exact file allowlist.
// Does not start Vesper, load a guest account or modify a game database.
import { summarize, writeReport } from './effects-report.js'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { availableParallelism, cpus, loadavg, totalmem } from 'node:os'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
const live = process.argv.includes('--live')
const tiny = process.env.CHECK === '1'
const sizes = (process.env.SIZES ?? (tiny ? '400x240' : '960x540')).split(',')
const counts = (process.env.COUNTS ?? (tiny ? '2' : '20,100,200')).split(',').map(Number)
const frames = Number(process.env.FRAMES ?? (tiny ? 3 : 60))
const warmup = Number(process.env.WARMUP ?? (tiny ? 1 : 8))
const paced = Number(process.env.PACED ?? (tiny ? 1 : 18))
const root = process.env.SHOTS || 'captures/effects'
const cpu = process.env.ADAPTER === 'software'
const order = (process.env.ORDER || 'basic,pooled').split(',')
assert.deepEqual([...order].sort(), ['basic', 'pooled'])
assert.ok(
  [frames, warmup, paced].every((n) => Number.isInteger(n) && n >= 0 && n <= 10000) && frames > 0,
)
const assets = [
  'effects-preview.js',
  'effects-runner.js',
  'effects-physics.js',
  'effects-scene.js',
  'three.module.min.js',
  'three.core.min.js',
]
const files = new Map(
  assets.map((name) => [
    '/' + name,
    readFileSync(
      new URL(
        (name.startsWith('three.') ? '../node_modules/three/build/' : './') + name,
        import.meta.url,
      ),
    ),
  ]),
)
const html =
  '<!doctype html><meta charset="utf-8"><title>Wind-up model test</title><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block}</style><script type="importmap">{"imports":{"three":"/three.module.min.js"}}</script><canvas></canvas>' +
  (live ? '<script type="module" src="/effects-preview.js"></script>' : '')
const server = createServer((req, res) => {
  const body = req.url === '/' ? html : files.get(req.url)
  if (!body || req.method !== 'GET') {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, {
    'Content-Type': req.url === '/' ? 'text/html' : 'application/javascript',
    'Cache-Control': 'no-store',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
  })
  res.end(body)
})
if (live) {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  console.log('Local inspection at http://127.0.0.1:' + server.address().port + '/')
  await new Promise((resolve) => {
    process.once('SIGTERM', resolve)
    process.once('SIGINT', resolve)
  })
  server.close()
  process.exit(0)
}
mkdirSync(root, { recursive: true })
let browser
const limits = {}
for (const file of ['cpu.max', 'memory.max']) {
  try {
    limits[file] = readFileSync('/sys/fs/cgroup/' + file, 'utf8').trim()
  } catch {
    /* portable runner */
  }
}
const source = {}
for (const [filename, bytes] of files)
  source[filename.slice(1)] = createHash('sha256').update(bytes).digest('hex')
const report = {
  limits,
  source,
  host: {
    cpu: cpus()[0]?.model,
    cores: cpus().length,
    available: availableParallelism(),
    memory: totalmem(),
    load: loadavg(),
  },
  config: { tiny, frames, warmup, paced, sizes, counts, order },
  errors: [],
  runs: [],
}
const save = () => writeFileSync(join(root, 'metrics.json'), JSON.stringify(report, null, 2))
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--enable-precise-memory-info',
      ...(cpu ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : []),
    ],
  })
  const page = await browser.newPage()
  const processSession = await browser.newBrowserCDPSession()
  // Totals for this test Chromium only. A SwiftShader GPU process consumes CPU.
  await page.exposeFunction('processSnapshot', async () => {
    try {
      return (await processSession.send('SystemInfo.getProcessInfo')).processInfo
    } catch {
      return []
    }
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      report.errors.push(m.text())
      console.error(m.text())
    }
  })
  page.on('pageerror', (e) => report.errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port)
  report.adapter = await page.evaluate(async () => {
    window.lab = await import('/effects-runner.js')
    return window.lab.adapter
  })
  const target = await page.context().newCDPSession(page)
  console.log(report.adapter.renderer, 'timer', report.adapter.timer)
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number)
    assert.ok([width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 8192))
    await page.setViewportSize({ width, height })
    for (const count of counts) {
      let previous
      for (const mode of order) {
        // Drop the previous scene and JPEG strings before the next case.
        // No forced collection within a sample window.
        await target.send('HeapProfiler.collectGarbage')
        const run = await page.evaluate((opts) => window.lab.run(opts), {
          width,
          height,
          count,
          mode,
          warmup,
          frames,
          paced,
        })
        for (const s of run.stills) {
          s.file = [size, count, mode, s.name].join('-') + '.jpg'
          writeFileSync(join(root, s.file), Buffer.from(s.image.split(',')[1], 'base64'))
          delete s.image
        }
        run.summary = summarize(run)
        report.runs.push(run)
        save()
        const a = run.summary
        console.log(
          size,
          count,
          mode,
          'draws',
          a.draws.mean,
          'ms',
          a.frameMs.mean.toFixed(2),
          'fps',
          a.serialFps.toFixed(1),
          'p95',
          a.frameMs.p95.toFixed(2),
          'gpu',
          a.gpuMs?.mean,
        )
        assert.equal(a.points.mean, count * 24)
        assert.equal(a.draws.min, mode === 'pooled' ? 9 : 9 * count + 2)
        assert.equal(a.draws.min, a.draws.max)
        assert.equal(run.resources.uploadProbe.bytes, run.resources.uploadBytes)
        assert.equal(run.resources.uploadProbe.calls, run.resources.uploadBuffers)
        assert.equal(run.resources.afterPrograms, 0)
        assert.equal(run.resources.afterTextures, 0)
        assert.equal(run.resources.uploadBytes, (8 * run.total + 3 * run.sparks) * 4)
        assert.deepEqual([run.w, run.h], [width, height])
        assert.equal(run.resources.afterGeometries, 0)
        assert.deepEqual(report.errors, [])
        if (previous) {
          assert.deepEqual(run.measured, previous.measured)
          assert.equal(a.triangles.mean, previous.summary.triangles.mean)
          for (const [index, shot] of run.stills.entries()) {
            assert.deepEqual(previous.stills[index].state, shot.state)
            assert.ok(shot.parity && shot.parity.rmse < 0.5, JSON.stringify(shot.parity))
          }
        }
        previous = run
      }
    }
  }
  report.host.loadEnd = loadavg()
  const archive = writeReport(root, report)
  // Confirm that the exported comparison opens with no external assets.
  await page.setContent(archive)
  await page.locator('button[data-step]').last().click()
  await page.locator('select').selectOption('0')
  const targetLabel = await page.locator('#target').innerText()
  assert.match(targetLabel, /120 Hz/)
  assert.match(targetLabel, /240 Hz/)
  const shot = await page.evaluate(async () => {
    const image = document.querySelector('#photo')
    await image.decode()
    return [image.naturalWidth, image.naturalHeight, document.querySelectorAll('tbody tr').length]
  })
  assert.deepEqual(shot, [report.runs[0].w, report.runs[0].h, report.runs.length])
  assert.deepEqual(report.errors, [])
} finally {
  save()
  await browser?.close()
  server.close()
}
