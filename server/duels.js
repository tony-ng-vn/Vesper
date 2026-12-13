import { income, balance, quote } from './market.js'
import { signalTruth, seals, claimLine } from '../public/seals.js'
import {
  afterimage,
  crownWinner,
  guildMark,
  poker,
  remembered,
  sharedPick,
  trio,
} from '../public/scoring.js'
import {
  register,
  seq,
  dice,
  deck,
  card,
  shuffle,
  sum,
  act,
  bid,
  matchPoint,
  finish,
  note,
  seatLabel,
} from './engine.js'
import { opalBuyer } from '../public/programme.js'
const versus = (x) => x.map((a, i) => seatLabel(i) + ' ' + a).join('  ·  ')
// Only facts already disclosed at the reveal. Never save the incoming
// commitment list wholesale: a prediction or discard can remain private.
function ruling(s, shown, facts) {
  s.ruling = { v: 1, round: s.round, shown, ...facts }
}
function sealed(id, title, genre, rules, n, g, options = {}) {
  register(
    id,
    title,
    genre,
    rules +
      ' Players lock their choices privately. Highest score after ' +
      n +
      ' rounds wins. Equal totals draw.',
    {
      setup(s) {
        s.turn = -1
        g.init?.(s)
        g.deal?.(s)
      },
      view(s, i) {
        return { of: n, ...g.show(s, i), ...(s.ruling ? { ruling: s.ruling } : {}) }
      },
      resolve(s, m) {
        const left = s.score[0],
          right = s.score[1]
        let desc = g.result(s, m.map(Number))
        if (s.ruling?.round === s.round) s.ruling.gain = [s.score[0] - left, s.score[1] - right]
        note(s, 'R' + s.round + '  ·  ' + desc)
        if (s.round === n) finish(s)
        else {
          s.round++
          g.deal?.(s)
        }
      },
    },
    options,
  )
}
const hand = (n = 7) => seq(2, () => seq(n, (i) => i + 1))
function remove(s, m) {
  m.forEach((v, i) => s.hands[i].splice(s.hands[i].indexOf(v), 1))
}
const cards = (list, suit = '♠') => list.map((v) => act(v, v + suit, 'card'))
const highest = (s, m, v = 1) => matchPoint(s, bid(...m), v)
sealed(
  'crown',
  'Crown & Ash',
  'Sealed cards',
  'Each player holds cards 1–7. Play each card once. The highest card wins crowns. The lowest wins ash. A tie for the winning rank burns the prize. The order of the remaining prizes is visible.',
  7,
  {
    init(s) {
      s.hands = s.names.map(() => seq(7, (k) => k + 1))
      s.pots = [3, ...shuffle([1, -4, 5, 2, -2, 4])]
    },
    show(s, i) {
      let p = s.pots[s.round - 1]
      return {
        hint: p < 0 ? 'Ash  ·  Lowest card wins' : 'Crown  ·  Highest card wins',
        prize: Math.abs(p),
        reveal: s.reveal,
        // Keep the optional tally outside the observation strip. Records
        // from earlier tables have the same strip and their own reveals.
        ...(s.awards ? { awards: { ...s.awards } } : {}),
        sealed: s.pending[i],
        hand: s.hands[i].map(String),
        strip: s.pots.map((v, k) => ({
          text: (v < 0 ? '♨ ' : '♛ ') + Math.abs(v),
          lit: k + 1 === s.round,
          done: k + 1 < s.round,
        })),
        actions: cards(s.hands[i], i ? '♠' : '♦'),
        prompt: 'Choose a card to seal',
      }
    },
    result(s, m) {
      let p = s.pots[s.round - 1]
      remove(s, m)
      let w = crownWinner(m, p < 0)
      s.awards ??= s.reveal ? { [s.reveal.round]: s.reveal.winner } : {}
      s.awards[s.round] = w
      s.reveal = { round: s.round, ranks: m, winner: w, points: Math.abs(p) }
      matchPoint(s, w, Math.abs(p))
      return versus(m) + '   /   ' + (w < 0 ? 'Tie' : seatLabel(w) + ' +' + Math.abs(p))
    },
  },
  { style: 'crown' },
)
sealed(
  'stairs',
  'The Procession',
  'Sealed cards',
  'Start with ranks 1 to 8. Play one unused card each round. Higher wins 2, but consecutive cards give the lower card 3 instead. Ties score nothing.',
  8,
  {
    init(s) {
      s.hands = hand(8)
    },
    show(s, i) {
      return { hint: 'Win high or slip one rank below', actions: cards(s.hands[i]) }
    },
    result(s, m) {
      remove(s, m)
      let small = Math.abs(m[0] - m[1]) === 1
      highest(s, small ? [...m].reverse() : m, small ? 3 : 2)
      ruling(s, m, { consecutive: small })
      return versus(m)
    },
  },
)
sealed(
  'small',
  'Over / Under',
  'Prediction',
  'Both begin with 0–10. Predict whether your opponent will beat a public dealer card, and play a card of your own. Correct predictions score 2. Meeting the dealer exactly blocks that prediction and scores 1 for the player. Used cards leave play.',
  6,
  {
    init(s) {
      s.hands = seq(2, () => seq(11))
    },
    deal(s) {
      s.dealer = dice(9)
    },
    show(s, i) {
      return {
        dealer: s.dealer,
        hint: 'Dealer shows ' + s.dealer + '  ·  Predict their card',
        actions: s.hands[i].flatMap((v) => [act(v * 2, v + '  ↓'), act(v * 2 + 1, v + '  ↑')]),
      }
    },
    result(s, m) {
      let a = m.map((k) => k >> 1)
      remove(s, a)
      a.forEach((v, i) => {
        if (v === s.dealer) s.score[i]++
        else if ((m[1 - i] % 2 === 1) === v > s.dealer) s.score[1 - i] += 2
      })
      ruling(s, a, { dealer: s.dealer })
      return versus(a) + ' against ' + s.dealer
    },
  },
)
for (let [id, title, rules, n] of [
  [
    'bid',
    'Silent Auction',
    'Bid from 15 coins for a changing lot. Higher bidder alone pays and claims it. Ties cancel the lot.',
    6,
  ],
  [
    'bells',
    'Borrowed Time',
    'Allocate up to 20 seconds over seven bells. Both players pay their full time bid. More time claims one bell. Ties waste the time.',
    7,
  ],
  [
    'bingo',
    'Guild Marks',
    'Bid from 16 coins to mark a numbered tile on a shared 3 × 3 board. Both pay. A won tile scores 1 plus 4 per line you complete. Diagonals count.',
    9,
  ],
  [
    'gems',
    'Opal Exchange',
    'Spend 18 coins on jewels. Only the high bidder pays. Each jewel scores 1 plus 2 per earlier matching jewel you own. Ties discard the lot.',
    8,
  ],
]) {
  sealed(id, title, 'Auction', rules, n, {
    init(s) {
      s.money = [{ bid: 15, bells: 20, bingo: 16, gems: 18 }[id], 0]
      s.money[1] = s.money[0]
      s.b = seq(9, () => -1)
      s.lots = shuffle(
        seq(n, (j) => (id === 'bingo' ? j : id === 'gems' ? j % 3 : id === 'bells' ? 1 : j + 1)),
      )
      s.gems = [
        [0, 0, 0],
        [0, 0, 0],
      ]
    },
    show(s, i) {
      let p = s.lots[s.round - 1]
      const buyer = id === 'gems' && s.opalPriority ? opalBuyer(s.recalled) : undefined
      const priority =
        buyer == null || s.over
          ? ''
          : buyer < 0
            ? ' · First buyer advances on a draw'
            : buyer === i
              ? ' · A draw advances you'
              : ' · Must win'
      const stakes = id === 'bid' && s.drawSeat != null ? (s.drawSeat === i ? 1 : -1) : 0
      return {
        ...(stakes ? { stakes } : {}),
        ...(buyer != null ? { firstBuyer: buyer } : {}),
        ...(buyer != null && s.over && s.winner === -1
          ? {
              summary:
                s.summary +
                (Math.max(0, buyer) === i ? ' · You advance' : ' · Your rival advances') +
                (buyer < 0 ? ' on rank' : ' as first buyer'),
            }
          : {}),
        ...(id === 'gems' ? { holdings: [...s.gems[i]] } : {}),
        hint:
          id === 'gems'
            ? ['Amber', 'Jade', 'Onyx'][p] + '  ·  Your sets ' + s.gems[i].join(' / ') + priority
            : id === 'bingo'
              ? 'Tile ' + (p + 1) + '  ·  You are ' + ['○', '●'][i]
              : id === 'bells'
                ? 'Bell ' + s.round + '  ·  1 point'
                : 'Lot value  ' +
                  p +
                  (stakes > 0 ? ' · Draw advances you' : stakes < 0 ? ' · Must win' : ''),
        prompt:
          id === 'bells'
            ? 'Your time ' + s.money[i] + 's  ·  Rival ' + s.money[1 - i] + 's'
            : 'Your balance ' + s.money[i] + '  ·  Rival ' + s.money[1 - i],
        ...(id === 'bingo'
          ? {
              cols: 3,
              rivalCoins: s.money[1 - i],
              cells: s.b.map((v, j) => ({ text: v < 0 ? j + 1 : ['○', '●'][v], lit: j === p })),
            }
          : {
              strip: s.lots.map((v, j) => ({
                text: id === 'gems' ? ['☀', '♦', '●'][v] : id === 'bells' ? j + 1 : v,
                lit: j === s.round - 1,
                done: j < s.round - 1,
              })),
            }),
        actions: seq(s.money[i] + 1, (k) => act(k, k + (id === 'bells' ? ' s' : ' ◈'))),
      }
    },
    result(s, m) {
      let w = bid(...m),
        p = s.lots[s.round - 1]
      const paid = m.map((v, i) => (i === w || id === 'bells' || id === 'bingo' ? v : 0))
      paid.forEach((v, i) => (s.money[i] -= v))
      const sale = { lot: p, paid }
      if (w !== -1) {
        s.b[p] = w
        if (id === 'bingo') {
          const mark = guildMark(s.b, p, w)
          sale.lines = mark.lines
          s.score[w] += mark.points
        } else if (id === 'gems') {
          sale.earlier = s.gems[w][p]++
          s.score[w] += 1 + 2 * sale.earlier
        } else s.score[w] += p
      }
      ruling(s, m, sale)
      return versus(m) + (w < 0 ? '  /  Tie' : '  /  ' + seatLabel(w) + ' wins')
    },
  })
}
sealed(
  'pact',
  'The Covenant',
  'Negotiation',
  'Share together for 3 each. If one defects, the defector earns 5 and the other earns nothing. Two betrayals earn 1 each. Talk between choices. Your opponent may remember past betrayals.',
  6,
  {
    show() {
      return { hint: 'Will you keep the pact?', actions: [act(0, 'Share'), act(1, 'Betray')] }
    },
    result(s, m) {
      s.history = m
      m.forEach((v, i) => (s.score[i] += v ? (m[1 - i] ? 1 : 5) : m[1 - i] ? 0 : 3))
      return versus(m.map((v) => (v ? 'betrayed' : 'shared')))
    },
  },
)
sealed(
  'veil',
  'The Masquerade',
  'Deduction',
  'Each round one player is the Keeper, the other a Spy. The Keeper privately sees the true seal and may tell the truth or lie in chat. The Spy predicts a seal. A hit earns the Spy 3, a miss gives the Keeper 1. The Keeper must also lock their prediction of the Spy’s guess for a bonus point.',
  6,
  {
    deal(s) {
      s.seal = dice(3) - 1
      // The claim is fixed at the deal, before either participant locks.
      // It may be true or false. Human Keepers speak for themselves.
      s.declaration = (s.seal + (Math.random() < signalTruth ? 0 : dice(2))) % 3
    },
    show(s, i) {
      return {
        ...(s.botSeats?.[1 - (s.round % 2)] && s.declaration != null
          ? {
              declaration: s.declaration,
              prompt: claimLine(s.declaration),
            }
          : {}),
        hint:
          s.round % 2 !== i
            ? 'Keeper  ·  True seal ' + seals[s.seal] + '  ·  Predict their guess'
            : 'Spy  ·  Guess the true seal',
        actions: seals.map((k, j) => act(j, k)),
      }
    },
    result(s, m) {
      let i = s.round % 2
      if (m[i] === s.seal) s.score[i] += 3
      else s.score[1 - i]++
      if (m[0] === m[1]) s.score[1 - i]++
      ruling(s, m, { spy: i, seal: s.seal })
      return seals[s.seal] + '  ·  ' + versus(m.map((v) => seals[v]))
    },
  },
)
sealed(
  'weights',
  'Loadstone',
  'Risk',
  'Play weights 1 to 7 once each. The heavier scores its weight unless the combined load exceeds the public limit. Then the lighter scores its weight. Ties score nothing.',
  7,
  {
    init(s) {
      s.hands = hand()
    },
    deal(s) {
      s.limit = dice(6) + 5
    },
    show(s, i) {
      return { hint: 'Load limit  ' + s.limit, actions: cards(s.hands[i], '◆') }
    },
    result(s, m) {
      remove(s, m)
      const over = sum(m) > s.limit
      let w = bid(...(over ? [...m].reverse() : m))
      if (w >= 0) s.score[w] += m[w]
      ruling(s, m, { limit: s.limit, over })
      return versus(m) + '   /   Limit ' + s.limit
    },
  },
)
const firms = ['Silk', 'Salt', 'Tea']
sealed(
  'stock',
  'The Ticker',
  'Market',
  'Choose a firm at 2, 5 or 9. Different firms pay their prices. Share a firm and each gets half, rounded down. You start with three warrants. Buying the 2 spends one automatically, even on a split. A 2 backed by a warrant takes all 11 against a 9. With no warrants left, the 2 pays normally. Double all payouts on day nine after rounding.',
  9,
  {
    init(s) {
      s.prices = seq(3, () => shuffle(quote.slice()))
      s.warrants = [3, 3]
    },
    show(s, i) {
      const actions = firms.map((k, j) => act(j, k))
      if (!s.warrants)
        return {
          hint: 'Choose a firm before the closing bell',
          previousRules:
            'Invest in one of three firms. Their values follow a repeating rhythm over three days. If both choose a firm, split its value, rounding down. Study previous prices in the ledger. Players lock their choices privately. Highest score after 9 rounds wins. Equal totals draw.',
          actions,
        }
      return {
        market: { prices: s.prices[(s.round - 1) % 3], warrants: s.warrants },
        hint:
          (s.round === 9 ? 'Final ×2  ·  ' : '') +
          'Warrants  ·  You ' +
          s.warrants[i] +
          '  ·  Rival ' +
          s.warrants[1 - i],
        actions,
      }
    },
    result(s, m) {
      const p = s.prices[(s.round - 1) % 3]
      const values = m.map((v) => p[v])
      const [a, b] = s.warrants || []
      const rate = s.warrants && s.round === 9 ? 2 : 1
      s.score[0] += rate * income(values[0], values[1], a, b)
      s.score[1] += rate * income(values[1], values[0], b, a)
      if (!s.warrants) {
        ruling(s, m, { values })
        return 'Silk / Salt / Tea   ' + p.join(' · ') + '    /    ' + m.map((v) => firms[v]).join(' & ')
      }
      const before = s.warrants
      s.warrants = values.map((v, i) => balance(v, before[i]))
      const spent = before.map((v, i) => v - s.warrants[i])
      ruling(s, m, { values, spent })
      const caught = spent.some((x, i) => x && values[1 - i] === 9)
      const play = m.map((v, i) => firms[v] + ' ' + p[v]).join(' / ')
      return (
        play +
        (caught
          ? '  ·  2 takes all ' + 11 * rate
          : m[0] === m[1]
            ? '  ·  ' + rate * (values[0] >> 1) + ' each'
            : '')
      )
    },
  },
)
const diceRounds = 5
sealed(
  'dice',
  'Three of a Kind',
  'Dice',
  'Roll four private dice. Discard one to make your best trio. Triples beat a three-number straight, then a pair, then high dice. Within each class the greater total wins a point. Equal totals split no points.',
  diceRounds,
  {
    deal(s) {
      s.d = seq(2, () => seq(4, () => dice()))
    },
    show(s, i) {
      return {
        hint: 'Discard one die',
        actions: s.d[i].map((v, k) => act(k, '⚀⚁⚂⚃⚄⚅'[v - 1], 'die')),
        // A seated player can still inspect their retained dice after sealing.
        ...(!s.over && s.pending[i] != null
          ? { kept: s.d[i].filter((_, k) => k !== Number(s.pending[i])) }
          : {}),
        ...(s.over && s.trios ? { trios: s.trios.map((hand) => [...hand]) } : {}),
      }
    },
    result(s, m) {
      let a = m.map((v, i) => s.d[i].filter((_, j) => j !== v))
      // Only the final, publicly announced trios. Never the discarded dice.
      if (s.round === diceRounds) s.trios = a
      highest(
        s,
        a.map((d) => trio(d)),
      )
      return versus(a.map((d) => d.join('·')))
    },
  },
)
const pokerRanks =
  ' Standard ranks from high card to straight flush. Aces can be low in a straight. T means ten.'
const memoryDeal =
  'Memorize six cards in order. Turn them over to reveal three shared cards. Pick two positions to make a five-card poker hand.'
for (const id of ['river', 'memory'])
  sealed(
    id,
    id === 'river' ? 'Velvet River' : 'Afterimage',
    'Poker',
    (id === 'river'
      ? 'See three shared cards and three private cards. Discard one of your three. Best five-card poker hand scores 1.'
      : memoryDeal +
        ' The stronger hand scores 1. If you both pick the same position, the weaker hand scores instead. Equal hands score nothing.') +
      pokerRanks,
    5,
    {
      init(s) {
        // A saved high-only match can be halfway through a sealed deal.
        if (id === 'memory') s.overlapLow = true
      },
      deal(s) {
        s.deck = deck()
      },
      show(s, i) {
        const strip = s.deck.slice(0, 3).map((n) => ({ text: card(n) }))
        if (id === 'river')
          return {
            hint: 'Shared cards',
            strip,
            prompt: 'Discard one private card',
            actions: s.deck.slice(3 + i * 3, 6 + i * 3).map((n, j) => act(j, card(n), 'card')),
          }
        return {
          ...(s.overlapLow
            ? { overlapLow: true }
            : {
                previousRules:
                  memoryDeal +
                  ' Stronger hand scores 1. Highest total after five rounds wins. Equal totals draw.' +
                  pokerRanks,
              }),
          hint: s.overlapLow ? 'High wins  ·  Low on overlap' : 'Flop  ·  Pick two positions',
          strip,
          ...(!s.over && s.pending[i] == null ? { memorize: s.deck.slice(3, 9).map(card) } : {}),
          actions: seq(5, (a) =>
            seq(5 - a, (k) => {
              const b = a + 1 + k
              return act(10 * a + b, a + 1 + ' + ' + (b + 1))
            }),
          ).flat(),
        }
      },
      result(s, m) {
        const flop = s.deck.slice(0, 3)
        const hands = m.map((v, i) =>
          id === 'river'
            ? s.deck.slice(3 + i * 3, 6 + i * 3).filter((_, j) => j !== v)
            : remembered(s.deck.slice(3, 9), v),
        )
        const ranks = hands.map((h) => poker([...h, ...flop]))
        const played = versus(hands.map((h) => h.map(card).join(' ')))
        if (!s.overlapLow) {
          highest(s, ranks)
          ruling(s, hands, { flop })
          return played
        }
        const result = afterimage(...hands, ...ranks)
        highest(s, [result, 0])
        ruling(s, hands, { flop, overlapLow: true })
        const low = sharedPick(...hands) != null
        return played + '  /  ' + (!result ? 'Tie' : low ? 'Overlap · Low wins' : 'High wins')
      },
    },
  )
for (let id of ['twenty', 'draw', 'race', 'risk']) {
  let blackjack = id === 'twenty',
    race = id === 'race',
    fixed = id === 'draw'
  register(
    id,
    { twenty: 'Twenty One', draw: 'The Last Draw', race: 'Crosswind', risk: 'The Well' }[id],
    race ? 'Race' : 'Push your luck',
    blackjack
      ? 'Draw cards numbered 1 to 10. Stop near 21 without exceeding it. Going over scores zero. The second player acts after the first stands.'
      : fixed
        ? 'Draw from a deck with numbers 1 to 8 and three voids. Bank at any time. A void loses this turn. Each player gets four turns. Highest total wins.'
        : race
          ? 'Roll to build a temporary lead. Rolling 1 loses this turn. Bank to move forward. First to bank 30 wins. After 24 turns the leader wins.'
          : 'Draw a stone for 1–5 points. The risk of losing your turn starts at 1 in 8 and grows by one per draw. Bank safely before it collapses. After three turns each the highest total wins.',
    {
      setup(s) {
        s.pot = 0
        s.rolls = []
        s.deck = shuffle([...seq(8, (j) => j + 1), 0, 0, 0])
      },
      view(s) {
        return {
          hint:
            (race
              ? 'Finish at 30  ·  '
              : blackjack
                ? 'Limit 21  ·  '
                : fixed
                  ? 'Voids left 3  ·  '
                  : 'Risk ' + (s.rolls.length + 1) + ' / 8  ·  ') +
            'Unbanked ' +
            s.pot,
          strip: s.rolls.map((text) => ({ text })),
          actions: [
            act('roll', race ? 'Roll die' : 'Draw'),
            ...(s.pot ? [act('bank', blackjack ? 'Stand' : 'Bank ' + s.pot)] : []),
          ],
        }
      },
      move(s, i, id) {
        let bust = false
        if (id === 'roll') {
          let v = blackjack
            ? dice(10)
            : fixed
              ? s.deck.pop()
              : race
                ? dice()
                : dice(8) <= s.rolls.length + 1
                  ? 0
                  : dice(5)
          s.pot += v
          s.rolls.push(v)
          bust = blackjack ? s.pot > 21 : race ? v === 1 : !v
          if (!bust && !(blackjack && s.pot === 21)) return
        }
        if (!bust) s.score[i] += s.pot
        note(s, seatLabel(i) + (bust ? ' lost the turn on ' + s.rolls.at(-1) : ' banked ' + s.pot))
        this.setup(s)
        s.turn = 1 - i
        if (
          (race && s.score[i] >= 30) ||
          (i === 1 && s.round === (race ? 12 : blackjack ? 1 : fixed ? 4 : 3))
        )
          finish(s)
        else if (i === 1) s.round++
      },
    },
  )
}
for (let id of ['claim', 'doubt'])
  register(
    id,
    id === 'claim' ? 'False Witness' : 'Liar’s Dice',
    'Bluff',
    id === 'claim'
      ? 'A witness sees a private number from 1–9 and claims a value at least that high. The rival may trust it, giving its value to the witness, or challenge. A lie caught gives the rival 6, an honest challenge gives the witness 8. Alternate for six rounds. Highest total wins.'
      : 'You each roll three hidden dice. Claim how many dice between both hands show one face. Raise the count or, at the same count, raise the face. Challenge a claim to reveal both hands. If at least that many exist the claimant scores, otherwise the challenger does. First to two wins.',
    {
      setup(s) {
        s.h = seq(2, () => (id === 'claim' ? [dice(9)] : seq(3, () => dice())))
        s.claim = 0
      },
      view(s, i) {
        let c = s.claim
        return {
          hint:
            (s.turn === i && c ? 'Their claim  ' : c ? 'Last claim  ' : 'No claim yet') +
            (c ? (id === 'claim' ? c : Math.ceil(c / 6) + ' × ' + (((c - 1) % 6) + 1)) : ''),
          strip: (id === 'doubt' || (s.round - 1) % 2 === i ? s.h[i] : ['?']).map((text) => ({ text })),
          actions:
            id === 'claim'
              ? c
                ? [act('trust', 'Trust'), act('check', 'Challenge')]
                : seq(10 - s.h[i][0], (k) => act(k + s.h[i][0], k + s.h[i][0]))
              : [
                  ...(c ? [act('check', 'Challenge')] : []),
                  ...seq(36 - c, (j) =>
                    act(c + j + 1, Math.floor((c + j) / 6) + 1 + ' × ' + (((c + j) % 6) + 1)),
                  ),
                ],
        }
      },
      move(s, i, idMove) {
        if (Number(idMove)) {
          s.claim = Number(idMove)
          s.turn = 1 - i
          return
        }
        let witness = 1 - i,
          actual =
            id === 'claim'
              ? s.h[witness][0]
              : s.h.flat().filter((x) => x === ((s.claim - 1) % 6) + 1).length
        let honest = actual >= (id === 'claim' ? s.claim : Math.ceil(s.claim / 6))
        let w = honest || idMove === 'trust' ? witness : i
        s.score[w] += id === 'doubt' ? 1 : idMove === 'trust' ? s.claim : honest ? 8 : 6
        note(
          s,
          'Revealed ' +
            (id === 'doubt' ? s.h.map((a) => a.join(' ')).join(' / ') : actual) +
            '  ·  ' +
            seatLabel(w) +
            ' scores',
        )
        if (id === 'claim' ? s.round === 6 : s.score[w] === 2) finish(s)
        else {
          this.setup(s)
          s.turn = s.round % 2
          s.round++
        }
      },
    },
  )
