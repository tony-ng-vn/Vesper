// The Last Fence has 24 legal edge coordinates, the odd cells of the 7×7
// grid. Each box touches four. Only the edges still open affect future play.
const boxes = Array.from({ length: 9 }, (_, i) => {
  const center = 8 + 2 * (i % 3) + 14 * Math.floor(i / 3)
  return [center - 1, center + 1, center - 7, center + 7].reduce(
    (mask, k) => mask | (1 << ((k - 1) / 2)),
    0,
  )
})
const touching = Array.from({ length: 24 }, (_, j) => boxes.filter((mask) => mask & (1 << j)))

export function fenceMoves(legal, depth = 13) {
  const edges = legal.map((k) => (k - 1) / 2)
  if (!edges.length || new Set(edges).size !== edges.length || edges.some((k) => !touching[k]))
    return []
  const mask = edges.reduce((m, k) => m | (1 << k), 0)
  const moves = edges.map((k, i) => {
    const next = mask ^ (1 << k)
    let gain = 0,
      gifts = 0
    for (const box of touching[k]) {
      const open = box & next
      if (!open) gain++
      else if (!(open & (open - 1))) gifts++
    }
    return { id: legal[i], gain, gifts }
  })
  if (edges.length > Math.min(depth, 13)) return moves
  // Renumber the remaining edges to bound the table to 8 KiB. Removing a
  // bit always leaves a smaller state, so every child is already solved.
  const local = edges.map((k) =>
    touching[k].map((box) => edges.reduce((m, j, i) => (box & (1 << j) ? m | (1 << i) : m), 0)),
  )
  const full = (1 << edges.length) - 1
  const value = new Int8Array(full + 1)
  for (let state = 1; state <= full; state++) {
    let best = -10
    for (let bits = state; bits; bits &= bits - 1) {
      const k = 31 - Math.clz32(bits & -bits)
      const next = state ^ (1 << k)
      const sides = local[k]
      const scored = Number(!(sides[0] & next)) + Number(sides.length === 2 && !(sides[1] & next))
      // A closure keeps the turn. Passing the turn negates the margin.
      const net = scored ? scored + value[next] : 0 - value[next]
      best = Math.max(best, net)
      if (state === full) moves[k].net = net
    }
    value[state] = best
  }
  return moves
}
