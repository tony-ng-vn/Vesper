// The two starts are the first sun and first moon in reading order.
// All four markers stay visible throughout play, including older saves.
export function starEnds(cells) {
  const suns = [],
    moons = []
  for (const [k, symbol] of cells.entries()) {
    if (symbol === '☀') suns.push(k)
    if (symbol === '☽') moons.push(k)
  }
  if (suns.length === 2 && moons.length === 2) return [...suns, ...moons]
}

const grid = Array.from({ length: 25 }, (_, k) => k)
const index = (bit) => 31 - Math.clz32(bit)
const edge = grid.map((k) =>
  grid.reduce((m, j) => {
    const distance = Math.abs((k % 5) - (j % 5)) + Math.abs(Math.floor(k / 5) - Math.floor(j / 5))
    return distance === 1 ? m | (1 << j) : m
  }, 0),
)

// A sun route counts once for each way the second player can still
// connect the moons. Occupied squares and the four star markers are
// closed except when approaching the active destination.
export function starRoutes(cells, head, seat) {
  const ends = starEnds(cells)
  if (!ends || !Number.isInteger(head) || head < 0 || head >= 25) return
  const [, sun, start, moon] = ends
  const open = cells.reduce((m, x, j) => (x ? m : m | (1 << j)), 0)
  const routes = Array(25).fill(null)
  function advance(k, free, turn, length, row) {
    if (turn && k === moon) {
      row.count++
      row.steps = Math.min(row.steps, length)
      return
    }
    if (!turn && k === sun) {
      const prior = row.count
      advance(start, free, 1, length, row)
      if (row.count > prior) row.sun = Math.min(row.sun, length)
      return
    }
    const moves = edge[k] & (free | (1 << (turn ? moon : sun)))
    for (let rest = moves; rest; rest &= rest - 1) {
      const bit = rest & -rest
      advance(index(bit), free & ~bit, turn, length + 1, row)
    }
  }
  const moves = edge[head] & (open | (1 << (seat ? moon : sun)))
  for (let rest = moves; rest; rest &= rest - 1) {
    const bit = rest & -rest,
      k = index(bit)
    const row = { count: 0, steps: Infinity, sun: Infinity }
    advance(k, open & ~bit, seat, 1, row)
    routes[k] = row
  }
  return routes
}
