// Bundled with Three.js and the production mesh decoder by inspector.js.
const $ = (q) => document.querySelector(q)
const surface = $('#stage')
if (!surface.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true })) {
  $('#instructions').textContent = 'A WebGL 2 browser is needed to turn the models.'
  $('nav').style.display = $('#range').style.display = 'none'
} else {
  const renderer = new T.WebGLRenderer({
    canvas: surface,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.22
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 1, 0.01, 42)
  const center = new T.Group()
  scene.add(center)
  // Rectangular studio lights in a dark room for reflections on polished metal.
  const studio = new T.Scene()
  studio.background = new T.Color(0.066, 0.056, 0.05)
  function softbox(x, y, z, w, h, intensity, color) {
    const col = new T.Color(color).multiplyScalar(intensity)
    const panel = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }),
    )
    panel.position.set(x, y, z)
    panel.lookAt(0, 0, 0)
    studio.add(panel)
  }
  softbox(0, 6, 0.1, 4, 6, 2, 0xffedd1)
  softbox(4, 2, 3, 2, 5, 4, 0xffe1bc)
  softbox(3, 0, -5, 1, 7, 5, 0xffc985)
  softbox(-4, 2, 3, 1.6, 6, 4, 0xfff1db)
  softbox(-5, 1, -4, 3, 3, 2.8, 0xd0e3ff)
  softbox(-3, -3, 4, 1.7, 2, 2, 0xffd495)
  const env = new T.PMREMGenerator(renderer)
  scene.environment = env.fromScene(studio, 0.018, 0.1, 30).texture
  env.dispose()
  scene.add(new T.HemisphereLight(0xffe9d4, 0x806a69, 0.67))
  for (const [x, y, z, c, i] of [
    [-3, 4, 3, 0xffe3bd, 2.15],
    [1, 1, -2, 0xffb264, 2.9],
    [3, 2, 2, 0xbad9ff, 1.1],
  ]) {
    const l = new T.DirectionalLight(c, i)
    l.position.set(x, y, z)
    scene.add(l)
  }
  const arrangement = {
    regalia: ['The crown of the Grand Arena', 0.35, 0.306],
    chair: ['Diamond-tufted velvet', 2.55, 0.19],
    watch: ['The Vesper timekeeper', 0.17, 1.16],
    taper: ['Beeswax and turned brass', 0.3, 0.24],
    veil: ['The residents’ mask', 0.38, 0.065],
  }
  let selected,
    yaw,
    pitch,
    span,
    distance,
    dirty = false
  const zoom = $('input')
  function draw() {
    if (dirty) return
    dirty = true
    requestAnimationFrame(() => {
      dirty = false
      const w = surface.clientWidth,
        h = surface.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h, false)
      cam.aspect = w / h
      cam.updateProjectionMatrix()
      const radius = (distance * Math.max(1, 1.15 / cam.aspect)) / Number(zoom.value)
      const v = Math.cos(pitch) * radius
      cam.position.set(v * Math.sin(yaw), radius * Math.sin(pitch), v * Math.cos(yaw))
      cam.lookAt(0, 0, 0)
      renderer.render(scene, cam)
      $('#poster').style.display = 'none'
    })
  }
  function reset() {
    ;[, yaw, pitch] = arrangement[selected]
    zoom.value = '1'
    draw()
  }
  function show(name) {
    selected = name
    for (const m of center.children) m.material.dispose()
    center.clear()
    center.position.set(0, 0, 0)
    let tris = 0
    for (const { g, kind, tint } of kit[name]) {
      const metal =
        (kind === 1 && ![0xb40524, 0x048069].includes(tint)) || [0xd19549, 0xf4be65].includes(tint)
      const polymer = [0xb40524, 0x048069, 0x11313b].includes(tint)
      const material = new T.MeshStandardMaterial({
        color: tint,
        metalness: metal ? 0.89 : polymer ? 0.45 : 0,
        roughness: metal ? 0.221 : polymer ? 0.143 : kind === 2 ? 0.32 : 0.76,
        side: T.DoubleSide,
      })
      if (kind === 3) material.emissive.set(0xff7113).multiplyScalar(3)
      center.add(new T.Mesh(g, material))
      tris += g.index.count / 3
    }
    const box = new T.Box3().setFromObject(center)
    center.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-1)
    span = box.getSize(new T.Vector3())
    distance = Math.max(span.y, span.x * 0.81, span.z * 0.81) * 2.52
    if (name === 'watch') distance *= 1.22
    $('#subject').textContent = arrangement[name][0]
    $('#readout').textContent = tris.toLocaleString('en-US') + ' triangles'
    for (const b of document.querySelectorAll('nav button'))
      b.setAttribute('aria-pressed', String(name === b.dataset.object))
    reset()
  }
  for (const b of document.querySelectorAll('nav button')) b.onclick = () => show(b.dataset.object)
  $('#reset').onclick = reset
  zoom.oninput = draw
  surface.onpointerdown = (e) => surface.setPointerCapture(e.pointerId)
  function turn(h, v) {
    yaw += h
    pitch = Math.max(-1.36, Math.min(1.36, pitch + v))
    draw()
  }
  surface.onpointermove = (e) => {
    if (surface.hasPointerCapture(e.pointerId)) turn(-e.movementX * 0.01, e.movementY * 0.01)
  }
  surface.onkeydown = (e) => {
    const move = {
      ArrowUp: [0, 0.12],
      ArrowDown: [0, -0.12],
      ArrowRight: [0.15, 0],
      ArrowLeft: [-0.15, 0],
    }[e.key]
    if (move) {
      e.preventDefault()
      turn(...move)
    }
  }
  new ResizeObserver(draw).observe(surface)
  show('regalia')
}
