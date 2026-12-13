import { harvestAgain, pitAt, sowSeeds } from '../public/granary.js'
import { cellName, lineTotals } from '../public/patterns.js'
import { seq, dice, register, act, shuffle, pick, sum, note, grid, finish, seatLabel } from './engine.js'
const symbols = ['♠', '◆', '♣', '★', '☀', '☽', '✚', '▲']
const set = (n, f) => seq(n, () => f())
function question(id, title, genre, rules, generator) {
  register(
    id,
    title,
    genre,
    rules +
      ' Both answer privately. Each correct answer earns 1 point. Play five questions. Highest score wins.',
    {
      setup(s) {
        s.turn = -1
        this.deal(s)
      },
      deal(s) {
        let [hint, n, cells, answer, choices, memory] = generator()
        s.q = {
          hint,
          cols: n,
          cells: cells.map((text) => ({ text })),
          actions: shuffle(choices).map((v) => act(v, v)),
          memorize: memory,
        }
        s.answer = String(answer)
      },
      view(s) {
        return { ...s.q, of: 5 }
      },
      resolve(s, m) {
        m.forEach((a, i) => {
          if (a === s.answer) s.score[i]++
        })
        note(s, 'Answer  ' + s.answer + '    /    ' + m.join('  ·  '))
        if (s.round === 5) finish(s)
        else {
          s.round++
          this.deal(s)
        }
      },
    },
  )
}
function numbers(answer, count = 6) {
  const start = answer - dice(Math.min(answer + 1, count)) + 1
  return seq(count, (i) => start + i)
}
question(
  'rect',
  'The Census',
  'Counting',
  'Count all axis-aligned rectangles whose values sum to the target. Single squares and overlapping rectangles count.',
  () => {
    let b = set(16, () => dice(6)),
      p = dice(8) + 3,
      total = 0
    for (let l = 0; l < 4; l++)
      for (let t = 0; t < 4; t++)
        for (let r = l; r < 4; r++)
          for (let d = t; d < 4; d++) {
            let a = b.filter(
              (_, i) => i % 4 >= l && i % 4 <= r && Math.floor(i / 4) >= t && Math.floor(i / 4) <= d,
            )
            if (sum(a) === p) total++
          }
    return ['How many rectangles total ' + p + '?', 4, b, total, numbers(total, 8)]
  },
)
question(
  'cubes',
  'The Quarry',
  'Spatial',
  'Each square shows a column height. Count all cubes including hidden cubes below the top layer.',
  () => {
    let b = set(16, () => dice(5) - 1),
      v = sum(b)
    return ['Count all cubes', 4, b, v, numbers(v)]
  },
)
question(
  'flags',
  'The Embassy',
  'Knowledge',
  'Match a country flag to its country. Each group of signals changes every round.',
  () => {
    let options = shuffle([
      '🇰🇷 Korea',
      '🇬🇭 Ghana',
      '🇱🇻 Latvia',
      '🇳🇵 Nepal',
      '🇹🇭 Thailand',
      '🇪🇪 Estonia',
      '🇩🇰 Denmark',
      '🇱🇷 Liberia',
      '🇸🇮 Slovenia',
      '🇸🇰 Slovakia',
      '🇮🇩 Indonesia',
      '🇵🇱 Poland',
      '🇸🇬 Singapore',
      '🇧🇪 Belgium',
      '🇮🇪 Ireland',
      '🇮🇹 Italy',
      '🇨🇦 Canada',
      '🇵🇪 Peru',
    ])
      .slice(0, 6)
      .map((a) => a.split(' '))
    return [
      'Which country flies this flag?',
      1,
      [options[0][0]],
      options[0][1],
      options.map((a) => a[1]),
    ]
  },
)
question(
  'word',
  'Anagram Hall',
  'Wordplay',
  'Rearrange the letters to make one of the listed words.',
  () => {
    let opts = shuffle([
      'PALACE',
      'SCROLL',
      'CELLAR',
      'WISDOM',
      'PRISON',
      'LETTER',
      'MARBLE',
      'COPPER',
      'THRONE',
      'BANNER',
      'BRIDGE',
      'SILVER',
      'SECRET',
      'CARPET',
      'GARDEN',
      'LOCKET',
      'CIPHER',
      'VIOLET',
      'VELVET',
      'CANDLE',
      'CASTLE',
      'CHAINS',
      'COFFER',
      'CIRCLE',
      'COLUMN',
      'CROWNS',
      'ORACLE',
      'MIRROR',
      'REASON',
      'RIDDLE',
    ])
    return ['Unscramble the word', 3, shuffle(opts[0]), opts[0], opts.slice(0, 6)]
  },
)
question(
  'sum',
  'Sum of Stars',
  'Arithmetic',
  'Count three consecutive numbers in any straight line that add up to the target. Each segment counts once in any orientation.',
  () => {
    let b = set(16, () => dice(9)),
      lines = lineTotals(b)
    let t = pick(lines),
      answer = lines.filter((n) => n === t).length
    return ['How many lines of three make ' + t + '?', 4, b, answer, numbers(answer)]
  },
)
question(
  'pyramid',
  'Keystone',
  'Arithmetic',
  'Each stone is the sum of the two touching it below. Solve the missing stone.',
  () => {
    let row = set(4, () => dice(9)),
      b = [...row]
    while (row.length > 1) {
      row = row.slice(1).map((v, i) => v + row[i])
      b.unshift(...row)
    }
    let j = pick([0, 1, 2, 3, 4, 5]),
      answer = b[j]
    b[j] = '?'
    return [
      'Find the keystone',
      7,
      [
        '',
        '',
        '',
        b[0],
        '',
        '',
        '',
        '',
        '',
        b[1],
        '',
        b[2],
        '',
        '',
        '',
        b[3],
        '',
        b[4],
        '',
        b[5],
        '',
        b[6],
        '',
        b[7],
        '',
        b[8],
        '',
        b[9],
      ],
      answer,
      numbers(answer),
    ]
  },
)
question(
  'scale',
  'Brass Balance',
  'Deduction',
  'Three pairs were weighed. Deduce the weight of the star from the readings.',
  () => {
    let [a, b, c] = set(3, () => dice(8))
    return [
      'What does ★ weigh?',
      3,
      ['★ + ◆', '=', a + b, '◆ + ▲', '=', b + c, '★ + ▲', '=', a + c],
      a,
      seq(8, (i) => i + 1),
    ]
  },
)
question(
  'mirror',
  'Looking Glass',
  'Spatial',
  'The left and right halves should reflect each other. Identify the row with a mismatch.',
  () => {
    let j = dice(6) - 1,
      b = seq(6, (i) => {
        let row = set(3, () => pick(symbols))
        let back = [...row].reverse()
        if (i === j) {
          // A fixed middle pair made four of the six columns irrelevant.
          const k = dice(3) - 1
          back[k] = pick(symbols.filter((t) => t !== back[k]))
        }
        return [...row, ...back]
      }).flat()
    return ['Which row breaks symmetry?', 6, b, j + 1, seq(6, (k) => k + 1)]
  },
)
question(
  'difference',
  'The Impostor',
  'Observation',
  'Find the one symbol that appears twice. All other symbols appear only once.',
  () => {
    let b = shuffle(symbols.slice(0, 7)),
      v = pick(b)
    return ['Find the repeated mark', 4, shuffle([...b, v]), v, b]
  },
)
question(
  'recall',
  'Lost Portraits',
  'Memory',
  'Memorize the sequence before turning it over. Remember which symbol was in the requested position, counting from one.',
  () => {
    let b = shuffle(symbols),
      j = dice(8) - 1
    return ['Which symbol was number ' + (j + 1) + '?', 0, [], b[j], symbols, b]
  },
)
question(
  'tower',
  'The Spire',
  'Arithmetic',
  'Evaluate from the bottom upward. Apply the operation on each new floor to the running total.',
  () => {
    let a = dice(6),
      b = dice(6),
      c = dice(3) + 1,
      d = dice(4),
      v = (a + b) * c - d
    return ['Climb from the bottom', 1, ['− ' + d, '× ' + c, '+ ' + b, a], v, numbers(v)]
  },
)
question(
  'magic',
  'Order of Nine',
  'Deduction',
  'Rows, columns and diagonals in this 3 × 3 magic square each sum to 15. Find the value under the question mark. Dots cover other tiles.',
  () => {
    let b = pick([
        [8, 1, 6, 3, 5, 7, 4, 9, 2],
        [2, 7, 6, 9, 5, 1, 4, 3, 8],
        [4, 3, 8, 9, 5, 1, 2, 7, 6],
        [6, 1, 8, 7, 5, 3, 2, 9, 4],
      ]),
      [j, l, k] = shuffle(seq(9)),
      v = b[j]
    b[j] = '?'
    b[l] = '·'
    b[k] = '·'
    return ['Complete the square', 3, b, v, seq(9, (i) => i + 1)]
  },
)
register(
  'pairs',
  'Twins',
  'Memory',
  'Turn over two tiles. Keep each matching pair for a point and another turn. On a miss both tiles are recorded briefly in the ledger and play passes. Most pairs wins.',
  {
    setup(s) {
      s.b = shuffle([...symbols, ...symbols])
      s.done = []
      s.peek = null
    },
    view(s) {
      return {
        hint: 'Find the matching pair',
        ...grid(
          4,
          s.b.map((v, i) => (s.done.includes(i) || s.peek === i ? v : '✧')),
          seq(16).filter((k) => !s.done.includes(k) && s.peek !== k),
          { [s.peek]: { lit: true } },
        ),
      }
    },
    move(s, i, id) {
      let k = +id
      if (s.peek == null) {
        s.peek = k
        return
      }
      let j = s.peek
      s.peek = null
      note(s, cellName(j, 4) + ' ' + s.b[j] + '  ·  ' + cellName(k, 4) + ' ' + s.b[k])
      if (s.b[j] === s.b[k]) {
        s.score[i]++
        s.done.push(j, k)
      } else s.turn = 1 - i
      if (s.done.length === 16 || ++s.round > 90) finish(s)
    },
  },
)
for (let [id, name, size] of [
  ['cipher', 'Cryptogram', 4],
  ['lock', 'Three Locks', 3],
])
  register(
    id,
    name,
    'Codebreaking',
    'Find the ' +
      size +
      '-digit code, using 1–6 ' +
      (size === 4 ? 'without repeats.' : 'with repeats allowed.') +
      ' Submit one digit at a time. After every guess, ● means right digit and position, ○ means correct digit elsewhere. Feedback is unordered. You have eight attempts.',
    {
      setup(s) {
        s.secret = size === 4 ? shuffle(seq(6, (i) => i + 1)).slice(0, size) : set(3, () => dice())
        s.guess = []
      },
      view(s) {
        return {
          hint: 'Attempt ' + s.round + ' / 8  ·  ● exact   ○ displaced',
          strip: seq(size, (i) => ({ text: s.guess[i] ?? '·' })),
          actions: [
            ...seq(6, (i) => i + 1)
              .filter((i) => size === 3 || !s.guess.includes(i))
              .map((v) => act(v, v)),
            ...(s.guess.length ? [act('undo', 'Undo')] : []),
          ],
        }
      },
      move(s, i, id) {
        if (id === 'undo') {
          s.guess.pop()
          return
        }
        s.guess.push(+id)
        if (s.guess.length !== size) return
        let exact = s.guess.filter((v, k) => s.secret[k] === v).length,
          count = sum(
            seq(6, (k) =>
              Math.min(...[s.guess, s.secret].map((a) => a.filter((v) => v === k + 1).length)),
            ),
          )
        note(s, s.guess.join(' ') + '   ' + ('●'.repeat(exact) + '○'.repeat(count - exact) || '—'))
        s.guess = []
        s.score[0] = Math.max(s.score[0], exact)
        if (exact === size || s.round === 8)
          finish(s, exact === size ? 0 : 1, 'The code was ' + s.secret.join(' '))
        else s.round++
      },
    },
    { solo: true },
  )
register(
  'sow',
  'The Granary',
  'Strategy',
  'Empty a pit. Sow clockwise around the edge, one seed per pit, starting in the next pit. Take every seed in the last pit you reach. Each player sows once per round. The lower total opens the next round. On a tie, switch starters. Highest score wins after six rounds or when the pits are empty.',
  {
    setup(s) {
      s.b = set(12, () => dice(4))
      s.harvestPick = 1
    },
    view(s, i) {
      const active = i === s.turn
      return {
        ...(s.harvestPick
          ? { harvestPick: s.harvestPick, of: 6 }
          : {
              previousRules:
                'Sow any occupied pit clockwise, one seed per pit. Start at the top left and follow the perimeter. Score the new number in your last pit, then empty it. Highest harvest after six turns apiece or an empty granary wins.',
            }),
        hint: !s.harvestPick
          ? 'Select a pit  ·  Sow clockwise'
          : s.harvestAgain
            ? (active ? 'You go again' : 'Rival goes again') + '  ·  Clockwise'
            : s.harvestPick === 1
              ? 'Round opener  ·  Sow clockwise'
              : s.round === 6
                ? 'Final pick  ·  Sow clockwise'
                : 'Second pick  ·  Sow clockwise',
        ...grid(
          4,
          pitAt.map((j) => s.b[j]),
          seq(16).filter((k) => s.b[pitAt[k]]),
        ),
      }
    },
    move(s, i, id) {
      const gain = sowSeeds(s.b, pitAt[+id])
      s.score[i] += gain
      if (!s.harvestPick) {
        s.turn = 1 - i
        if (sum(s.b) === 0 || s.round++ === 12) finish(s)
        return
      }
      const picked = seatLabel(i) + ' took ' + gain
      if (!sum(s.b) || (s.round === 6 && s.harvestPick === 2)) {
        note(s, picked)
        return finish(s)
      }
      const lead = s.score[i] - s.score[1 - i]
      s.harvestAgain = harvestAgain(s.round, s.harvestPick, lead)
      s.turn = s.harvestAgain ? i : 1 - i
      if (s.harvestPick === 1) {
        s.harvestPick = 2
        note(s, picked + '  ·  ' + seatLabel(s.turn) + ' replies')
      } else {
        s.harvestPick = 1
        s.round++
        const why = lead ? ' trails and opens' : ' opens on a tie'
        note(s, picked + '  ·  ' + seatLabel(s.turn) + why)
      }
    },
  },
)
const lanterns = seq(36)
register(
  'hunt',
  'Lantern Hunt',
  'Deduction',
  'Race to uncover a hidden lantern. Take turns searching. Every miss reveals the distance to the lantern measured in horizontal and vertical steps. The first to locate it wins.',
  {
    setup(s) {
      s.target = dice(36) - 1
      s.b = seq(36, () => '')
    },
    view(s) {
      return {
        hint: 'Find the lantern',
        ...grid(
          6,
          s.b,
          lanterns.filter((i) => s.b[i] === ''),
        ),
      }
    },
    move(s, i, id) {
      let k = +id
      s.b[k] = taxi(k, s.target) || '✹'
      if (k === s.target) {
        s.score[i] = 1
        finish(s, i, 'Lantern found')
      } else {
        s.turn = 1 - i
        s.round++
      }
    },
  },
)
function taxi(a, b, n = 6) {
  return Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))
}
for (let [id, name] of [
  ['maze', 'Labyrinth'],
  ['path', 'Thread of Gold'],
  ['relay', 'The Circuit'],
  ['eclipse', 'Eclipse'],
]) {
  let coop = id === 'relay',
    solo = id === 'maze',
    flip = id === 'eclipse' || coop
  register(
    id,
    name,
    flip ? 'Logic' : 'Pathfinding',
    flip
      ? (coop
          ? 'Work together. Alternate pressing tiles to extinguish all lights in 18 presses.'
          : 'Turn off every light in 15 presses.') +
          ' Each press flips that square and each orthogonal neighbour. Pressing twice cancels.'
      : solo
        ? 'Route the pawn from top left to bottom right. Move orthogonally through open spaces. Reach the exit within 16 steps.'
        : 'The pawn starts on a random square, with each checkerboard colour equally likely. Take turns extending one shared path into an adjacent unvisited space. No diagonal moves. Trap your opponent with no moves to win.',
    {
      setup(s) {
        s.n = flip ? 3 : 5
        s.pos = 0
        s.b = seq(s.n ** 2, () => 0)
        s.solution = shuffle(seq(9)).slice(0, 5)
        if (flip) {
          for (let v of s.solution) this.toggle(s, v)
        } else if (solo) {
          let k = 0
          for (let i of seq(25)) s.b[i] = Math.random() < 0.42 ? 1 : 0
          s.b[0] = 0
          while (k !== 24) {
            k += k % 5 === 4 ? 5 : k >= 20 ? 1 : pick([1, 5])
            s.b[k] = 0
          }
        } else {
          // A fixed corner always gives the second player a pairing strategy.
          // The 5×5 grid has 13 squares of one colour and 12 of the other.
          const colour = dice(2) - 1
          s.pos = pick(seq(25).filter((k) => k % 2 === colour))
          s.b[s.pos] = 1
        }
      },
      toggle(s, j) {
        s.b.forEach((v, k) => {
          if (taxi(j, k, 3) <= 1) s.b[k] = 1 - v
        })
      },
      legal(s) {
        return seq(s.n ** 2).filter((j) => flip || (!s.b[j] && taxi(s.pos, j, 5) === 1))
      },
      view(s) {
        return {
          hint: flip
            ? 'Lit tiles  ' + sum(s.b)
            : solo
              ? 'Steps left  ' + (17 - s.round)
              : 'Leave no escape',
          ...grid(
            s.n,
            s.b.map((v, i) =>
              flip ? (v ? '☀' : '·') : i === s.pos ? '♟' : v ? '×' : solo && i === 24 ? '⚑' : '',
            ),
            this.legal(s),
          ),
        }
      },
      move(s, i, id) {
        let k = +id
        if (flip) {
          this.toggle(s, k)
          s.solution = s.solution.includes(k) ? s.solution.filter((j) => j !== k) : [...s.solution, k]
          s.score[i]++
          if (!sum(s.b) || s.round === (coop ? 18 : 15))
            finish(s, sum(s.b) ? 1 : 0, sum(s.b) ? 'Lights remain' : 'All lights out')
        } else {
          s.pos = k
          s.score[i]++
          if (!solo) s.b[k] = 1
          if (solo && (k === 24 || s.round === 16))
            finish(s, k === 24 ? 0 : 1, k === 24 ? 'Exit reached' : 'Out of steps')
          if (!solo && !this.legal(s).length) finish(s, i, 'The path is sealed')
        }
        if (!solo && name !== 'Eclipse') s.turn = 1 - i
        s.round++
      },
    },
    { solo: solo || id === 'eclipse', coop },
  )
}
