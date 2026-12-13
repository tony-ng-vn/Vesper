import { cellName } from '../public/patterns.js'
import {
  register,
  seq,
  pick,
  shuffle,
  sum,
  act,
  grid,
  finish,
  note,
  seatLabel,
  active,
} from './engine.js'
import { openFive } from '../public/deduction.js'
const tokens = ['○', '●']
const pos = (i, n) => [i % n, Math.floor(i / n)]
function next(i, n, x, y) {
  let [a, b] = pos(i, n)
  return a + x < 0 || a + x >= n || b + y < 0 || b + y >= n ? -1 : i + x + y * n
}
const dirs = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]
const nearby = (i, n, diagonal = false) =>
  dirs
    .slice(0, diagonal ? 4 : 2)
    .flatMap(([x, y]) => [next(i, n, x, y), next(i, n, -x, -y)])
    .filter((t) => t >= 0)
function free(s) {
  const slots = []
  for (let k = 0; k < s.b.length; k++) if (s.b[k] < 0) slots.push(k)
  return slots
}
function run(b, n, i, p) {
  return Math.max(
    ...dirs.map(
      ([x, y]) =>
        1 +
        sum(
          [-1, 1].map((k) => {
            let j = i,
              count = 0
            while ((j = next(j, n, k * x, k * y)) >= 0 && b[j] === p) count++
            return count
          }),
        ),
    ),
  )
}
const earlierLines = {
  five: 'Alternate placing stones on empty spaces. Five or more in a straight line, including diagonals, wins. A full board without a line is a draw. Scores show the longest line.',
  blind:
    'Play five in a line on a 9 × 9 board. Sigils hide ownership after placement. Remember who played where. Diagonals and overlines count. Highest run is shown. A full board draws.',
  stack:
    'Connect four visible stones on a 5 × 5 board. You can cover an enemy stone, up to a height of three. Numbers show stack height. Diagonals count. No moves left means a draw.',
}
function lineGame(n, goal, kind = 'five') {
  const protectedTop = (s, k) => s.stackGuard && k === s.last && s.stack[k]?.length === 2
  const available = (s, i, k) =>
    kind === 'stack' ? s.stack[k].length < 3 && s.b[k] !== i && !protectedTop(s, k) : s.b[k] < 0
  return {
    setup(s) {
      s.b = seq(n * n, () => -1)
      s.last = -1
      s.stack = s.b.map(() => [])
      if (kind === 'stack') s.stackGuard = 2
      else s.earlyDraw = true
      s.tint = seq(n * n, () => pick(['◆', '✦', '✤', '✧']))
    },
    view(s, i) {
      const actions = []
      const playing = active(s, i)
      const hidden = kind === 'blind' && !s.over
      const cells = s.b.map((p, j) => {
        if (playing && available(s, i, j)) actions.push(act(j, j + 1, 'cell'))
        const text =
          p < 0 ? '' : hidden ? s.tint[j] : tokens[p] + (kind === 'stack' ? s.stack[j].length : '')
        return { text, id: String(j) }
      })
      if (s.last >= 0) cells[s.last].lit = true
      return {
        ...(!s.stackGuard && !s.earlyDraw ? { previousRules: earlierLines[kind] } : {}),
        ...(s.stackGuard ? { stackGuard: s.stackGuard } : {}),
        hint:
          s.earlyDraw && s.over
            ? s.summary
            : 'You play ' +
              tokens[i] +
              (protectedTop(s, s.last) && !s.over
                ? '  ·  ' + cellName(s.last, n) + ' protected'
                : '  ·  Connect ' + goal + ' in a line'),
        cols: n,
        cells,
        actions,
      }
    },
    move(s, i, id) {
      let k = +id
      s.b[k] = i
      s.last = k
      s.stack[k].push(i)
      const move =
        s.stackGuard && s.stack[k].length > 1
          ? s.stack[k].length === 3
            ? ' locked '
            : ' covered '
          : ' played '
      note(s, seatLabel(i) + move + cellName(k, n))
      s.score[i] = Math.max(s.score[i], run(s.b, n, k, i))
      if (s.score[i] >= goal) return finish(s, i, goal + ' in a row')
      if (s.earlyDraw && !openFive(s.b, n, 1 - i)) return finish(s, -1, 'Neither side can make five')
      s.turn = 1 - i
      s.round++
      if (!s.earlyDraw && !s.b.some((_, k) => available(s, s.turn, k)))
        finish(s, -1, 'No legal spaces remain')
    },
  }
}
register(
  'five',
  'Gomoku',
  'Strategy',
  'Place one stone per turn on an empty square. Five or more in a straight line wins, including diagonals. Scores show the longest runs. If neither side can still make five, the game draws regardless of score.',
  lineGame(11, 5),
)
register(
  'blind',
  'Veiled Five',
  'Memory',
  'Take turns on a 9 × 9 board. Sigils hide ownership. Remember who played where. Five or more in a straight line wins, including diagonals. Scores show the longest runs. If neither side can still make five, the game draws regardless of score.',
  lineGame(9, 5, 'blind'),
)
register(
  'stack',
  'High Ground',
  'Strategy',
  'Connect four visible stones in a row on a 5 × 5 board. Diagonals count. Place a stone on an empty square or cover a rival stone. A new second layer is protected for one reply. A third layer locks that square for good. Numbers show height. Scores show the longest line so far. With no legal move, the game draws.',
  lineGame(5, 4, 'stack'),
)
function territory(kind, n) {
  const links = seq(n * n, (k) => nearby(k, n))
  function allowed(s, i) {
    if (kind === 'trail' && s.head[i] != null) return links[s.head[i]].filter((t) => s.b[t] < 0)
    return free(s)
  }
  return {
    setup(s) {
      s.b = seq(n * n, () => -1)
      s.head = []
      s.value = shuffle(seq(n * n, (j) => (j % 5) + 1))
      // Only fresh games use the new house rule. Existing matches keep
      // the scores and missing marker they had when last saved.
      if (kind === 'walls') {
        s.wallCredit = true
        s.score[1] = 1
      }
      s.reserve = [2, 2]
    },
    view(s, i) {
      return {
        ...(kind === 'walls'
          ? s.wallCredit
            ? { wallCredit: true }
            : {
                previousRules:
                  'Alternate claiming tiles for their value. The highest free tile sharing an edge also closes. Ties go east, west, south, then north. In this earlier game closed tiles score nothing. Highest total wins.',
              }
          : {}),
        hint:
          'You play ' +
          tokens[i] +
          '  ·  ' +
          {
            garden: 'Surround bonus +2',
            trail: 'Extend your path',
            walls: s.wallCredit ? 'Your rival scores the wall' : 'Walls score nothing',
            orbit: 'Capture by flanking',
          }[kind],
        ...grid(
          n,
          s.b.map((p, j) => (p < 0 ? s.value[j] : p === 2 ? '×' : tokens[p])),
          allowed(s, i),
          Object.fromEntries(s.head.map((j, i) => [j, { lit: true }])),
        ),
      }
    },
    move(s, i, id) {
      let k = +id
      s.b[k] = i
      s.head[i] = k
      let adj = links[k]
      s.score[i] += s.value[k]
      if (kind === 'garden') s.score[i] += 2 * adj.filter((t) => s.b[t] === i).length
      if (kind === 'walls') {
        let j = adj.filter((t) => s.b[t] === -1).sort((a, b) => s.value[b] - s.value[a])[0]
        if (j != null) {
          s.b[j] = 2
          if (s.wallCredit) s.score[1 - i] += s.value[j]
        }
        if (s.wallCredit) {
          const claim = tokens[i] + ' ' + cellName(k, n) + ' +' + s.value[k]
          const wall =
            j == null ? 'No wall' : tokens[1 - i] + ' wall ' + cellName(j, n) + ' +' + s.value[j]
          note(s, claim + '  ·  ' + wall)
        }
      }
      if (kind === 'orbit')
        for (let j of adj)
          if (s.b[j] === 1 - i && s.b[2 * j - k] === i && links[j].includes(2 * j - k)) {
            s.b[j] = i
            s.score[i] += s.value[j]
            s.score[1 - i] -= s.value[j]
          }
      s.turn = 1 - i
      s.round++
      if (!allowed(s, s.turn).length) s.turn = i
      if (
        !allowed(s, s.turn).length ||
        s.round >= (kind === 'garden' ? 17 : kind === 'trail' ? 25 : 100)
      )
        finish(s)
    },
  }
}
for (let [id, label, goal] of [
  [
    'garden',
    'Cloister Garden',
    'Each friendly orthogonal neighbour adds two bonus points. Stop after eight turns each.',
  ],
  [
    'walls',
    'Ramparts',
    'Under the house rule the second player starts with 1 point. Your rival scores the highest free tile sharing an edge with your choice. That tile becomes a wall. Break ties east, west, south, then north.',
  ],
  [
    'trail',
    'Pilgrim’s Path',
    'After your first step, move only to an orthogonal neighbour of your last tile. Blocked players pass. Stop after 24 moves or when both are stuck.',
  ],
  [
    'orbit',
    'Meridian',
    'Flank a single opposing piece between two of yours horizontally or vertically to steal its value.',
  ],
])
  register(
    id,
    label,
    'Territory',
    'Alternate claiming numbered tiles for their value. ' +
      goal +
      ' The highest total wins when play stops or no tiles remain.',
    territory(id, id === 'orbit' ? 5 : 6),
  )
const mills = []
for (let r = 0; r < 24; r += 8)
  for (let j = 0; j < 8; j += 2) mills.push([r + j, r + j + 1, r + ((j + 2) % 8)])
for (let j = 1; j < 8; j += 2) mills.push([j, j + 8, j + 16])
const dots = seq(24, (i) => {
  let l = Math.floor(i / 8),
    u = 6 - l
  return [l, 3, u, u, u, 3, l, l][i % 8] + 7 * [l, l, l, 3, u, u, u, 3][i % 8]
})
const millLinks = (k) =>
  [
    ...new Set(mills.flatMap((m) => m.flatMap((v, a) => (v === k ? [m[a - 1], m[a + 1]] : [])))),
  ].filter((v) => v != null)
const inMill = (s, p, k) => mills.some((m) => m.includes(k) && m.every((a) => s.b[a] === p))
function mover(goat) {
  // The board graph never changes. Use the same links for the visible
  // lines and the move rules, and copy any edge exported to a seat.
  const points = goat ? seq(25) : dots
  const cols = goat ? 5 : 7
  const pieces = goat ? ['♙', '♜'] : tokens
  // Only 24 squares of the printed Morris board are intersections.
  const slots = seq(cols * cols, (k) => points.indexOf(k))
  const links = points.map((_, k) => (goat ? nearby(k, 5, k % 2 === 0) : millLinks(k)))
  const connections = goat
    ? links.flatMap((edges, i) => edges.filter((j) => j > i).map((j) => [i, j]))
    : mills.map((m) => [dots[m[0]], dots[m[2]]])

  function dest(s, i, k) {
    if (!goat && s.score[i] === 3) return free(s)
    const destinations = []
    for (const j of links[k]) {
      if (s.b[j] === -1) destinations.push(j)
      else if (goat && i === 1 && s.b[j] === 0) {
        const beyond = 2 * j - k
        if (s.b[beyond] === -1 && links[j].includes(beyond)) destinations.push(beyond)
      }
    }
    return destinations
  }
  function legal(s, i) {
    if (s.take) {
      let enemies = seq(24).filter((j) => s.b[j] === 1 - i),
        a = enemies.filter((j) => !inMill(s, 1 - i, j))
      return a.length ? a : enemies
    }
    if (s.reserve[i]) return free(s)
    if (s.from != null) return dest(s, i, s.from)
    return seq(s.b.length).filter((j) => s.b[j] === i && dest(s, i, j).length)
  }
  return {
    setup(s) {
      s.b = seq(goat ? 25 : 24, () => -1)
      s.reserve = goat ? [20, 0] : [9, 9]
      s.quiet = 0
      if (goat) for (let a of [0, 4, 20, 24]) s.b[a] = 1
    },
    view(s, i) {
      const state = s.take
        ? 'Remove an enemy'
        : s.reserve[i]
          ? 'Place from reserve (' + s.reserve[i] + ')'
          : s.from != null
            ? 'Select destination'
            : 'Choose a piece'
      const cells = slots.map((j, k) => {
        const id = String(k)
        if (j === -1) return { text: '', id }
        const text = s.b[j] < 0 ? '·' : pieces[s.b[j]]
        return { text, id, lit: !s.over && j === s.from }
      })
      const actions = []
      if (active(s, i)) {
        for (const j of legal(s, i)) actions.push(act(points[j], points[j] + 1, 'cell'))
        if (s.from != null) actions.push(act('back', 'Change piece'))
      }
      return {
        cols,
        cells,
        actions,
        reserve: [...s.reserve],
        // Return mutable copies of the static graph so a view cannot
        // mutate another caller's available lines.
        lines: connections.map((edge) => [edge[0], edge[1]]),
        hint: s.over ? s.summary : (goat ? ['Goats ♙', 'Tigers ♜'][i] : tokens[i]) + ' · ' + state,
      }
    },
    move(s, i, id) {
      if (id === 'back') {
        s.from = null
        return
      }
      const k = slots[+id]
      if (s.take) {
        s.b[k] = -1
        s.score[1 - i]--
        s.take = false
        s.quiet = 0
      } else {
        if (s.reserve[i]) {
          s.reserve[i]--
          s.score[i]++
        } else if (s.from == null) {
          s.from = k
          return
        } else {
          const captured = goat && !links[s.from].includes(k)
          if (captured) {
            s.b[(s.from + k) / 2] = -1
            s.score[1]++
            s.score[0]--
          }
          s.b[s.from] = -1
          s.from = null
          s.quiet = captured ? 0 : s.quiet + 1
        }
        s.b[k] = i
        if (goat && s.score[1] === 5) return finish(s, 1, 'Five goats captured')
        if (!goat && inMill(s, i, k) && s.score[1 - i]) {
          s.take = true
          return
        }
      }
      s.turn = 1 - i
      s.round++
      if ((!goat && !s.reserve[s.turn] && s.score[s.turn] < 3) || !legal(s, s.turn).length)
        finish(s, i, 'Opponent cannot continue')
      else if (s.quiet >= 60 || s.round > 180) finish(s, -1, 'Move limit reached')
    },
  }
}
register(
  'mill',
  'Nine Men’s Morris',
  'Classic',
  'Place nine stones each on the intersections. Three on a connected line forms a mill. Remove one opposing stone outside a mill, or any if all are protected. Then move along a line. With three stones you may fly anywhere. Reduce the other side to two or block it to win. A draw follows 60 quiet moves or 180 turns.',
  mover(false),
)
register(
  'goats',
  'Bagh-Chal',
  'Classic',
  'Goats place all twenty before moving. Tigers start in the corners. Move one step along a line, or jump a single goat along a line to capture it as a tiger. Capture five to win. Goats win by trapping all tigers. Sixty moves without capture or 180 turns draws.',
  mover(true),
)
register(
  'tour',
  'Knight’s Tour',
  'Solo puzzle',
  'Visit all 25 tiles exactly once. Start anywhere. Each step moves two squares in one direction and one at a right angle. If you get stuck, the run ends.',
  {
    setup(s) {
      s.b = seq(25, () => -1)
    },
    legal(s) {
      return free(s).filter(
        (j) =>
          s.last == null ||
          Math.hypot((j % 5) - (s.last % 5), Math.floor(j / 5) - Math.floor(s.last / 5)) ===
            Math.sqrt(5),
      )
    },
    view(s) {
      return {
        hint: 'Visited ' + s.score[0] + ' of 25',
        ...grid(
          5,
          s.b.map((p) => (p < 0 ? '' : p)),
          this.legal(s),
          { [s.last]: { lit: true } },
        ),
      }
    },
    move(s, i, id) {
      s.last = +id
      s.b[id] = ++s.score[0]
      if (!this.legal(s).length)
        finish(s, s.score[0] === 25 ? 0 : 1, s.score[0] + ' / 25 tiles visited')
    },
  },
  { solo: true },
)
