// Shared by the authoritative engine and the finished-match analysis.
export function leader(values) {
  const best = Math.max(...values)
  const i = values.indexOf(best)
  return values.lastIndexOf(best) === i ? i : -1
}
export function crownWinner(ranks, ash) {
  return leader(ranks.map((n) => Number(n) * (ash ? -1 : 1)))
}

// A shared lead draws the table. Each guest still has a place, and
// two guests sharing first leave the next guest in third.
const places = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth']
export function crownRank(score, seat) {
  if (
    !Array.isArray(score) ||
    score.length < 3 ||
    score.length > places.length ||
    !Number.isInteger(seat) ||
    seat < 0 ||
    seat >= score.length
  )
    return
  let rank = 1,
    equal = 0
  for (const points of score) {
    if (!Number.isSafeInteger(points) || points < 0) return
    if (points > score[seat]) rank++
    if (points === score[seat]) equal++
  }
  const place = places[rank - 1]
  const tied = equal > 1
  return { rank, tied, label: tied ? 'Tied for ' + place.toLowerCase() : place + ' place' }
}

// The sound cue and the training record describe the same table outcome.
// Cooperative games use winner 0 for a shared success. Constellation
// still counts the steps taken by each partner separately.
export function seatResult(winner, seat, coop) {
  if (winner === -1) return 'draw'
  return winner === (coop ? 0 : seat) ? 'win' : 'loss'
}

// A ten is T in a table observation, even when the renderer spells it 10.
const cardRanks = 'A23456789TJQK'
const cardSuits = '♠♥♣♦'
export const card = (n) => cardRanks[n % 13] + cardSuits[Math.floor(n / 13)]
export const cardNumber = (text) => cardRanks.indexOf(text[0]) + 13 * cardSuits.indexOf(text[1])

// Keep the exact ordering shared by scoring, tactical play and review.
// Cards are integers 0–51 in four suits of A, 2, 3, …, T, J, Q, K.
// Rank groups use base 14 so every kicker fits below the primary rank.
const sum = (xs) => xs.reduce((a, b) => a + b, 0)
export function trio(a) {
  const b = [...a].sort((x, y) => x - y),
    k = new Set(a).size
  return (k === 1 ? 90 : k === 3 && b[2] - b[0] === 2 ? 60 : k === 2 ? 30 : 0) + sum(a)
}
export function poker(a) {
  let ranks = a.map((k) => k % 13 || 13),
    nums = [...new Set(ranks)].sort((a, b) => a - b)
  let groups = nums
    .map((v) => [ranks.filter((k) => k === v).length, v])
    .sort(([x, y], [u, v]) => u - x || v - y)
  let flush = a.every((v) => Math.floor(v / 13) === Math.floor(a[0] / 13)),
    straight = nums.length === 5 && (nums[4] - nums[0] === 4 || nums.join() === '1,2,3,4,13')
  let [x, y] = groups.map((g) => g[0]),
    rank =
      straight && flush
        ? 8
        : x === 4
          ? 7
          : x === 3 && y === 2
            ? 6
            : flush
              ? 5
              : straight
                ? 4
                : x === 3
                  ? 3
                  : x === 2 && y === 2
                    ? 2
                    : x === 2
                      ? 1
                      : 0
  return (
    rank * 1e7 +
    (straight
      ? nums[0] === 1 && nums[4] === 13
        ? 4
        : nums[4]
      : sum(groups.map((g, i) => g[1] * 14 ** (4 - i))))
  )
}

// Afterimage IDs are two zero-based positions stored as one decimal
// number. The first pair (0, 1) is therefore just "1". Each card occurs
// once in the pack, so a shared pick is visible in the two revealed pairs
// without storing the six positions in the public ruling.
export function memoryPairs() {
  const pairs = []
  for (let i = 0; i < 5; i++)
    for (let j = i + 1; j < 6; j++)
      pairs.push({ id: String(i * 10 + j), label: i + 1 + ' + ' + (j + 1) })
  return pairs
}
export const remembered = (cards, id) => [cards[Math.floor(id / 10)], cards[id % 10]]
export const sharedPick = (a, b) => a.find((card) => b.includes(card))
export function afterimage(a, b, left, right) {
  return Math.sign(sharedPick(a, b) == null ? left - right : right - left)
}

export const pokerNames = [
  'high card',
  'a pair',
  'two pair',
  'three of a kind',
  'a straight',
  'a flush',
  'a full house',
  'four of a kind',
  'a straight flush',
]
// Within a category the first differing group decides the tie. Straights
// store only the top rank, including five for an ace-low run.
export function pokerEdge(a, b) {
  if (Math.floor(a / 1e7) !== Math.floor(b / 1e7)) return
  const rank = ['', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
  for (let i = 4; i >= 0; i--) {
    const digit = (n) => Math.floor((n % 1e7) / 14 ** i) % 14
    if (digit(a) !== digit(b)) return rank[digit(a)] + ' over ' + rank[digit(b)]
  }
}

// Guild Marks. Only lines through the proposed tile can score this turn.
// Callers can supply numbered seats or the public marks on the board.
export const nineLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
].map(Object.freeze)
const through = Array.from({ length: 9 }, (_, k) => nineLines.filter((line) => line.includes(k)))
export function guildMark(board, tile, mark) {
  const lines = through[tile].filter((line) => line.every((k) => k === tile || board[k] === mark))
  return { lines, points: 1 + 4 * lines.length }
}
