// Synchronous test cases only. Nested rolls must restore the outer stream.
import { stream } from '../scripts/bot-tools.js'
export const seeded = (seed, run) => withRandom(stream(seed), run)
export const atRoll = (value, run) => withRandom(() => value, run)
export function withRandom(random, run) {
  const original = Math.random
  try {
    Math.random = random
    return run()
  } finally {
    Math.random = original
  }
}

// Position from the original Constellation deal. Its four markers and
// highlighted square are also sufficient to continue a pre-shuffle save.
export function classicStars(s) {
  s.b = Array(25).fill('')
  s.b[0] = s.b[19] = '☀'
  s.b[5] = s.b[24] = '☽'
  s.pos = 0
}

// Independent odd-order square, solved by legal swaps.
const square = Array.from({ length: 49 }, (_, k) => {
  const row = Math.floor(k / 7)
  return 1 + 7 * ((row + k + 4) % 7) + ((row + 2 * k + 1) % 7)
})
export function solveSeven(s) {
  const j = square.findIndex((v, k) => s.b[k] !== v)
  return String(s.first == null ? j : s.b.indexOf(square[j]))
}
