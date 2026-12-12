// Build an offline, read-only view of a completed run. Raw measurements
// remain next to the test suite. Use SHOTS=<lab>/quiet for the capture pair.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { room } from '../public/plan.js'
const input = process.env.SHOTS || 'captures/quiet'
const data = (file) => JSON.parse(readFileSync(join('docs/checks', file + '.json'), 'utf8'))
const evidence = {
  sessions: data('swarm-10000'),
  variants: data('release/variants/comparison'),
  pair: data('release/quiet/comparison'),
  reversed: data('release/quiet-reverse/comparison'),
  loaded: [data('release/paired/comparison'), data('release/reverse/comparison')],
  sweep: data('release/sweep').results,
}
const names = {
  control: 'Control',
  v1: 'Travel shader',
  v2: 'Visibility',
  v3: 'Streaming',
  v4: 'Post processing',
  v5: 'Depth prepass',
  composite: 'Four combined',
  release: 'Selected build',
}
const { pair, sessions, variants, sweep } = evidence
const file = (tag, key, phase) =>
  readFileSync(join(input, tag, key + '-' + phase + 'Image.png')).toString('base64')
const photos = pair.map((p) =>
  p.rooms.map((r) => ['travel', 'still'].map((k) => file(p.label, r.id, k))),
)
const titles = pair[0].rooms.map((r) => room(r.id).name)
const fmt = (n) => n.toLocaleString('en-US')
const percentile = (samples, q) =>
  samples.slice().sort((a, b) => a - b)[Math.ceil(samples.length * q) - 1]
const table = (a) =>
  a
    .map(
      (row) =>
        '<tr><th>' +
        names[row.label] +
        '</th><td>' +
        fmt(row.avgTriangles) +
        '</td><td>' +
        fmt(row.avgCalls) +
        '</td><td>' +
        row.cpuSubmitMs +
        '</td><td>' +
        row.medianMs +
        '</td><td>' +
        row.p95Ms +
        '</td><td>' +
        row.maxHeapMiB +
        '</td><td>' +
        row.travelSSIM.toFixed(4) +
        '</td></tr>',
    )
    .join('')
const header =
  '<thead><tr><th>Build</th><th>Triangles</th><th>Draws</th><th>Submit</th><th>Median</th><th>p95</th><th>Heap</th><th>SSIM</th></tr></thead>'
const reduction = ((1 - pair[1].avgTriangles / pair[0].avgTriangles) * 100).toFixed(1)
const rotations = sweep.flatMap((x) => x.times)
const sceneRows = sweep
  .map((s) => {
    const md = percentile(s.times, 0.5),
      hi = percentile(s.times, 0.95)
    return (
      '<tr><th>' +
      room(s.room).name +
      '</th><td>' +
      s.settled.draws +
      '</td><td>' +
      fmt(s.settled.triangles) +
      '</td><td>' +
      s.settled.heap +
      '</td><td>' +
      s.buffers.rooms +
      '</td><td>' +
      md +
      '</td><td>' +
      hi +
      '</td><td><svg viewBox="0 0 144 42" width="144" height="42" aria-label="24 movement intervals">' +
      s.times
        .map((x, i) => {
          const h = Math.min(42, x / 15)
          return (
            '<rect x="' +
            i * 6 +
            '" y="' +
            (42 - h) +
            '" width="4" height="' +
            h +
            '" fill="' +
            (x > 630 ? '#dc8977' : '#a3cbbb') +
            '"><title>Step ' +
            (i + 1) +
            ' · ' +
            x +
            ' ms</title></rect>'
          )
        })
        .join('') +
      '</svg></td></tr>'
    )
  })
  .join('')
const font = (id) =>
  'data:font/woff2;base64,' + readFileSync('public/lessons/art/' + id + '.woff2').toString('base64')
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vesper · Engine trials</title>
<style>
@font-face{font-family:Head;src:url(${font('source-serif-4-latin-600-normal')})}
@font-face{font-family:Copy;src:url(${font('inter-latin-400-normal')})}
*{box-sizing:border-box}body{margin:0;background:#151413;color:#f4ecd9;font:15px/1.56 Copy,system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{margin:0 auto;max-width:1160px;padding:35px 4% 80px}nav{display:flex;justify-content:space-between;flex-wrap:wrap;gap:18px;align-items:center;padding-bottom:18px;border-bottom:1px solid #75706766}small,nav b{letter-spacing:.17em;color:#d8b675;text-transform:uppercase;font-size:12px}nav div{display:flex;gap:19px}a{color:#ede3cb;text-decoration:none;font-size:14px}
h1,h2{font:clamp(34px,5.3vw,58px)/1.12 Head,Georgia,serif;letter-spacing:-.02em;margin:15px 0 22px;text-wrap:balance}h2{font-size:clamp(28px,4vw,41px)}
p{max-width:77ch;margin:16px 0 24px;color:#d1cabb;text-wrap:pretty}strong{color:#f9ead1}section{padding:48px 0;border-bottom:1px solid #77746a66}
.controls{display:flex;flex-wrap:wrap;align-items:center;gap:12px 25px;margin:24px 0 15px}select,button{padding:10px 15px;font:inherit;border:1px solid #746957;color:#eddcb9;background:#201d1a;border-radius:24px;cursor:pointer}button[aria-pressed=true]{color:#20180f;background:#e2c07d}
.frame{aspect-ratio:1.6;position:relative;background:#0c0c0d;overflow:hidden;border:1px solid #7a6a51;border-radius:10px}.frame img{position:absolute;inset:0;object-fit:contain;width:100%;height:100%}#left{clip-path:inset(0 50% 0 0)}#divider{position:absolute;left:50%;top:0;bottom:0;width:2px;background:#f6dfad}.frame span{position:absolute;bottom:12px;padding:6px 11px;background:#090805c7;font-size:13px;border-radius:20px}
input{width:100%;height:32px;accent-color:#e7be74}output{color:#e6cd99;display:block;min-height:2em}table{border-collapse:collapse;width:100%;font-size:14px;white-space:nowrap}td,th{padding:13px 15px;text-align:right;border-bottom:1px solid #68605766}th:first-child{text-align:left;padding-left:0}th{font-weight:500}thead th{color:#deb879}tr:hover{background:#44392944}svg{vertical-align:middle}.scroll{overflow:auto;padding-bottom:6px}summary{cursor:pointer;color:#cfb27a}pre{white-space:pre-wrap;font-size:12px}button:focus-visible,a:focus-visible,select:focus-visible{outline:3px solid #e6b859;outline-offset:3px}
@media(max-width:540px){section{padding:32px 0}body{font-size:14px}.frame span{font-size:11px;padding:4px 8px}.controls{gap:10px}button{padding:8px 10px}td,th{padding:10px}}
</style>
<main><nav><b>Vesper &nbsp; ◆ &nbsp; 2.4</b><div><a href="#pair">Frames</a><a href="#lab">Trials</a><a href="#rooms">Rooms</a><a href="#play">Play</a></div></nav>
<section id="pair"><small>01 &nbsp; / &nbsp; Renderer</small><h1>Less geometry at eye height</h1>
<p>Across three moving views, the selected renderer submitted <strong>${reduction}% fewer triangles</strong> at the same resolution. It checks visibility in groups of 32 triangles, preserves surfaces seen in reflections and reuses memory between rooms. Move the divider to compare the captured frames.</p>
<div class="controls"><select id="room" aria-label="Room">${titles.map((n, i) => '<option value="' + i + '">' + n + '</option>').join('')}</select><div><button id="still" aria-pressed="true">At rest</button> <button id="walk" aria-pressed="false">Moving</button></div></div>
<div class="frame"><img id="right" alt="Selected renderer"><img id="left" alt="Original renderer"><i id="divider"></i><span style="left:10px">Control</span><span style="right:10px">Selected</span></div>
<input id="wipe" type="range" min="0" max="100" value="50" aria-label="Control image coverage"><output id="meta" aria-live="polite"></output>
<p>The comparison used 18 steps in each of three rooms per build. Each draw included a one-pixel readback to wait for completion. Times are milliseconds. Submit measures CPU time until commands were issued, including any driver stalls. Median and p95 include the wait. Heap is the largest sampled JavaScript heap in MiB. SSIM is the lowest image similarity among moving views, where 1 means a perfect structural match.</p>
<div class="scroll" tabindex="0"><table>${header}<tbody>${table(pair)}</tbody></table></div>
<p>We held other heavy tests during these two comparisons. The first started with the control. The next ran the selected build first. We checked that all 54 moving frames in each run used the full indirect light field.</p>
<div class="scroll" tabindex="0"><table>${header}<tbody>${table(evidence.reversed.slice().reverse())}</tbody></table></div>
<p>Chromium used SwiftShader on shared CPUs. The geometry reduction held across all runs. The selected median was 6–7% slower in the quiet trials and peak sampled heap was 45–58% lower. Two follow-up trials kept the new cache while disabling only mesh-region checks. They measured 134.3 and 131.5 ms at the median and 199.1 and 207.7 ms at p95. We kept the combined path for its lower geometry cost and tail times.</p>
<details><summary>Earlier comparisons under load</summary><p>The first loaded pair ran the control first. The second began with the selected renderer while the computer was also producing a 4K capture. The first build in each pair ran slower. The later trials above check the actual light field on every frame.</p>
<div class="scroll" tabindex="0"><table>${header}<tbody>${table(evidence.loaded[0])}${table(evidence.loaded[1].slice().reverse())}</tbody></table></div></details></section>
<section id="lab"><small>02 &nbsp; / &nbsp; Implementation</small><h2>Five isolated alternatives</h2>
<p>Each build got 14 measured steps in each room, the same camera path, scene, graphics settings and image checks. This first complete comparison overlapped with simulations and recovery tests. The baseline had the shortest median. We kept visibility and streaming for lower triangle counts, bounded memory and fidelity, then retested the combination above.</p>
<div class="scroll" tabindex="0"><table>${header}<tbody>${table(variants)}</tbody></table></div>
<p>The travel shader changed the glow of columns. The post-processing experiment moved exposure calculations into the vertex stage. The depth prepass drew additional objects. None showed a repeatable enough benefit to keep. Four combined included the first four approaches.</p></section>
<section id="rooms"><small>03 &nbsp; / &nbsp; The house</small><h2>A turn in every room</h2>
<p>${rotations.length} intervals, median <strong>${percentile(rotations, 0.5)} ms</strong> and p95 <strong>${percentile(rotations, 0.95)} ms</strong>. Every row shows the settled workload at 1280 × 800 followed by intervals from a 24-step turn. Movement used a 644 × 402 buffer. Bars are capped at 630 ms. Rust marks a longer interval. Hover for the exact value.</p>
<div class="scroll" tabindex="0"><table><thead><tr><th>Room</th><th>Draws</th><th>Triangles</th><th>Heap</th><th>Rooms held</th><th>Median</th><th>p95</th><th>Turn</th></tr></thead><tbody>${sceneRows}</tbody></table></div>
<p>The 120 Hz target needs 8.33 ms. This machine misses it. The slowest transition in the turn samples took ${fmt(Math.max(...rotations))} ms. Use Room view on a slow device.</p></section>
<section id="play"><small>04 &nbsp; / &nbsp; Gameplay</small><h2>From a bad landing to a repeatable test</h2><p>Check cases 47 and 53 in the seeded guest run. Previously the recipient of a Refectory invitation could land inside the bench. A shared arrival search now checks floor clearance, view and room before placing the guest.</p>
<p><strong>${fmt(sessions.sessions)} sessions</strong> · ${fmt(sessions.steps)} movement steps · ${fmt(sessions.matches)} matches · ${fmt(sessions.moves)} decisions · ${sessions.seasons} complete seasons. Two repeats agreed on the run digest. These are local simulations. A smaller set used independent browser guests.</p>
<p>In a separate matched series of 1,000 games, repeated moving positions fell from 150 to 8. A fixed opening gave the second player a forced win in Thread of Gold. The revised opening balances each seat’s chance at the stronger starting square. An independent series confirms that this matters in practice.</p>
</section><details><summary>Typeface licences</summary><pre>${['inter', 'source-serif-4'].map((f) => readFileSync('public/lessons/art/' + f + '-LICENSE.txt', 'utf8').replaceAll('<', '&lt;')).join('\n')}</pre></details></main>
<script>
const frames=${JSON.stringify(photos)}
const scans=${JSON.stringify(pair[1].rooms)}
const find=id=>document.getElementById(id)
let mode=1
function draw(phase){
  mode=phase
  const i=Number(find('room').value)
  for(const [n,id] of ['left','right'].entries())find(id).src='data:image/png;base64,'+frames[n][i][phase]
  find('walk').setAttribute('aria-pressed',String(!phase))
  find('still').setAttribute('aria-pressed',String(!!phase))
  const record=scans[i][phase?'still':'travel']
  find('meta').textContent=(phase?'1088 × 680':'644 × 402')+' · '+record.changed.toLocaleString('en-US')+' changed pixels · '+record.over24+' with mean difference ≥ 24 of 255'
}
find('room').onchange=()=>draw(mode)
find('walk').onclick=()=>draw(0)
find('still').onclick=()=>draw(1)
find('wipe').oninput=e=>{
  const n=e.target.value
  find('left').style.clipPath='inset(0 '+(100-n)+'% 0 0)'
  find('divider').style.left=n+'%'
}
draw(1)
</script></html>`
writeFileSync('docs/Benchmarks.html', html)
