// Local manual inspection only. No display overlays are part of the benchmark.
import * as T from 'three'
import { arena, step } from './effects-physics.js'
import { effects } from './effects-scene.js'
const canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
document.head.insertAdjacentHTML(
  'beforeend',
  `<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{background:#0b1018;color:#f8e7bf;font:15px/1.5 system-ui;max-width:1200px;margin:auto}main{padding:12px}h1{font:normal clamp(24px,5vw,38px) Georgia,serif;margin:.35em 0}canvas{width:100%;height:auto;border-radius:14px;background:#0b1018}nav{display:flex;gap:9px;align-items:center;flex-wrap:wrap}button,select{background:#1f232b;color:inherit;border:1px solid #79634b;border-radius:10px;padding:9px 13px;font:inherit}button:hover{background:#604520}label,footer{color:#b8b8c1}input{accent-color:#e8bb6c;min-width:100px;flex:1}footer{margin:14px 0}</style>`,
)
document.body.insertAdjacentHTML(
  'afterbegin',
  `<main>
<h1>Clockwork arena</h1>
<nav><select id="count" aria-label="Toy count"><option value="20">20 toys</option><option value="100">100 toys</option><option value="200">200 toys</option></select>
<select id="mode" aria-label="Renderer"><option value="pooled">Pooled</option><option value="basic">Basic</option></select>
<select id="size" aria-label="Buffer width"><option>640</option><option selected>960</option><option>1280</option><option>1920</option></select>
<output></output></nav><p id="image"></p>
<nav><button id="play">Pause</button><button id="again">Replay</button><input id="seek" aria-label="Simulation tick" type="range" min="0" max="240" value="0"><label></label></nav>
<footer>Local inspection · One tick is 1/120 second. The frame counter measures this tab’s animation callbacks. Use the benchmark command for a controlled comparison.</footer></main>`,
)
const by = (id) => document.getElementById(id)
by('image').appendChild(canvas)
const seek = by('seek'),
  play = by('play'),
  output = document.querySelector('output')
let sim,
  model,
  stepNumber = 0,
  active = !matchMedia('(prefers-reduced-motion)').matches
let clock = -0.4,
  previous = 0,
  begin = 0,
  calls = 0
function render() {
  const target = Math.max(0, Math.min(240, Math.floor(clock / step + 1e-5)))
  if (stepNumber > target) {
    stepNumber = 0
    sim.reset()
  }
  while (stepNumber < target) {
    sim.advance()
    stepNumber++
  }
  model.render(stepNumber ? sim.time : -1)
  seek.value = String(stepNumber)
  document.querySelector('label').textContent = 'Tick ' + stepNumber
}
function reset() {
  model?.dispose()
  const width = Number(by('size').value)
  renderer.setSize(width, (width * 9) / 16, false)
  sim = arena(Number(by('count').value))
  model = effects(renderer, sim, by('mode').value === 'pooled')
  stepNumber = previous = begin = calls = 0
  output.textContent = ''
  render()
}
function activity(next) {
  previous = begin = calls = 0
  active = next
  play.textContent = active ? 'Pause' : 'Play'
}
function frame(time) {
  if (active) {
    if (!begin) begin = time
    if (previous) clock += Math.min(0.2, (time - previous) / 1000)
    if (clock >= 2.3) clock = -0.45
    previous = time
    render()
    if (++calls >= 12 && time - begin >= 500) {
      output.textContent =
        ((1000 * (calls - 1)) / (time - begin)).toFixed(1) +
        ' Hz · ' +
        renderer.info.render.calls +
        ' draws · ' +
        canvas.width +
        ' × ' +
        canvas.height
      calls = begin = 0
    }
  }
  requestAnimationFrame(frame)
}
for (const control of ['count', 'mode', 'size']) by(control).onchange = reset
by('again').onclick = () => {
  clock = -0.34
  activity(true)
}
play.onclick = () => activity(!active)
seek.oninput = () => {
  activity(false)
  clock = +seek.value * step
  render()
}
activity(active)
reset()
requestAnimationFrame(frame)
