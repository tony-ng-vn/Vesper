import { cellName, oracleTests } from '../public/patterns.js'
import { starEnds } from '../public/stars.js'
import { starDeals } from './star-deals.js'
// Additional rooms use the same server-authoritative contract as the central arena.
import { register, seq, pick, shuffle, dice, act, sum, grid, finish, note } from './engine.js'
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
  'You each get five digits and a target. Pick a digit, then operations and unused digits. Calculate strictly left to right. You may bank after three digits. Closest to the target wins a point, ties score nothing. Play three rounds.',
  {
    setup(s) {
      s.target = 10 + dice(37)
      s.h = seq(2, () => seq(5, () => dice(9)))
      s.val = [null, null]
      s.op = ''
      s.used = []
    },
    view(s, i) {
      let a = s.h[i],
        choosing = i === s.turn && a.length !== 5 && !s.op
      return {
        hint: 'Target ' + s.target + '  ·  Total ' + (s.val[i] ?? '—') + ' ' + s.op,
        strip: a.map((v) => ({ text: v })),
        actions: choosing
          ? [...['+', '−', '×'].map((v) => act(v, v)), ...(a.length <= 2 ? [act('bank', 'Bank')] : [])]
          : a.map((v, k) => act(k, v)),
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
      let [a, b] = s.val.map((v) => Math.abs(s.target - v))
      if (a !== b) s.score[+(a > b)]++
      note(s, 'Target ' + s.target + '  ·  ' + s.val.join(' versus '))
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
  'Roll a cube from the top left to the opposite corner. Each face is numbered and opposite faces sum to seven. Score the upward face after each roll. You can only roll right or down. Both players take the same course. Higher sum wins.',
  {
    setup(s) {
      s.pos = 0
      s.faces = [1, 2, 3]
    },
    view(s) {
      let [u, n, e] = s.faces,
        k = s.pos
      return {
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
    move(s, i, id) {
      let [u, n, e] = s.faces
      s.faces = +id === s.pos + 1 ? [7 - e, n, u] : [n, 7 - u, e]
      s.score[i] += s.faces[0]
      s.pos = +id
      if (s.pos === 24) {
        if (!i) {
          this.setup(s)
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
          : s.names[w] + ' won ' + m[w] + '–' + m[1 - w] + ' for ' + price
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
