// Small, shared observation and presentation helpers. All inputs are
// immutable projections of one player's decision.
import { perimeter as ring, harvestAgain, harvestTurn, pitAt, sowSeeds } from './granary.js'
export const nums = (s) => String(s).match(/\d+/g)?.map(Number) || []
export const piece = (i) => ['○', '●'][i]
export const squares = (b) => (b.cellActions || b.legal).filter((id) => /^\d+$/.test(id)).map(Number)
export const word = (n, s, p = s + 's') => n + ' ' + (n === 1 ? s : p)
export const maxBy = (a, fn) => a.reduce((x, y) => (fn(y) > fn(x) ? y : x))
export const marks = (v) => v.strip?.map((c) => c.text) || []

// Public turn analysis for the finished-match review. Compare the score
// from one legal move with the strongest one-turn reply. A good two-turn
// exchange is not a claim about the rest of the game.
const orthogonal = Array.from({ length: 36 }, (_, k) =>
  [k + 1, k - 1, k + 6, k - 6].filter((j) => j >= 0 && j < 36 && Math.abs((k % 6) - (j % 6)) <= 1),
)
const neighbours = (cells, k, owner) => orthogonal[k].filter((j) => cells[j] === owner).length

function harvest(cells, k) {
  const pits = ring.map((cell) => +cells[cell])
  const gain = sowSeeds(pits, pitAt[k])
  const remaining = pitAt.map((pit) => pits[pit] || 0)
  return { gain, remaining }
}

function highestNeighbour(cells, k) {
  // Equal values keep the first tile in east, west, south, north order.
  let closing
  for (const j of orthogonal[k])
    if (+cells[j] && (closing == null || +cells[j] > +cells[closing])) closing = j
  return closing
}

// In the new Ramparts, taking 5 beside a 4 improves the margin by one.
// Include what both sides receive on every possible answering claim.
export function wallExchanges({ cells, legal }) {
  function claim(board, k) {
    const wall = highestNeighbour(board, k)
    const gain = +board[k]
    const credit = wall == null ? 0 : +board[wall]
    return { wall, gain, credit, margin: gain - credit }
  }
  return legal.map((id) => {
    const pick = +id
    const move = claim(cells, pick)
    const remaining = cells.slice()
    remaining[pick] = '○'
    if (move.wall != null) remaining[move.wall] = '×'
    let cost = -Infinity,
      reply
    for (let j = 0; j < remaining.length; j++) {
      if (!(remaining[j] > 0)) continue
      const rival = claim(remaining, j)
      if (rival.margin > cost) {
        cost = rival.margin
        reply = j
      }
    }
    if (reply == null) cost = 0
    return { pick, ...move, cost, reply, net: move.margin - cost }
  })
}

function tile(game, cells, k, seat) {
  const remaining = cells.slice()
  remaining[k] = '○●'[seat]
  let gain = +cells[k]
  if (game === 'garden') gain += 2 * neighbours(cells, k, remaining[k])
  else {
    const closing = highestNeighbour(cells, k)
    if (closing != null) remaining[closing] = '×'
  }
  return { gain, remaining }
}

export function exchanges(game, { cells, legal, round, score, harvestPick }, seat) {
  const sow = game === 'sow'
  const last = sow ? harvestTurn(round, harvestPick) === 12 : round === (game === 'garden' ? 16 : 99)
  const next = sow ? harvest : (c, k, i) => tile(game, c, k, i)
  return legal.map((id) => {
    const pick = +id
    const { gain, remaining } = next(cells, pick, seat)
    let cost = 0,
      reply
    if (!last)
      for (let j = 0; j < remaining.length; j++) {
        if (!(remaining[j] > 0)) continue
        const value = sow
          ? harvest(remaining, j).gain
          : +remaining[j] + (game === 'garden' ? 2 * neighbours(remaining, j, '○●'[1 - seat]) : 0)
        if (value > cost) {
          cost = value
          reply = j
        }
      }
    const again =
      sow && reply != null && harvestAgain(round, harvestPick, score?.[seat] + gain - score?.[1 - seat])
    return { pick, gain, cost, reply, again, net: gain + (again ? cost : -cost) }
  })
}

// Prefer seat-specific public facts. Older notices may have lost the
// ranks when guest names were replaced. Keep the exact legacy format
// for records that predate structured rulings.
export function unspent(game, b, seat, earlier) {
  const small = game === 'small'
  const n = small ? 11 : game === 'weights' ? 7 : 8
  if (earlier.length !== b.round - 1 || b.legal.length !== (n - earlier.length) * (small ? 2 : 1))
    return
  const all = () => new Set(Array.from({ length: n }, (_, k) => k + (small ? 0 : 1)))
  const rival = all(),
    mine = all()
  for (let j = 0; j < earlier.length; j++) {
    const e = earlier[j]
    if (e?.seat !== seat || e.round !== j + 1) return
    const r = e.after?.ruling
    let shown
    if (r) {
      if (r.v !== 1 || r.round !== e.round || !Array.isArray(r.shown) || r.shown.length !== 2) return
      shown = r.shown
    } else {
      if (typeof e.after?.note !== 'string') return
      const match = e.after.note.match(
        /^R(\d+)  ·  Seat 1 (\d+)  ·  Seat 2 (\d+)(?:   \/   Limit \d+| against \d+)?$/,
      )
      if (!match || +match[1] !== e.round) return
      shown = [+match[2], +match[3]]
    }
    const own = small ? Math.floor(+e.id / 2) : +e.id
    if (shown[seat] !== own || !mine.delete(own) || !rival.delete(shown[1 - seat])) return
  }
  if (!b.legal.every((id) => mine.has(small ? Math.floor(+id / 2) : +id))) return
  return [...rival]
}

// Positive scores belong to the selected rank, negative scores to its
// rival. Keeping outcomes signed includes the value of points denied.
export function swing(game, x, y, limit) {
  if (x === y) return 0
  if (game === 'weights') return x > y !== x + y > limit ? x : -y
  return Math.abs(x - y) === 1 ? (x < y ? 3 : -3) : x > y ? 2 : -2
}
