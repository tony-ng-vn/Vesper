// The opening table and a common scoring scale make all three editions
// comparable. The middle pairs of heats repeat a game with different seats.
export const editions = [
  {
    heats: ['crown', 'stairs', 'stairs', 'small', 'small'],
    cuts: ['river', 'stairs', 'crown'],
    finals: ['bid', 'river', 'crown'],
  },
  {
    heats: ['crown', 'claim', 'claim', 'bid', 'bid'],
    cuts: ['bells', 'hunt', 'doubt'],
    finals: ['claim', 'bid', 'bells'],
  },
  {
    heats: ['crown', 'gems', 'gems', 'bingo', 'bingo'],
    cuts: ['bound', 'gems', 'bound'],
    finals: ['weights', 'bingo', 'gems'],
  },
]

// In new edition III play-offs, equal points favour the first buyer.
// Bids enter the public history only after both seats have locked.
export function opalBuyer(reveals = []) {
  for (const [a, b] of reveals) {
    if (a > b) return 0
    if (b > a) return 1
  }
  return -1
}

export const rankSeats = (a, b) =>
  Number(b.alive) - Number(a.alive) || b.pieces - a.pieces || b.wins - a.wins || a.seed - b.seed

// The average of 6, 4, 2 and 0 over consecutive tied places is an integer.
// Each rival below is worth two, each tied rival one. A four-way tie pays 3.
export function crownPlace(scores, index) {
  return scores.reduce((sum, n) => sum + 1 + Math.sign(scores[index] - n), -1)
}

// Every pair injects six pieces into the season. Compare table wins, never
// raw points across two independently dealt games. A contract can only move
// pieces already earned in this heat. Neither partner can be left in debt.
export function settleHeat(tables, teams = [], cover = []) {
  const earned = {}
  for (const { seeds, score, winner } of tables)
    seeds.forEach((seat, i) => {
      earned[seat] = seeds.length === 4 ? crownPlace(score, i) : !winner ? 3 : seat === winner ? 6 : 0
    })
  if (teams.length) {
    for (let i = 0; i < teams.length; i += 2) {
      const points = teams.slice(i, i + 2).map(([a, b]) => earned[a] + earned[b])
      const side = Math.sign(points[0] - points[1])
      for (const id of teams[i]) earned[id] = 3 + side * 3
      for (const id of teams[i + 1]) earned[id] = 3 - side * 3
    }
  }
  for (const [a, b] of cover) {
    const diff = earned[a] - earned[b]
    if (Math.abs(diff) !== 6) continue
    earned[a] -= Math.sign(diff) * 2
    earned[b] += Math.sign(diff) * 2
  }
  return earned
}

// The higher qualifier wins ties on series points. Awarding the same point
// to both players preserves their difference, so this also answers whether
// a draw at the current table would decide the entire series.
export function clinched([high, low], leg) {
  const remaining = 2 * (3 - leg)
  if (high.points - low.points >= remaining) return high.seed
  if (low.points - high.points > remaining) return low.seed
}
