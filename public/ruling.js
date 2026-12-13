// Only a completed public reveal belongs here. The same versioned facts
// travel with that round in a player's review. No names or log parsing.
import { card, guildMark, poker, pokerEdge, pokerNames, sharedPick } from './scoring.js'
import { cellName } from './patterns.js'
import { rollGain } from './rolling.js'
import { seals } from './seals.js'

const count = (n, unit, plural = unit + 's') => n + ' ' + (n === 1 ? unit : plural)
const integer = (n, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(n) && n >= 0 && n <= max
const pair = (a, max) => Array.isArray(a) && a.length === 2 && integer(a[0], max) && integer(a[1], max)
const gems = ['Amber', 'Jade', 'Onyx']
const firms = ['Silk', 'Salt', 'Tea']
const lineName = (line) => line.map((n) => n + 1).join('–')

function auction(id, i, r) {
  const { shown, paid, lot, gain } = r
  if (!pair(paid, 20) || !integer(lot, id === 'gems' ? 2 : 8)) return
  const j = 1 - i
  const prize = id === 'bingo' ? 'tile ' + (lot + 1) : id === 'bells' ? 'the bell' : 'the lot'
  const spent = (n) => count(n, id === 'bells' ? 'second' : 'coin')
  if (shown[i] === shown[j]) {
    const cost = paid[i] ? `Each of you spent ${spent(paid[i])}.` : 'Neither of you paid.'
    return [
      paid[i] ? 'Why did we pay on a tie?' : 'What happened on the tie?',
      `You both bid ${shown[i]}, so neither took ${prize}. ${cost}`,
    ]
  }
  const w = gain[i] ? i : j
  const who = w === i ? 'You' : 'Your rival'
  if (id === 'bells' || id === 'bingo') {
    const cost = `You spent ${spent(paid[i])} and your rival spent ${spent(paid[j])}.`
    if (id === 'bells') return ['Who spent time?', `${cost} ${who} took the bell with the higher bid.`]
    if (!Array.isArray(r.lines) || r.lines.length > 4) return
    const lines = []
    for (const line of r.lines) {
      if (!Array.isArray(line) || line.length !== 3 || !line.every((n) => integer(n, 8))) return
      lines.push(lineName(line))
    }
    const award = `${cost} ${who} took ${prize} for 1 point`
    if (!lines.length) return ['What did the tile earn?', award + '. No line closed.']
    return [
      lines.length === 1 ? 'Which line scored?' : 'Which lines scored?',
      `${award} and earned ${gain[w] - 1} more for ${lines.join(', ')}.`,
    ]
  }
  const bids = `You bid ${shown[i]} against ${shown[j]}. Only ${w === i ? 'you' : 'your rival'} paid ${spent(paid[w])}.`
  if (id === 'bid')
    return ['Who paid for the lot?', `${bids} The lot was worth ${count(lot, 'point')}.`]
  if (!integer(r.earlier, 2)) return
  const bonus = r.earlier
    ? `${count(r.earlier, 'earlier match', 'earlier matches')} added ${gain[w] - 1} bonus points.`
    : 'It was the first in the set.'
  return ['What was the jewel worth?', `${bids} ${gems[lot]} scored 1 point. ${bonus}`]
}

function showdown(i, { flop, shown, overlapLow }) {
  if (
    !Array.isArray(flop) ||
    flop.length !== 3 ||
    !flop.every((n) => integer(n, 51)) ||
    !Array.isArray(shown) ||
    shown.length !== 2 ||
    !shown.every((hand) => pair(hand, 51))
  )
    return
  const hands = shown.map((p) => [...p, ...flop])
  if (!hands.every((h) => new Set(h).size === 5)) return
  const [a, b] = hands.map(poker)
  const cards = (p) => p.map((n) => card(n).replace(/^T/, '10')).join(' ')
  const reveal = `Shared cards ${cards(flop)}. You kept ${cards(shown[i])} and your rival kept ${cards(shown[1 - i])}.`
  const type = (n) => pokerNames[Math.floor(n / 1e7)]
  if (a === b)
    return [
      'Why was it a tie?',
      `${reveal} Both hands had ${type(a)} with identical ranks. Suits never break a tie.`,
    ]
  const edge = pokerEdge(Math.max(a, b), Math.min(a, b))
  if (overlapLow) {
    const shared = sharedPick(...shown)
    const ranking = edge
      ? `Both hands had ${type(a)}. The first different rank was ${edge.replace(' over ', ' against ')}.`
      : `You had ${type(i ? b : a)}. Your rival had ${type(i ? a : b)}.`
    return shared != null
      ? [
          'Why did the weaker hand win?',
          `${reveal} ${ranking} Both picked ${cards([shared])}, so the weaker hand scored.`,
        ]
      : ['Which hand won?', `${reveal} ${ranking} No position matched, so the stronger hand scored.`]
  }
  if (edge)
    return [
      'Which rank broke the tie?',
      `${reveal} Both hands had ${type(a)}. The first different rank decided it, ${edge}.`,
    ]
  return [
    'Which hand ranked higher?',
    `${reveal} You had ${type(i ? b : a)}. Your rival had ${type(i ? a : b)}.`,
  ]
}

function decision(id, i, r) {
  const { shown, gain } = r
  if (id === 'river' || id === 'memory') return showdown(i, r)
  if (!pair(shown, 20)) return
  const j = 1 - i
  const play = `You played ${shown[i]} against ${shown[j]}.`
  const tied = shown[i] === shown[j]
  switch (id) {
    case 'cube': {
      const { at, gold } = r
      if (!pair(at, 24) || !pair(gold, 23) || !pair(shown, 6) || shown.includes(0)) return
      if (
        !r.round ||
        r.round > 8 ||
        at.some((k) => (k % 5) + Math.floor(k / 5) !== r.round) ||
        gold[0] < 1 ||
        gold[0] >= gold[1]
      )
        return
      if (!rollGain(at, shown, gold).every((x, k) => x === gain[k])) return
      const place = (k) => cellName(at[k], 5)
      const worth = (k) => shown[k] + (gold.includes(at[k]) ? ' × 2' : '')
      if (at[0] !== at[1])
        return [
          'What did each roll earn?',
          'You reached ' +
            place(i) +
            ' for ' +
            worth(i) +
            '. Your rival reached ' +
            place(j) +
            ' for ' +
            worth(j) +
            '. Only a meeting changes who scores.',
        ]
      if (tied)
        return [
          'Who scores on equal faces?',
          'Both dice landed at ' +
            place(i) +
            ' with ' +
            shown[i] +
            ' up. Each keeps ' +
            worth(i) +
            (gain[i] === 1 ? ' point.' : ' points.'),
        ]
      const total = gold.includes(at[i])
        ? '(' + shown[i] + ' + ' + shown[j] + ') × 2'
        : shown[i] + ' + ' + shown[j]
      return [
        'Why did the lower face win?',
        'Both dice reached ' +
          place(i) +
          '. You rolled ' +
          shown[i] +
          ' and your rival rolled ' +
          shown[j] +
          '. ' +
          (gain[i] ? 'Your' : 'Your rival’s') +
          ' lower face took both scores. ' +
          total +
          ' = ' +
          (gain[i] || gain[j]) +
          ' points.',
      ]
    }
    case 'veil': {
      if (!integer(r.spy, 1) || !integer(r.seal, 2) || !pair(shown, 2)) return
      const spy = shown[r.spy],
        keeper = shown[1 - r.spy]
      const guess = `The Spy guessed ${seals[spy]}`
      const hit = gain[r.spy] > 0
      const result = hit
        ? `${guess}, the true seal, for ${gain[r.spy]} points.`
        : `${guess}. The seal was ${seals[r.seal]}, so the Keeper earned 1.`
      const bonus = keeper === spy ? 'earned a bonus point' : 'missed the bonus'
      const question =
        keeper !== spy
          ? 'Why was there no bonus?'
          : hit
            ? 'How did both of us score?'
            : 'How did the Keeper earn 2?'
      return [question, `${result} The Keeper predicted ${seals[keeper]} and ${bonus}.`]
    }
    case 'small': {
      if (!pair(shown, 10) || !integer(r.dealer, 9)) return
      const outcome = (seat) => {
        const rank = shown[seat]
        const face = (seat === i ? 'Your ' : 'Their ') + rank
        const guess = (seat === i ? 'their' : 'your') + ' prediction'
        if (rank === r.dealer) return `${face} matched for 1 point and blocked ${guess}.`
        const result = gain[1 - seat] >= 2 ? 'earned 2 points' : 'missed'
        return `${face} was ${rank > r.dealer ? 'higher' : 'lower'}, so ${guess} ${result}.`
      }
      return [
        'Which predictions counted?',
        `The dealer showed ${r.dealer}. ${outcome(i)} ${outcome(j)}`,
      ]
    }
    case 'stairs':
    case 'weights': {
      if (tied)
        return ['Why was there no score?', `You both played ${shown[i]}. Equal ranks score nothing.`]
      if (id === 'stairs') {
        if (typeof r.consecutive !== 'boolean') return
        const rank = r.consecutive ? 'lower' : 'higher'
        const why = r.consecutive ? 'The ranks are consecutive' : 'The gap was more than one rank'
        return [
          `Why did the ${rank} card win?`,
          `${play} ${why}, so the ${rank} card earned ${gain[i] || gain[j]}.`,
        ]
      }
      if (!integer(r.limit, 11) || typeof r.over !== 'boolean') return
      const total = shown[0] + shown[1]
      const relation = r.over ? 'above' : total === r.limit ? 'exactly' : 'below'
      const weight = r.over ? 'lighter' : 'heavier'
      return [
        'Which weight counted?',
        `${play} The total was ${total}, ${relation} the limit of ${r.limit}. The ${weight} weight scored its value.`,
      ]
    }
    case 'stock': {
      if (!pair(shown, 2) || !pair(r.values, 9)) return
      const firm = (seat) => firms[shown[seat]] + ' at ' + r.values[seat]
      if (pair(r.spent, 1) && r.round === 9) {
        const result = tied
          ? 'You both chose ' +
            firm(i) +
            '. Each share rounds down to ' +
            Math.floor(r.values[i] / 2) +
            ' before doubling.'
          : gain.includes(22)
            ? 'A warrant on 2 took both prices. Eleven doubled to 22.'
            : 'Each firm paid twice its price.'
        return [
          'What changed at the final bell?',
          result +
            (r.spent[i] ? ' You spent a warrant.' : r.spent[j] ? ' Your rival spent a warrant.' : ''),
        ]
      }
      if (pair(r.spent, 1) && r.spent.some(Boolean)) {
        const spent =
          r.spent[i] && r.spent[j]
            ? 'You each spent a warrant.'
            : r.spent[i]
              ? 'You spent a warrant.'
              : 'Your rival spent a warrant.'
        if (r.values.includes(9))
          return [
            'Why did the 2 take eleven?',
            `You chose ${firm(i)} and your rival chose ${firm(j)}. ${spent} The backed 2 takes both prices.`,
          ]
        return [
          'Where did the warrant go?',
          `${spent} Buying the 2 always spends one while you have any. ${tied ? 'A shared 2 pays one each.' : 'Against the 5, both firms pay their prices.'}`,
        ]
      }
      if (tied) {
        const split = r.values[i] % 2 ? 'Each share rounded down to' : 'You each earned'
        return ['How was the value split?', `You both chose ${firm(i)}. ${split} ${gain[i]}.`]
      }
      return [
        'What did each firm pay?',
        `You chose ${firm(i)} and your rival chose ${firm(j)}. Both firms paid in full.`,
      ]
    }
    case 'bid':
    case 'bells':
    case 'bingo':
    case 'gems':
      return auction(id, i, r)
  }
}

// An old edition, a stale ruling or an incomplete reveal gets no question.
export function scoreQuestion(id, seat, round, r, esc) {
  if (
    !integer(seat, 1) ||
    r?.v !== 1 ||
    !integer(round) ||
    !round ||
    r.round !== round ||
    !pair(r.gain)
  )
    return ''
  const answer = decision(id, seat, r)
  if (!answer) return ''
  const [question, text] = answer
  const score = (i, label) =>
    label + (id === 'veil' ? (i === r.spy ? ' · Spy' : ' · Keeper') : '') + ' +' + r.gain[i]
  return (
    `<details class="score-question" name="dealer"><summary><b>Round ${round}</b> ${esc(question)}</summary>` +
    `<div class="awarded"><b>${score(seat, 'You')}</b><b>${score(1 - seat, 'Rival')}</b></div>` +
    `<div>${esc(text)}</div></details>`
  )
}

// One live demonstration when a line is in play. All offers come from
// the active menu and published balances. Neither sealed bid is an input.
export function guildQuestion(m, esc) {
  if (
    m.id !== 'bingo' ||
    m.previousRules ||
    m.over ||
    !m.play ||
    m.sealed != null ||
    !integer(m.seat, 1) ||
    !integer(m.rivalCoins) ||
    !Array.isArray(m.actions) ||
    !m.actions.some((a) => a.id === '0') ||
    !Array.isArray(m.cells) ||
    m.cells.length !== 9
  )
    return ''
  const tile = m.cells.findIndex((cell) => cell.lit)
  const board = m.cells.map((cell) => cell.text)
  if (tile < 0 || board[tile] !== tile + 1 || m.cells.filter((cell) => cell.lit).length !== 1) return ''
  const mine = m.actions.some((a) => a.id === '1') ? guildMark(board, tile, '○●'[m.seat]) : null
  const rival = m.rivalCoins > 0 ? guildMark(board, tile, '○●'[1 - m.seat]) : null
  if (!mine?.lines.length && !rival?.lines.length) return ''
  const worth = ({ points, lines }) =>
    count(points, 'point') + (lines.length ? ' by closing ' + lines.map(lineName).join(', ') : '')
  const examples = []
  if (mine) examples.push(`If you bid 1 against 0, you earn ${worth(mine)}.`)
  if (rival) examples.push(`If your rival bids 1 against 0, they earn ${worth(rival)}.`)
  if (mine && rival) examples.push('At 1 each, both spend a coin and the tile stays empty.')
  return `<details class="score-question guild-question" name="dealer"><summary><b>Tile ${tile + 1}</b> Which lines could close?</summary><div>${esc(examples.join(' '))}</div></details>`
}
