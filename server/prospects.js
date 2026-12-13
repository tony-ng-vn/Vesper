// Forecast places from the public board, before anyone's private terms are
// known. Each score is a lexicographic key. There are at most five counted
// wins, so wins outrank the seed and one whole piece outranks both.
const piece = 100
const win = 13
const score = (p) => p.pieces * piece + p.wins * win - p.seed
const add = [0, 3 * piece, 6 * piece + win]
const outcomes = [0, 1, 2]
const priorDraw = { stairs: 0.14, claim: 0.04, gems: 0.4, small: 0.46, bid: 0.4, bingo: 0.18 }

// A bye avoids an elimination duel. Higher qualifiers keep some advantage.
// A place on the first board also carries its entire balance into day four.
function value(day, ahead, money, opalPriority) {
  if (day <= 3) {
    const reach = ahead < 4 ? 1 : ahead < 8 ? 0.6 : 0.4
    return reach * (0.48 + money * 0.04)
  }
  if (ahead >= 6) return 0
  if (ahead < 2) return ahead ? 1 : 1.1
  // The higher qualifier advances in about 56% of new Opal play-offs
  // under optimal bidding, averaged over all public orders.
  if (opalPriority) return ahead < 4 ? 0.56 : 0.44
  return ahead < 4 ? 0.62 : 0.38
}

// Fold in a table whose outcomes put zero, one or two people ahead.
function combine(dist, count, one, two = 0) {
  for (let j = count; j >= 0; j--) {
    dist[j + 2] += dist[j] * two
    dist[j + 1] += dist[j] * one
    dist[j] *= 1 - one - two
  }
}

export function prospects(standings, day, pairs, game, opalPriority = false) {
  const live = standings.map((p) => p.seed)
  const base = []
  const form = []
  const rival = []
  const work = new Float64Array(14)
  const tie = priorDraw[game] ?? 0.22
  for (const p of standings) {
    base[p.seed] = score(p)
    // Strong shrinkage. A few wins elsewhere are weak evidence.
    form[p.seed] = 0.095 * Math.tanh((p.wins + p.pieces / 6 - (day - 1)) * 0.58)
  }
  const odds = (a, b) => {
    const p = 0.5 + form[a] - (form[b] || 0)
    return [(1 - tie) * (1 - p), tie, (1 - tie) * p]
  }
  for (const [a, b] of pairs) {
    rival[a] = b
    rival[b] = a
  }
  const chances = live.reduce((out, a) => {
    out[a] = odds(a, rival[a])
    return out
  }, [])
  const next = day === 2 ? [(1 - tie) / 2, tie, (1 - tie) / 2] : [1]

  // On day two, average over tomorrow's result too. Its unknown matchups
  // are modelled independently. On days three and five the current table
  // results are the last scoring opportunities before the cut.
  function above(key, total) {
    if (day !== 2) return Number(key > total)
    if (key > total) return 1
    if (key + add[1] > total) return next[1] + next[2]
    return key + add[2] > total ? next[2] : 0
  }
  function rank(a, b, x, y, shift) {
    let expected = 0
    for (let k = 0; k < next.length; k++) {
      const mine = base[a] + add[x] + shift + add[k]
      const dist = work.fill(0)
      dist[0] = 1
      combine(dist, 0, above(base[rival[a]] + add[2 - x], mine))
      combine(dist, 1, above(base[b] + add[y] - shift, mine))
      combine(dist, 2, above(base[rival[b]] + add[2 - y], mine))
      let count = 3
      for (const [i, j] of pairs) {
        if (i === a || i === b || j === a || j === b) continue
        let one = 0,
          two = 0
        for (const r of outcomes) {
          const p = above(base[i] + add[r], mine)
          const q = above(base[j] + add[2 - r], mine)
          one += chances[i][r] * (p + q - 2 * p * q)
          two += chances[i][r] * p * q
        }
        combine(dist, count, one, two)
        count += 2
      }
      for (let r = 0; r <= count; r++)
        expected += next[k] * dist[r] * value(day, r, Math.round(mine / piece), opalPriority)
    }
    return expected
  }
  // A draw can be close to a win or to a loss on this board. Condition on
  // each result here, average every other fixture, and apply only my own
  // contract. With no contract any other fixture can be singled out.
  function draw(a, signed) {
    const b = signed ?? live.find((i) => i !== a && i !== rival[a])
    const [lose, tie, win] = outcomes.map((x) => {
      let total = 0
      for (const y of outcomes) {
        const shift = signed && Math.abs(x - y) === 2 ? (y - x) * piece : 0
        total += chances[b][y] * rank(a, b, x, y, shift)
      }
      return total
    })
    if (win - lose < 1e-9) return 0
    return Math.max(-1, Math.min(1, (2 * tie - win - lose) / (win - lose)))
  }
  function cover(a, b) {
    const saved = rank(a, b, 0, 2, 2 * piece) - rank(a, b, 0, 2, 0)
    const lost = rank(a, b, 2, 0, 0) - rank(a, b, 2, 0, -2 * piece)
    return {
      gain: chances[a][0] * chances[b][2] * saved,
      cost: chances[a][2] * chances[b][0] * lost,
    }
  }
  function exchange(a, b) {
    // A report can help the other recipient too. Which result at their
    // table would improve my position? Neither report's contents are known.
    let own = 0,
      external = 0
    for (const r of outcomes) {
      own += chances[b][r] * (rank(a, b, 2, r, 0) - rank(a, b, 0, r, 0))
      external += chances[a][r] * (rank(a, b, r, 2, 0) - rank(a, b, r, 0, 0))
    }
    return { own, external }
  }
  // A volunteer plays WITH the partner today and AGAINST them tomorrow.
  // Enumerate both duels and the rematch. Unassigned tables are independent
  // estimates, with a fresh average opponent. No future pairing is read.
  function team(a, b, meet) {
    const tomorrow = meet ? odds(a, b) : chances[a]
    const result = []
    for (const x of outcomes)
      for (const y of outcomes)
        for (const z of outcomes) {
          const p = chances[a][x] * (b ? chances[b][y] : nextRound[y]) * tomorrow[z]
          const shared = 3 * piece * (1 + Math.sign(x + y - 2))
          result.push([
            base[a] + shared + win * Number(x === 2) + add[z],
            (base[b] ?? 0) + shared + win * Number(y === 2) + add[2 - z],
            p,
          ])
        }
    return result
  }
  const nextRound = [(1 - tie) / 2, tie, (1 - tie) / 2]
  const opponents = day === 4 ? live.map((i) => [i, team(i, null, false)]) : []
  const distributions = new Map()
  function typical(mine) {
    if (!distributions.has(mine)) {
      const bySeat = []
      for (const [who, possibilities] of opponents) {
        let ahead = 0
        for (const [key, , prob] of possibilities) if (key > mine) ahead += prob
        bySeat[who] = ahead
      }
      distributions.set(mine, bySeat)
    }
    return distributions.get(mine)
  }
  function partner(a, b) {
    let result = 0
    for (const [mine, theirs, p] of team(a, b, true)) {
      const dist = work.fill(0)
      dist[0] = 1
      let count = 0
      const likely = typical(mine)
      for (const who of live) if (who !== a && who !== b) combine(dist, count++, likely[who])
      for (let j = 0; j <= count; j++)
        result += p * dist[j] * value(day, j + Number(theirs > mine), 0, opalPriority)
    }
    return result
  }
  const lookup = new Map()
  function estimate(a, b, kind) {
    const key = kind + ':' + (a * 13 + b)
    if (!lookup.has(key))
      lookup.set(key, kind === 'cover' ? cover(a, b) : kind === 'swap' ? exchange(a, b) : partner(a, b))
    return lookup.get(key)
  }
  return (a, b, kind) => {
    if (kind === 'draw') return draw(a, b)
    if (kind !== 'partner') return estimate(a, b, kind)
    const field = live.filter((i) => i !== a).map((i) => estimate(a, i, kind))
    return estimate(a, b, kind) - field.reduce((x, y) => x + y, 0) / field.length
  }
}
