// Small shared utilities. Policies only receive the same observation as the
// active participant plus a bounded memory of what the table already revealed.
export const range = (n) => Array.from({ length: n }, (_, k) => k)
export const ids = (v) => v.actions.filter((a) => Number.isInteger(+a.id)).map((a) => +a.id)
export const tiles = (v) => v.cells.map((c) => c.text)
export const choose = (a) => a[Math.floor(Math.random() * a.length)]
export const sum = (a) => a.reduce((x, y) => x + y, 0)
export const numbers = (s) => String(s).match(/\d+/g)?.map(Number) || []
export const margin = (v) => v.score[v.seat] - v.score[1 - v.seat]
export function best(options, score, wiggle = 0) {
  let winner,
    value = -Infinity,
    ties = 0
  for (const action of options) {
    const s = score(action) + (wiggle ? Math.random() * wiggle : 0)
    if (s > value) {
      winner = action
      value = s
      ties = 1
    } else if (s === value && Math.random() * ++ties < 1) winner = action
  }
  return winner
}

// A position key contains only visible counters. The unused intersections
// on the Morris board stay empty in both the real and hypothetical views.
export const position = (board) => board.map((k) => '.01'[k + 1]).join('')
export function movementMemory(shown, seat, id) {
  const from = shown.cells.findIndex((c) => c.lit)
  if (from < 0) return
  const b = shown.cells.map(({ text }) =>
    text === '○' || text === '♙' ? 0 : text === '●' || text === '♜' ? 1 : -1,
  )
  return [seat, from, +id, position(b)]
}
