// Solve Silent Auction from public balances, ordered lots and score.
// Values are +1 for winning, -1 for losing. A draw scores zero unless
// the published series rule makes it decisive for one of the seats.
export function auction(lots, draw = 0) {
  const tail = new Uint8Array(lots.length + 1)
  for (let k = lots.length - 1; k >= 0; k--) tail[k] = tail[k + 1] + lots[k]
  const memo = new Map()
  function value(k, a, b, d) {
    if (Math.abs(d) > tail[k]) return Math.sign(d)
    if (k === lots.length) return draw
    if (k === lots.length - 1) return Math.sign(d + Math.sign(a - b) * lots[k]) || draw
    if (!draw && a === b && d === 0) return 0
    if (!draw && (a < b || (a === b && d < 0))) return -value(k, b, a, -d)
    // Balances fit in four bits each. Difference ranges from -21 to 21.
    const j = ((k * 16 + a) * 16 + b) * 64 + d
    let v = memo.get(j)
    if (v === undefined) {
      v = solve(k, a, b, d)
      memo.set(j, v)
    }
    return v
  }
  function solve(k, a, b, d, policy) {
    const lot = lots[k]
    const tie = value(k + 1, a, b, d)
    return winnerPays(
      a,
      b,
      tie,
      (i) => value(k + 1, a - i, b, d + lot),
      (i) => value(k + 1, a, b - i, d - lot),
      policy,
    )
  }
  function policy(a, b, d) {
    const weights = new Float64Array(Math.min(a, b + 1) + 1)
    weights[0] = 1
    const expected = solve(0, a, b, d, weights)
    return { weights, expected }
  }
  return { value, policy }
}

// Descend a winner-pays auction given its continuation values for a
// tied lot, a purchase at i, or a sale to the other seat at i.
export function winnerPays(a, b, tie, win, lose, policy) {
  let prev = tie
  let size = 1
  const cap = Math.min(a, b)
  for (let i = 1; i <= cap; i++) {
    const take = win(i)
    const pass = lose(i)
    // The previous game collapses into one cell. Against i, every
    // lower bid has the same consequence because only a winner pays.
    //         lower     i
    // lower    prev    pass
    //     i    take    tie
    // As i rises, take cannot increase and pass cannot decrease.
    if ((take < prev || (!policy && take === prev)) && prev <= pass) return prev
    const low = Math.min(prev, pass),
      high = Math.min(take, tie)
    let v = Math.max(low, high),
      p = 0
    if (v < Math.min(Math.max(prev, take), Math.max(pass, tie))) {
      // No pure saddle. Mix to make the two columns equally good.
      p = (pass - prev) / (take - prev + (pass - tie))
      v = prev + (take - prev) * p
    } else if (policy) {
      // Prefer a weakly dominant reply before mixing tied optima.
      if (high !== low) p = Number(high > low)
      else if (take >= prev && tie >= pass && (take > prev || tie > pass)) p = 1
      else if (take > prev || tie > pass || (take === prev && tie === pass)) p = 1 / (size + 1)
    }
    if (policy && p) {
      for (let j = 0; j < i; j++) policy[j] *= 1 - p
      policy[i] = p
      size = p === 1 ? 1 : size + 1
    }
    prev = v
  }
  // One above the poorer seat's maximum already guarantees the lot.
  if (a > b) {
    const offer = win(b + 1)
    if (policy && offer > prev) {
      policy.fill(0)
      policy[b + 1] = 1
    }
    prev = Math.max(prev, offer)
  }
  if (a < b) prev = Math.min(prev, lose(a + 1))
  return prev
}
