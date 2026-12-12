// Self-contained offline review. Keep each captured PNG intact, including
// different raster sizes. This report does not decide which variant wins.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join, basename, dirname } from 'node:path'

const [dest, room, ...dirs] = process.argv.slice(2)
assert.ok(
  dest && /^[a-z]+$/.test(room) && dirs.length,
  'Pass output.html, room and one or more captures',
)
const step = process.env.STEP || 'turn'
assert.match(step, /^(turn|end|settled|stop|pan\d+)$/)
const baseline = step.startsWith('pan') ? step + 'ref' : 'rest'
const entries = []
for (const dir of dirs) {
  const read = async (suffix) => JSON.parse(await readFile(join(dir, room + suffix + '.json'), 'utf8'))
  const source = await read('')
  const metrics = (await read('-native'))[step]
  const verdict = await read('-native-critical')
  const samples = [baseline, step].map((name) => source.samples.find((row) => row.sample === name))
  for (const key of ['eye', 'angle', 'eyeProjection', 'room'])
    assert.deepEqual(samples[0][key], samples[1][key])
  const photos = await Promise.all(
    samples.map(
      async ({ sample }) =>
        'data:image/png;base64,' + (await readFile(join(dir, room + '-' + sample + '.png'), 'base64')),
    ),
  )
  const label =
    basename(dirname(dir)) +
    ' · ' +
    (source.pressure ? 'simulated pressure' : 'software') +
    ' · ' +
    source.quality
  entries.push({
    label,
    metrics,
    photos,
    samples,
    issues: verdict.failures.filter(([id]) => id === step),
  })
}

const data = JSON.stringify(entries).replaceAll('<', '\\u003c')
await writeFile(
  dest,
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Vesper · Movement study</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root { color-scheme:dark; accent-color:#efcb8a; font:16px/1.45 system-ui; background:#131210;color:#e6dfd5 }
body { margin:auto; padding:2vw 3vw 4rem; max-width:1400px }
h1 {font:500 clamp(28px,4vw,50px) Georgia,serif; margin:.6rem 0}
select,button {font:inherit; padding:.55rem .75rem;border:1px solid #615543;color:#f4dbad;background:#262320;border-radius:8px;max-width:100%}
nav,header,section {display:flex;align-items:center;gap:.65rem;flex-wrap:wrap}
header{justify-content:space-between}
p,small,li {max-width:84ch;color:#bfb9b2}
strong {font-weight:500;color:#ffdd9b}
input {width:clamp(105px,24vw,320px); margin-inline:.3rem}
figure {margin:1rem 0;overflow:auto; background:#050503; border:1px solid #403b34;max-height:78vh}
figure>div { position:relative }
img {width:100%;display:block}
#b {position:absolute;inset:0}
#cut {position:absolute;top:0;bottom:0;width:1px;background:#ffdf99}
.zoom {image-rendering:pixelated}
section>div {border-inline-start:1px solid #705639; padding:0 1.1rem 0 .7rem; margin:1rem 0}
section strong {display:block;font-size:1.32rem;font-variant-numeric:tabular-nums}
summary {cursor:pointer}
</style>
<header><h1>Vesper · ${room === 'salon' ? 'Card Salon' : room}</h1><select id="edition" aria-label="Capture"></select></header>
<p>Drag the line to compare the same camera rays. The left side shows a fresh still and the right side shows the live ${step} frame. Both paths ran on SwiftShader in Chromium.</p>
<nav>
<button id="still">Still</button><input type="range" min="0" max="100" id="split" aria-label="Still frame share" value="50"><button id="motion">Motion</button>
<button id="half">Split</button>
<select id="ratio" aria-label="Magnification"><option value="0">Fit</option><option value="1">1× pixels</option><option value="2">2× pixels</option><option value="4">4× pixels</option></select>
<select id="area" aria-label="Measured area"></select></nav>
<figure><div id="field"><img id="a" alt="Full static render"><img id="b" alt="Motion renderer at the same angle"><i id="cut"></i></div></figure>
<section id="results" aria-live="polite"></section><p id="verdict"></p>
<details><summary>How to read this</summary>
<p>These are unedited render buffers. Each comparison displays both PNGs at the same field of view. For unequal dimensions the scores compare the live image resampled with Lanczos at the still image’s size. The native check also rejects the resolution change itself. Zoom uses nearest-neighbour display for close inspection.</p>
<p>Bright changes count pixels with over 24 levels of absolute luma error on a scale of 255. Local error is the worst sliding four-pixel square using the strongest channel at each pixel. Edge energy compares total variation to the still frame. A perfect match to a poor original could still look poor. Inspect the scene itself as well as the numbers.</p>
<p>Arrow keys adjust a focused slider. Select a region to see its measurements. A pass refers to the selected moment only. These images do not measure input delay, screen presentation time or native GPU performance.</p>
</details>
<script>
const entries=${data}
const el=id=>document.getElementById(id)
const option=(id,label,key)=>el(id).add(new Option(label,key))
const figure=document.querySelector('figure')
entries.forEach((x,i)=>option('edition',x.label,i))
let sample
function split(x) {
 el('split').value=x
 el('b').style.clipPath='inset(0 0 0 '+x+'%)'
 el('cut').hidden=x==0 || x==100
 el('cut').style.left=x+'%'
}
function scale(){
 const width=+el('ratio').value*sample.samples[0].w
 el('field').style.width=width ? width+'px' : '100%'
 el('field').classList.toggle('zoom',Boolean(width))
}
function render(){
 const m=sample.metrics[el('area').value]
 el('results').replaceChildren()
 const dims=sample.samples.map(s=>s.w+' × '+s.h)
 for(const [label,v] of [['Still',dims[0]],['Motion',dims[1]],['Bright changes',m.above_24.toFixed(3)+'%'],['Structure',m.structure8.toFixed(4)],['Edge energy',(m.edge_ratio*100).toFixed(1)+'%'],['Local error',m.peak4.toFixed(1)]]){
  const c=document.createElement('div'), n=document.createElement('strong')
  n.textContent=v
  c.append(label,n)
  el('results').append(c)
 }
 const issues=[...new Set(sample.issues.flatMap(x=>Array.isArray(x[2])?x[2]:[x[1]]))]
 el('verdict').textContent=issues.length?'Failed checks include '+issues.join(', ')+'.':'All measured regions passed this frame comparison.'
}
function choose(){
 sample=entries[+el('edition').value]
 const region=el('area').value
 el('area').replaceChildren()
 for(const r of Object.keys(sample.metrics))option('area',r,r)
 if(sample.metrics[region])el('area').value=region
 el('a').src=sample.photos[0]
 el('b').src=sample.photos[1]
 render()
 scale()
}
el('edition').onchange=choose
el('area').onchange=render
el('ratio').onchange=scale
el('still').onclick=()=>split(100)
el('motion').onclick=()=>split(0)
el('half').onclick=()=>split(50)
el('split').oninput=e=>split(e.target.value)
const slide=e=>{
 const box=el('field').getBoundingClientRect()
 split(Math.max(0,Math.min(100,100*(e.clientX-box.x)/box.width)))
}
figure.onpointerdown=e=>{
 if(e.pointerType==='touch' && +el('ratio').value) return
 e.preventDefault()
 figure.setPointerCapture(e.pointerId)
 slide(e)
}
figure.onpointermove=e=>{if(figure.hasPointerCapture(e.pointerId))slide(e)}
choose()
split(50)
</script></html>`,
)
