import { goldGame } from './gold.js'

// Recover at least one legal path to these balances. A purchase costs
// 1–4 and every split charges the same 0–4 to both purses. Once these
// totals fit, each outright win can be realized against a bid of zero.
function possible(past, left, a, b, k = 0, wins = 0, losses = 0) {
  if (wins > a || losses > b) return false
  if (k === past.length) {
    const ties = k - wins - losses
    const least = Math.max(0, a - 4 * wins, b - 4 * losses)
    const most = Math.min(4 * ties, a - wins, b - losses)
    return least <= most && left.every((n) => n === 0)
  }
  const [c, q] = past[k]
  for (const received of [0, q / 2, q]) {
    if (received > left[c]) break
    left[c] -= received
    const found = possible(
      past,
      left,
      a,
      b,
      k + 1,
      wins + Number(received === q),
      losses + Number(!received),
    )
    left[c] += received
    if (found) return true
  }
  return false
}

// One board answers every possible bid for this seat and observation.
// Let released match records release their cached analyses too.
const solved = new WeakMap()

// Awarded quantities follow from published sales. Everything needed
// here belongs to the active seat before either sealed bid was shown.
export function bidLesson(b, seat, bid) {
  const { strip, score, round, hint, prompt, stakes = 0, legal } = b
  const purse = /^Your coins\s+(\d+)\s*·\s*Rival\s+(\d+)/.exec(prompt)
  const own = /^Red \/ Blue \/ Yellow\s*·\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/.exec(hint)
  if (
    !purse ||
    !own ||
    !b.splitLots ||
    ![0, 1].includes(seat) ||
    ![-1, 0, 1].includes(stakes) ||
    !Number.isInteger(round) ||
    round < 1 ||
    round > 6 ||
    !Array.isArray(strip) ||
    strip.length !== 6 ||
    !strip.every((c) => /^[RBY][468]$/.test(c?.text)) ||
    !Array.isArray(score) ||
    score.length !== 2
  )
    return
  const x = +purse[1],
    y = +purse[2],
    us = own.slice(1).map(Number)
  if (
    x > 12 ||
    y > 12 ||
    !Number.isInteger(bid) ||
    bid < 0 ||
    !Array.isArray(legal) ||
    legal.length !== Math.min(4, x) + 1 ||
    bid >= legal.length ||
    legal[bid] !== String(bid)
  )
    return
  const lots = strip.map((c) => ['RBY'.indexOf(c.text[0]), Number(c.text[1])])
  const past = lots.slice(0, round - 1)
  if (!possible(past, us.slice(), 12 - x, 12 - y)) return
  const them = us.map((n) => -n)
  for (const [c, q] of past) them[c] += q
  for (let j = 0; j < 3; j++) if (lots.filter(([c]) => c === j).length !== 2) return
  if (x + 2 * Math.min(...us) !== score[seat] || y + 2 * Math.min(...them) !== score[1 - seat]) return
  // A final pair of sales is already cheap to solve directly.
  const signature = round < 5 && [round, stakes, x, y, ...us, ...strip.map((c) => c.text)].join('/')
  let result = signature && solved.get(b)
  if (!result || result.signature !== signature) {
    result = goldGame(lots, stakes).solve(round - 1, us, x, y)
    if (signature) solved.set(b, { signature, ...result })
  }
  const { expected, policy, board } = result
  const worst = (i) => Math.min(...board.subarray(5 * i, 5 * i + Math.min(y, 4) + 1))
  const value = worst(bid)
  let reply = 0
  while (board[5 * bid + reply] > value + 1e-8) reply++
  const [j, q] = lots[round - 1]
  const label = ['red', 'blue', 'yellow'][j]
  const d = Math.abs(bid - reply)
  const sale =
    bid === reply
      ? bid
        ? 'Each pays ' + bid + ' for ' + q / 2 + ' ' + label + '.'
        : 'Each takes ' + q / 2 + ' ' + label + ' free.'
      : (bid > reply ? 'You pay ' : 'They pay ') + d + ' for ' + q + ' ' + label + '.'
  const noSets = round === 6 && us.some((n, c) => c !== j && !n) && them.some((n, c) => c !== j && !n)
  const lead =
    bid + ' against ' + reply + '. ' + sale + (noSets ? ' Neither set can be completed. ' : ' ')
  const protectedBid = legal.findIndex((_, i) => worst(i) >= expected - 1e-8)
  const target = stakes > 0 ? 'at least a draw' : 'a win'
  if (value > 1 - 1e-8) return lead + 'This bid guarantees ' + target + '.'
  if (expected > 1 - 1e-8 && protectedBid >= 0)
    return lead + 'Bid ' + protectedBid + ' instead to guarantee ' + target + '.'
  if (expected < -1 + 1e-8)
    return lead + 'Every bid lets your rival force ' + (stakes < 0 ? 'at least a draw.' : 'a win.')
  const chance = stakes > 0 ? 'Chance to win or draw' : stakes < 0 ? 'Chance to win' : 'Match value'
  const measure = (n) => Math.round(50 * (n + 1)) + '%'
  const trial =
    lead +
    chance +
    ' against best play is ' +
    measure(value) +
    (stakes ? '. ' : ' (draws count half). ')
  if (value >= expected - 1e-8) return trial + 'No bid improves on this.'
  const support = Array.from(policy.entries())
    .filter(([, p]) => p > 1e-8)
    .map(([i]) => i)
  const frequency = Math.round(100 * policy[support[0]])
  const tip =
    protectedBid >= 0
      ? 'Bid ' + protectedBid
      : support.length === 2 && frequency > 0 && frequency < 100
        ? 'Bid ' + support[0] + ' about ' + frequency + '% of the time and ' + support[1] + ' otherwise'
        : 'Mix bids ' + support.join(', ')
  return trial + tip + ' to protect ' + measure(expected) + '.'
}
