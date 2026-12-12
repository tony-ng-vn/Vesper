// A small CPU-side light field shared by the cast, held objects and room
// effects. No texture units or WebGL state to rebuild after context loss.
import { rooms } from './plan.js'

const stride = 7
const row = 25 * stride
const layer = 25 * row
const layers = 9
const block = layers * layer
let field
const fields = new Map(),
  pending = new Map()

function crc32(bytes) {
  const table = new Uint32Array(256)
  for (let i = 0; i < table.length; i++) {
    let x = i
    for (let bit = 0; bit < 8; bit++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0)
    table[i] = x
  }
  let x = -1
  for (let i = 12; i < bytes.length; i++) x = (x >>> 8) ^ table[(x ^ bytes[i]) & 255]
  return (x ^ -1) >>> 0
}

function decode(buffer, expected) {
  const bytes = new Uint8Array(buffer)
  const header = new DataView(buffer)
  const count = bytes[4]
  const directory = 12 + layers * 4
  const start = directory + count * 12
  if (count !== (expected ? 1 : rooms.length) || bytes.length !== start + block * count) return null
  const version = header.getUint32(0)
  if (version === 0x56505233) {
    // VPR3 keeps direct sun as a plane of mostly solid bytes. Restore
    // the deltas of R-G and B-G before validating the original VPR1 CRC.
    const data = bytes.slice(start)
    const cells = (block * count) / stride
    let r = 0,
      g = 0,
      b = 0,
      x = 0,
      y = 0,
      z = 0
    for (let j = 0; j < cells; j++) {
      const at = start + stride * j
      r += data[j]
      g += data[j + cells]
      b += data[j + cells * 2]
      x += data[j + cells * 4]
      y += data[j + cells * 5]
      z += data[j + cells * 6]
      bytes[at] = r + g
      bytes[at + 1] = g
      bytes[at + 2] = b + g
      bytes[at + 3] = data[j + cells * 3]
      bytes[at + 4] = x
      bytes[at + 5] = y
      bytes[at + 6] = z
    }
    bytes[3] = 49
  } else if (version === 0x56505232) {
    // Older cached VPR2 payloads store seven independent deltas.
    const planes = bytes.slice(start)
    const cells = (block * count) / stride
    for (let k = 0; k < stride; k++) {
      let value = 0
      for (let j = 0; j < cells; j++) {
        value += planes[k * cells + j]
        bytes[start + j * stride + k] = value
      }
    }
    bytes[3] = 49
  }
  if (
    header.getUint32(0) !== 0x56505231 || // VPR1
    bytes[5] !== 25 ||
    bytes[6] !== layers ||
    bytes[7] !== stride ||
    crc32(bytes) !== header.getUint32(8, true)
  )
    return null
  const heights = new Float32Array(layers)
  for (let i = 0; i < layers; i++) {
    heights[i] = header.getFloat32(12 + i * 4, true)
    if (!(heights[i] > (heights[i - 1] || 0) && heights[i] <= 32)) return null
  }
  // IDs travel with the data. Reordering a chapter must never swap rooms.
  const decoder = new TextDecoder()
  const index = new Map()
  for (let i = 0; i < count; i++) {
    const pos = directory + i * 12
    const id = decoder.decode(bytes.subarray(pos, pos + 12)).replace(/\0+$/, '')
    const room = rooms.find((r) => r.id === id)
    if (!room || (expected && expected !== id) || index.has(id)) return null
    index.set(id, {
      x: room.x,
      y: room.v <= -2 ? -3.6 : 0, // fixed mesh origin, even on the sloping approaches
      z: room.z,
      offset: start + i * block,
    })
  }
  return { bytes, index, heights }
}

// A body can only be seen in the present room or across a shared doorway.
// Load those cells ahead of the turn. Identical requests share one decoder.
// A complete field remains the fallback for older hosts and damaged parts.
async function readField(id) {
  const gate = new AbortController()
  const timeout = setTimeout(() => gate.abort(), 7000)
  try {
    const path = id ? '/materials/fields/' + id + '.bin' : '/materials/probes.bin'
    const response = await fetch(path, { priority: 'low', signal: gate.signal })
    if (!response.ok) return false
    let bytes = await response.arrayBuffer()
    if (bytes.byteLength >= 2 && new DataView(bytes).getUint16(0) === 0x1f8b)
      bytes = await new Response(
        new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer()
    const next = decode(bytes, id)
    if (!next) return false
    if (!id) {
      field = next
      fields.clear()
    } else if (!field) fields.set(id, next)
    return true
  } catch {
    return false
  } finally {
    clearTimeout(timeout)
  }
}
export function loadProbes(id = '') {
  if (id && !rooms.some((r) => r.id === id)) return Promise.resolve(false)
  if (field || fields.has(id)) return Promise.resolve(true)
  const current = pending.get('') || pending.get(id)
  if (current) return current
  const request = readField(id)
    .then((ok) => (!ok && id ? loadProbes() : ok))
    .finally(() => pending.delete(id))
  pending.set(id, request)
  return request
}
export function lightRooms(here) {
  return rooms.filter((r) => Math.abs(r.u - here.u) + Math.abs(r.v - here.v) <= 1)
}

function plane(bytes, i, x, z) {
  const a = bytes[i] + x * (bytes[i + stride] - bytes[i])
  const b = bytes[i + row] + x * (bytes[i + row + stride] - bytes[i + row])
  return a + z * (b - a)
}

function sample(x, y, z, room, channel, out) {
  const selected = field || fields.get(room?.id)
  const origin = selected?.index.get(room?.id)
  if (
    !origin ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z) ||
    Math.abs(x - origin.x) > 12.001 ||
    Math.abs(z - origin.z) > 12.001
  ) {
    if (!out) return 0
    out[0] = out[1] = out[2] = channel === 0 ? 1 : 0
    return out
  }
  const { heights, bytes } = selected
  x = Math.max(0, Math.min(24, x - origin.x + 12))
  z = Math.max(0, Math.min(24, z - origin.z + 12))
  y -= origin.y
  const ix = Math.min(23, Math.floor(x))
  const iz = Math.min(23, Math.floor(z))
  let iy = 0
  while (iy < layers - 2 && y > heights[iy + 1]) iy++
  x -= ix
  z -= iz
  y = Math.max(0, Math.min(1, (y - heights[iy]) / (heights[iy + 1] - heights[iy])))
  const offset = origin.offset + iy * layer + iz * row + ix * stride + channel
  for (let j = 0; j < 3; j++) {
    const a = plane(bytes, offset + j, x, z)
    const b = plane(bytes, offset + j + layer, x, z)
    const v = a + y * (b - a)
    if (!out) return v / 255
    out[j] = channel === 0 ? 0.76 + v / 510 : (v - 128) / 127
  }
  return out
}

// All positions in world metres. Optional out parameter for allocation-free
// use in the character loop. The returned colour is a linear multiplier.
export function probe(x, y, z, room, out = [1, 1, 1]) {
  return sample(x, y, z, room, 0, out)
}

export function probeSun(x, y, z, room) {
  return sample(x, y, z, room, 3, null)
}

// Unnormalised incoming-light moment. Length measures directionality; nearly
// uniform light should not produce a hard directional highlight.
export function probeDirection(x, y, z, room, out = [0, 0, 0]) {
  return sample(x, y, z, room, 4, out)
}
