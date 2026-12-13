// Over / Under in a championship. Exposed cards show which side a rival
// played, but never which side they predicted. The public score tells us
// the TOTAL number of correct predictions. Preserve that distinction.
const ranks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const larger = (hand, dealer) => Math.sign(hand.reduce((n, x) => n + Math.sign(x - dealer), 0))
function signals(hand, dealer, blocks) {
  const high = 0.5 + 0.42 * larger(hand, dealer)
  // An opponent could favour the larger side, the smaller one, switch
  // after seeing consistent blocks, or ignore the counts altogether.
  return [high, 1 - high, blocks < 2 ? high : 1 - high, 0.5]
}
export function overUnder(v, prior, report, curiosity, read = Math.random) {
  if (prior.length !== v.round - 1 || !v.log || v.actions.length < 2) return
  const me = ranks.slice(),
    them = ranks.slice()
  const distributions = [1.1, 0.8, 1 + curiosity, 1].map((p) => [p, 0, 0, 0, 0, 0])
  let blocks = 0,
    otherBlocks = 0,
    misses = 0,
    short = 0,
    long = 0
  for (let j = 0; j < prior.length; j++) {
    const own = prior[j][v.seat],
      other = prior[j][1 - v.seat]
    const dealer = Number(v.log[prior.length - 1 - j]?.match(/ against ([1-9])$/)?.[1])
    if (!dealer || !me.includes(own) || !them.includes(other)) return
    if (own === dealer) blocks++
    else {
      // Convolve each prediction model with one more exposed opportunity.
      const high = signals(me, dealer, blocks)
      for (let i = 0; i < 4; i++) {
        const p = own > dealer ? high[i] : 1 - high[i]
        const mass = distributions[i]
        for (let k = j + 1; k >= 0; k--) mass[k] = (1 - p) * mass[k] + p * (mass[k - 1] || 0)
      }
    }
    if (other === dealer) otherBlocks++
    else {
      if (them.includes(dealer)) misses++
      const side = larger(them, dealer) * Math.sign(other - dealer)
      if (side < 0) short++
      if (side > 0) long++
    }
    me.splice(me.indexOf(own), 1)
    them.splice(them.indexOf(other), 1)
  }
  const d = v.dealer
  let card = d
  if (!me.includes(d)) {
    const hits = (v.score[1 - v.seat] - otherBlocks) / 2
    const high = signals(me, d, blocks)
    let mass = 0,
      above = 0
    for (let i = 0; i < 4; i++) {
      const likelihood = distributions[i][hits]
      mass += likelihood
      above += likelihood * high[i]
    }
    if (!mass) return
    const dodge = 0.5 + (0.68 + curiosity * 0.3) * (0.5 - above / mass)
    const side = Math.random() < dodge ? 1 : -1
    const choices = me.filter((x) => (x - d) * side > 0)
    const hand = choices.length ? choices : me
    // Zero and ten can never block a future dealer. Use them first.
    card = hand.find((x) => x === 0 || x === 10) ?? hand[Math.floor(Math.random() * hand.length)]
  }
  let up
  const predicted = report[prior.length]
  if (them.every((x) => x >= d)) up = true
  else if (them.every((x) => x <= d)) up = false
  else if (
    prior.length >= 2 &&
    otherBlocks < prior.length &&
    them.includes(predicted) &&
    predicted !== d &&
    prior.every((row, j) => row[1 - v.seat] === report[j]) &&
    read() < 0.45 + curiosity * 0.55
  )
    up = predicted > d
  else {
    // A different dealer makes yesterday's card a poor standalone clue.
    // Weight the actual under/over choices at this table more heavily.
    const tendency = misses ? 0.32 : 0.52 + 0.17 * curiosity
    const pickShort = (1.35 * tendency + short) / (1.35 + short + long)
    const sign = larger(them, d)
    up = sign ? (Math.random() < pickShort ? sign < 0 : sign > 0) : Math.random() < 0.5
  }
  return String(2 * card + Number(up))
}
