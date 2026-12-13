// The perimeter runs clockwise from the top left. A missing harvestPick
// identifies an earlier save that alternates for twelve single turns.
export const perimeter = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4]
export const pitAt = Array.from({ length: 16 }, (_, cell) => perimeter.indexOf(cell))

// The dealer owns the live pits. Review and the studio pass private copies.
// The optional callback lets the lesson show each drop before collection.
export function sowSeeds(pits, pit, drop) {
  const count = pits[pit]
  pits[pit] = 0
  for (let i = 0; i < count; i++) {
    pit = (pit + 1) % pits.length
    pits[pit]++
    drop?.(pit)
  }
  const gain = pits[pit]
  pits[pit] = 0
  return gain
}

export const harvestTurn = (round, pick) => (pick ? 2 * (round - 1) + pick : round)

// A response that leaves its player behind makes them the next opener.
// A tie switches starters, also handing that player another turn.
export const harvestAgain = (round, pick, lead) => pick === 2 && round < 6 && lead <= 0
