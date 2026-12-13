// Traverse from the actual initial hands. All attainable margins after
// a pair are covered by considering the two extreme limits. The score
// changes at most once in between. In the solve, price *all six* limits.
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { key, hands, gain, known, sealed, continuation } from '../server/loadstone.js'

export const unpack = (id) => [id >> 13, (id >> 6) & 127, (id & 63) - 28]
export function solve() {
  const keys = Array.from({ length: 8 }, () => new Set())
  keys[7].add(key(127, 127, 0))
  for (let n = 7; n >= 1; n--) {
    const next = keys[n - 1]
    for (const id of keys[n]) {
      const [a, b, d] = unpack(id)
      for (const x of hands[a])
        for (const y of hands[b]) {
          const left = a ^ (1 << (x - 1)),
            right = b ^ (1 << (y - 1))
          next.add(key(left, right, d + gain(x, y, 6)))
          next.add(key(left, right, d + gain(x, y, 11)))
        }
    }
  }
  const values = new Float64Array(1 << 20).fill(NaN)
  for (const id of keys[0]) values[id] = Math.sign(unpack(id)[2])
  const lookup = continuation((a, b, d) => values[key(a, b, d)])
  const ids = []
  for (let n = 1; n <= 7; n++) {
    for (const id of keys[n]) {
      const [a, b, d] = unpack(id)
      let sum = 0
      for (let t = 6; t <= 11; t++) sum += sealed(a, b, d, t, lookup)
      assert(Number.isFinite(sum))
      values[id] = sum / 6
      if (
        (n === 2 || (n >= 4 && n <= 6)) &&
        known(a, b, d) === undefined &&
        (a < b || (a === b && d > 0))
      )
        ids.push(id)
    }
  }
  return { keys, values, lookup, ids: ids.sort((a, b) => a - b) }
}

export function encode({ ids, values }) {
  const output = Buffer.alloc(ids.length * 8)
  for (const [i, k] of ids.entries()) {
    output.writeUInt32LE(k - (ids[i - 1] || 0), i * 4)
    output.writeInt32LE(Math.round(values[k] * 1e9), (i + ids.length) * 4)
  }
  return output
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = new URL('../server/loadstone-book.js', import.meta.url)
  const result = solve()
  const text = readFileSync(path, 'utf8')
  const raw = encode(result)
  const zipped = deflateRawSync(raw, { level: 9 }).toString('base64')
  const source =
    text.slice(0, text.indexOf('const encoded')) +
    'const encoded = [\n' +
    zipped
      .match(/.{1,94}/g)
      .map((s) => "  '" + s + "',\n")
      .join('') +
    "].join('')\n"
  if (process.argv.includes('--write')) writeFileSync(path, source)
  else {
    const { valueAt } = await import('../server/loadstone-book.js')
    for (const id of result.ids) assert.equal(valueAt(id), Math.round(result.values[id] * 1e9) / 1e9)
  }
  console.log(
    JSON.stringify({
      states: result.keys.map((s) => s.size),
      stored: result.ids.length,
      decoded: raw.length,
      encoded: zipped.length,
    }),
  )
}
