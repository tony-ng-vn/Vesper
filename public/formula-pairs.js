// Public arithmetic for the two offers in Golden Mean. Scores are ordered
// by error, then by the number of digits. A lower rank is always better.
export const formulaRank = (target, total, count) => 3 * Math.abs(target - total) + count - 3
export const threeDigitHands = []
const indices = new Map()
const sortedKey = (cards) => Number(cards.slice().sort().join(''))
for (let a = 1; a <= 9; a++)
  for (let b = a; b <= 9; b++)
    for (let c = b; c <= 9; c++) {
      const hand = [a, b, c]
      indices.set(sortedKey(hand), threeDigitHands.length)
      threeDigitHands.push({ hand, weight: a === c ? 1 : a === b || b === c ? 3 : 6 })
    }
export const formulaHandIndex = (cards) => indices.get(sortedKey(cards))

// Remove each possible final digit from a sorted hand. Cache only hands
// up to size four. Each has the set of totals using all digits and the
// best bankable rank for every target, including earlier stops.
const small = new Array(10000)
function subset(key) {
  if (small[key]) return small[key]
  const n = key >= 1000 ? 4 : key >= 100 ? 3 : key >= 10 ? 2 : 1
  const hits = new Uint8Array(161)
  const values = []
  const ranks = new Uint8Array(37).fill(255)
  function mark(v) {
    // Adding three digits is always within 44 of the target. A total
    // outside [-51,109] cannot get that close even with two more digits.
    // No earlier prefix can be outside this range.
    if (v < -51 || v > 109 || hits[v + 51]) return
    hits[v + 51] = 1
    values.push(v)
  }
  if (n === 1) mark(key)
  else {
    let rest = key,
      tail = 0,
      place = 1,
      last = 0
    while (rest) {
      const x = rest % 10
      rest = (rest - x) / 10
      if (x !== last) {
        const child = subset(rest * place + tail)
        if (n === 4) for (let j = 0; j < 37; j++) ranks[j] = Math.min(ranks[j], child.ranks[j])
        for (const v of child.values) {
          mark(v + x)
          mark(v - x)
          mark(v * x)
        }
      }
      tail += place * x
      last = x
      place *= 10
    }
    if (n >= 3)
      for (let j = 0; j < 37; j++)
        for (let gap = 0; gap <= 44; gap++) {
          if (hits[62 + j + gap] || hits[62 + j - gap]) {
            ranks[j] = Math.min(ranks[j], 3 * gap + n - 3)
            break
          }
        }
  }
  const row = { values, ranks }
  small[key] = row
  return row
}

export function handRank(cards, target) {
  if (
    !Array.isArray(cards) ||
    cards.length < 3 ||
    cards.length > 5 ||
    !Number.isInteger(target) ||
    target < 11 ||
    target > 47 ||
    !cards.every((x) => Number.isInteger(x) && x >= 1 && x <= 9)
  )
    return
  const key = sortedKey(cards)
  if (cards.length <= 4) return subset(key).ranks[target - 11]
  let best = 255,
    rest = key,
    tail = 0,
    place = 1,
    last = 0
  while (rest) {
    const x = rest % 10
    rest = (rest - x) / 10
    if (x !== last) {
      const row = subset(rest * place + tail)
      best = Math.min(best, row.ranks[target - 11])
      if (!best) return 0
      if (best > 2)
        for (const v of row.values) {
          const gap = Math.min(
            Math.abs(target - v - x),
            Math.abs(target - v + x),
            Math.abs(target - v * x),
          )
          best = Math.min(best, gap * 3 + 2)
          if (!gap) break
        }
    }
    tail += x * place
    place *= 10
    last = x
  }
  return best
}

export function formulaChart(target, low, high) {
  const base = [],
    left = [],
    right = [],
    weights = []
  for (const { hand, weight } of threeDigitHands) {
    weights.push(weight / 729)
    base.push(handRank(hand, target))
    left.push(handRank([...hand, low, low], target))
    right.push(handRank([...hand, high, high], target))
  }
  return { base, left, right, weights }
}

export function pairOffer(hint, legal) {
  const match = /^Target (\d+)\s+·\s+Pairs$/.exec(hint)
  if (
    !match ||
    +match[1] < 11 ||
    +match[1] > 47 ||
    legal.length !== 2 ||
    !legal.every((s) => /^pair[1-9]$/.test(s))
  )
    return
  const [low, high] = legal.map((x) => Number(x.at(-1)))
  if (low < high) return { target: Number(match[1]), low, high }
}
