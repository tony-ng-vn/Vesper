// Twins. Model both players as remembering public flips, collecting known
// pairs and otherwise starting with an unseen tile. After the first fresh
// flip there is a real choice between another reveal and a deliberate miss.
// This policy never starts a turn by repeating a known mismatch.
const cache = new Map()

// u pairs still entirely hidden, s singles whose mates are still hidden.
// m = 2u+s positions are exchangeable. Scale win minus loss probability
// by m! so drawing one unseen tile removes the denominator exactly.
function value(u, s, lead) {
  if (!u && !s) return Math.sign(lead)
  const key = (u * 9 + s) * 17 + lead + 8
  if (cache.has(key)) return cache.get(key)
  let result = s ? s * value(u, s - 1, lead + 1) : 0
  if (u) {
    const { reveal, withhold } = twinChoices(u - 1, s + 1, lead)
    result += 2 * u * Math.max(reveal, withhold)
  }
  cache.set(key, result)
  return result
}

// The fresh first tile counts as one of the s singles. One of the
// remaining tiles matches it. Each other known mate hands the opponent a
// point and another turn. An entirely new symbol simply passes the turn.
export function twinChoices(u, s, lead) {
  let reveal = value(u, s - 1, lead + 1)
  if (s > 1) reveal -= (s - 1) * value(u, s - 1, 1 - lead)
  if (u) reveal -= 2 * u * value(u - 1, s + 1, -lead)
  const withhold = s > 1 ? 0 - value(u, s, -lead) : -Infinity
  return { reveal, withhold }
}

// Only public active positions matter. A sparse old review, an already
// known first flip or a short remaining clock keeps the ordinary advice.
export function twinRisk(legal, seen, shown, glyph, scores, seat, round) {
  if (!Number.isInteger(shown) || seen.has(shown) || !glyph || legal.includes(shown)) return
  const remaining = (legal.length + 1) / 2
  if (
    !Number.isInteger(remaining) ||
    remaining < 1 ||
    remaining > 8 ||
    ![0, 1].includes(seat) ||
    !Array.isArray(scores) ||
    scores.length !== 2 ||
    !scores.every((x) => Number.isInteger(x) && x >= 0) ||
    scores[0] + scores[1] !== 8 - remaining ||
    !Number.isInteger(round) ||
    round < 1 ||
    round > 90
  )
    return
  const known = legal.filter((k) => seen.has(k))
  const hidden = legal.length - known.length
  // Every attempt removes a pair or reveals at least one new position.
  // Allow for the first flip already being visible on the current attempt.
  if (!known.length || 91 - round < 1 + remaining + hidden) return
  const symbols = new Set(known.map((k) => seen.get(k)))
  if (symbols.size !== known.length || symbols.has(glyph)) return
  const singles = known.length + 1
  const unseen = remaining - singles
  if (unseen < 0) return
  const { reveal, withhold } = twinChoices(unseen, singles, scores[seat] - scores[1 - seat])
  if (withhold > reveal) return { known, hidden }
}
