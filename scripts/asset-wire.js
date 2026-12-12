// Build lossless transport variants. Keep the source assets under public/
// readable by the offline mesh, lighting and cast tools.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
const gzip = (bytes) => gzipSync(bytes, { level: 9 })

function check(ok, message) {
  if (!ok) throw new Error('Asset packing failed: ' + message)
}

// Repeated CAD coordinates have small signed changes, including at wrap.
// Preserve every bit by doing the differences modulo 2^16. Group the low
// and high bytes of each component separately for the DEFLATE dictionary.
function coordinates(input, output, at, count, components, distance) {
  const n = count * components
  for (let j = 0; j < n; j++) {
    const a = at + 2 * j
    const value = input.readInt16LE(a)
    const prev = j < distance ? 0 : input.readInt16LE(a - distance * 2)
    const delta = ((value - prev) << 16) >> 16
    const code = (delta << 1) ^ (delta >> 15)
    const k = at + (j % components) * count + Math.floor(j / components)
    output[k] = code & 255
    output[k + n] = code >>> 8
  }
}

function atelier(input) {
  const output = Buffer.alloc(input.length + 4)
  output.write('VAT2')
  const planes = output.subarray(4)
  for (let p = 0; p < input.length;) {
    check(p + 28 <= input.length, 'short kit header')
    const n = input.readUInt32LE(p + 20),
      indices = input.readUInt32LE(p + 24)
    check(n <= 65535 && p + 28 + n * 12 + indices * 2 <= input.length, 'invalid kit size')
    input.copy(planes, p, p, p + 28)
    p += 28
    coordinates(input, planes, p, n, 6, 6)
    p += n * 12
    coordinates(input, planes, p, indices, 1, 1)
    p += indices * 2
  }
  return output
}

function probes(input) {
  check(input.toString('ascii', 0, 4) === 'VPR1', 'probe version')
  const channels = input[7],
    cells = input[4] * input[5] ** 2 * input[6]
  const p = 12 + input[6] * 4 + input[4] * 12
  check(channels === 7 && input.length === p + cells * channels, 'probe size')
  const output = Buffer.alloc(input.length)
  input.copy(output, 0, 0, p)
  // Adjacent probe colours share much of their energy. Decorrelate
  // against green before differencing. The sparse sun plane stays raw.
  output.write('VPR3')
  let r = 0,
    g = 0,
    b = 0,
    x = 0,
    y = 0,
    z = 0
  for (let j = 0; j < cells; j++) {
    const at = p + j * channels
    const green = input[at + 1],
      red = input[at] - green,
      blue = input[at + 2] - green
    output[p + j] = red - r
    output[p + j + cells] = green - g
    output[p + j + cells * 2] = blue - b
    output[p + j + cells * 3] = input[at + 3]
    output[p + j + cells * 4] = input[at + 4] - x
    output[p + j + cells * 5] = input[at + 5] - y
    output[p + j + cells * 6] = input[at + 6] - z
    r = red
    g = green
    b = blue
    x = input[at + 4]
    y = input[at + 5]
    z = input[at + 6]
  }
  return output
}

function transfer(input) {
  const src = gunzipSync(input),
    count = src.readUInt32LE(4)
  check(src.toString('ascii', 0, 4) === 'VGI1' && src.length === count * 3 + 8, 'irradiance format')
  const out = Buffer.alloc(src.length)
  out.write('VGI2')
  out.writeUInt32LE(count, 4)
  for (let i = 0; i < count; i++) {
    const j = 8 + i * 3,
      green = src[j + 1]
    out[i + 8] = src[j] - green
    out[i + 8 + count] = green
    out[i + 8 + count * 2] = src[j + 2] - green
  }
  return gzip(out)
}

function vista(input) {
  const src = gunzipSync(input)
  check(src.toString('ascii', 0, 4) === 'VST1', 'vista format')
  const out = Buffer.from(src)
  out.write('VST2')
  for (let p = 4; p < src.length;) {
    const count = src.readUInt32LE(p + 1)
    p += 5 + src[p]
    check(count <= 48000 && p + count * 21 <= src.length, 'vista size')
    coordinates(src, out, p, count, 9, 3)
    p += count * 21
  }
  return gzip(out)
}

/** file is a URL path or relative path. Bin variants are normally compressed
 * by the server via HTTP. gzipBins wraps them for static hosts without that. */
export function packAsset(file, raw, { gzipBins = false } = {}) {
  const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw)
  if (/\/bounce\/[a-z]+\.vgi$/.test(file)) return transfer(data)
  if (file.endsWith('/vistas.vst')) return vista(data)
  let binary
  if (/\/(atelier|watch)\.bin$/.test(file)) binary = atelier(data)
  else if (file.endsWith('/probes.bin')) {
    binary = probes(data)
    // Level nine saved under 0.5% here and took three times the packing CPU.
    return gzipBins ? gzipSync(binary, { level: 7 }) : binary
  } else return data
  return gzipBins ? gzip(binary) : binary
}
export function wireFiles(source = 'public') {
  return [
    'atelier.bin',
    'watch.bin',
    'probes.bin',
    'vistas.vst',
    ...readdirSync(join(source, 'materials/bounce'))
      .filter((s) => s.endsWith('.vgi'))
      .map((s) => 'bounce/' + s),
  ].map((f) => 'materials/' + f)
}
export function buildWire(target, { source = 'public', gzipBins = false } = {}) {
  if (!target || resolve(source) === resolve(target)) throw new Error('Use a separate output directory')
  const rows = []
  for (const path of wireFiles(source)) {
    const input = readFileSync(join(source, path))
    const packed = packAsset(path, input, { gzipBins })
    const out = packed.length < input.length || !gzipBins ? packed : input
    const dest = join(target, path)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, out)
    rows.push({ path, original: input.length, packed: out.length })
  }
  return rows
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const rows = buildWire(process.argv[2], { gzipBins: process.argv.includes('--gzip-bins') })
  console.table(rows)
}
