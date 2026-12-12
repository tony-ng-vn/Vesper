// Lossless GPU input unpacking. The packed transport never changes a model
// coordinate, an index or a lighting value. See scripts/asset-wire.js.
function signedPlanes(input, offset, rows, width, distance, output) {
  const length = rows * width
  for (let column = 0; column < width; column++) {
    let pos = offset + column * rows
    for (let j = column; j < length; j += width, pos++) {
      const code = input[pos] | (input[pos + length] << 8)
      output[j] = (code >>> 1) ^ -(code & 1)
    }
  }
  for (let j = distance; j < length; j++) output[j] += output[j - distance]
}

export function unpackModel(buffer) {
  const input = new Uint8Array(buffer, 4)
  const data = new DataView(buffer, 4)
  const raw = new Uint8Array(input.length)
  let pos = 0
  while (pos < input.length) {
    if (pos + 28 > input.length) throw new Error('Truncated model')
    const n = data.getUint32(pos + 20, true)
    const indices = data.getUint32(pos + 24, true)
    if (n > 65535 || pos + 28 + 12 * n + 2 * indices > input.length)
      throw new Error('Invalid model range')
    raw.set(input.subarray(pos, pos + 28), pos)
    pos += 28
    signedPlanes(input, pos, n, 6, 6, new Int16Array(raw.buffer, pos, n * 6))
    pos += 12 * n
    signedPlanes(input, pos, indices, 1, 1, new Uint16Array(raw.buffer, pos, indices))
    pos += 2 * indices
  }
  return raw.buffer
}

export function unpackVista(buffer, pos, count) {
  const points = new Int16Array(count * 9)
  signedPlanes(new Uint8Array(buffer), pos, count, 9, 3, points)
  return points
}

export function unpackLight(buffer) {
  const src = new Uint8Array(buffer, 8)
  const n = src.length / 3
  const rgb = new Uint8Array(src.length)
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const green = src[i + n]
    rgb[j] = green + src[i]
    rgb[j + 1] = green
    rgb[j + 2] = green + src[i + 2 * n]
  }
  return rgb
}
