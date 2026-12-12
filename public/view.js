// Browser entry for both displays. Room view skips WebGL entirely. Changing
// rendering quality preserves the same camera, inputs, seat and route.
import { me, advance, bindNavigation, configure } from './navigation.js'
import { roomAt } from './plan.js'
export * from './navigation.js'

let canvas, hooks, settings, world, pending
let unavailable = false,
  roster,
  roomFrame,
  previous
export function people(list) {
  if (world && settings.quality !== 'rooms') world.people(list)
  else roster = list
}
export const project = (x, y, z) => world?.project(x, y, z)
export const headFor = (guest) => world?.headFor(guest)
export const greet = (id) => world?.greet(id)
export const leavePortrait = () => world?.leavePortrait()
export const standForPortrait = (...args) => world?.standForPortrait(...args)
export const changeLens = (turn) => world?.changeLens(turn)
export function captureRoom(done) {
  if (!world) return done(null)
  world.captureRoom(done)
}

function rooms(now) {
  advance(Math.max(0, Math.min((now - previous) / 1000, 0.16)), hooks.free(), hooks.open())
  previous = now
  hooks.paint(now, roomAt(me.x, me.z))
  roomFrame = requestAnimationFrame(rooms)
}
function useRooms(waiting = false) {
  hooks.roomMode(true, unavailable, waiting)
  if (roomFrame === undefined) {
    previous = performance.now()
    roomFrame = requestAnimationFrame(rooms)
  }
}
function device() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return null
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software = !!info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return { software }
}
async function start() {
  if (unavailable || pending || world) return
  if (settings.quality === 'rooms') {
    if (roomFrame === undefined) useRooms()
    return
  }
  pending = true
  let timer
  try {
    const driver = device()
    if (!driver) {
      unavailable = true
      return useRooms()
    }
    const grace = performance.now() + 1150
    // Start the atelier download alongside the 3D modules. A static
    // preload would also request this model on browsers without GL.
    const kit = document.createElement('link')
    Object.assign(kit, {
      rel: 'preload',
      href: '/materials/atelier.bin',
      as: 'fetch',
      crossOrigin: 'anonymous',
    })
    document.head.append(kit)
    if (roomFrame === undefined) timer = setTimeout(() => useRooms(true), 1150)
    const module = await import('./world.js')
    if (settings.quality === 'rooms') return useRooms()
    module.preferences(settings)
    module.init(canvas, hooks, {
      ...driver,
      grace,
      fromRooms: roomFrame === undefined ? undefined : true,
    })
    world = module
    if (roomFrame !== undefined) cancelAnimationFrame(roomFrame)
    roomFrame = undefined
    if (roster) world.people(roster)
    roster = undefined
  } catch (error) {
    console.warn('Using room views because 3D initialization failed.', error.message)
    unavailable = true
    useRooms()
  } finally {
    pending = false
    clearTimeout(timer)
  }
}
export function preferences(value) {
  settings = value
  if (world) {
    world.preferences(settings)
    if (settings.quality !== 'rooms' && roster) {
      world.people(roster)
      roster = undefined
    }
  } else {
    configure(settings)
    if (hooks) start()
  }
}
export function init(surface, callbacks) {
  canvas = surface
  hooks = callbacks
  bindNavigation({ rise: hooks.rise })
  start()
}
