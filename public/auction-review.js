import { auction } from './auction.js'

// Use only the original seat's observation. The reveal, opposing seal
// and actual outcome never enter the calculation.
export function bidLesson(before, seat, bid) {
  const { strip, score, round, legal, prompt, stakes = 0 } = before
  const balances = /^Your balance (\d+)\s*·\s*Rival (\d+)$/.exec(prompt)
  if (
    !balances ||
    ![0, 1].includes(seat) ||
    ![-1, 0, 1].includes(stakes) ||
    !Number.isInteger(round) ||
    round < 1 ||
    round > 6 ||
    !Array.isArray(strip) ||
    strip.length !== 6 ||
    !Array.isArray(score) ||
    score.length !== 2 ||
    !score.every((x) => Number.isInteger(x) && x >= 0 && x <= 21)
  )
    return
  const a = Number(balances[1]),
    b = Number(balances[2])
  const lots = strip.map((c) => Number(c?.text))
  if (
    a > 15 ||
    b > 15 ||
    [...lots].sort().join(',') !== '1,2,3,4,5,6' ||
    !Array.isArray(legal) ||
    legal.length !== a + 1 ||
    !Number.isInteger(bid) ||
    bid < 0 ||
    bid > a ||
    legal[bid] !== String(bid)
  )
    return

  const d = score[seat] - score[1 - seat]
  const lot = lots[round - 1]
  const game = auction(lots.slice(round - 1), stakes)
  const { weights, expected } = game.policy(a, b, d)
  // Test even bids that cost more than needed to guarantee the lot.
  // Among equally tough replies show the cheapest one.
  function counter(i) {
    let worst = Infinity,
      reply,
      mine,
      other
    for (let j = 0; j <= b; j++) {
      const x = a - (i > j ? i : 0)
      const y = b - (j > i ? j : 0)
      const value = game.value(1, x, y, d + Math.sign(i - j) * lot)
      if (value < worst) {
        worst = value
        reply = j
        mine = x
        other = y
      }
    }
    return { worst, reply, mine, other }
  }
  const { worst, reply, mine, other } = counter(bid)
  const outcome =
    bid === reply
      ? 'The lot cancels.'
      : (bid > reply ? 'You take ' : 'They take ') + lot + (lot === 1 ? ' point.' : ' points.')
  const cash = round < 6 ? ' Your balance is ' + mine + ' against their ' + other + '.' : ''
  const final =
    round === 5 && other > mine
      ? ' They can outbid you for the last ' + lots[5] + (lots[5] === 1 ? ' point.' : ' points.')
      : ''
  const trial = 'Your bid of ' + bid + ' against ' + reply + '. ' + outcome + cash + final
  const optimal = (v) => expected - v < 1e-8
  const measure = (v) => (stakes ? Math.round(50 * (v + 1)) + '%' : ((v + 1) / 2).toFixed(2))
  const win = stakes > 0 ? 'at least a draw' : 'a win'
  if (optimal(worst) && worst === 1) return trial + ' Your bid guarantees ' + win + '.'
  if (optimal(worst) && worst === -1)
    return trial + ' Every bid lets them force ' + (stakes < 0 ? 'at least a draw.' : 'a win.')
  const metric =
    stakes > 0
      ? 'Chance to win or draw'
      : stakes < 0
        ? 'Chance to win'
        : 'Expected score (draws count half)'
  const result = trial + ' ' + metric + ' against best play is ' + measure(worst) + '.'
  if (optimal(worst)) return result + ' No bid improves on that.'

  const sure = legal.findIndex((_, i) => optimal(counter(i).worst))
  if (sure >= 0 && expected === 1) return trial + ' Bid ' + sure + ' instead to guarantee ' + win + '.'
  const options = []
  weights.forEach((p, i) => {
    if (p > 1e-8) options.push(i)
  })
  const cut = Math.round(100 * weights[options[0]])
  const alternative =
    sure >= 0
      ? 'Bid ' + sure
      : options.length === 2
        ? cut > 0 && cut < 100
          ? 'Bid ' + options[0] + ' about ' + cut + '% of the time and ' + options[1] + ' otherwise'
          : 'Mix bids ' + options.join(' and ')
        : 'Vary your bid'
  return result + ' ' + alternative + ' to protect ' + measure(expected) + '.'
}
