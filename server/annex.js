import { courseMoves, dieFaces, rollGain } from '../public/rolling.js'
import { cubeDeals } from './cube-deals.js'
import { cellName, oracleTests } from '../public/patterns.js'
import { formulaRank } from '../public/formula-pairs.js'
import { starEnds } from '../public/stars.js'
import { starDeals } from './star-deals.js'
// Additional rooms use the same server-authoritative contract as the central arena.
import {
  register,
  seq,
  pick,
  shuffle,
  dice,
  act,
  sum,
  grid,
  finish,
  note,
  seatLabel,
} from './engine.js'
const arr = (n) => seq(n, (i) => i + 1)
const cardinal = (k, n) =>
  [k - n, k + 1, k + n, k - 1].filter((j) => j >= 0 && j < n * n && Math.abs((k % n) - (j % n)) <= 1)
register(
  'seven',
  'The Great Square',
  'Solo puzzle',
  'Arrange the numbers 1–49 in a 7 × 7 square. Each row, column and long diagonal must total 175. Select two tiles to exchange them. Begin with a shuffled puzzle or scramble every tile. Solve within one hour.',
  {
    setup(s) {
      s.b = seq(49, () => 0)
      let k = 3
      for (let v = 1; v <= 49; v++) {
        s.b[k] = v
        let dest = ((Math.floor(k / 7) + 6) % 7) * 7 + ((k + 1) % 7)
        k = s.b[dest] ? (k + 7) % 49 : dest
      }
      let order = shuffle(seq(49))
      for (let i = 0; i < 12; i += 2) this.swap(s, order[i], order[i + 1])
      s.score[0] = this.totals(s).filter((x) => x === 175).length
      s.expiry = Date.now() + 3600000
    },
    swap(s, a, b) {
      ;[s.b[a], s.b[b]] = [s.b[b], s.b[a]]
    },
    totals(s) {
      return seq(16, (i) =>
        sum(
          seq(7, (k) => s.b[i < 7 ? i * 7 + k : i < 14 ? i - 7 + k * 7 : i === 14 ? k * 8 : 6 + k * 6]),
        ),
      )
    },
    view(s) {
      let d = this.totals(s),
        out = grid(7, s.b, seq(49), { [s.first]: { lit: true } })
      out.actions.push(act('shuffle', 'Full scramble'))
      return {
        ...out,
        totals: d,
        hint: 'Rows  ' + d.slice(0, 7).join(' · '),
        prompt:
          'Columns  ' + d.slice(7, 14).join(' · ') + '   /   Diagonals  ' + d.slice(14).join(' · '),
        expires: s.expiry,
      }
    },
    move(s, i, k) {
      if (k === 'shuffle') s.b = shuffle(s.b)
      else if (s.first == null) {
        s.first = +k
        return
      } else this.swap(s, s.first, +k)
      s.first = null
      s.round++
      s.score[0] = this.totals(s).filter((x) => x === 175).length
      if (s.score[0] === 16) finish(s, 0, 'All sixteen lines balanced')
    },
  },
  { solo: true },
)
register(
  'formula',
  'Golden Mean',
  'Arithmetic',
  'Start with three private digits. Both players see a target and two pairs. Claim one pair in secret. Different choices give each player their pair. If both choose the same pair, neither gets extra digits. Take turns building a total from left to right. Use each tile at most once. Bank after at least three digits or use them all. Closest to the target earns one point. Fewer digits break ties. A full tie scores nothing. Most points after three rounds wins.',
  {
    setup(s) {
      s.target = 10 + dice(37)
      // A saved five-digit game predates the offers. Keep its original
      // dealing and scoring even when setup runs between later rounds.
      if (!s.h || s.offers) {
        const a = dice(9),
          b = dice(8)
        s.offers = [a, b >= a ? b + 1 : b].sort((x, y) => x - y)
        s.turn = -1
        s.size = 3
      }
      s.h = seq(2, () => seq(s.size || 5, () => dice(9)))
      s.val = [null, null]
      s.op = ''
    },
    resolve(s, moves) {
      const pair = moves.map((id) => Number(id.at(-1)))
      s.turn = 0
      if (pair[0] === pair[1]) {
        note(s, 'Both claimed ' + pair[0] + ' & ' + pair[0] + '  ·  No extra digits')
        return
      }
      s.size = 5
      for (const [i, d] of pair.entries()) s.h[i].push(d, d)
      note(s, 'Pairs split  ·  ' + pair.map((d) => d + ' & ' + d).join(' versus '))
    },
    view(s, i) {
      const hand = s.h[i]
      const strip = hand.map((v) => ({ text: v }))
      const target = 'Target ' + s.target + '  ·  '
      if (s.turn === -1)
        return {
          of: 3,
          hint: target + 'Pairs',
          strip,
          actions: s.offers.map((d) => act('pair' + d, d + ' & ' + d)),
        }
      const used = (s.size || 5) - hand.length
      const choosing = i === s.turn && used > 0 && !s.op
      return {
        ...(s.offers
          ? { of: 3 }
          : {
              previousRules:
                'You each get five digits and a target. Pick a digit, then operations and unused digits. Calculate strictly left to right. You may bank after three digits. Closest to the target wins a point, ties score nothing. Play three rounds.',
            }),
        hint:
          target +
          'Total ' +
          (s.val[i] ?? '—') +
          (i === s.turn && s.op ? ' ' + s.op : '') +
          (s.offers ? '  ·  ' + used + ' of ' + s.size : ''),
        strip,
        actions: choosing
          ? [...['+', '−', '×'].map((v) => act(v, v)), ...(used >= 3 ? [act('bank', 'Bank')] : [])]
          : hand.map((v, k) => act(k, v)),
      }
    },
    move(s, i, id) {
      if (['+', '−', '×'].includes(id)) {
        s.op = id
        return
      }
      if (id !== 'bank') {
        let [v] = s.h[i].splice(+id, 1)
        s.val[i] = s.op === '×' ? s.val[i] * v : s.op === '−' ? s.val[i] - v : (s.val[i] || 0) + v
        s.op = ''
        if (s.h[i].length) return
      }
      if (i === 0) {
        s.turn = 1
        return
      }
      const used = s.h.map((hand) => (s.size || 5) - hand.length)
      const [a, b] = s.val.map((v, j) => formulaRank(s.target, v, s.offers ? used[j] : 3))
      if (a !== b) s.score[+(a > b)]++
      const totals = s.val.map((value, j) => (s.offers ? value + ' in ' + used[j] : value))
      note(
        s,
        'Target ' +
          s.target +
          '  ·  ' +
          totals.join(' versus ') +
          (s.offers && a === b
            ? '  ·  Tie'
            : s.offers && Math.floor(a / 3) === Math.floor(b / 3)
              ? '  ·  Fewer digits'
              : ''),
      )
      if (s.round === 3) finish(s)
      else {
        s.turn = 0
        s.round++
        this.setup(s)
      }
    },
  },
)
register(
  'oracle',
  'The Oracle',
  'Deduction',
  'The other player holds one secret number from 1 to 24. Ask a yes or no question each turn, or guess their number. A wrong guess ends your turn and reveals that number is wrong. The first correct guess wins. Questions are private. Each player gets twelve turns.',
  {
    setup(s) {
      s.secret = [dice(24), dice(24)]
      s.possible = seq(2, () => arr(24))
      s.notes = [[], []]
    },
    tests: oracleTests,
    view(s, i) {
      let options = s.possible[i]
      return {
        hint: 'Your secret is ' + s.secret[i] + '  ·  Guess or ask',
        log: s.notes[i],
        actions: [
          ...this.tests(options).map(([label], j) => act('q' + j, label + '?')),
          ...options.map((v) => act(v, v)),
        ],
      }
    },
    move(s, i, id) {
      let v = s.secret[1 - i],
        p = s.possible[i]
      if (+id === v) {
        s.score[i] = 1
        return finish(s, i, 'Correct guess  ·  ' + v)
      }
      if (id[0] === 'q') {
        let [label, fn] = this.tests(p)[+id[1]]
        s.notes[i].unshift(label + '?  ' + (fn(v) ? 'Yes' : 'No'))
        s.possible[i] = p.filter((k) => fn(v) === fn(k))
      } else {
        s.notes[i].unshift('Not ' + id)
        s.possible[i] = p.filter((k) => k !== +id)
      }
      s.turn = 1 - i
      if (s.round++ === 24) finish(s, -1, 'No correct guess')
    },
  },
)
register(
  'order',
  'Silent Order',
  'Deduction',
  'A secret sequence contains 1–5 once each. Build a guess by choosing digits. Each guess reveals how many are in the correct position. Deduce the order within eight attempts.',
  {
    setup(s) {
      s.seq = shuffle(arr(5))
      s.buffer = []
    },
    view(s) {
      return {
        hint: 'Attempt ' + s.round + ' / 8',
        strip: seq(5, (j) => ({ text: s.buffer[j] || '·' })),
        actions: [
          ...arr(5)
            .filter((x) => !s.buffer.includes(x))
            .map((x) => act(x, x)),
          ...(s.buffer.length ? [act('reset', 'Clear')] : []),
        ],
      }
    },
    move(s, i, id) {
      if (id === 'reset') {
        s.buffer = []
        return
      }
      s.buffer.push(+id)
      if (s.buffer.length < 5) return
      let exact = s.buffer.filter((v, j) => s.seq[j] === v).length
      note(s, s.buffer.join(' ') + '   ·   ' + exact + ' exact')
      s.score[0] = Math.max(s.score[0], exact)
      if (exact === 5 || s.round === 8) finish(s, exact === 5 ? 0 : 1, 'Sequence   ' + s.seq.join('  '))
      else {
        s.buffer = []
        s.round++
      }
    },
  },
  { solo: true },
)
register(
  'ledger',
  'The Ledger',
  'Strategy',
  'Claim one tile per turn for its value. Your opponent must then play on the same row or column if possible. Scores above 25 bust. After four picks each, the closest to 25 without going over wins. Two busts draw.',
  {
    setup(s) {
      s.b = shuffle(seq(25, (j) => (j % 9) + 1))
    },
    view(s) {
      let a = seq(25).filter((k) => s.b[k] > 0),
        l = a.filter((k) => k % 5 === s.last % 5 || Math.floor(k / 5) === Math.floor(s.last / 5))
      return {
        hint: 'Stop at 25  ·  ' + Math.ceil(s.round / 2) + ' of 4',
        ...grid(
          5,
          s.b.map((v) => v || '×'),
          l.length ? l : a,
          { [s.last]: { lit: true } },
        ),
      }
    },
    move(s, i, id) {
      s.score[i] += s.b[id]
      s.last = +id
      s.b[id] = 0
      s.turn = 1 - i
      if (s.round++ === 8) {
        let [a, b] = s.score.map((v) => (v <= 25 ? v : 0))
        finish(s, a === b ? -1 : +(b > a))
      }
    },
  },
)
register(
  'cube',
  'The Rolling Die',
  'Spatial',
  'Roll right or down from the top left to the opposite corner in eight steps. Both players choose in secret. Your die is light. The dark die belongs to your rival. Each die shows its top, north and east faces. Roll right to lift the opposite of east. Roll down to lift north. Opposite faces add to seven. Each roll scores the new top face. Gold squares double it. A dark dot marks a possible meeting. On the same square, the lower face takes both scores. On equal faces, each keeps their own. You always meet at the finish. Highest total wins.',
  {
    setup(s) {
      const [a, b, x, y] = pick(cubeDeals)
      s.course = { at: [0, 0], dice: dice(2) === 1 ? [x, y] : [y, x], gold: [a, b] }
      s.turn = -1
    },
    view(s, i) {
      if (s.course) {
        const seats = [i, 1 - i]
        const at = seats.map((j) => s.course.at[j])
        const dice = seats.map((j) => s.course.dice[j])
        const gold = s.course.gold
        const faces = dice.map(dieFaces)
        const pips = (j) => '⚀⚁⚂⚃⚄⚅'[faces[j][0] - 1]
        const label = ([u, n, e]) => 'top ' + u + ', north ' + n + ', east ' + e
        const cells = seq(25, (k) => {
          if (k === at[0]) return pips(0) + (k === at[1] ? pips(1) : '')
          if (k === at[1]) return 'R' + pips(1)
          if (gold.includes(k)) return '×2'
          if (k === 24) return '⚑'
          return ''
        })
        return {
          of: 8,
          hint: 'Your die, ' + label(faces[0]) + '. Rival die, ' + label(faces[1]) + '.',
          course: { at, dice, gold },
          ruling: s.ruling,
          ...grid(5, cells, [], { [at[0]]: { lit: true } }),
          actions: courseMoves(s.course, i).map(({ at: k }) =>
            act(k, k === at[0] + 1 ? 'Right' : 'Down', 'cell'),
          ),
        }
      }
      // Older saved games have one die and two consecutive solo runs.
      const [u, n, e] = s.faces,
        k = s.pos
      return {
        previousRules:
          'Roll a cube from the top left to the opposite corner. Each face is numbered and opposite faces sum to seven. Score the upward face after each roll. You can only roll right or down. Both players take the same course. Higher sum wins.',
        faces: [u, n, e],
        hint: 'Top ' + u + '   ·   North ' + n + '   ·   East ' + e,
        ...grid(
          5,
          seq(25, (j) => (j === k ? '⚀⚁⚂⚃⚄⚅'[u - 1] : j === 24 ? '⚑' : '')),
          cardinal(k, 5).filter((j) => j > k),
          { [k]: { lit: true } },
        ),
      }
    },
    resolve(s, moves) {
      const at = moves.map(Number)
      const next = at.map((k, i) => courseMoves(s.course, i).find((n) => n.at === k))
      const shown = next.map((n) => n.top)
      const gold = s.course.gold
      const gain = rollGain(at, shown, gold)
      s.course = { at, dice: next.map((n) => n.code), gold }
      for (let i = 0; i < 2; i++) s.score[i] += gain[i]
      s.ruling = { v: 1, round: s.round, shown, at, gold, gain }
      if (at[0] === at[1]) {
        const win = Number(gain[1] > gain[0])
        note(
          s,
          cellName(at[0], 5) +
            '  ·  ' +
            (shown[0] === shown[1] ? 'Both +' + gain[0] : seatLabel(win) + ' takes ' + gain[win]),
        )
      } else note(s, gain.map((value, j) => seatLabel(j) + ' +' + value).join('  ·  '))
      if (s.round === 8) finish(s)
      else s.round++
    },
    move(s, i, id) {
      const [u, n, e] = s.faces
      s.faces = +id === s.pos + 1 ? [7 - e, n, u] : [n, 7 - u, e]
      s.score[i] += s.faces[0]
      s.pos = +id
      if (s.pos === 24) {
        if (!i) {
          s.pos = 0
          s.faces = [1, 2, 3]
          s.turn = 1
          s.round++
        } else finish(s)
      }
    },
  },
)
register(
  'bound',
  'Gold Standard',
  'Auction',
  'Bid 0–4 from 12 coins. High bid takes the lot and pays the difference. A tie splits the lot and each pays their bid. After six sales, add saved coins to twice your smallest color total. Highest score wins.',
  {
    setup(s) {
      s.turn = -1
      // Even lots have two equal shares. An older saved table still
      // discards tied lots and charges the full winning bid.
      s.splitLots = true
      s.lots = shuffle(seq(6, (k) => [k % 3, 2 + 2 * dice(3)]))
      s.score = [12, 12]
      s.coins = [12, 12]
      s.cache = [
        [0, 0, 0],
        [0, 0, 0],
      ]
    },
    view(s, i) {
      const stakes = s.drawSeat == null ? 0 : s.drawSeat === i ? 1 : -1
      return {
        ...(stakes ? { stakes } : {}),
        ...(s.splitLots
          ? { splitLots: true }
          : {
              previousRules:
                'Build a personal cache by bidding 0–4 coins from a supply of 12. Only the high bidder pays. Equal bids discard the lot. At the end of six sales, score twice your smallest collection of red, blue or yellow plus the coins you saved.',
            }),
        of: 6,
        holdings: [...s.cache[i]],
        hint: 'Red / Blue / Yellow   ·   ' + s.cache[i].join('  /  '),
        strip: s.lots.map(([j, v], k) => ({
          text: 'RBY'[j] + v,
          lit: !s.over && k === s.round - 1,
          done: s.over || k < s.round - 1,
        })),
        prompt:
          'Your coins  ' +
          s.coins[i] +
          '  ·  Rival  ' +
          s.coins[1 - i] +
          (stakes > 0 ? ' · Draw advances you' : stakes < 0 ? ' · Must win' : ''),
        actions: seq(Math.min(4, s.coins[i]) + 1, (k) => act(k, k)),
      }
    },
    resolve(s, m) {
      let [j, v] = s.lots[s.round - 1],
        w = +(+m[1] > +m[0])
      const tied = m[0] === m[1]
      const price = s.splitLots && !tied ? Math.abs(m[0] - m[1]) : +m[w]
      if (!tied) {
        s.cache[w][j] += v
        s.coins[w] -= price
      } else if (s.splitLots) {
        for (let seat = 0; seat < 2; seat++) {
          s.cache[seat][j] += v / 2
          s.coins[seat] -= price
        }
      }
      s.score = s.coins.map((c, i) => c + 2 * Math.min(...s.cache[i]))
      if (s.splitLots) {
        const lot = 'RBY'[j] + v + '   ·   '
        const result = tied
          ? 'Split ' + v / 2 + ' each for ' + price
          : seatLabel(w) + ' won ' + m[w] + '–' + m[1 - w] + ' for ' + price
        note(s, lot + result + (price === 1 ? ' coin' : ' coins'))
      } else note(s, 'Bids   ' + m.join('  ·  '))
      if (s.round === 6) finish(s)
      else s.round++
    },
  },
)
register(
  'route',
  'Star Chart',
  'Navigation',
  'Reach the lower right in 12 steps. Follow the number on your current square exactly, horizontally or vertically. Land precisely on the star. Choose Undo to retrace a step.',
  {
    setup(s) {
      s.b = seq(36, (j) =>
        dice(Math.min(4, Math.max(j % 6, 5 - (j % 6), Math.floor(j / 6), 5 - Math.floor(j / 6)))),
      )
      s.trace = [0]
      let k = 0
      while (k !== 35) {
        let d = k % 6 === 5 ? 6 : k >= 30 ? 1 : pick([1, 6]),
          steps = dice(d === 1 ? 5 - (k % 6) : 5 - Math.floor(k / 6))
        s.b[k] = steps
        k += steps * d
      }
    },
    view(s) {
      let k = s.trace.at(-1),
        d = s.b[k]
      return {
        hint: 'Move ' + d + ' spaces  ·  ' + (13 - s.trace.length) + ' steps left',
        ...grid(
          6,
          s.b.map((v, j) => (j === 35 ? '★' : v)),
          seq(36).filter((j) =>
            j % 6 === k % 6
              ? Math.abs(j - k) === 6 * d
              : Math.floor(j / 6) === Math.floor(k / 6) && Math.abs(j - k) === d,
          ),
          { [k]: { lit: true } },
        ),
        actions: [
          ...seq(36)
            .filter((j) =>
              j % 6 === k % 6
                ? Math.abs(j - k) === 6 * d
                : Math.floor(j / 6) === Math.floor(k / 6) && Math.abs(j - k) === d,
            )
            .map((j) => act(j, j + 1, 'cell')),
          ...(k || s.trace.length > 1 ? [act('undo', 'Undo')] : []),
        ],
      }
    },
    move(s, i, id) {
      if (id === 'undo') s.trace.pop()
      else s.trace.push(+id)
      s.score[0] = s.trace.length - 1
      if (+id === 35 || s.trace.length === 13) finish(s, +id === 35 ? 0 : 1, s.score[0] + ' steps')
    },
  },
  { solo: true },
)
register(
  'fence',
  'The Last Fence',
  'Territory',
  'Alternate drawing one edge. Complete a square to claim it and move again. A double closure earns two squares. Most claimed squares wins when all edges are drawn.',
  {
    setup(s) {
      s.b = seq(49, (j) => (j % 2 ? '' : Math.floor(j / 7) % 2 ? ' ' : '•'))
    },
    view(s, i) {
      return {
        hint: 'Claim squares with ' + ['○', '●'][i],
        ...grid(
          7,
          s.b,
          seq(49).filter((k) => s.b[k] === ''),
        ),
      }
    },
    move(s, i, id) {
      let j = +id,
        h = Math.floor(j / 7) % 2 === 0
      s.b[j] = h ? '━' : '┃'
      let n = 0
      for (let k of cardinal(j, 7))
        if (s.b[k] === ' ' && cardinal(k, 7).every((x) => s.b[x] !== '')) {
          s.b[k] = ['○', '●'][i]
          s.score[i]++
          n++
        }
      if (!n) s.turn = 1 - i
      if (!s.b.includes('')) finish(s)
      else s.round++
    },
  },
)
register(
  'constellation',
  'Constellation',
  'Cooperative',
  'The stars can start in different places. The first player joins the suns, then the second joins the moons. Starting at the highlighted star, move one square up, down, left or right. Paths cannot cross or share a square. Empty spaces are allowed. A trapped star ends the attempt.',
  {
    setup(s) {
      s.b = seq(25, () => '')
      const [a, b, c, d] = pick(starDeals)
      s.b[a] = s.b[b] = '☀'
      s.b[c] = s.b[d] = '☽'
      s.pos = a
    },
    legal(s) {
      const goal = starEnds(s.b)[s.turn ? 3 : 1]
      return cardinal(s.pos, 5).filter((j) => !s.b[j] || j === goal)
    },
    view(s) {
      const ends = starEnds(s.b)
      const i = 2 * s.turn
      return {
        hint:
          (s.turn ? 'Moons' : 'Suns') +
          '  ·  ' +
          cellName(ends[i], 5) +
          ' to ' +
          cellName(ends[i + 1], 5),
        ...grid(5, s.b, this.legal(s), { [s.pos]: { lit: true } }),
      }
    },
    move(s, i, id) {
      let j = +id
      s.pos = j
      s.score[i]++
      const [, sun, start, moon] = starEnds(s.b)
      if (j === moon) return finish(s, 0, 'Both paths complete')
      if (j === sun) {
        s.turn = 1
        s.pos = start
      } else s.b[j] = ['○', '●'][i]
      if (!this.legal(s).length) finish(s, 1, 'A star was trapped')
    },
  },
  { coop: true },
)
