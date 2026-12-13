// Count complete 5×5 tours from a recorded board. A set bit means the
// knight has yet to visit that square. There are 13 even-indexed cells,
// so a full tour must both start and end on the colour of A1.
const grid = Array.from({ length: 25 }, (_, k) => k)
const all = (1 << 25) - 1
const odd = 0xaaaaaa
const index = (bit) => 31 - Math.clz32(bit)
const leap = grid.map((k) =>
  grid.reduce((m, j) => {
    const dx = (k % 5) - (j % 5),
      dy = Math.floor(k / 5) - Math.floor(j / 5)
    return dx * dx + dy * dy === 5 ? m | (1 << j) : m
  }, 0),
)
const openMask = (cells) => cells.reduce((m, x, j) => (x ? m : m | (1 << j)), 0)

// The remaining path starts at our next jump. Any square with only one
// neighbour in this path is forced to an end. After picking the start,
// only one such square can remain, and it must share A1's colour. Only
// neighbours of the square we just left can become new forced ends.
function tours(k, open, tips) {
  if (!open) return 1
  const moves = leap[k] & open
  if (!moves) return 0
  if (!(open & (open - 1))) return 1
  for (let rest = moves; rest; rest &= rest - 1) {
    const bit = rest & -rest
    const exits = leap[index(bit)] & open
    if (!exits) return 0
    if (!(exits & (exits - 1))) tips |= bit
  }
  let total = 0
  for (let rest = moves; rest; rest &= rest - 1) {
    const bit = rest & -rest
    const ends = tips & ~bit
    if (ends & odd || ends & (ends - 1)) continue
    total += tours(index(bit), open ^ bit, ends)
  }
  return total
}

export function knightCounts(cells) {
  if (cells.length !== 25) return
  const order = []
  for (const [k, n] of cells.entries()) {
    if (!n) continue
    if (!Number.isInteger(+n) || +n < 1 || +n > 25 || order[n - 1] != null) return
    order[n - 1] = k
  }
  for (let j = 0; j < order.length; j++)
    if (order[j] == null || (j && !(leap[order[j - 1]] & (1 << order[j])))) return
  const open = openMask(cells)
  const first = order[0]
  const last = order.at(-1)
  const start = open === all
  const moves = start ? all : leap[last] & open
  const counts = Array(25).fill(null)
  for (let rest = moves; rest; rest &= rest - 1) {
    const bit = rest & -rest,
      k = index(bit)
    counts[k] = (start ? k : first) % 2 ? 0 : tours(k, open ^ bit, 0)
  }
  return counts
}
