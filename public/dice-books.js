// Frozen champions of the Liar’s Dice league. Amber is seed 424331,
// Onyx 931553. The same books power the practice seat and the comparison
// card. Changing either requires replaying the discovery in docs/BLUFF.md.
export const titles = ['Amber', 'Onyx']
const genes = [
  [
    -121, 35, 0, 67, 29, -88, -4, -47, 143, -33, -54, -102, 22, -176, -89, -93, -103, 45, 28, -36, -48,
    -155, -26, 4, 38, -91, -15, 140, 201, 53, 99,
  ],
  [
    -69, -17, 48, 142, 171, -107, 27, -133, 3, -59, -32, -47, -100, 4, -59, 64, 18, -18, 4, -64, -53,
    -83, -17, 25, 6, 10, -7, 23, 8, -20, -57,
  ],
]

function bid(g, dice, last) {
  const q = Math.ceil(last / 6)
  const f = ((last - 1) % 6) + 1
  const hidden = Math.min(4, Math.max(0, q - dice[f]))
  let best = last ? 4 * g[hidden] + g[5] * q + g[6] * (2 * f - 7) : -Infinity
  let action = 0
  for (let r = last + 1; r <= 36; r++) {
    const count = Math.ceil(r / 6),
      face = ((r - 1) % 6) + 1
    const mine = dice[face]
    const missing = Math.min(4, Math.max(0, count - mine))
    const score =
      4 * (g[6 + count] + g[13 + mine] + g[17 + missing] + (f === face ? g[26 + missing] : 0)) +
      g[22 + mine] * (2 * face - 7)
    if (score > best) {
      best = score
      action = r
    }
  }
  return action
}

export function reply(book, roll, last) {
  const faces = [0, 0, 0, 0, 0, 0, 0]
  for (const x of roll) faces[x]++
  return bid(genes[book], faces, last)
}
