// A bid is the engine action 1..36. Zero denotes a challenge.
// Enumerate unordered dice triples, retaining the multiplicity of each roll.
export const hands = []
for (let a = 1; a <= 6; a++)
  for (let b = a; b <= 6; b++)
    for (let c = b; c <= 6; c++) {
      const count = [0, 0, 0, 0, 0, 0, 0]
      for (const f of [a, b, c]) count[f]++
      hands.push({ dice: [a, b, c], count, ways: a === c ? 1 : a === b || b === c ? 3 : 6 })
    }
export const n = hands.length,
  ways = hands.map((h) => h.ways)
export const trueBid = new Uint8Array(n * n * 37)
for (let i = 0; i < n; i++)
  for (let j = 0; j < n; j++)
    for (let r = 1; r <= 36; r++) {
      const f = ((r - 1) % 6) + 1
      trueBid[(i * n + j) * 37 + r] = +(hands[i].count[f] + hands[j].count[f] >= Math.ceil(r / 6))
    }

export function table(policy) {
  const bids = new Uint8Array(n * 37)
  for (let i = 0; i < n; i++)
    for (let last = 0; last <= 36; last++) {
      const r = policy(hands[i].count, last)
      if (!Number.isInteger(r) || !((last && r === 0) || (r > last && r <= 36)))
        throw Error('illegal policy action ' + [i, last, r])
      bids[i * 37 + last] = r
    }
  return bids
}

// The live match is first to two, with alternating opener and fresh dice.
// A fixed one-round policy thus wins in two or splits and wins the third.
export function match(open, answer) {
  const split = open * (1 - answer) + answer * (1 - open)
  const first = open * answer + open * split,
    second = open * answer + answer * split
  return { open, answer, first, second, score: (first + second) / 2 }
}
export function duel(a, b) {
  let first = 0,
    second = 0
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const offset = (i * n + j) * 37,
        w = ways[i] * ways[j]
      for (let start = 0; start < 2; start++) {
        let last = 0,
          turn = start
        for (;;) {
          const next = turn ? b[j * 37 + last] : a[i * 37 + last]
          if (next === 0) break
          last = next
          turn ^= 1
        }
        if (turn === trueBid[offset + last]) {
          if (start) second += w
          else first += w
        }
      }
    }
  return match(first / 46656, second / 46656)
}

// Exact response against a deterministic policy. The observer remembers all
// public raises. A subset of hidden hands survives each observed response.
// All surviving worlds must receive the SAME bid for a given private hand.
export function counter(bids) {
  const memo = new Map()
  function after(hidden, proposal) {
    const groups = new Map()
    for (const h of hidden) {
      const next = bids[37 * h + proposal]
      if (!groups.has(next)) groups.set(next, [])
      groups.get(next).push(h)
    }
    const score = new Uint16Array(n)
    for (const [reply, set] of groups) {
      if (!reply) {
        for (const h of set)
          for (let i = 0; i < n; i++) score[i] += trueBid[(i * n + h) * 37 + proposal] * ways[h]
      } else {
        const branch = best(set, reply).score
        for (let i = 0; i < n; i++) score[i] += branch[i]
      }
    }
    return score
  }
  function best(hidden, last) {
    const key = [last, ...hidden].join(',')
    if (memo.has(key)) return memo.get(key)
    const score = new Uint16Array(n),
      actions = new Uint8Array(n)
    if (last)
      for (const h of hidden)
        for (let i = 0; i < n; i++) score[i] += (1 - trueBid[(i * n + h) * 37 + last]) * ways[h]
    for (let proposal = last + 1; proposal <= 36; proposal++) {
      const result = after(hidden, proposal)
      for (let i = 0; i < n; i++)
        if (result[i] > score[i] || (!last && proposal === 1)) {
          score[i] = result[i]
          actions[i] = proposal
        }
    }
    memo.set(key, { score, actions })
    return { score, actions }
  }
  const all = hands.map((_, i) => i)
  const average = (score) => score.reduce((sum, s, i) => sum + s * ways[i], 0) / 46656
  const opening = best(all, 0)
  const result = match(average(opening.score), average(after(all, 0)))
  return { ...result, states: memo.size, opening: [...opening.actions] }
}

// Is an apparently weaker opening actually better? Keep both continuation
// policies fixed and compare every legal opening on the SAME 216 hidden rolls.
export function openings(actor, foe) {
  let bestBluff,
    bestSacrifice,
    missed,
    supported = 0
  for (let i = 0; i < n; i++) {
    const scores = Array(37).fill(0),
      { dice, count } = hands[i]
    for (let r = 1; r <= 36; r++)
      for (let j = 0; j < n; j++) {
        let turn = 1,
          last = r
        while (true) {
          const next = turn ? foe[j * 37 + last] : actor[i * 37 + last]
          if (!next) break
          turn ^= 1
          last = next
        }
        if (turn === trueBid[(i * n + j) * 37 + last]) scores[r] += ways[j]
      }
    const chosen = actor[i * 37]
    const safe = (r) => count[((r - 1) % 6) + 1] >= Math.ceil(r / 6)
    const legal = scores.map((_, r) => r).slice(1)
    const best = (list) => list.reduce((a, b) => (scores[a] >= scores[b] ? a : b))
    const honest = legal.filter(safe)
    const trial = (a, b) => ({
      dice,
      a,
      b,
      wins: scores[a],
      other: scores[b],
      gain: scores[a] - scores[b],
    })
    const keep = (past, next) => (next.gain > (past?.gain ?? 0) ? next : past)
    if (safe(chosen)) supported += ways[i]
    else bestBluff = keep(bestBluff, trial(chosen, best(honest)))
    if (chosen < honest.at(-1)) bestSacrifice = keep(bestSacrifice, trial(chosen, honest.at(-1)))
    missed = keep(missed, trial(best(legal), chosen))
  }
  return { supported, bestBluff, bestSacrifice, missed }
}
