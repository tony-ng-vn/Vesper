import { mixture, sample } from './bots-mix.js'
import { openings, reply } from './bots-crown.js'
import { stopping } from './bots-stopping.js'
import { guild, nineLines } from './bots-guild.js'
import { tempo } from './bots-tempo.js'
import { bellPolicy } from './bots-bells.js'
import { best, choose, ids, margin, numbers, range, sum } from './bots-common.js'
import { cardNumber, poker, trio } from '../public/scoring.js'

const faces = range(7).map((k) => k + 1)
const masks = range(128).map((m) => faces.filter((k) => m & (1 << (k - 1))))
const mask = (h) => h.reduce((bits, c) => bits | (1 << (c - 1)), 0)
const spent = (rounds, seat) => rounds.map((m) => m[seat])

// Minimax in a simultaneous game means a distribution, not the single card
// that beats a known response. Infer unspent ranks from public reveals alone.
// For the last four prizes, play for the match result and use point margin
// only to choose between equivalent endings. Earlier, optimize point margin.
// A symmetric pair of hands has zero expected margin, so the mirror order
// never needs a second solve. Each bounded cache is scoped to one prize rail.
const rails = new Map()
export function crownMix(hand, other, pots, diff, expert) {
  const late = pots.length <= 4
  const rail = pots.join(',')
  let memo = rails.get(rail)
  if (!memo) {
    if (rails.size >= 12) rails.delete(rails.keys().next().value)
    rails.set(rail, (memo = new Map()))
  }
  function value(a, b, d) {
    if (!a) return late ? Math.sign(d) * 32 + d : d
    // Single cards have no strategic choice. Since each mask is a single
    // power of two, its order is exactly the order of its remaining rank.
    if (!(a & (a - 1))) {
      const end = d + Math.sign(a - b) * pots.at(-1)
      return late ? Math.sign(end) * 32 + end : end
    }
    if (a === b && d === 0) return 0
    if (a > b || (a === b && d < 0)) return -value(b, a, -d)
    const key = (a * 128 + b) * 64 + (late ? d : 0)
    if (memo.has(key)) return memo.get(key)
    const result = mix(a, b, d, false).value
    if (memo.size < 4096) memo.set(key, result)
    return result
  }
  function mix(a, b, d, root) {
    const p = pots[pots.length - masks[a].length]
    return mixture(
      masks[a].map((x) =>
        masks[b].map((y) => {
          const delta = Math.sign(x - y) * p
          const next = value(a ^ (1 << (x - 1)), b ^ (1 << (y - 1)), late ? d + delta : 0)
          return late ? next : next + delta
        }),
      ),
      root ? (expert ? 144 : 64) : 36,
    )
  }
  return mix(mask(hand), mask(other), late ? diff : 0, true)
}
function crown(v, { prior, expert, nerve }) {
  const h = ids(v)
  if (h.length === 1) return h[0]
  const pots = v.strip
    .slice(v.round - 1)
    .map((x) => numbers(x.text)[0] * (x.text.includes('♨') ? -1 : 1))
  const left = v.names.map((_, i) => masks[127 & ~mask(spent(prior, i))])
  if (
    v.names.length === 2 &&
    prior.length === v.round - 1 &&
    (expert ||
      h.length <= 3 ||
      Math.random() < (prior.length && v.score.every((x) => x === 0) ? 0.12 : 0.36))
  ) {
    if (h.length === 7 && openings[pots.join(',')]) return h[sample(openings[pots.join(',')])]
    if (h.length === 6) {
      const weights = reply(pots.join(','), prior[0][v.seat], prior[0][1 - v.seat])
      if (weights) return h[sample(weights)]
    }
    return h[sample(crownMix(h, left[1 - v.seat], pots, margin(v), expert).policy)]
  }
  return groupCrown(v, h, left, pots, expert, nerve)
}

// This model depends only on the public unspent ranks and which prizes
// outrank this one. Reuse at most 128 hands × 2 signs × 7 orders.
// Different rivals may have identical odds, but still count individually.
const odds = []
function bidOdds(hand, sign, order) {
  const index = mask(hand) * 14 + (sign < 0 ? 7 : 0) + order
  if (odds[index]) return odds[index]
  const ranks = sign > 0 ? hand.slice().reverse() : hand
  const weights = ranks.map((_, i) => Math.exp(-Math.abs(i - order) / 1.04))
  const total = sum(weights)
  const p = new Float64Array(8),
    below = new Float64Array(8)
  for (let i = 0; i < ranks.length; i++) p[ranks[i]] = 0.43 / ranks.length + (0.57 * weights[i]) / total
  for (const a of faces) for (const x of ranks) if (sign * (a - x) > 0) below[a] += p[x]
  return (odds[index] = { p, below, ranks })
}

// In larger groups the same greedy ranking at every seat burns the entire
// rail. Estimate independent opponent bids over unspent public ranks. A
// collision for first burns the prize. A tied lower rank is immaterial.
// Compare all allocations of our own remaining hand using a 7-bit DP.
function groupCrown(v, h, left, pots, expert, nerve) {
  const rivals = range(left.length).filter((i) => i !== v.seat)
  const n = h.length
  const high = Math.max(...v.score)
  const payoff = pots.map((pot, j) => {
    const sign = Math.sign(pot),
      amount = Math.abs(pot)
    const order = pots.filter((x) => sign * x > amount).length
    const estimates = rivals.map((seat) => bidOdds(left[seat], sign, order))
    const swing = new Float64Array(8)
    for (let i = 0; i < estimates.length; i++) {
      const estimate = estimates[i]
      const urgency = (v.score[rivals[i]] === high ? 0.35 : 0.12) * (j ? 0.5 : 1)
      for (const r of estimate.ranks) {
        let wins = estimate.p[r]
        for (let j = 0; j < estimates.length; j++) if (j !== i) wins *= estimates[j].below[r]
        swing[r] += urgency * wins
      }
    }
    return h.map((a, k) => {
      let win = 1,
        loss = 0
      for (const q of estimates) win *= q.below[a]
      for (let r = 1; r <= 7; r++) if (sign * (r - a) > 0) loss += swing[r]
      const position = sign > 0 ? n - k - 1 : k
      const tilt = 1 + (j === 0 ? 0.31 * nerve : 0)
      // Resident preferences vary independently. Avoid a shared deterministic
      // tie even when all eight players have precisely the same opening hand.
      const noise = (expert ? 1.4 : 2.25) * (1 + 0.15 * rivals.length)
      return amount * tilt * (win - loss) - 0.055 * Math.abs(position - order) + Math.random() * noise
    })
  })
  const memo = new Float64Array(1 << n).fill(NaN)
  function future(mask, j) {
    if (!mask) return 0
    if (Number.isFinite(memo[mask])) return memo[mask]
    let value = -Infinity
    for (let k = 0; k < n; k++)
      if (mask & (1 << k)) value = Math.max(value, payoff[j][k] + future(mask ^ (1 << k), j + 1))
    return (memo[mask] = value)
  }
  return h[best(range(n), (k) => payoff[0][k] + future(((1 << n) - 1) ^ (1 << k), 1))]
}
// Only the high bidder pays here. If nobody else can bid, a coin
// buys any remaining lot. Compare spending it now to saving it for the
// best later collection, including increasing rewards for matching gems.
function unopposed(v, coins) {
  const gems = v.id === 'gems'
  const held = gems ? [...(v.holdings ?? numbers(v.hint))] : []
  const lots = v.strip.slice(v.round - 1).map((c) => (gems ? ['☀', '♦', '●'].indexOf(c.text) : +c.text))
  function value(i, left) {
    if (!left) return 0
    const tag = lots[i]
    const points = gems ? 1 + 2 * held[tag] : tag
    if (gems) held[tag]++
    const buy = points + value(i + 1, left - 1)
    if (gems) held[tag]--
    return lots.length - i === left ? buy : Math.max(buy, value(i + 1, left))
  }
  return Number(value(0, coins) > value(1, coins))
}

// For a winner-pays auction only the winning price affects the next
// position. Evaluate each price once and share it across losing bids.
function priceMatrix(ownMax, otherMax, future) {
  const wins = [future(0)],
    losses = [wins[0]]
  for (let i = 1; i <= ownMax; i++) wins.push(future(i))
  for (let j = 1; j <= otherMax; j++) losses.push(future(-j))
  return wins.map((win, i) => losses.map((loss, j) => (i > j ? win : i < j ? loss : wins[0])))
}
// For the final two or three jewels, compare the actual score after
// each counterbid. A larger remaining balance can force the last jewel.
function gemsEndgame(mine, theirs, lots, cash, other, diff) {
  function matrix(k, a, b, d) {
    const gem = lots[k]
    function future(price) {
      const x = a - Math.max(0, price),
        y = b + Math.min(0, price)
      const gain = price > 0 ? 1 + 2 * mine[gem] : price < 0 ? -(1 + 2 * theirs[gem]) : 0
      if (price > 0) mine[gem]++
      if (price < 0) theirs[gem]++
      let result
      if (k === lots.length - 2) {
        const last = lots[k + 1]
        const end = d + gain + (x > y ? 1 + 2 * mine[last] : x < y ? -(1 + 2 * theirs[last]) : 0)
        result = end + Math.sign(end) * 32
      } else result = mixture(matrix(k + 1, x, y, d + gain), 32).value
      if (price > 0) mine[gem]--
      if (price < 0) theirs[gem]--
      return result
    }
    return priceMatrix(Math.min(a, b + 1), Math.min(b, a + 1), future)
  }
  return sample(mixture(matrix(0, cash, other, diff)).policy)
}
function gemAuction(v, prior, own, rival, expert) {
  const lots = v.strip.map((x) => ['☀', '♦', '●'].indexOf(x.text)),
    gem = lots[v.round - 1]
  const mine = v.holdings?.slice() ?? numbers(v.hint),
    theirs = [0, 0, 0],
    future = [0, 0, 0]
  prior.forEach((m, k) => {
    if (m[1 - v.seat] > m[v.seat]) theirs[lots[k + v.round - 1 - prior.length]]++
  })
  if (expert && v.round >= 6 && prior.length === v.round - 1)
    return gemsEndgame(mine, theirs, lots.slice(v.round - 1), own, rival, margin(v))
  for (const c of lots.slice(v.round)) future[c]++
  // Sets earn the odd numbers 1, 3, 5, so their total is the square
  // of the count. The shared quadratic term cancels when comparing
  // projected totals. Discarded lots and both budgets are public.
  function utility(sign, x, y) {
    let d = 0
    const share = (x - y) / (x + y || 1)
    for (let i = 0; i < 3; i++) {
      const a = mine[i] + Number(i === gem && sign > 0),
        b = theirs[i] + Number(i === gem && sign < 0)
      d += (a + b + future[i]) * (a - b + share * future[i])
    }
    return d
  }
  const row = range(Math.min(own, rival + 1) + 1),
    col = range(Math.min(rival, own + 1) + 1)
  const wins = row.map((a) => utility(1, own - a, rival)),
    losses = col.map((b) => utility(-1, own, rival - b))
  const tie = utility(0, own, rival)
  return sample(
    mixture(row.map((a) => col.map((b) => (a > b ? wins[a] : a < b ? losses[b] : tie)))).policy,
  )
}
function tileAuction(v, prior, own, rival) {
  const tile = v.cells.findIndex((c) => c.lit)
  const table = v.cells.map((c) => ['○', '●'].indexOf(c.text))
  for (const [x, y, k] of prior) if (x === y && k != null) table[k] = 2
  const relevant = nineLines.filter((line) => line.every((k) => table[k] !== 2))
  const lines = [v.seat, 1 - v.seat].map((i) =>
    relevant
      .filter((line) => line.every((k) => table[k] < 0 || table[k] === i))
      .map((line) => [line.includes(tile), line.filter((k) => k !== tile && table[k] < 0).length])
      .filter(([contains, open]) => contains || open),
  )
  const possible = (side, p, won) =>
    sum(lines[side].map(([contains, open]) => (contains && !won ? 0 : 4 * p ** open)))
  const pay = range(Math.min(own, rival + 1) + 1).map((a) =>
    range(Math.min(rival, own + 1) + 1).map((b) => {
      const x = own - a,
        y = rival - b
      const share = (x - y) / (x + y || 1)
      const p = x + y ? (share + 1) / 2 : 0,
        q = x + y ? 1 - p : 0
      return Math.sign(a - b) + (9 - v.round) * share + possible(0, p, a > b) - possible(1, q, b > a)
    }),
  )
  return sample(mixture(pay).policy)
}
function auction(v, { prior, expert, nerve }) {
  const [own, rival] = numbers(v.prompt)
  const rounds = v.of - v.round + 1
  const max = Math.min(own, rival + 1)
  if (rounds === 1 || !own) return max
  if (expert && v.id === 'bingo') return guild(v, prior, own, rival)
  if (expert && !rival && own < rounds && (v.id === 'gems' || v.id === 'bid')) return unopposed(v, own)
  if (!rival) return max
  if (v.id === 'bells') {
    const policy =
      (expert && tempo(rounds, margin(v), own, rival)) || bellPolicy(rounds, margin(v), own, rival)
    if (policy && (expert || Math.random() < 0.65)) return sample(policy)
    return Math.max(0, Math.min(max, Math.round(own / rounds + nerve + Math.random() * 3 - 1.5)))
  }
  if (v.id === 'gems') return gemAuction(v, prior, own, rival, expert)
  if (v.id === 'bingo') return tileAuction(v, prior, own, rival)
  const lots = v.strip.slice(v.round - 1).map((x) => +x.text)
  const lot = lots[0],
    rest = sum(lots.slice(1))
  if (rounds <= 3 && expert) return saleEndgame(own, rival, lots, margin(v))
  if (!expert && Math.random() < 0.45)
    return Math.min(
      max,
      Math.max(0, Math.round((1.6 * own * lot) / (lot + rest) + nerve + Math.random() * 2 - 1)),
    )
  const remaining = (x, y) => (rest * (x - y)) / (x + y + 1)
  const pay = range(max + 1).map((a) =>
    range(Math.min(rival, own + 1) + 1).map(
      (b) => Math.sign(a - b) * lot + remaining(own - (a > b ? a : 0), rival - (b > a ? b : 0)),
    ),
  )
  return sample(mixture(pay, 64).policy)
}
function saleEndgame(x, y, lots, difference) {
  const memo = new Map()
  function matrix(left, a, b, d) {
    const lot = lots[lots.length - left]
    return range(Math.min(a, b + 1) + 1).map((x) =>
      range(Math.min(b, a + 1) + 1).map((y) => {
        const own = a - (x > y ? x : 0),
          rival = b - (y > x ? y : 0),
          margin = d + Math.sign(x - y) * lot
        if (left === 2) {
          const end = margin + Math.sign(own - rival) * lots.at(-1)
          return Math.sign(end) * 24 + end
        }
        const key = (own * 16 + rival) * 64 + margin
        if (!memo.has(key)) memo.set(key, mixture(matrix(2, own, rival, margin), 36).value)
        return memo.get(key)
      }),
    )
  }
  return sample(mixture(matrix(lots.length, x, y, difference)).policy)
}
function bound(v, { prior, expert }) {
  const [own, rival] = numbers(v.prompt)
  const lots = v.strip.map((c) => ['RBY'.indexOf(c.text[0]), numbers(c.text)[0]])
  const us = numbers(v.hint),
    them = [0, 0, 0]
  prior.forEach((m, i) => {
    if (m[v.seat] < m[1 - v.seat])
      them[lots[i + v.round - 1 - prior.length][0]] += lots[i + v.round - 1 - prior.length][1]
  })
  // A rival who repeatedly bids zero or one is often buying a cheap
  // set. Model the continuation using only bids that have already
  // resolved. Hedge against a change of plan unless the rival is broke.
  const habit = prior.at(-1)?.[1 - v.seat]
  const steady =
    prior.length >= 2 &&
    habit <= 1 &&
    prior.every((row) => row[1 - v.seat] === habit) &&
    prior.some((row) => row[v.seat] > habit)
  if ((!rival || (steady && Math.random() < (expert ? 0.84 : 0.6))) && prior.length === v.round - 1) {
    function forecast(k, cash, other) {
      if (k === lots.length) return cash - other + 2 * (Math.min(...us) - Math.min(...them))
      const [colour, amount] = lots[k]
      const rivalBid = Math.min(other, habit || 0)
      // Paying more than one above the estimate cannot change the award.
      const moves = range(Math.min(cash, rivalBid + 1) + 1)
      function value(bid) {
        const collection = bid > rivalBid ? us : them
        if (bid !== rivalBid) collection[colour] += amount
        const score = forecast(
          k + 1,
          cash - (bid > rivalBid ? bid : 0),
          other - (bid < rivalBid ? rivalBid : 0),
        )
        if (bid !== rivalBid) collection[colour] -= amount
        return score
      }
      return k === v.round - 1 ? best(moves, value) : Math.max(...moves.map(value))
    }
    return forecast(v.round - 1, own, rival)
  }
  // Future colour totals are independent of both bids. Compute them once
  // for every round in this hand, rather than at every leaf of the tree.
  const remaining = Array(lots.length + 1)
  remaining[lots.length] = [0, 0, 0]
  for (let k = lots.length - 1; k >= v.round - 1; k--) {
    const [colour, amount] = lots[k]
    remaining[k] = remaining[k + 1].slice()
    remaining[k][colour] += amount
  }
  function projected(held, cash, total, rest) {
    return (
      cash +
      2 *
        Math.min(
          held[0] + (rest[0] * cash) / total,
          held[1] + (rest[1] * cash) / total,
          held[2] + (rest[2] * cash) / total,
        )
    )
  }
  // All losing bids have identical continuations. Evaluate each possible
  // winning price once per side and reuse it in the payoff matrix.
  function matrix(a, b, cash, other, k, depth) {
    const [j, q] = lots[k]
    function future(delta) {
      const aa = a.slice(),
        bb = b.slice()
      if (delta > 0) aa[j] += q
      if (delta < 0) bb[j] += q
      const x = cash - Math.max(0, delta),
        y = other + Math.min(0, delta)
      const last = k === lots.length - 1
      if (!last && depth > 1) return mixture(matrix(aa, bb, x, y, k + 1, depth - 1), 32).value
      const rest = remaining[k + 1]
      const d = projected(aa, x, x + y + 2, rest) - projected(bb, y, x + y + 2, rest)
      return last ? Math.sign(d) * 12 + d : d
    }
    return priceMatrix(Math.min(4, cash, other + 1), Math.min(4, other, cash + 1), future)
  }
  const pay = matrix(us, them, own, rival, v.round - 1, expert ? 3 : 2)
  return sample(mixture(pay).policy)
}

function ranks(v, { prior, expert }) {
  const mine = ids(v),
    stairs = v.id === 'stairs'
  const other = range(stairs ? 8 : 7)
    .map((j) => j + 1)
    .filter((k) => !spent(prior, 1 - v.seat).includes(k))
  const limit = numbers(v.hint)[0]
  const payoff = (a, b, t) =>
    a === b
      ? 0
      : stairs
        ? Math.sign(a - b) * (Math.abs(a - b) === 1 ? -3 : 2)
        : a > b === a + b <= t
          ? a
          : -b
  // A consistent run of lowest or highest legal cards is publicly
  // observable. Hedge against it without assuming the next bid is known.
  function respond(matrix) {
    if (expert && stairs && prior.length >= 2) {
      const history = spent(prior, 1 - v.seat)
      const low = history.every((rank, j) => rank === j + 1)
      const high = history.every((rank, j) => rank === 8 - j)
      if (low || high) {
        const weight = history.length === 2 ? 0.46 : 0.72
        for (const row of matrix) {
          const guess = low ? row[0] : row.at(-1)
          for (let k = 0; k < row.length; k++) row[k] = row[k] * (1 - weight) + guess * weight
        }
      }
    }
    return mine[sample(mixture(matrix).policy)]
  }
  // In the endgame, finishing ahead matters more than raw points.
  // The next load limit is a fresh public die roll. Average over all
  // six possible limits, solving only after each hypothetical reveal.
  if (expert && mine.length === other.length && mine.length <= (stairs ? 4 : 3)) {
    const limits = stairs ? [0] : [6, 7, 8, 9, 10, 11]
    function matrix(h, left, difference, cap) {
      return h.map((a) =>
        left.map((b) => {
          const d = difference + payoff(a, b, cap)
          const own = h.filter((x) => x !== a),
            rival = left.filter((y) => y !== b)
          if (h.length === 2)
            return (
              sum(
                limits.map((t) => {
                  const score = d + payoff(own[0], rival[0], t)
                  return Math.sign(score) * 64 + score
                }),
              ) / limits.length
            )
          return sum(limits.map((t) => mixture(matrix(own, rival, d, t), 32).value)) / limits.length
        }),
      )
    }
    return respond(matrix(mine, other, margin(v), limit))
  }
  const worth = (a, list) =>
    sum(list.map((b) => (stairs ? payoff(a, b) : sum(range(6).map((r) => payoff(a, b, r + 6))) / 6))) /
    list.length
  const pay = mine.map((a) =>
    other.map(
      (b) => payoff(a, b, limit) + (mine.length === 1 ? 0 : 0.81 * (worth(b, mine) - worth(a, other))),
    ),
  )
  return respond(pay)
}
function small(v, { prior, expert }) {
  const dealer = v.dealer ?? numbers(v.hint)[0]
  const past = prior.map((m) => m[1 - v.seat])
  const options = range(11).filter((n) => !past.includes(n))
  const high = options.filter((n) => n > dealer).length,
    low = options.filter((n) => n < dealer).length
  const own = ids(v)
    .filter((x) => !(x % 2))
    .map((x) => x / 2)
  const less = own.filter((x) => x < dealer).length,
    more = own.filter((x) => x > dealer).length
  if (expert) {
    // A match scores immediately and denies the other prediction. When
    // forced off the dealer, hide on the short side but vary the play.
    const above = more > 0 && (!less || Math.random() < (more < less ? 0.82 : more > less ? 0.18 : 0.5))
    const rank = own.includes(dealer) ? dealer : choose(own.filter((x) => x > dealer === above))
    if (!low || !high) return rank * 2 + Number(high > 0)
    // Exact matches are public. Repeated deliberate blocks hint at an
    // opponent who saves the shorter side to defeat a majority guess.
    const matches = past.filter((card, j) =>
      v.log[past.length - 1 - j]?.endsWith(' against ' + card),
    ).length
    const likelyShort = matches >= 2 && Math.random() < 0.82
    const guessHigh = high === low ? Math.random() < 0.5 : high > low !== likelyShort
    return rank * 2 + Number(guessHigh)
  }
  const move = best(own, (x) => (x === dealer ? 10 : x > dealer ? less - more : more - less), 1.5)
  return 2 * move + Number(high > low || (high === low && Math.random() < 0.5))
}

function pokerChoice(v, { expert }) {
  const shared = v.strip.map((c) => cardNumber(c.text))
  const h = v.memorize?.map(cardNumber) ?? v.actions.map((a) => cardNumber(a.label))
  const forgotten = !expert && v.memorize && Math.random() < 0.5 ? choose(range(6)) : -1
  return best(ids(v), (k) => {
    if (v.id === 'river') return poker(shared.concat(h.filter((_, j) => j !== k)))
    const a = Math.floor(k / 10),
      b = k % 10
    return a === forgotten || b === forgotten ? -1 : poker([...shared, h[a], h[b]])
  })
}

// Dynamic stopping decisions. The Last Draw evaluates the shrinking deck
// by excluding the observed cards. It never reads the next card.
function draw(v, { expert, nerve }) {
  const mine = v.score[v.seat],
    rival = v.score[1 - v.seat]
  const hand = v.strip.map((c) => +c.text),
    pot = sum(hand)
  if (!pot) return 'roll'
  const stand = () => 'bank'
  const need = rival - mine
  if (v.id === 'twenty') {
    if (v.seat === 1) {
      if (pot > need) return stand()
      if (pot < need) return 'roll'
      return pot >= 16 ? stand() : 'roll'
    }
    // With uniform draws from 1–10 and a perfect second hand, the first
    // hand should stand at 17. The backward calculation for every possible
    // total lives in tests/bot-latency.test.js.
    return pot >= 17 ? 'bank' : 'roll'
  }
  if (expert) return stopping(v.id, v.seat, v.round, mine, rival, hand)
  const race = v.id === 'race'
  if (race && mine + pot >= 30) return stand()
  const last = v.seat === 1 && v.round === (race ? 12 : v.id === 'draw' ? 4 : 3)
  if (last && pot !== need) return pot > need ? stand() : 'roll'
  if (race) {
    const threshold = last ? 15 : Math.max(12 + nerve * 2, need + 4, rival > 24 ? 30 - mine - 3 : 0)
    return pot >= threshold ? stand() : 'roll'
  }
  if (last && pot === need) {
    const safe = v.id === 'draw' ? 8 - hand.length : 7 - hand.length
    const bust = v.id === 'draw' ? 3 : hand.length + 1
    return safe > bust ? 'roll' : 'bank'
  }
  if (nerve > 0 && pot <= 5 && v.round < 3) return 'roll'
  // Unseen safe cards sum to 36 - pot. The three voids each cost the
  // whole pot, so the next draw has positive expectation iff 36 > 4*pot.
  // A safe card only increases the pot. Once banking is at least as good
  // as drawing once, every longer continuation is also dominated.
  if (v.id === 'draw') return pot >= 9 ? 'bank' : 'roll'
  const next = ((pot + 3) * (7 - hand.length)) / 8
  return next > pot ? 'roll' : 'bank'
}
function bluff(v, { prior, nerve, expert }) {
  const d = margin(v)
  if (v.id === 'claim') {
    const announced = numbers(v.hint)[0]
    const history = prior.filter((x) => x[0] !== v.seat)
    if (announced) {
      if (v.round === 6) {
        if (d > announced) return 'trust'
        if (d < announced || announced >= 8) return 'check'
      }
      if (announced >= 8) return 'check'
      if (announced === 1) return 'trust'
      const lies = history.filter((x) => x[1] > x[2]).length
      // A challenge gains six against a lie and yields eight against
      // the truth. Compare its expected margin to losing the claim.
      // Expert starts with a higher trust estimate until a public lie.
      const honest = expert
        ? (4.2 + history.length - lies) / (5.3 + history.length)
        : (2.6 + history.length - lies) / (4 + history.length)
      return (6 + announced) / 14 + (Math.random() - 0.5) * (expert ? 0.22 : 0.36) > honest
        ? 'check'
        : 'trust'
    }
    const value = +v.strip[0].text
    if (expert && v.round === 6) {
      // A true final claim above the deficit is a guaranteed win unless
      // the challenger can reduce a nine to eight. A small lie could lose it.
      if (-d <= value) return value
      // Only nine can save a draw here. With a smaller deficit adapt
      // to earlier challenges, otherwise aim to salvage the draw.
      if (-d === 9) return 9
      if (-d < 9) {
        const calls = prior.filter((x) => x[0] === v.seat && x[3]).length
        return calls ? value : -d
      }
    }
    if (expert) {
      // Previously challenged claims are a warning against a large bluff.
      // Keep a modest bluff available while a cautious rival still trusts.
      const called = prior.some((row) => row[0] === v.seat && row[3])
      const cap = 5
      if (!called && value < cap && Math.random() < 0.75 + 0.12 * nerve)
        return choose(range(Math.min(2, cap - value)).map((i) => cap - i))
      return value
    }
    if (value >= 7) return value
    const calls = prior.filter((x) => x[0] === v.seat && x[3]).length
    if (Math.random() < (0.35 + 0.1 * nerve) / (1 + calls))
      return choose(range(7 - value).map((k) => k + value + 1))
    return value
  }
  const mine = v.strip.map((c) => +c.text)
  const frequency = (face) => mine.filter((x) => x === face).length
  const chance = (k) =>
    [1, 91 / 216, 16 / 216, 1 / 216][Math.max(0, Math.ceil(k / 6) - frequency(((k - 1) % 6) + 1))] || 0
  const raises = ids(v),
    last = raises.length ? raises[0] - 1 : 36
  if (!raises.length) return 'check'
  if (last) {
    const possible = chance(last)
    if (!possible) return 'check'
    if (expert && possible < 0.1 && !raises.some((k) => chance(k) === 1)) return 'check'
    // An opponent's voluntary bid suggests more support than a random
    // set of three dice. Do not inspect the other hand to find out.
    if (possible < 0.1 && (possible < 0.01 || Math.random() < (expert ? 0.92 : 0.76))) return 'check'
    if (possible < 0.5 && Math.max(...raises.map(chance)) < 0.25 && Math.random() < 0.75) return 'check'
  }
  if (expert) {
    // A bid fully supported by our own dice cannot lose a challenge. Press
    // higher when several such bids exist to leave fewer cheap replies.
    const safe = raises.filter((k) => chance(k) === 1)
    if (safe.length) return best(safe, (k) => k, 2.5)
  }
  return best(
    raises,
    (k) => chance(k) - 0.022 * (k - last) + 0.07 * frequency(((k - 1) % 6) + 1),
    0.2 + nerve * 0.07,
  )
}
export function duel(v, ctx) {
  const { prior, expert, nerve } = ctx
  switch (v.id) {
    case 'crown':
      return crown(v, ctx)
    case 'bid':
    case 'bells':
    case 'bingo':
    case 'gems':
      return auction(v, ctx)
    case 'bound':
      return bound(v, ctx)
    case 'weights':
    case 'stairs':
      return ranks(v, ctx)
    case 'small':
      return small(v, ctx)
    case 'dice': {
      const dice = v.actions.map((a) => '⚀⚁⚂⚃⚄⚅'.indexOf(a.label) + 1)
      return best(ids(v), (k) => trio(dice.filter((_, j) => j !== k)))
    }
    case 'memory':
    case 'river':
      return pokerChoice(v, ctx)
    case 'pact': {
      const last = ctx.pact?.[1 - v.seat] ?? 0
      if (expert) {
        // Only a unilateral betrayal changes the margin, by exactly five.
        // A narrow lead can still disappear on the final exchange. Resist
        // repeated betrayals while behind. Reward a return to cooperation.
        const edge = margin(v)
        if (v.round === 6) return Number(edge <= 5)
        if (v.round === 1 && !ctx.pact) return Number(Math.random() < 0.58 + 0.24 * nerve)
        if (last && edge <= 0) return 1
        if (edge > 0) return Number(edge === 5 && (v.round === 5 || last))
        if (edge < 0) return 1
        return last
      }
      // House considers prior conduct, with a different degree of trust
      // for each resident. An unbroken pact need not imply a free last round.
      if (!ctx.relaxed) {
        const edge = margin(v)
        if (v.round === 6 && edge <= 5) {
          if (edge !== 0 || last) return 1
          return Number(Math.random() < 0.46 + 0.22 * nerve)
        }
        if (v.round === 1 && !ctx.pact) return Number(Math.random() < 0.19 + 0.16 * nerve)
        if (last && edge < 0) return 1
      }
      if (last && Math.random() < 0.15 - 0.05 * nerve) return 0
      return last
    }
    case 'stock': {
      const prices = v.log[2]?.match(/Tea\s+(\d+) · (\d+) · (\d+)/)
      if (!prices) return choose([0, 1, 2])
      return prices.slice(1).indexOf(ctx.relaxed && Math.random() < 0.26 ? '5' : '9')
    }
    case 'veil': {
      if (expert) {
        const spy = v.round % 2 === v.seat
        const answers = prior.filter((_, j) => (j + 1) % 2 === v.round % 2).map((m) => m[1 - v.seat])
        // We can use the public declaration, never chat or a hidden seal.
        // As Keeper, anticipate trust. As Spy, a varied guess can deny
        // the bonus to a rival who keeps predicting the same symbol.
        if (v.declaration != null && Math.random() < 0.92) return v.declaration
        return best([0, 1, 2], (k) => (spy ? -1 : 1) * answers.filter((x) => x === k).length, 1.35)
      }
      // With no chat evidence the Spy has no information about the seal.
      if (v.round % 2 === v.seat)
        return v.declaration != null && Math.random() < 0.52 ? v.declaration : choose([0, 1, 2])
      if (v.declaration != null && Math.random() < 0.4) return v.declaration
      const guesses = prior.filter((_, j) => (j + 1) % 2 !== v.seat).map((m) => m[1 - v.seat])
      return best([0, 1, 2], (k) => guesses.filter((x) => x === k).length, 1.4)
    }
    case 'draw':
    case 'risk':
    case 'race':
    case 'twenty':
      return draw(v, ctx)
    case 'claim':
    case 'doubt':
      return bluff(v, ctx)
  }
}
