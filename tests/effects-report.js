// Emit a portable HTML comparison. The archived JPEGs, per-frame CSV and
// full JSON are embedded so the report also works when opened from disk.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

function distribution(a) {
  const values = a.filter(Number.isFinite).sort((x, y) => x - y)
  if (!values.length) return null
  const quant = (q) => values[Math.max(0, Math.ceil(q * values.length) - 1)]
  return {
    n: values.length,
    min: values[0],
    p50: quant(0.5),
    p95: quant(0.95),
    p99: quant(0.99),
    max: values.at(-1),
    mean: values.reduce((a, b) => a + b, 0) / values.length,
  }
}
export function summarize({ samples, raf, totalMs }) {
  const s = { rafMs: distribution(raf) }
  for (const key of [
    'physicsMs',
    'submitMs',
    'cpuMs',
    'waitMs',
    'gpuMs',
    'frameMs',
    'heap',
    'draws',
    'points',
    'triangles',
  ])
    s[key] = distribution(samples.map((x) => x[key]))
  s.serialFps = 1000 / s.frameMs.mean
  s.elapsedFps = (samples.length * 1000) / totalMs
  s.rafFps = s.rafMs ? 1000 / s.rafMs.mean : null
  s.at120 = samples.filter((x) => x.frameMs <= 1000 / 120).length / samples.length
  s.at240 = samples.filter((x) => x.frameMs <= 1000 / 240).length / samples.length
  return s
}
function bind() {
  const data = JSON.parse(document.querySelector('#measurements').textContent)
  const assets = JSON.parse(document.querySelector('#assets').textContent)
  const get = (id) => document.getElementById(id)
  const n = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—')
  let current = 0,
    still = 1
  function show(i) {
    current = i
    const run = data.runs[i],
      m = run.summary
    const img = run.stills[still]
    get('photo').src = assets[img.sharedImage ?? img.file]
    get('photo').alt = run.count + ' toy cars at the ' + img.name + ' stage'
    get('download').download = img.file
    get('download').href = assets[img.sharedImage ?? img.file]
    get('setting').value = String(i)
    get('buffer').textContent =
      run.w +
      ' × ' +
      run.h +
      ' · ' +
      run.total +
      ' rigid parts · ' +
      run.sparks +
      ' particles · ' +
      run.count +
      ' lights'
    get('fps').textContent = n(m.serialFps)
    get('fps').title = 'Average over completed frames'
    get('p95').textContent = n(m.frameMs.p95) + ' ms'
    get('calls').textContent = m.draws.max.toLocaleString('en-US')
    get('tri').textContent = m.triangles.max.toLocaleString('en-US')
    get('timing').textContent =
      'Per frame, physics took ' +
      n(m.physicsMs.mean) +
      ' ms, submission took ' +
      n(m.submitMs.mean) +
      ' ms and the readback wait took ' +
      n(m.waitMs.mean) +
      ' ms on average. The 99th percentile was ' +
      n(m.frameMs.p99) +
      ' ms and the slowest frame took ' +
      n(m.frameMs.max) +
      ' ms. Browser callbacks averaged ' +
      n(m.rafFps) +
      ' Hz in a separate run.'
    get('memory').textContent =
      'Peak sampled JS heap ' +
      (m.heap ? n(m.heap.max / 1048576) + ' MiB' : 'unavailable') +
      ' · simulation arrays ' +
      n(run.resources.simulationBytes / 1024) +
      ' KiB · dynamic vertex uploads ' +
      n(run.resources.uploadBytes / 1024) +
      ' KiB per frame.'
    const trials = run.trials ?? [run]
    const cpu = trials.flatMap((trial) => Object.values(trial.cpuByProcessMs ?? {}))
    const total = cpu.reduce((sum, value) => sum + value, 0)
    get('process').textContent = cpu.length
      ? 'All Chromium processes used an average of ' +
        n(total / run.samples.length) +
        ' CPU ms per completed frame. Work on parallel cores can exceed elapsed time.'
      : 'Browser process CPU counters were unavailable.'
    get('target').textContent =
      run.samples.length +
      ' completed frames · ' +
      n(100 * m.at120) +
      '% within 8.33 ms at 120 Hz · ' +
      n(100 * m.at240) +
      '% within 4.17 ms at 240 Hz'
    get('repeats').textContent =
      run.trials
        ?.map((t) => t.order[0] + ' first · ' + n(t.summary.serialFps) + ' FPS')
        .join('  /  ') ?? ''
    const ceiling = Math.max(m.frameMs.max, 10)
    const pts = run.samples.map((v, j) =>
      [(j * 640) / Math.max(1, run.samples.length - 1), 78 - (v.frameMs * 75) / ceiling].join(','),
    )
    get('frames').setAttribute('points', pts.join(' '))
    for (const hz of [120, 240]) {
      const target = 78 - (75 * 1000) / hz / ceiling
      const line = get('line' + hz)
      line.setAttribute('y1', target)
      line.setAttribute('y2', target)
    }
    for (const [k, button] of [...document.querySelectorAll('[data-step]')].entries())
      button.setAttribute('aria-pressed', String(k === still))
    for (const [k, row] of [...document.querySelectorAll('tbody tr')].entries())
      row.setAttribute('aria-current', String(k === i))
  }
  get('adapter').textContent = data.adapter.renderer
  get('label').textContent = data.config.tiny
    ? 'Local compilation check'
    : 'WebGL 2 · Toy car stress test'
  for (const [i, r] of data.runs.entries()) {
    const s = r.summary
    const opt = new Option(r.count + ' toys · ' + r.mode + ' · ' + r.w + ' × ' + r.h, i)
    get('setting').add(opt)
    const row = get('table').insertRow()
    const fields = [
      r.count,
      r.mode,
      r.w + '×' + r.h,
      s.draws.max,
      n(s.cpuMs.mean),
      n(s.gpuMs?.mean),
      n(s.frameMs.p50),
      n(s.frameMs.p95),
      n(s.serialFps),
    ]
    for (const [j, v] of fields.entries()) {
      const cell = row.insertCell()
      if (j === 1) {
        const button = document.createElement('button')
        button.textContent = v
        button.onclick = () => show(i)
        button.setAttribute('aria-label', 'Inspect ' + opt.text)
        cell.appendChild(button)
      } else cell.textContent = v
    }
  }
  get('setting').onchange = () => show(+get('setting').value)
  for (const [k, b] of [...document.querySelectorAll('[data-step]')].entries())
    b.onclick = () => {
      still = k
      show(current)
    }
  get('json').href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  show(
    Math.max(
      0,
      data.runs.findIndex((r) => r.mode === 'pooled'),
    ),
  )
}

export function writeReport(root, report, imageRoot = root) {
  const keys = Object.keys(report.runs[0].samples[0])
  const rows = report.runs.flatMap((r) =>
    r.samples.map((s) => [r.w, r.h, r.count, r.mode, ...keys.map((k) => s[k])].join(',')),
  )
  const csv = Buffer.from(['width,height,toys,mode,' + keys.join(','), ...rows].join('\n') + '\n')
  writeFileSync(join(root, 'frames.csv'), csv)
  const assets = {}
  for (const run of report.runs)
    for (const f of run.stills)
      if (!f.sharedImage)
        assets[f.file] =
          'data:image/jpeg;base64,' + readFileSync(join(imageRoot, f.file)).toString('base64')
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Clockwork arena · WebGL performance</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(at top,#231f1a,#090c10 71%);color:#e8dec8;font:15px/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:980px;padding:clamp(12px,3vw,32px);margin:auto}
h1,h2{font:normal 26px Georgia,serif}
h1{font-size:clamp(32px,5vw,50px);margin:.1em 0 .35em}
nav,footer,.facts{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
nav{justify-content:space-between;margin-bottom:18px}
select,button,details{font:inherit;color:inherit;background:#1a1919;border:1px solid #65543e;border-radius:9px;padding:8px 12px}
button,select,summary{cursor:pointer}
button{font-size:13px}
button[aria-pressed=true],button:hover{background:#dbb675;color:#211a14}
#photo{display:block;width:100%;border-radius:16px;border:1px solid #554633;background:#0b0f14}
p{color:#ccc1af}
.facts{justify-content:space-between;margin:16px 0}
.facts span,small{font-size:11px;color:#dbb675;text-transform:uppercase;letter-spacing:.13em}
.facts b{display:block;color:#ffefcf;font:normal 25px Georgia,serif;letter-spacing:0;text-transform:none}
a{color:#ebc987}
footer{font-size:13px;color:#b1a48e;margin-top:20px}
svg{width:100%}
.scroll{overflow:auto}
table{border-collapse:collapse;width:100%;font-size:14px}
td,th{padding:9px 10px 9px 3px;text-align:right;border-bottom:1px solid #ffffff1c;white-space:nowrap}
th{font-weight:500;color:#bcb19c}
tr[aria-current=true]{background:#dbb67514;color:#ffdb98}
td button{border:0;background:none;text-decoration:underline;text-underline-offset:4px;padding:4px}
</style></head><body><main>
<small id="label"></small>
<h1>Clockwork arena</h1>
<nav><select id="setting" aria-label="Choose count and renderer"></select><div><button data-step>Assembled</button> <button data-step>Release</button> <button data-step>Scatter</button></div></nav>
<img id="photo" alt="">
<nav><p id="buffer"></p><a id="download" download>Save still</a></nav>
<div class="facts" aria-live="polite"><span>Serial FPS<b id="fps"></b></span><span>95th percentile<b id="p95"></b></span><span>Draws<b id="calls"></b></span><span>Triangles<b id="tri"></b></span></div>
<p id="target"></p><details><summary>Frame timing and memory</summary><p id="repeats"></p>
<svg viewBox="0 0 640 80" role="img" aria-label="Frame latency over time. Dashed lines show 120 and 240 Hz budgets."><line id="line120" x1="0" x2="640" stroke="#8fcfbe" stroke-dasharray="4 6"/><line id="line240" x1="0" x2="640" stroke="#c6a9ff" stroke-dasharray="2 5"/><polyline id="frames" fill="none" stroke="#dbb675" stroke-width="1.8"/></svg>
<p id="timing"></p><p id="process"></p><p id="memory"></p></details>
<h2>At the same workload</h2>
<div class="scroll"><table><thead><tr><th>Toys</th><th>Renderer</th><th>Buffer</th><th>Draws</th><th>CPU ms</th><th>GPU ms</th><th>p50 ms</th><th>p95 ms</th><th>Serial FPS</th></tr></thead><tbody id="table"></tbody></table></div>
<p id="adapter"></p>
<p>Each toy has eight rigid parts, one local light and 24 sparks. Both renderers run identical fixed-step motion. Basic sends a draw per part and a particle stream per toy. Pooled groups matching parts and updates a shared particle buffer.</p>
<p>Every measured frame advances the same 1/120 second of simulated time. The two budgets measure completion speed. Monitor refresh and presentation latency are outside this test.</p>
<p>CPU time covers simulation and render submission. GPU queries measure the rendering commands and can overlap CPU work. On SwiftShader the CPU executes the graphics commands. Frame times include a one-pixel readback. A dash means the metric was unavailable.</p>
<footer><a id="json" download="metrics.json">Raw measurements</a><a download="frames.csv" href="data:text/csv;base64,${csv.toString('base64')}">Frame samples</a></footer></main>
<script type="application/json" id="assets">${JSON.stringify(assets)}</script>
<script type="application/json" id="measurements">${JSON.stringify(report).replaceAll('<', '\\u003c')}</script>
<script>(${bind.toString()})()</script></body></html>`
  writeFileSync(join(root, 'index.html'), html)
  return html
}
