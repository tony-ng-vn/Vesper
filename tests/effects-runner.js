import * as T from 'three'
import { arena, step } from './effects-physics.js'
import { effects } from './effects-scene.js'
const canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
})
const gl = renderer.getContext()
const diag = gl.getExtension('WEBGL_debug_renderer_info')
const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
const pixel = new Uint8Array(4)
const turn = () => new Promise((resolve) => setTimeout(resolve, 0))
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const mem = () => performance.memory?.usedJSHeapSize ?? null
const complete = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
export const adapter = {
  engine: T.REVISION,
  agent: navigator.userAgent,
  threads: navigator.hardwareConcurrency,
  renderer: gl.getParameter(diag?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
  vendor: gl.getParameter(diag?.UNMASKED_VENDOR_WEBGL ?? gl.VENDOR),
  webgl: gl.getParameter(gl.VERSION),
  timer: !!ext,
  context: gl.getContextAttributes(),
}
// Reserve all comparison storage before either measured variant. The
// second renderer should not appear larger because it ran after three shots.
const captures = new Map()
let pictureBuffers = []
function reserve(pixels) {
  if (pictureBuffers[0]?.length === pixels * 4) return
  pictureBuffers = Array.from({ length: 4 }, () => new Uint8Array(pixels * 4))
  captures.clear()
}
function compare(key, w, h) {
  const data = pictureBuffers[captures.has(key) ? 3 : captures.size]
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
  const ref = captures.get(key)
  if (!ref) {
    captures.set(key, data)
    return { data, parity: null }
  }
  let err = 0,
    peak = 0,
    different = 0
  for (let i = 0; i < data.length; i += 4) {
    let changed = false
    for (let k = 0; k < 3; k++) {
      const d = Math.abs(data[i + k] - ref[i + k])
      peak = Math.max(d, peak)
      err += d * d
      if (d > 0) changed = true
    }
    if (changed) different++
  }
  captures.delete(key)
  return { data, parity: { rmse: Math.sqrt(err / (w * h * 3)), peak, different } }
}
// Probe actual dynamic writes on one already-primed draw after timing.
// Three may share a GL buffer between multiple attribute views and draws.
function checkUploads(draw) {
  const send = gl.bufferSubData
  const writes = { calls: 0, bytes: 0 }
  try {
    gl.bufferSubData = function (target, destination, data, start = 0, length = 0) {
      const unit = data.BYTES_PER_ELEMENT || 1
      writes.calls++
      writes.bytes += length ? length * unit : data.byteLength - start * unit
      return send.apply(this, arguments)
    }
    draw()
  } finally {
    delete gl.bufferSubData
  }
  return writes
}

export async function run({ width, height, count, mode, warmup, frames, paced }) {
  renderer.setSize(width, height, false)
  const w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight
  if (w !== width || h !== height) throw Error('Requested drawing buffer unavailable')
  reserve(w * h)
  const start = performance.now(),
    heapBefore = mem()
  const sim = arena(count),
    model = effects(renderer, sim, mode === 'pooled')
  const buildMs = performance.now() - start
  const first = performance.now()
  model.render(-1)
  complete()
  const firstDrawMs = performance.now() - first
  for (let i = 0; i < warmup; i++) {
    sim.advance()
    model.render(sim.time)
    complete()
  }
  sim.reset()
  const heapReady = mem()
  const samples = [],
    timers = []
  let disjoint = false
  function poll() {
    if (!ext) return
    disjoint ||= !!gl.getParameter(ext.GPU_DISJOINT_EXT)
    while (timers.length) {
      const { query, row } = timers[0]
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break
      const ns = gl.getQueryParameter(query, gl.QUERY_RESULT)
      if (ns > 0) row.gpuMs = ns / 1e6
      gl.deleteQuery(query)
      timers.shift()
    }
  }
  if (ext) gl.getParameter(ext.GPU_DISJOINT_EXT)
  const before = await window.processSnapshot()
  const allStart = performance.now()
  for (let i = 0; i < frames; i++) {
    const query = ext ? gl.createQuery() : null
    const a = performance.now()
    sim.advance()
    const b = performance.now()
    if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query)
    model.render(sim.time)
    if (query) gl.endQuery(ext.TIME_ELAPSED_EXT)
    const c = performance.now()
    // One frame in flight. Avoid mistaking queued commands for finished frames.
    complete()
    const end = performance.now()
    const stats = renderer.info.render
    const row = {
      tick: i + 1,
      physicsMs: b - a,
      submitMs: c - b,
      cpuMs: c - a,
      waitMs: end - c,
      frameMs: end - a,
      gpuMs: null,
      heap: mem(),
      draws: stats.calls,
      triangles: stats.triangles,
      points: stats.points,
    }
    samples.push(row)
    if (query) timers.push({ query, row })
    if (i % 8 === 7) {
      await turn()
      poll()
    }
  }
  const totalMs = performance.now() - allStart
  const after = await window.processSnapshot(),
    cpuByProcessMs = {}
  for (const proc of after) {
    const prev = before.find((x) => x.id === proc.id && x.type === proc.type)
    if (prev)
      cpuByProcessMs[proc.type] =
        (cpuByProcessMs[proc.type] ?? 0) + 1000 * Math.max(0, proc.cpuTime - prev.cpuTime)
  }
  const measured = sim.snapshot()
  for (let i = 0; i < 20 && timers.length; i++) {
    await turn()
    poll()
  }
  for (const t of timers) gl.deleteQuery(t.query)
  if (disjoint) for (const row of samples) row.gpuMs = null
  // A separate unsynchronised run measures the browser's presentation cadence.
  sim.reset()
  const raf = []
  if (paced) {
    let previous = await frame()
    for (let i = 0; i < paced; i++) {
      sim.advance()
      model.render(sim.time)
      const current = await frame()
      raf.push(current - previous)
      previous = current
    }
    complete()
  }
  sim.reset()
  const stills = []
  let tick = 0,
    uploadProbe
  for (const [name, at] of [
    ['assembled', 0],
    ['release', 31],
    ['scatter', 80],
  ]) {
    while (tick < at) {
      sim.advance()
      tick++
    }
    if (at) model.render(sim.time)
    else uploadProbe = checkUploads(() => model.render(-1))
    const { data, parity } = compare([w, h, count, name].join('-'), w, h)
    // Hash uncompressed pixels outside the measurement window. This
    // allows cross-version checks even if JPEG encoder versions differ.
    const digest = await crypto.subtle.digest('SHA-256', data)
    const rgbaSHA256 = Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join(
      '',
    )
    stills.push({
      rgbaSHA256,
      name,
      at,
      parity,
      state: sim.snapshot(),
      image: canvas.toDataURL('image/jpeg', 0.963),
    })
  }
  const resources = {
    beforeBytes: heapBefore,
    readyBytes: heapReady,
    simulationBytes: sim.bytes,
    sceneObjects: model.objects,
    uploadBuffers: model.uploads,
    uploadBytes: model.bytesUploaded,
    uploadProbe,
    comparisonBytes: w * h * 16,
    attributeAndIndexBytes: model.bytesStored,
    geometryCount: renderer.info.memory.geometries,
    textureCount: renderer.info.memory.textures,
    shaderPrograms: renderer.info.programs.length,
    samples: gl.getParameter(gl.SAMPLES),
  }
  model.dispose()
  resources.afterGeometries = renderer.info.memory.geometries
  resources.afterTextures = renderer.info.memory.textures
  resources.afterPrograms = renderer.info.programs.length
  const error = gl.getError()
  if (error !== gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL error ' + error)
  return {
    count,
    mode,
    w,
    h,
    step,
    total: sim.total,
    sparks: sim.sparks,
    buildMs,
    firstDrawMs,
    totalMs,
    cpuByProcessMs,
    disjoint,
    measured,
    resources,
    samples,
    raf,
    stills,
  }
}
