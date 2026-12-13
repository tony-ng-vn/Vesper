// Simultaneous games need a distribution, even with only two cards left.
// Each entry in the rectangular payoff matrix is the row player's utility.
// Regret matching+ alternates the row and column policy, using linear averaging.
// The loop is fixed-size and never depends on a wall-clock deadline.
export function mixture(matrix, iterations = 96) {
  const n = matrix.length,
    m = matrix[0].length
  const row = new Float64Array(n),
    col = new Float64Array(m),
    regret = new Float64Array(n),
    rival = new Float64Array(m),
    move = new Float64Array(n),
    reply = new Float64Array(m)
  // These small tables are solved repeatedly during lookahead. Keep the
  // same arithmetic order, including when clearing each round of replies.
  for (let i = 0; i < n; i++) row[i] = 1 / n
  for (let j = 0; j < m; j++) col[j] = 1 / m
  const policy = new Float64Array(n)
  const opponent = new Float64Array(m)
  for (let t = 1; t <= iterations; t++) {
    let value = 0,
      total = 0
    for (let a = 0; a < n; a++) {
      let v = 0
      const cells = matrix[a]
      for (let b = 0; b < m; b++) v += col[b] * cells[b]
      move[a] = v
      value += v * row[a]
    }
    for (let a = 0; a < n; a++) total += regret[a] = Math.max(0, regret[a] + move[a] - value)
    for (let j = 0; j < m; j++) reply[j] = 0
    for (let a = 0; a < n; a++) {
      const prob = total > 1e-12 ? regret[a] / total : 1 / n
      row[a] = prob
      policy[a] += t * prob
      if (prob) {
        const cells = matrix[a]
        for (let b = 0; b < m; b++) reply[b] += cells[b] * prob
      }
    }
    value = 0
    total = 0
    for (let b = 0; b < m; b++) value += reply[b] * col[b]
    for (let b = 0; b < m; b++) total += rival[b] = Math.max(0, rival[b] + value - reply[b])
    for (let b = 0; b < m; b++) {
      col[b] = total > 1e-12 ? rival[b] / total : 1 / m
      opponent[b] += t * col[b]
    }
  }
  const denominator = (iterations * (iterations + 1)) / 2
  for (let a = 0; a < n; a++) policy[a] /= denominator
  for (let b = 0; b < m; b++) opponent[b] /= denominator
  // For self-play training, the best responses give a measured interval
  // containing the value. Its midpoint damps first-mover bias in small games.
  let high = -Infinity,
    low = Infinity
  for (let j = 0; j < m; j++) reply[j] = 0
  for (let a = 0; a < n; a++) {
    let v = 0
    const cells = matrix[a]
    for (let b = 0; b < m; b++) {
      v += opponent[b] * cells[b]
      reply[b] += policy[a] * cells[b]
    }
    high = Math.max(high, v)
  }
  for (let b = 0; b < m; b++) low = Math.min(low, reply[b])

  return { policy, opponent, value: (low + high) / 2, gap: high - low }
}

export function sample(weights) {
  let total = 0
  for (const w of weights) total += w
  let t = Math.random() * total
  for (let i = 0; i < weights.length; i++) if ((t -= weights[i]) < 0) return i
  return weights.length - 1
}
