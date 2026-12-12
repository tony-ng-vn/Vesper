// Bundled by cast-viewer.js with the shipping rig, material and wardrobe.
const $ = (selector) => document.querySelector(selector)
const canvas = $('#surface')
const people = roll.map((r, i) => {
  const button = document.createElement('button')
  button.textContent = r.name
  button.onclick = () => select(i)
  $('nav').append(button)
  return button
})
let index = 0,
  stage
function select(i) {
  index = (i + roll.length) % roll.length
  const r = roll[index]
  people.forEach((button, i) => button.setAttribute('aria-pressed', i === index))
  $('#chapter').textContent = 'Season ' + ['I', 'II', 'III'][r.season - 1] + ' · ' + r.chapter
  $('h1').textContent = r.name
  $('#number').textContent = String(index + 1).padStart(2, '0') + ' / ' + roll.length
  $('#place').textContent = r.room
  $('details').open = false
  $('summary').textContent = 'Table hint · ' + r.game
  $('blockquote').textContent = '“' + r.hint + '”'
  stage?.change()
}
$('#prev').onclick = () => select(index - 1)
$('#next').onclick = () => select(index + 1)
select(0)
async function openStage() {
  loadMesh()
  const scene = new T.Scene(),
    figures = new Map()
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  if (!context) throw Error('A WebGL 2 browser is required for the moving costumes.')
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  })
  const camera = new T.PerspectiveCamera(34, 1, 0.02, 22)
  const nap = await new T.TextureLoader().loadAsync(texture)
  nap.wrapS = nap.wrapT = T.RepeatWrapping
  const room = { id: 'arena', x: 0, z: 0, u: 0, v: 0 }
  const company = createCompany(
    T,
    kit,
    { velvetNR: { value: nap } },
    { value: null },
    scene,
    figures,
    () => 0,
    () => room,
  )
  company.light(shadows())
  const lane = [0, -6, 0, 6, 1.03, 3.67, 0.078, 3, -5, -3, 5]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let mode = 'idle',
    paused = reduced.matches,
    detail = false,
    t = 0,
    request = 0,
    last = 0,
    dirty = true
  let yaw = -0.18,
    elevation = 0.044,
    drag,
    model
  const steps = [...document.querySelectorAll('[data-step]')]
  function schedule() {
    if (!request && !document.hidden) request = requestAnimationFrame(frame)
  }
  function paint() {
    dirty = true
    schedule()
  }
  function frame(now) {
    request = 0
    if (!dirty && (paused || now - last < 41)) {
      if (!paused) schedule()
      return
    }
    const dt = paused || !last ? 0 : Math.min(0.116, (now - last) / 1000)
    last = now
    if (!paused) t += dt
    if (mode === 'nod' && t > 2.13) {
      mode = 'idle'
      updateButtons()
    }
    const walking = mode === 'walk',
      z = walking ? patrol(lane, t).z : 0
    company.animate({ x: 0, z: z + (mode === 'nod' ? 1.68 : 4.51) }, room, dt, t, false, false, true)
    const height = detail ? 1.601 * model.scale.y : 0.957
    const span = Math.max(detail ? 0.8 : 2.335, (detail ? 0.72 : 1.128) / camera.aspect)
    const radius = (0.5 * span) / Math.tan((camera.fov * Math.PI) / 360)
    const ring = radius * Math.cos(elevation)
    camera.position.set(
      ring * Math.sin(yaw),
      height + radius * Math.sin(elevation),
      z + ring * Math.cos(yaw),
    )
    camera.lookAt(0, height, z)
    renderer.render(scene, camera)
    dirty = false
    if (!paused) schedule()
  }
  function updateButtons() {
    const hold = $('#hold')
    hold.setAttribute('aria-label', paused ? 'Resume motion' : 'Pause motion')
    hold.title = hold.getAttribute('aria-label')
    hold.querySelector('path').setAttribute('d', paused ? 'M6 4l10 6-10 6Z' : 'M7 4v12M13 4v12')
    steps.forEach((button) => button.setAttribute('aria-pressed', button.dataset.step === mode))
    $('#zoom span').textContent = detail ? 'Full view' : 'Mask'
    $('#frame').classList.toggle('detail', detail)
  }
  function change() {
    const prev = figures.get('portrait')
    if (prev) company.remove('portrait', prev)
    t = last = 0
    model = company.actor('portrait', index, null, mode === 'walk' ? lane : null)
    if (mode === 'nod') company.greet('portrait')
    updateButtons()
    paint()
  }
  function toggle() {
    paused = !paused
    last = 0
    updateButtons()
    paint()
  }
  function zoom() {
    detail = !detail
    updateButtons()
    paint()
  }
  steps.forEach((button) => {
    button.onclick = () => {
      mode = button.dataset.step
      if (mode !== 'idle') paused = false
      if (mode === 'nod') yaw = -0.12
      change()
    }
  })
  $('#hold').onclick = toggle
  $('#zoom').onclick = zoom
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, yaw, elevation }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    yaw = drag.yaw - (e.clientX - drag.x) * 0.011
    elevation = Math.max(-0.044, Math.min(0.447, drag.elevation + (e.clientY - drag.y) * 0.0034))
    paint()
  }
  canvas.onlostpointercapture = canvas.onpointercancel = () => {
    drag = null
  }
  canvas.onkeydown = (e) => {
    if (e.code === 'Space') toggle()
    else if (e.key === 'Enter') zoom()
    else if (e.key === 'ArrowLeft') yaw -= 0.201
    else if (e.key === 'ArrowRight') yaw += 0.201
    else if (e.key === 'ArrowDown') elevation = Math.max(-0.044, elevation - 0.045)
    else if (e.key === 'ArrowUp') elevation = Math.min(0.447, elevation + 0.045)
    else if (e.key === 'Home') {
      yaw = -0.18
      elevation = 0.044
    } else return
    e.preventDefault()
    paint()
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setDrawingBufferSize(w, h, Math.min(devicePixelRatio, 2, Math.sqrt(2250000 / (w * h))))
    paint()
  }
  reduced.onchange = () => {
    if (reduced.matches && !paused) toggle()
  }
  document.addEventListener('visibilitychange', () => {
    last = 0
    paint()
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    $('#status').hidden = false
    $('#status').textContent = 'Restoring the costume…'
  })
  canvas.addEventListener('webglcontextrestored', () => {
    $('#status').hidden = true
    paint()
  })
  new ResizeObserver(resize).observe(canvas)
  resize()
  $('#status').hidden = true
  change()
  return { change }
}
try {
  stage = await openStage()
} catch (error) {
  $('#status').textContent =
    'The costume viewer needs WebGL 2. You can still browse all residents and their table hints.'
  for (const el of document.querySelectorAll('#stage button')) el.disabled = true
  $('#hint').hidden = true
  console.warn(error)
}
