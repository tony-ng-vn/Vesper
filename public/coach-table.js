import { signalTruth, seals, claimLine } from './seals.js'
// Cards, bids and other head-to-head choices. Never estimate a rival's
// private hand from an outcome that has not yet been exposed.
import {
  afterimage,
  card,
  cardNumber,
  guildMark,
  poker,
  pokerEdge,
  pokerNames,
  remembered,
  sharedPick,
  trio,
} from './scoring.js'
import { witness } from './witness.js'
import { unspent, swing, nums, piece, squares, word, maxBy, marks } from './counterplay.js'
const sum = (a) => a.reduce((x, y) => x + y, 0)

// Price the choice against the 15 possible replies, then change just
// one player's pair at the public reveal. A pending choice has no ruling.
function memoryLesson(b, legal, k, hand, flop, seat, r) {
  if (
    !r?.overlapLow ||
    r.round !== b.round ||
    !Array.isArray(r.flop) ||
    r.flop.length !== 3 ||
    !r.flop.every((n, i) => n === flop[i]) ||
    new Set([...hand, ...flop]).size !== 9 ||
    new Set(legal).size !== 15 ||
    legal.length !== 15 ||
    legal.some((n) => Math.floor(n / 10) >= n % 10 || n % 10 >= 6)
  )
    return ''
  const options = legal.map((id) => {
    const pair = remembered(hand, id)
    return { id, pair, rank: poker([...pair, ...flop]) }
  })
  const shown = (i, p) => r.shown?.[i]?.[0] === p.pair[0] && r.shown[i][1] === p.pair[1]
  const mine = options.find((p) => p.id === k && shown(seat, p))
  const rival = options.find((p) => shown(1 - seat, p))
  if (!mine || !rival) return ''
  const beats = (p, q) => afterimage(p.pair, q.pair, p.rank, q.rank) > 0
  const wins = options.filter((p) => beats(mine, p)).length
  const intro = `Your pick beat ${wins} of 15 possible replies.`
  const won = beats(mine, rival)
  const target = won ? mine : rival
  const counters = options.filter((p) => beats(p, target))
  const swap =
    counters.find((p) => sharedPick(p.pair, (won ? rival : mine).pair) != null) ?? counters[0]
  if (!swap) return intro
  const shared = sharedPick(swap.pair, target.pair)
  const why =
    shared == null
      ? 'With no overlap, the stronger hand wins.'
      : 'Sharing ' + card(shared).replace(/^T/, '10') + ' lets the weaker hand win.'
  const who = won ? 'Your rival' : 'You'
  return `${intro} ${who} could have won with positions ${Math.floor(swap.id / 10) + 1} and ${(swap.id % 10) + 1}. ${why}`
}

function cards(id, b, k, seat, after) {
  const legal = squares(b)
  if (id === 'dice') {
    if (b.labels?.length !== 4) return ''
    const dice = b.labels.map((s) => '⚀⚁⚂⚃⚄⚅'.indexOf(s) + 1)
    const score = (i) => trio(dice.filter((_, j) => j !== i))
    const best = maxBy(legal, score),
      value = score(best)
    const type =
      value >= 90
        ? 'three of a kind'
        : value >= 60
          ? 'a straight'
          : value >= 30
            ? 'a pair'
            : 'high dice'
    const total = sum(dice) - dice[best]
    return score(k) === value
      ? 'This kept the strongest trio, ' + type + ' totalling ' + total + '.'
      : 'Discarding ' +
          dice[best] +
          ' would have kept ' +
          type +
          ' totalling ' +
          total +
          '.' +
          (Math.floor(score(k) / 30) === Math.floor(value / 30)
            ? ' Within the same class, that beats your total of ' + (sum(dice) - dice[k]) + '.'
            : '')
  }
  if (b.strip?.length !== 3 || (id === 'river' ? b.labels?.length !== 3 : b.memorize?.length !== 6))
    return ''
  if (
    !marks(b)
      .concat(id === 'river' ? b.labels : b.memorize)
      .every((t) => /^[A2-9TJQK][♠♥♣♦]$/.test(t))
  )
    return ''
  const shared = marks(b).map(cardNumber)
  const hand = (id === 'river' ? b.labels : b.memorize).map(cardNumber)
  if (id === 'memory' && (b.overlapLow || after.ruling?.overlapLow))
    return memoryLesson(b, legal, k, hand, shared, seat, after.ruling)
  const score = (i) =>
    poker(shared.concat(id === 'river' ? hand.filter((_, j) => i !== j) : remembered(hand, i)))
  const best = maxBy(legal, score)
  const type = pokerNames[Math.floor(score(best) / 1e7)]
  if (score(best) === score(k))
    return 'The strongest hand available here was ' + type + '. This choice made it.'
  const action =
    id === 'river'
      ? 'Discarding ' + b.labels[best]
      : 'Pairing positions ' + (Math.floor(best / 10) + 1) + ' and ' + ((best % 10) + 1)

  const edge = pokerEdge(score(best), score(k))
  if (edge) return action + ' kept ' + type + ' too. The first different rank decides it, ' + edge + '.'
  return (
    action + ' would have made ' + type + ' instead of ' + pokerNames[Math.floor(score(k) / 1e7)] + '.'
  )
}

function risking(id, b, k, i) {
  const hand = marks(b).map(Number),
    total = sum(hand),
    bank = b.score[i] + total
  if (!total) return ''

  const active = k === 'roll'
  if (id === 'twenty') {
    const safe = Math.min(10, 21 - total)
    if (i === 1 && total > b.score[0])
      return active
        ? 'Standing on ' + total + ' already beat the first hand.'
        : 'Standing secured a higher total than the first hand.'
    if (i === 1 && total < b.score[0]) {
      const wins = Math.max(0, safe - (b.score[0] - total))
      return (
        'Standing left you behind by ' +
        (b.score[0] - total) +
        '. ' +
        word(wins, 'draw') +
        ' out of ten would put you ahead immediately without going over 21.'
      )
    }
    return safe === 10
      ? 'Every draw was safe. Another card could only improve this hand.'
      : word(10 - safe, 'draw') + ' out of ten would have taken ' + total + ' over 21.'
  }
  if (id === 'race' && bank >= 30)
    return active
      ? 'Banking these ' + total + ' points would have ended the race in your favour.'
      : 'Banking reached the finish at 30 or more.'
  if (i === 1 && b.round === { draw: 4, race: 12, risk: 3 }[id]) {
    if (bank > b.score[0]) return 'Banking ' + total + ' was enough to finish ahead on the last turn.'
    if (bank < b.score[0])
      return (
        'On the last turn, banking would leave the score ' + (b.score[0] - bank) + ' short of a draw.'
      )
    return (
      'Banking guaranteed a draw. One successful ' +
      (id === 'race' ? 'roll' : 'draw') +
      ' and a bank would instead win, but a bust loses.'
    )
  }
  // Conditional on the visible draws, compare a single further attempt
  // followed by a bank with banking now. This is not the chance of winning.
  const misses = id === 'draw' ? 3 : id === 'race' ? 1 : hand.length + 1
  const left = id === 'draw' ? 11 - hand.length : id === 'race' ? 6 : 8
  // The fixed deck contains one each of 1..8 and three voids. A die adds
  // 2..6, and stones average three conditional on surviving.
  const gain = id === 'draw' ? 36 - total : id === 'race' ? 20 : 3 * (8 - misses)
  const delta = (gain - total * misses) / left
  const attempt = id === 'race' ? 'roll' : 'draw'
  if (misses === left)
    return (
      'Every remaining ' +
      attempt +
      ' would lose your ' +
      word(total, 'point') +
      '. Banking was the only way to keep them.'
    )
  return (
    'Bust risk was ' +
    misses +
    ' in ' +
    left +
    '. One more ' +
    attempt +
    ' then banking ' +
    (delta === 0
      ? 'averaged the same as banking now.'
      : 'averaged ' +
        Math.abs(delta).toFixed(1) +
        (delta > 0 ? ' more' : ' fewer') +
        ' points than banking ' +
        total +
        ' now.')
  )
}
function bid(game, b, k, seat, after, previous) {
  const [own, rival] = nums(b.prompt)
  if (!Number.isInteger(rival) || !Number.isInteger(own)) return ''
  const max = game === 'bound' ? Math.min(4, rival) : rival
  const units = game === 'bells' ? 'second' : 'coin'
  const last = { bells: 7, gems: 8, bingo: 9, bid: 6 }[game]
  if (game === 'bells' && b.round < last) {
    const each = max + 1,
      cost = each * (last - b.round + 1)
    if (own >= cost && (k < each || own - k < cost - each))
      return (
        'Your rival had ' +
        word(max, 'second') +
        ' left. Spending ' +
        each +
        ' at each remaining bell would secure all ' +
        (last - b.round + 1) +
        ' bells, including this one.'
      )
  }
  if (game === 'bid' && b.strip?.length === 6 && b.round < last) {
    const price = +b.strip[b.round - 1].text,
      next = +b.strip[b.round].text
    if (next > price && own > max && own - k <= max && k > 0)
      return (
        'Winning ' +
        price +
        ' here would leave ' +
        word(own - k, 'coin') +
        '. The next lot was worth ' +
        next +
        '. Keeping ' +
        (max + 1) +
        ' guaranteed you could outbid any rival offer for it.'
      )
  }
  if (b.round === last && k < own && k <= max) {
    if (own > max)
      return (
        'Bidding ' +
        word(max + 1, units) +
        ' guaranteed the last ' +
        (game === 'bells' ? 'bell' : 'lot') +
        '. Unspent ' +
        units +
        's carried no points.'
      )
    return (
      'Against a rival bid of ' +
      k +
      ', this bid ties and earns nothing. Bidding ' +
      (k + 1) +
      ' beats it. Unspent ' +
      units +
      's have no value after this turn.'
    )
  }
  if (game === 'bound' && b.splitLots) {
    const lot = b.strip?.[b.round - 1]?.text
    if (!/^[RBY][468]$/.test(lot)) return ''
    const held = nums(b.hint)
    if (held.length !== 3) return ''
    const j = 'RBY'.indexOf(lot[0]),
      amount = Number(lot[1])
    const before = Math.min(...held)
    held[j] += amount / 2
    const split = 2 * (Math.min(...held) - before)
    held[j] += amount / 2
    const full = 2 * (Math.min(...held) - before)
    const label = ['red', 'blue', 'yellow'][j]
    if (k > max + 1)
      return (
        'Bidding ' +
        (max + 1) +
        ' always took the whole lot against this purse. The extra ' +
        word(k - max - 1, 'coin') +
        ' could have stayed in yours.'
      )
    if (!max)
      return (
        'Your rival could only bid zero. Matching takes ' +
        amount / 2 +
        ' ' +
        label +
        ' free (+' +
        split +
        ').' +
        (own ? ' Bidding one takes all ' + amount + ' for a net ' + (full - 1) + ' points.' : '')
      )
    if (k > max)
      return (
        'You could secure all ' +
        amount +
        ' ' +
        label +
        '. The price ranges from one against a bid of ' +
        max +
        ' to ' +
        k +
        ' against zero.'
      )
    const half =
      'A matching ' +
      k +
      ' gives you ' +
      amount / 2 +
      ' ' +
      label +
      ' for ' +
      k +
      ' and adds ' +
      split +
      ' to your set bonus.'
    if (k === 0) return half + ' A higher rival bid costs you nothing but leaves them the whole lot.'
    return (
      half +
      ' Against ' +
      (k - 1) +
      ' you take the whole lot, pay one and add ' +
      full +
      ' to the bonus.'
    )
  }
  if (k > max + 1)
    return (
      'Even ' +
      word(max + 1, units) +
      ' would beat the rival’s maximum. The extra ' +
      (k - max - 1) +
      ' could have been kept.'
    )
  if (k > max) return 'This was the smallest bid guaranteed to beat the rival’s maximum of ' + max + '.'
  if ((game === 'bound' || game === 'gems') && !b.strip?.[b.round - 1]) return ''
  if (game === 'bound') {
    const gem = marks(b)[b.round - 1],
      counts = nums(b.hint),
      type = 'RBY'.indexOf(gem[0])
    if (counts.length !== 3 || type < 0) return ''
    const prior = Math.min(...counts)
    counts[type] += nums(gem)[0]
    const bonus = 2 * (Math.min(...counts) - prior)
    if (bonus)
      return (
        'Winning this lot adds ' +
        bonus +
        ' bonus points. Paying ' +
        k +
        ' leaves a net change of ' +
        (bonus > k ? '+' : '') +
        (bonus - k) +
        '.'
      )
    const missing = counts.findIndex(
      (n, j) =>
        !n &&
        !marks(b)
          .slice(b.round)
          .some((lot) => lot[0] === 'RBY'[j]),
    )
    if (missing >= 0)
      return (
        'No ' +
        ['red', 'blue', 'yellow'][missing] +
        ' lots remain to complete your set. A bid could still keep a lot away from your rival.'
      )
    const cap = counts.slice()
    for (const lot of marks(b).slice(b.round)) cap['RBY'.indexOf(lot[0])] += nums(lot)[0]
    if (Math.min(...cap) === prior)
      return (
        'Even winning every remaining lot could not increase your set bonus above ' +
        2 * prior +
        '. A bid could still block a rival, but every coin paid costs a point.'
      )
    return 'This lot alone could not raise your smallest collection. Each unspent coin is a point.'
  }
  if (game === 'gems') {
    const gem = marks(b)[b.round - 1],
      same = nums(b.hint)[['☀', '♦', '●'].indexOf(gem)]
    const earlier = previous()
    if (
      same != null &&
      earlier.length === b.round - 1 &&
      earlier.every(
        (e, j) =>
          e.round === j + 1 &&
          Number.isInteger(e.after?.score?.[1 - seat]) &&
          Number.isInteger(e.before?.score?.[1 - seat]),
      )
    ) {
      const theirs = earlier.filter(
        (e, j) => b.strip[j].text === gem && e.after.score[1 - seat] > e.before.score[1 - seat],
      ).length
      if (theirs > same)
        return (
          'This jewel added ' +
          word(1 + 2 * same, 'point') +
          ' to your set if won. Your rival had ' +
          theirs +
          ' matching, so denying it also stopped a ' +
          (1 + 2 * theirs) +
          '-point gain.'
        )
    }
    if (same != null)
      return (
        'With ' +
        word(same, 'matching jewel') +
        ' already held, this one was worth ' +
        word(1 + 2 * same, 'point') +
        ' to you.'
      )
  }
  if (game === 'bingo') {
    const tile = b.lit?.[0]
    if (!Number.isInteger(tile) || tile < 0 || tile > 8 || b.cells?.length !== 9) return ''
    const worth = (i) => guildMark(b.cells, tile, piece(i)).points
    if (worth(1 - seat) > 1)
      return (
        'This tile was worth ' +
        word(worth(seat), 'point') +
        ' to you and ' +
        worth(1 - seat) +
        ' to your rival with the line bonus. A tie would deny both scores.'
      )
    if (worth(seat) > 1)
      return 'Winning this tile was worth ' + worth(seat) + ' points including the line bonus.'
  }
  const allPay = game === 'bells' || game === 'bingo'
  const won = after.score[seat] > b.score[seat]
  const remaining = own - (allPay || won ? k : 0)
  return (
    (allPay ? 'Both players spend their bids. ' : 'Only the winning bid is paid. ') +
    'This left ' +
    word(remaining, units) +
    '.'
  )
}

function ranks(game, b, k, seat, earlier) {
  const rival = unspent(game, b, seat, earlier)
  const target = nums(b.hint)[0]
  if (!rival?.length || (game !== 'stairs' && !target)) return ''
  if (game === 'small') {
    const high = rival.filter((j) => j > target).length,
      low = rival.filter((j) => j < target).length
    const edge =
      Math.floor(k / 2) === target
        ? 'You blocked their prediction. '
        : b.legal.includes(String(target * 2))
          ? 'Matching ' + target + ' guaranteed one and blocked their call. '
          : ''
    return (
      edge +
      'Your ' +
      (k % 2 ? 'high' : 'low') +
      ' call covered ' +
      (k % 2 ? high : low) +
      ' of ' +
      rival.length +
      ' unspent cards. Calling ' +
      (k % 2 ? 'low' : 'high') +
      ' covered ' +
      (k % 2 ? low : high) +
      '.'
    )
  }
  // Opening values for the ordinary match, from docs/LOADSTONE.md.
  // No pending weight or actual opponent action enters this comparison.
  if (
    game === 'weights' &&
    target === 11 &&
    rival.length === 7 &&
    b.score[0] === 0 &&
    b.score[1] === 0
  ) {
    if (k === 1)
      return 'Your 1 cannot score now. With best play afterward it earns 53.2% of match points against 6 and 14.9% against 7. A draw counts half.'
    if (k === 6)
      return 'Your 6 scores six against 1 or 7. With best play afterward it earns 46.8% of match points against 1 and 68.0% against 7. A draw counts half.'
    if (k === 7)
      return 'Your 7 scores against 1 but overloads against 6. With best play afterward it earns 85.1% of match points against 1 and 32.0% against 6. A draw counts half.'
  }
  const payoff = (x, y) => swing(game, x, y, target)
  // Conditional pairing counts from docs/PROCESSION.md. The rival's
  // actual fourth rank and the ensuing score are irrelevant.
  if (
    game === 'stairs' &&
    rival.join() === '1,2,3,4,5' &&
    squares(b).join() === rival.join() &&
    b.score[0] === b.score[1]
  ) {
    if (k === 2)
      return 'Your 2 takes three from 3 but loses two to 5. With the rest shuffled, it earns 85.4% of match points against 3 and 45.8% against 5. Draws count half.'
    if (k === 4)
      return 'Your 4 takes three from 5 but gives three to 3. With the rest shuffled, it earns 75% of match points against 5 and 14.6% against 3. Draws count half.'
  }
  if (game === 'stairs' && rival.length === 2) {
    // Round eight is forced. Only two pairings are possible, regardless
    // of who submits first. Nothing from either reveal is needed.
    const last = squares(b).find((rank) => rank !== k)
    const lead = b.score[seat] - b.score[1 - seat]
    if (!last || !Number.isInteger(lead)) return ''
    const [a, z] = rival
    const first = lead + payoff(k, a) + payoff(last, z)
    const second = lead + payoff(k, z) + payoff(last, a)
    const result = (n) => (n === 0 ? 'draw' : n > 0 ? 'win by ' + n : 'lose by ' + -n)
    if (first === second)
      return `Against ${a} and ${z}, either order of your ${k} and ${last} would ${result(first)}.`
    const lesson =
      Math.sign(first) === Math.sign(second)
        ? 'Only the margin could change.'
        : 'Reversing your cards swaps the outcomes.'
    return (
      `Your ${k} then ${last} would ${result(first)} against ${a} then ${z} ` +
      `and ${result(second)} against ${z} then ${a}. ${lesson}`
    )
  }
  const wins = rival.filter((y) => payoff(k, y) > 0)
  if (rival.length === 1) {
    const result = payoff(k, rival[0])
    return (
      'Only ' +
      rival[0] +
      ' remained across the table. ' +
      (result === 0
        ? 'The tie scored nothing.'
        : 'This gave ' +
          word(Math.abs(result), 'point') +
          ' to ' +
          (result > 0 ? 'you.' : 'your rival.'))
    )
  }
  for (const x of squares(b)) {
    if (!rival.every((y) => payoff(x, y) >= payoff(k, y))) continue
    const y = rival.find((y) => payoff(x, y) > payoff(k, y))
    if (y != null)
      return (
        'For this round alone, ' +
        x +
        ' did at least as well against every unspent rank as ' +
        k +
        '. Against ' +
        y +
        ' it improved your margin by ' +
        word(payoff(x, y) - payoff(k, y), 'point') +
        '.'
      )
  }
  const caught = game === 'stairs' ? k - 1 : target - k
  const example =
    game === 'stairs' && rival.includes(caught)
      ? ' The ' + caught + ' could undercut it for three.'
      : game === 'weights'
        ? ' Loads above ' + target + ' favour the lighter weight.'
        : ''
  const list = wins.length ? ' (' + wins.join(', ') + ')' : ''
  return (
    'Your ' +
    k +
    ' beat ' +
    wins.length +
    ' of ' +
    rival.length +
    ' unspent ranks' +
    list +
    '.' +
    example
  )
}

export function tableLesson(game, b, id, i, after, previous, complete, round) {
  const k = Number(id)
  if (['claim', 'doubt'].includes(game) && !b.strip?.length) return ''
  if (complete && ['stairs', 'weights', 'small'].includes(game)) {
    const tip = ranks(game, b, k, i, previous())
    if (tip) return tip
  }
  switch (game) {
    case 'dice':
    case 'river':
    case 'memory':
      return cards(game, b, k, i, after)
    case 'risk':
    case 'draw':
    case 'race':
    case 'twenty':
      return risking(game, b, id, i)
    case 'bells':
    case 'bid':
    case 'bingo':
    case 'gems':
    case 'bound':
      return bid(game, b, k, i, after, previous)
    case 'stock': {
      if (b.market) {
        const { prices, warrants } = b.market
        const firm = (n) => ['Silk', 'Salt', 'Tea'][prices.indexOf(n)]
        if (round === 9) {
          if (prices[k] === 9)
            return warrants[1 - i]
              ? 'The last 9 pays 18 or eight each if split. A rival warrant takes 22 instead.'
              : 'With no rival warrants, the 9 guarantees at least eight on a split and pays 18 alone.'
          if (prices[k] === 2)
            return warrants[i]
              ? 'Your last 2 can take 22 from a 9. Against the 5, you trail by six.'
              : 'Without a warrant the 2 pays four at most. The 5 pays ten alone and avoids a catch.'
          return 'At the final bell the 5 earns ten alone. That beats the 2 by six but trails the 9 by eight.'
        }
        if (prices[k] === 2 && warrants[i])
          return (
            'Your warrant could take all 11 against ' +
            firm(9) +
            '. Against ' +
            firm(5) +
            ' you get two and lose the warrant. A shared 2 costs it too.'
          )
        if (prices[k] === 9 && warrants[1 - i])
          return (
            firm(9) +
            ' pays nine alone or four each on a split. A warrant on ' +
            firm(2) +
            ' takes all eleven. ' +
            firm(5) +
            ' avoids that risk.'
          )
        if (!warrants[1 - i])
          return (
            'Your rival is out of warrants. ' +
            firm(9) +
            ' can no longer be caught.' +
            (warrants[i]
              ? ' Your 2 can still catch their 9.'
              : ' The 9 gives the best margin against any choice.')
          )
        return (
          firm(5) + ' beats the 2 by three, even with a warrant, but trails ' + firm(9) + ' by four.'
        )
      }
      const rows = previous()
      const earlier = rows.find((e) => e.round === round - 3)
      const first = round <= 3
      const prices = first ? after.note : (earlier?.after?.note ?? b.log?.[2])
      if (typeof prices !== 'string') return ''
      const quote = prices.match(/Silk \/ Salt \/ Tea\s+(\d+) · (\d+) · (\d+)/)
      if (!quote) return ''
      const values = quote.slice(1).map(Number),
        high = values.indexOf(9)
      if (high < 0 || !values.includes(5) || !values.includes(2)) return ''
      const firm = ['Silk', 'Salt', 'Tea'][high]
      if (first)
        return (
          firm +
          ' was quoted at nine. It pays nine alone or four each when shared. These prices return on day ' +
          (round + 3) +
          '.'
        )
      const middle = ['Silk', 'Salt', 'Tea'][values.indexOf(5)]
      return (
        firm +
        ' repeated at nine. If both invest, each gets four. Switching alone to ' +
        middle +
        ' earns five but leaves all nine to your rival.'
      )
    }
    case 'stairs': {
      const trap = k > 1 ? k - 1 : null
      return trap
        ? 'If still unspent, a ' + trap + ' could undercut your ' + k + ' for three points.'
        : 'Only the 2 lets the 1 score its three-point bonus.'
    }
    case 'small': {
      const dealer = nums(b.hint)[0]
      return Math.floor(k / 2) === dealer
        ? 'Meeting the dealer scored one and blocked the rival’s prediction.'
        : b.legal.includes(String(dealer * 2))
          ? 'Matching ' + dealer + ' would have guaranteed one point and blocked their prediction.'
          : ''
    }
    case 'weights': {
      const limit = nums(b.hint)[0]
      if (k >= limit)
        return 'Every rival weight would take this load over the limit. The lighter side wins unless the weights tie.'
      if (limit - k >= 7)
        return 'No rival weight could take this load over the limit. The heavier side wins unless the weights tie.'
      return (
        'With ' +
        k +
        ' on the scales, a rival weight above ' +
        (limit - k) +
        ' makes the lighter side win. Equal weights never score.'
      )
    }
    case 'pact': {
      const margin = b.score[i] - b.score[1 - i]
      if (b.round === 6 && margin === 0)
        return 'You entered the last round level. Sharing could draw or lose. Betraying could win or draw.'
      if (b.round === 6 && margin === 5)
        return 'You led by five. Sharing against a betrayal would give up the entire lead.'
      if (b.round === 6 && margin === -5)
        return 'Down five, the only way to draw was to betray while your rival shared.'

      const swingLeft = (7 - b.round) * 5
      if (Math.abs(margin) === swingLeft)
        return (
          (margin > 0
            ? 'Your rival could only draw if you shared and they betrayed'
            : 'You could only draw if you betrayed and they shared') +
          ' in every remaining round. Each such round changes the gap by five.'
        )
      const mutual = after.score[i] - b.score[i] === after.score[1 - i] - b.score[1 - i]
      if (mutual)
        return k
          ? 'You both betrayed for one each. Sharing together would have earned three each, with the same margin.'
          : 'You both gained three. A single betrayal would have swung the lead by five.'
      return k
        ? 'Your partner shared. Betrayal gave you all five points, but they can remember that choice.'
        : 'Your partner betrayed. A second betrayal would have kept the score gap unchanged.'
    }
    case 'veil': {
      const spy = b.round % 2,
        keeper = 1 - spy
      const hit = after.score[spy] - b.score[spy] === 3
      const bonus = after.score[keeper] - b.score[keeper] - (hit ? 0 : 1)
      const lead = b.score[spy] - b.score[keeper]
      const signal = seals.findIndex((_, j) => b.prompt === claimLine(j))
      if (b.round === 6) {
        if (i === keeper) {
          if (lead === -2 || lead === -3)
            return (
              'Only a hit could help the Spy. Predicting the true seal would turn a hit from ' +
              (lead === -2 ? 'a loss into a draw.' : 'a draw into a win.')
            )
          if (lead === 1 || lead === 2)
            return 'The Spy would win on any hit. A bonus could only help on a miss, so predict one of the other two symbols.'
        } else {
          if ((lead === 0 || lead === -1) && signal >= 0)
            return (
              'Any hit would win, even if predicted. A resident claim of ' +
              seals[signal] +
              ' is true ' +
              Math.round(signalTruth * 100) +
              ' times in 100 on average. Each alternative accounts for ' +
              Math.round(50 * (1 - signalTruth)) +
              '.'
            )
          if (lead === 2)
            return 'Two ahead, even a miss wins unless the Keeper also predicts it. Giving away both points would let them draw.'
        }
      }
      if (i === spy && signal >= 0 && b.round === 1)
        return (
          'A resident’s claim of ' +
          seals[signal] +
          ' was more likely than either alternative alone. Following every claim also makes your guess easy to predict.'
        )
      if (i === keeper)
        return (
          (hit
            ? 'The Spy found the seal and scored three. '
            : 'You earned one because the Spy missed. ') +
          (bonus
            ? 'Predicting their guess earned you one more.'
            : 'Your prediction missed their guess.')
        )
      return (
        (hit ? 'Finding the seal earned you three. ' : 'Your miss gave the Keeper one. ') +
        (bonus
          ? 'They also predicted your guess for one point.'
          : 'Your guess escaped their prediction.')
      )
    }
    case 'claim': {
      const lead = b.score[i] - b.score[1 - i]
      if (id === 'trust' || id === 'check') {
        const claim = nums(b.hint)[0]
        if (!claim) return ''
        if (claim === 1)
          return 'A claim of one cannot be inflated. Trust gives the witness one point. A challenge gives them eight.'
        if (claim >= 8)
          return (
            'Trust gives the witness ' +
            claim +
            '. A challenge gives them at most eight and earns you six if they lied.'
          )
        if (b.round === 6) {
          if (lead > claim && lead <= 8)
            return (
              'Trusting ' +
              claim +
              ' guaranteed a win. A mistaken challenge would give away eight and erase your lead.'
            )
          if (lead === claim)
            return (
              'Trusting ' +
              claim +
              ' guaranteed a draw. A challenge would win on a bluff and lose on the truth.'
            )
          if (lead < claim && lead >= -6)
            return (
              'Trusting ' +
              claim +
              ' would have lost the match. Catching a bluff was the only way to ' +
              (lead === -6 ? 'draw.' : 'win.')
            )
        }
        // Challenge changes the score gap by +6 on a bluff or −8 on
        // truth. Trust changes it by −claim. This is a threshold, not
        // an estimate of the rival’s behaviour.
        return (
          'Trust gives away ' +
          claim +
          '. A challenge improves your average score margin if more than ' +
          (8 - claim) +
          ' in 14 such claims are bluffs.'
        )
      }
      const number = +marks(b)[0]
      const row = witness(b.round, lead)?.say[number]
      if (!row || !Number.isInteger(k) || k < number || k > 9) return ''
      if (b.round === 6 && k !== number && lead + Math.min(number, 8) > 0 && lead <= 6)
        return (
          'Claiming your ' +
          number +
          ' would have won whether they trusted it or challenged. A caught bluff gives your rival six.'
        )
      const choices = row.flatMap((p, j) => (p > 1e-12 ? [j] : []))
      if (choices.length > 1) {
        const mode = row.indexOf(Math.max(...row))
        const list = choices.slice(0, -1).join(', ') + ' or ' + choices.at(-1)
        return `With your ${number}, one optimal mix claims ${list}. It uses ${mode} about ${Math.round(row[mode] * 100)}% of the time, counting a draw as half a win.`
      }
      return k === number
        ? 'A challenge to this truthful claim would earn eight.'
        : 'This claim exceeded the private number. A challenge would award six to the other player.'
    }
    case 'doubt': {
      const [amount, face] = id === 'check' ? nums(b.hint) : [Math.ceil(k / 6), 1 + ((k - 1) % 6)]
      const need = Math.max(0, amount - marks(b).filter((x) => +x === face).length)
      if (!Number.isInteger(need) || !face) return ''
      if (!need) return 'Your own dice alone supported this claim.'
      if (need > 3) return 'Even three matching dice across the table could not make this claim true.'
      if (id === 'check' && amount === need && need >= 2) {
        const opener = previous().at(-1)
        if (
          opener &&
          opener.round === b.round &&
          opener.id === String(face) &&
          opener.before?.hint === 'No claim yet'
        ) {
          const support = need === 3 ? 'all three' : 'at least two'
          return `You named ${face} without holding it. Your rival may have counted on you for one. For ${amount} × ${face} to hold, ${support} of their dice had to show ${face}.`
        }
      }
      // At least 1, 2 or 3 matches in three ordered rolls of fair dice.
      return (
        'This claim needed at least ' +
        need +
        ' more showing ' +
        face +
        '. Ignoring the bids, ' +
        [0, 91, 16, 1][need] +
        ' of 216 possible rolls across the table ' +
        (need === 3 ? 'meets' : 'meet') +
        ' that count.'
      )
    }
  }
  return ''
}
