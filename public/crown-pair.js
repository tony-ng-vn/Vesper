import { crownWinner } from './scoring.js'

// At the sixth seal each rival has exactly two possible orders, both
// deducible from the public reveals. Never accept a pending choice here.
export function crownPair(score, seat, legal, strip, reveals, { byPlace = false } = {}) {
  const n = score?.length
  if (
    !Array.isArray(score) ||
    n < 2 ||
    n > 8 ||
    !Number.isInteger(seat) ||
    seat < 0 ||
    seat >= n ||
    !Array.isArray(strip) ||
    strip.length !== 7 ||
    !Array.isArray(legal) ||
    legal.length !== 2 ||
    !Array.isArray(reveals) ||
    reveals.length !== 5
  )
    return
  const prizes = []
  for (const cell of strip) {
    const match = /^([♛♨]) ([1-5])$/.exec(cell?.text)
    if (!match) return
    prizes.push((match[1] === '♨' ? -1 : 1) * Number(match[2]))
  }
  const hands = Array.from({ length: n }, () => [1, 2, 3, 4, 5, 6, 7])
  const tally = Array(n).fill(0)
  for (let k = 0; k < 5; k++) {
    const row = reveals[k]
    if (!Array.isArray(row) || row.length !== n) return
    for (let i = 0; i < n; i++) {
      const index = hands[i].indexOf(row[i])
      if (index < 0) return
      hands[i].splice(index, 1)
    }
    const winner = crownWinner(row, prizes[k] < 0)
    if (winner >= 0) tally[winner] += Math.abs(prizes[k])
  }
  if (tally.some((x, i) => x !== score[i]) || !hands[seat].every((r) => legal.includes(String(r))))
    return

  // Every seat solves the same table from the same public observations.
  // In-memory matches can reuse that table. Scores have been checked against
  // the reveals, and a changed prize or card invalidates the calculation.
  const key = prizes.join(',') + '/' + reveals.join('/')
  let table = endings.get(reveals)
  if (table?.key !== key || table.byPlace !== byPlace) {
    table = { key, byPlace, outcomes: scoreOrders(hands, score, prizes, byPlace) }
    endings.set(reveals, table)
  }
  const options = hands[seat].map((rank) => ({ rank, wins: 0, top: 0, low: 0 }))
  const outcomes = table.outcomes[seat]
  const bit = 1 << seat
  let better = false,
    worse = false
  for (let m = 0; m < outcomes.length; m++) {
    if (m & bit) continue
    // Pair the same rival orders without assuming their frequency.
    const diff = outcomes[m] - outcomes[m | bit]
    if (diff > 0) better = true
    if (diff < 0) worse = true
    if (better && worse) return
    for (let k = 0; k < 2; k++) {
      const q = outcomes[m + k * bit]
      if (q === 2) options[k].wins++
      if (q > 0) options[k].top++
      if (q < 0) options[k].low++
    }
  }
  return { ways: outcomes.length / 2, options, preferred: better ? 0 : worse ? 1 : -1 }
}

const endings = new WeakMap()
function scoreOrders(hands, score, prizes, byPlace) {
  // Bit i chooses which remaining rank seat i seals first. Completing
  // the second round is forced. There are at most 256 orders × 8 seats.
  const n = score.length,
    size = 1 << n
  const rows = score.map(() => new Int8Array(size))
  const first = Array(n),
    last = Array(n),
    result = Array(n)
  for (let m = 0; m < size; m++) {
    for (let i = 0; i < n; i++) {
      const k = (m >> i) & 1
      first[i] = hands[i][k]
      last[i] = hands[i][1 - k]
      result[i] = score[i]
    }
    const a = crownWinner(first, prizes[5] < 0),
      b = crownWinner(last, prizes[6] < 0)
    if (a >= 0) result[a] += Math.abs(prizes[5])
    if (b >= 0) result[b] += Math.abs(prizes[6])
    const hi = Math.max(...result),
      lo = Math.min(...result)
    // Survival penalizes every shared low except a fully tied table.
    // Reviews use competition ranks. Everyone tied is joint first, and
    // only a single player below every rival occupies the final place.
    if (hi === lo && !byPlace) continue
    const lead = result.indexOf(hi) === result.lastIndexOf(hi) ? 2 : 1
    const penalty = byPlace && result.indexOf(lo) !== result.lastIndexOf(lo) ? 0 : -1
    for (let i = 0; i < n; i++) rows[i][m] = result[i] === hi ? lead : result[i] === lo ? penalty : 0
  }
  return rows
}
