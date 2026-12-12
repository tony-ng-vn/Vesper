// Generated offline by node scripts/doubt-train.js. Each row gives relative
// weights for challenge, then bids 1…36. No opposing hand is indexed.
import { inflateRawSync } from 'node:zlib'
const weights = inflateRawSync(Buffer.from([
  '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',
].join(''), 'base64'))

const hands = []
for (let a = 1; a <= 6; a++)
  for (let b = a; b <= 6; b++)
    for (let c = b; c <= 6; c++) hands.push('' + a + b + c)

export function raisePolicy(dice, last, previous) {
  // Distinguish a first response and a repeated face from an ordinary
  // raise. A legacy position without the earlier rank uses the latter.
  const repeat = previous > 0 && previous < last && (last - previous) % 6 === 0
  const row = last + (last && previous === 0 ? 66 : repeat ? 30 : 0)
  const hand = hands.indexOf([...dice].sort().join(''))
  const start = (hand * 103 + row) * 37
  return weights.subarray(start, start + 37)
}
