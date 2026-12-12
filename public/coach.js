// One coaching point, computed locally from a participant's own decision.
// Do not use a later position or a hidden simulator state to judge a move.
import {
  cellName as square,
  signal,
  seenTiles,
  oracleTests,
  codeOptions,
  codeGroups,
} from './patterns.js'
import { cardNumber, poker, trio } from './scoring.js'

const range = (n) => Array.from({ length: n }, (_, k) => k)
const sum = (a) => a.reduce((x, y) => x + y, 0)
const nums = (s) => String(s).match(/\d+/g)?.map(Number) || []
const step = (k, n, dx, dy) => {
  const x = (k % n) + dx,
    y = Math.floor(k / n) + dy
  return x >= 0 && y >= 0 && x < n && y < n ? x + y * n : -1
}
const adjacent = (k, n) =>
  [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
    .map(([x, y]) => step(k, n, x, y))
    .filter((j) => j >= 0)
const distance = (a, b, n) =>
  Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n))
const nine = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]
const piece = (i) => ['○', '●'][i]
const squares = (b) => (b.cellActions || b.legal).filter((id) => /^\d+$/.test(id)).map(Number)
const word = (n, s, p = s + 's') => n + ' ' + (n === 1 ? s : p)
const per = (p, n) => Math.round((100 * p) / n) + '%'
const maxBy = (a, fn) => a.reduce((x, y) => (fn(y) > fn(x) ? y : x))
const marks = (v) => v.strip?.map((c) => c.text) || []
const next = (v, k) =>
  v.cells.map((_, j) => j).filter((j) => !v.cells[j] && distance(k, j, v.cols) === 1)

function cards(id, b, k) {
  const pokerNames = [
    'high card',
    'a pair',
    'two pair',
    'three of a kind',
    'a straight',
    'a flush',
    'a full house',
    'four of a kind',
    'a straight flush',
  ]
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
      : 'Discarding ' + dice[best] + ' would have kept ' + type + ' totalling ' + total + '.'
  }
  if (b.strip?.length !== 3 || (id === 'river' ? b.labels?.length !== 3 : b.memorize?.length !== 6))
    return ''
  const shared = marks(b).map(cardNumber)
  const hand = (id === 'river' ? b.labels : b.memorize).map(cardNumber)
  const score = (i) =>
    poker(
      shared.concat(
        id === 'river' ? hand.filter((_, j) => i !== j) : [hand[Math.floor(i / 10)], hand[i % 10]],
      ),
    )
  const best = maxBy(legal, score)
  const type = pokerNames[Math.floor(score(best) / 1e7)]
  if (score(best) === score(k))
    return 'The strongest hand available here was ' + type + '. This choice made it.'
  const action =
    id === 'river'
      ? 'Discarding ' + b.labels[best]
      : 'Pairing positions ' + (Math.floor(best / 10) + 1) + ' and ' + ((best % 10) + 1)
  return action + ' would have made a stronger hand with ' + type + '.'
}
// No immediate win or forced block remains. In a five-cell window with three
// friendly stones, filling either open cell threatens the other. A fork
// needs two *different* targets for the same first move.
function forkMove(board, n, seat) {
  const next = new Map()
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
  ]) {
    const stride = dx + n * dy
    for (let k = 0; k < board.length; k++) {
      if (step(k, n, 4 * dx, 4 * dy) < 0) continue
      let a = -1,
        b = -1
      for (let j = 0; j < 5; j++) {
        const p = k + j * stride
        if (board[p] === seat) continue
        if (board[p] !== -1 || b !== -1) {
          b = -1
          break
        }
        if (a < 0) a = p
        else b = p
      }
      if (b < 0) continue
      if (next.has(a) && next.get(a) !== b) return [a, next.get(a), b]
      if (next.has(b) && next.get(b) !== a) return [b, next.get(b), a]
      next.set(a, b)
      next.set(b, a)
    }
  }
}

function lines(id, b, k, seat, history, complete) {
  const n = b.cols,
    goal = id === 'stack' ? 4 : 5
  const board = b.cells.map((c) => (c ? (piece(0) === c[0] ? 0 : 1) : -1)),
    legal = squares(b)
  if (id === 'blind') {
    if (!complete || history.length !== Math.floor((b.round - 1) / 2)) return ''
    for (let j = 0; j < board.length; j++) if (board[j] >= 0) board[j] = 1 - seat
    for (const e of history) board[+e.id] = seat
  }
  function win(j, p) {
    return [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ].some(([x, y]) => {
      let length = 1
      for (const d of [1, -1])
        for (let i = 1; i < goal; i++) {
          const q = step(j, n, d * x * i, d * y * i)
          if (q < 0 || board[q] !== p) break
          length++
        }
      return length >= goal
    })
  }
  if (win(k, seat)) return square(k, n) + ' completed a line of ' + goal + ' for the win.'
  const finish = legal.find((j) => win(j, seat))
  if (finish != null)
    return square(finish, n) + ' would have completed a line of ' + goal + ' immediately.'
  if (id === 'stack')
    return b.cells[k]
      ? 'Covering ' + square(k, n) + ' raises this stack to ' + (+b.cells[k][1] + 1) + ' of 3.'
      : 'A new stack can still be covered twice.'
  const threats = legal.filter((j) => win(j, 1 - seat))
  if (threats.length > 1)
    return (
      'The opponent already had two winning squares, ' +
      threats
        .slice(0, 2)
        .map((j) => square(j, n))
        .join(' and ') +
      '. One stone cannot block both.'
    )
  if (threats.length === 1)
    return threats[0] === k
      ? 'This blocked the opponent’s immediate winning line.'
      : 'A stone at ' + square(threats[0], n) + ' would have blocked an immediate winning line.'
  // With an immediate line for either side already handled, check
  // whether this move created one winning square or a genuine fork.
  board[k] = seat
  const threatsNext = legal.filter((j) => j !== k && win(j, seat))
  if (threatsNext.length > 1)
    return (
      'This opened two ways to finish, ' +
      square(threatsNext[0], n) +
      ' and ' +
      square(threatsNext[1], n) +
      '. One reply cannot cover both.'
    )
  board[k] = -1
  const fork = forkMove(board, n, seat)
  if (fork) {
    const [j, a, z] = fork.map((q) => square(q, n))
    return (
      j + ' would have opened winning lines at ' + a + ' and ' + z + '. One reply cannot block both.'
    )
  }
  if (threatsNext.length)
    return square(threatsNext[0], n) + ' would complete your line next turn. Watch for a block there.'
  return ''
}
function territory(id, b, k, i, after) {
  const n = b.cols,
    c = b.cells,
    a = adjacent(k, n),
    free = a.filter((j) => +c[j] > 0)
  if (id === 'garden') {
    const value = (j) => +c[j] + 2 * adjacent(j, n).filter((t) => c[t] === piece(i)).length
    const best = maxBy(squares(b), value)
    if (value(best) > value(k))
      return (
        square(best, n) +
        ' was worth ' +
        value(best) +
        ' immediately, compared with ' +
        value(k) +
        ' here.'
      )
    return (
      'This matched the best immediate score. The tile was worth ' +
      c[k] +
      ' plus ' +
      (value(k) - c[k]) +
      ' from neighbours.'
    )
  }
  if (id === 'walls') {
    if (!free.length) return 'There was no adjoining free tile to close.'
    const blocked = maxBy(free, (j) => +c[j])
    return (
      'Claiming ' + square(k, n) + ' also closed ' + square(blocked, n) + ', worth ' + c[blocked] + '.'
    )
  }
  if (id === 'trail')
    return free.length
      ? 'After this step, ' + word(free.length, 'exit') + ' remained before the next move.'
      : 'This was a dead end. With no free neighbour, the path cannot grow.'
  const target = (p, j, side) =>
    c[j] === piece(1 - side) && adjacent(j, n).includes(2 * j - p) && c[2 * j - p] === piece(side)
  const stolen = a.filter((j) => target(k, j, i))
  if (stolen.length) {
    const transfer = b.score[1 - i] - after.score[1 - i]
    if (!(transfer > 0)) return ''
    return (
      'Flanking ' +
      stolen.map((j) => square(j, n)).join(' and ') +
      ' transferred ' +
      word(transfer, 'point') +
      '. Including the tile, the score gap moved ' +
      word(+c[k] + 2 * transfer, 'point') +
      ' in your favour.'
    )
  }
  const danger = a.find((j) => c[j] === piece(1 - i) && a.includes(2 * k - j) && +c[2 * k - j] > 0)
  if (danger != null)
    return (
      'Your rival could flank this tile from ' +
      square(2 * k - danger, n) +
      '. Losing its ' +
      word(+c[k], 'point') +
      ' would also add the same amount to their score.'
    )
  const blocked = a.find((j) => target(k, j, 1 - i))
  if (blocked != null)
    return (
      'Taking ' +
      square(k, n) +
      ' first stopped the rival from flanking your tile at ' +
      square(blocked, n) +
      '.'
    )
  const capture = squares(b).find((p) => adjacent(p, n).some((j) => target(p, j, i)))
  return capture != null
    ? square(capture, n) + ' offered an immediate flank. A capture changes both scores.'
    : ''
}
// Compare the four tigers' legal exits before and after a placement or
// move, using the actual connections drawn on the recorded board.
function trap(b, k, from) {
  const neighbours = b.cells.map(() => [])
  for (const [a, z] of b.lines) {
    neighbours[a].push(z)
    neighbours[z].push(a)
  }
  const free = (cells, tiger) =>
    neighbours[tiger].some((q) => {
      if (cells[q] === '·') return true
      const beyond = 2 * q - tiger
      return cells[q] === '♙' && cells[beyond] === '·' && neighbours[q].includes(beyond)
    })
  const next = b.cells.slice()
  if (from != null) next[from] = '·'
  next[k] = '♙'
  const tigers = b.cells.flatMap((v, j) => (v === '♜' ? [j] : []))
  if (tigers.length !== 4) return ''
  const moving = tigers.filter((j) => free(next, j))
  if (!moving.length) return 'This closed the last exit. None of the four tigers can move or jump.'
  const released = moving.find((j) => !free(b.cells, j))
  if (released != null)
    return 'The tiger on ' + square(released, 5) + ' was trapped. Moving this goat gave it a way out.'
  const trapped = tigers.find((j) => !moving.includes(j) && free(b.cells, j))
  return trapped != null
    ? 'This trapped the tiger on ' +
        square(trapped, 5) +
        '. ' +
        word(moving.length, 'tiger') +
        ' could still move.'
    : ''
}
function mover(id, b, k, seat) {
  if (!Array.isArray(b.lines)) return ''
  if (!Number.isInteger(k)) return ''
  const from = b.lit?.[0]
  if (id === 'goats') {
    if (seat === 1 && from != null) {
      const jump = (j) =>
        Math.abs((j % 5) - (from % 5)) === 2 || Math.abs(Math.floor(j / 5) - Math.floor(from / 5)) === 2
      if (jump(k))
        return (
          'This jump captured the goat at ' +
          square((from + k) / 2, 5) +
          '. Five captures end the match.'
        )
      const capture = squares(b).find(jump)
      return capture != null ? 'A jump to ' + square(capture, 5) + ' could have captured a goat.' : ''
    }
    if (seat === 0 && b.cells[k] === '·') {
      for (const [a, z] of b.lines) {
        if (a !== k && z !== k) continue
        const tiger = a === k ? z : a,
          to = 2 * k - tiger
        if (
          b.cells[tiger] === '♜' &&
          (b.cells[to] === '·' || to === from) &&
          b.lines.some((l) => l.includes(k) && l.includes(to))
        )
          return (
            'The tiger on ' +
            square(tiger, 5) +
            ' could jump this goat and land on ' +
            square(to, 5) +
            '.'
          )
      }
      // A safe destination can still leave a jump into the vacated space.
      for (const target of [from, k]) {
        if (target == null) continue
        for (const line of b.lines) {
          if (!line.includes(target)) continue
          const goat = line[0] === target ? line[1] : line[0]
          const tiger = 2 * goat - target
          if (goat === from || b.cells[goat] !== '♙' || b.cells[tiger] !== '♜') continue
          if (!b.lines.some((edge) => edge.includes(goat) && edge.includes(tiger))) continue
          return target === k
            ? 'Filling ' + square(k, 5) + ' blocked a jump over the goat at ' + square(goat, 5) + '.'
            : 'Leaving ' +
                square(from, 5) +
                ' opened a landing space for the tiger on ' +
                square(tiger, 5) +
                '.'
        }
      }
      return trap(b, k, from)
    }
    return ''
  }
  if (b.cells[k] === piece(1 - seat)) {
    const removable = squares(b)
    let alternative = ''
    for (const [a, z] of b.lines) {
      const line = [a, (a + z) / 2, z]
      const pair = line.filter((j) => b.cells[j] === piece(1 - seat))
      if (pair.length !== 2 || !line.some((j) => b.cells[j] === '·')) continue
      const where = ' the opposing pair on ' + square(pair[0], 7) + ' and ' + square(pair[1], 7) + '.'
      if (pair.includes(k)) return 'This removal split' + where
      const choice = pair.find((j) => removable.includes(j))
      if (!alternative && choice != null)
        alternative = 'Removing ' + square(choice, 7) + ' would have split' + where
    }
    return alternative
  }
  if (b.cells[k] !== '·') return ''
  const makes = (j, who) =>
    b.lines.some(([a, z]) => {
      const line = [a, (a + z) / 2, z]
      return line.includes(j) && line.every((q) => q === j || (q !== from && b.cells[q] === piece(who)))
    })
  if (makes(k, seat))
    return 'Three connected stones form a mill. Choose an exposed stone to remove if one is available.'
  const mill = squares(b).find((j) => makes(j, seat))
  if (mill != null) return square(mill, 7) + ' would have completed a mill on this turn.'
  if (makes(k, 1 - seat)) return 'This square interrupted two opposing stones on the same mill line.'
  for (const [a, z] of b.lines) {
    const line = [a, (a + z) / 2, z]
    if (!line.includes(k)) continue
    const other = line.filter((j) => j !== k)
    if (!other.some((j) => j !== from && b.cells[j] === piece(seat))) continue
    const gap = other.find((j) => j === from || b.cells[j] === '·')
    if (gap != null)
      return (
        'Two stones now line up with ' +
        square(gap, 7) +
        ' open. Completing a mill there requires a third stone from outside this line.'
      )
  }
  return ''
}

function edge(b, k) {
  const boxes = (j) => adjacent(j, 7).filter((t) => b.cells[t] === ' ')
  const openings = (x) => adjacent(x, 7).filter((j) => b.cells[j] === '').length
  const closes = (j) => boxes(j).filter((t) => openings(t) === 1).length
  const best = maxBy(squares(b), closes)
  if (closes(best) > closes(k))
    return (
      'Drawing the edge at ' +
      square(best, 7) +
      ' completes ' +
      word(closes(best), 'square') +
      ' and earns another turn.'
    )
  if (closes(k))
    return (
      'This edge closed ' +
      word(closes(k), 'square') +
      '.' +
      (b.legal.length > 1 ? ' A closure keeps the turn.' : '')
    )
  if (boxes(k).some((q) => openings(q) === 2))
    return 'This edge gave a square its third side, leaving one edge for the other player to claim.'
  return 'No square received a third side, so this move left no new immediate closure.'
}

function roll(b, k) {
  const pos = b.lit?.[0] ?? b.cells.findIndex((c) => /^[⚀-⚅]$/.test(c)),
    orientation = nums(b.hint)
  if (pos < 0 || orientation.length !== 3) return ''
  function score(p, [u, n, e], destination) {
    const die = destination === p + 1 ? [7 - e, n, u] : [n, 7 - u, e]
    const rest = []
    if (destination % 5 < 4) rest.push(score(destination, die, destination + 1))
    if (destination < 20) rest.push(score(destination, die, destination + 5))
    return die[0] + Math.max(...rest, 0)
  }
  const value = (j) => score(pos, orientation, j)
  const best = maxBy(squares(b), value)
  return value(best) === value(k)
    ? 'This move kept a route worth ' + word(value(k), 'point') + ' from here, including this roll.'
    : square(best, 5) +
        ' allowed up to ' +
        value(best) +
        ' points from here. This choice allowed ' +
        value(k) +
        '.'
}

function risking(id, b, k, i) {
  const hand = marks(b).map(Number),
    total = sum(hand),
    bank = b.score[i] + total
  if (!total) return ''
  const active = k === 'roll'
  if (id === 'race') {
    if (bank >= 30)
      return active
        ? 'Banking these ' + total + ' points would have ended the race in your favour.'
        : 'Banking reached the finish at 30 or more.'
    return (
      'Banking here was worth ' +
      bank +
      ' in total. One die face in six would lose the unbanked ' +
      total +
      '.'
    )
  }
  if (id === 'twenty') {
    if (i === 1 && total > b.score[0])
      return active
        ? 'Standing on ' + total + ' already beat the first hand.'
        : 'Standing secured a higher total than the first hand.'
    const safe = Math.min(10, 21 - total)
    return safe === 10
      ? 'No draw could take this hand over 21.'
      : word(10 - safe, 'draw') + ' out of ten would have taken ' + total + ' over 21.'
  }
  if (b.round === (id === 'draw' ? 4 : 3) && i === 1) {
    if (bank > b.score[0]) return 'Banking ' + total + ' was enough to finish ahead on the last turn.'
    if (bank < b.score[0])
      return (
        'On the last turn, banking would leave the score ' + (b.score[0] - bank) + ' short of a draw.'
      )
  }
  const misses = id === 'draw' ? 3 : hand.length + 1,
    left = id === 'draw' ? 11 - hand.length : 8
  return (
    'Taking another draw risked ' +
    word(total, 'point') +
    '. The chance of losing them was ' +
    misses +
    ' in ' +
    left +
    ' (' +
    per(misses, left) +
    ').'
  )
}

function bid(game, b, k, seat, after) {
  const [own, rival] = nums(b.prompt)
  if (!Number.isInteger(rival) || !Number.isInteger(own)) return ''
  const max = game === 'bound' ? Math.min(4, rival) : rival
  const units = game === 'bells' ? 'second' : 'coin'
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
    return 'This lot alone could not raise your smallest collection. Each unspent coin is a point.'
  }
  if (game === 'gems') {
    const gem = marks(b)[b.round - 1],
      same = nums(b.hint)[['☀', '♦', '●'].indexOf(gem)]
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
    const tile = b.lit[0],
      bonus =
        nine.filter(
          (line) => line.includes(tile) && line.every((j) => j === tile || b.cells[j] === piece(seat)),
        ).length * 4
    if (bonus) return 'Winning this tile was worth ' + (1 + bonus) + ' points including the line bonus.'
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
function quiz(game, b, after) {
  const answer = after.answer,
    c = b.cells
  switch (game) {
    case 'flags':
      return signal(c[0])?.description || ''
    case 'word':
      return (
        'The letters in alphabetical order are ' +
        [...c].sort().join(' ') +
        '. Compare repeated letters as well as the first one.'
      )
    case 'pyramid': {
      const k = c.indexOf('?')
      if (k >= 0)
        return 'Add the two stones under the gap. ' + c[k + 6] + ' + ' + c[k + 8] + ' = ' + answer + '.'
      break
    }
    case 'recall':
      return 'Count from the left starting at 1. Position ' + nums(b.hint)[0] + ' held ' + answer + '.'
    case 'rect': {
      const target = nums(b.hint)[0]
      const hits = []
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++)
          for (let h = y; h < 4; h++)
            for (let w = x; w < 4; w++) {
              let total = 0
              for (let i = y; i <= h; i++) for (let j = x; j <= w; j++) total += +c[4 * i + j]
              if (total === target)
                hits.push(square(4 * y + x, 4) + (y === h && x === w ? '' : '–' + square(4 * h + w, 4)))
            }
      if (hits.length !== +answer) break
      return hits.length
        ? 'Rectangles totalling ' +
            target +
            ' include ' +
            hits.slice(0, 4).join(', ') +
            '. Count each pair of corners once.'
        : 'No rectangle totals ' + target + '. Include single cells when checking.'
    }
  }
  return ''
}
function path(game, b, k, seat) {
  const end = game === 'route' ? 35 : game === 'constellation' && !seat ? 19 : 24
  if (k === end && game !== 'tour' && game !== 'path') return 'This step reached the goal.'
  if (!Number.isInteger(k)) return ''
  if (game === 'tour') {
    const exits = b.cells.filter(
      (c, j) => !c && ((k % 5) - (j % 5)) ** 2 + (Math.floor(k / 5) - Math.floor(j / 5)) ** 2 === 5,
    ).length
    return exits
      ? 'This square left ' +
          word(exits, 'unvisited knight move') +
          '. Look for isolated squares before leaving a corner.'
      : b.score[0] === 24
        ? 'This step visited the last square.'
        : 'This square had no unvisited knight exit.'
  }
  if (game === 'path') {
    const options = next(b, k).length
    return options
      ? 'The other player had ' + word(options, 'legal exit') + ' after this move.'
      : 'This move left no legal reply.'
  }
  const n = b.cols
  function shortest(start) {
    const frontier = [start],
      distance = Array(b.cells.length).fill(Infinity)
    distance[start] = 0
    for (const p of frontier) {
      if (p === end) return distance[p]
      const d = game === 'route' ? +b.cells[p] : 1
      for (const q of [step(p, n, d, 0), step(p, n, -d, 0), step(p, n, 0, d), step(p, n, 0, -d)]) {
        if (
          q < 0 ||
          Number.isFinite(distance[q]) ||
          (q !== end && game !== 'route' && b.cells[q] && b.cells[q] !== '♟')
        )
          continue
        distance[q] = distance[p] + 1
        frontier.push(q)
      }
    }
    return Infinity
  }
  const remain = shortest(k),
    choices = squares(b),
    best = Math.min(...choices.map(shortest))
  if (game === 'constellation')
    return isFinite(remain)
      ? 'From here the same stars could connect in ' + word(remain, 'more step') + '.'
      : 'This path could no longer reach its paired star.'
  if (best < remain)
    return (
      square(
        choices.find((j) => shortest(j) === best),
        n,
      ) +
      ' offered a finish in ' +
      word(best + 1, 'step') +
      ', including this move.'
    )
  return isFinite(remain)
    ? 'The shortest route from the chosen square took ' + word(remain, 'more step') + '.'
    : ''
}
function lights(b, k) {
  let lit = 0
  for (let j = 0; j < 9; j++) if (b.cells[j] === '☀') lit |= 1 << j
  const flips = range(9).map((i) => sum([i, ...adjacent(i, 3)].map((j) => 1 << j)))
  let least = Infinity
  for (let mask = 0; mask < 512; mask++) {
    let state = lit ^ flips[k],
      n = 0
    for (let j = 0; j < 9; j++)
      if (mask & (1 << j)) {
        state ^= flips[j]
        n++
      }
    if (!state && n < least) least = n
  }
  if (!isFinite(least)) return ''
  return least
    ? 'After this move the board needed at least ' +
        word(least, 'more press', 'more presses') +
        '. Pressing the same square twice cancels.'
    : 'This press extinguished the last lights.'
}
// The third pick leaves one personal turn. A reply can force every tile
// above the remaining budget, even when affordable tiles exist elsewhere.
function ledgerFinish(b, k, seat) {
  const score = b.score[seat]
  const legal = squares(b)
  const total = (p) => score + Number(b.cells[p])
  if (b.round >= 7) {
    const safe = legal.filter((p) => total(p) <= 25)
    if (!safe.length)
      return (
        'Even the smallest legal pick reached ' +
        Math.min(...legal.map(total)) +
        '. The limit is 25. Revisit your third pick.'
      )
    const best = maxBy(safe, total)
    if (total(best) !== total(k))
      return (
        'This finished at ' +
        total(k) +
        '. ' +
        square(best, 5) +
        ' would have reached ' +
        total(best) +
        ' without exceeding 25.'
      )
    return 'This was the closest legal finish to 25. You reached ' + total(k) + '.'
  }
  if (b.round < 5 || total(k) > 25) return ''
  const free = b.cells.flatMap((x, j) => (+x > 0 ? [j] : []))
  function next(last, first) {
    const remaining = free.filter((p) => p !== first && p !== last)
    const line = remaining.filter(
      (p) => p % 5 === last % 5 || Math.floor(p / 5) === Math.floor(last / 5),
    )
    return line.length ? line : remaining
  }
  function trap(first) {
    return next(first).find((reply) =>
      next(reply, first).every((last) => total(first) + Number(b.cells[last]) > 25),
    )
  }
  const reply = trap(k)
  if (reply == null) return ''
  const safe = legal.filter((p) => total(p) <= 25 && trap(p) == null)
  const safer = safe.length ? maxBy(safe, total) : undefined
  return (
    'A reply at ' +
    square(reply, 5) +
    ' would force you over 25 on your last pick.' +
    (safer != null
      ? ' Choosing ' + square(safer, 5) + ' here would keep a safe finish against every reply.'
      : '')
  )
}

function study(game, b, k, id, i, after) {
  if (['claim', 'doubt', 'formula'].includes(game) && !b.strip?.length) return ''
  switch (game) {
    case 'stairs': {
      const trap = k > 1 ? k - 1 : null
      return trap
        ? 'A ' + trap + ' beats your ' + k + ' for three points because the ranks are consecutive.'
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
    case 'claim':
      if (id === 'trust' || id === 'check') {
        const claim = nums(b.hint)[0]
        return claim >= 8
          ? 'Challenging costs at most eight. Trust would give the witness ' + claim + '.'
          : 'A challenge can earn six, but an honest claim awards eight to the witness.'
      }
      return k === +marks(b)[0]
        ? 'A challenge to this truthful claim would earn eight.'
        : 'This claim exceeded the private number. A challenge would award six to the other player.'
    case 'doubt': {
      const [amount, face] = id === 'check' ? nums(b.hint) : [Math.ceil(k / 6), 1 + ((k - 1) % 6)]
      const need = Math.max(0, amount - marks(b).filter((x) => +x === face).length)
      if (!need) return 'Your own dice alone supported this claim.'
      return need > 3
        ? 'Even three matching dice across the table could not make this claim true.'
        : 'This claim required at least ' + need + ' of the other three dice to show ' + face + '.'
    }
    case 'oracle': {
      const possible = squares(b),
        n = possible.length
      if (n === 1) return 'Only ' + possible[0] + ' fit the clues. A direct guess would settle it.'
      if (b.round >= 23)
        return 'This was your last turn. A question could narrow the list, but only a guess could win.'
      if (id.startsWith('q')) {
        const [, test] = oracleTests(possible)[+id[1]]
        const yes = possible.filter(test).length
        if (!yes || yes === n)
          return 'Every number left gave the same answer. Asking about the middle value would split the list.'
        return (
          'This question left ' +
          yes +
          ' possibilities for yes and ' +
          (n - yes) +
          ' for no. The most even split here was ' +
          Math.floor(n / 2) +
          ' and ' +
          Math.ceil(n / 2) +
          '.'
        )
      }
      if (n <= 3)
        return 'A direct guess could win at once. A miss would leave ' + word(n - 1, 'candidate') + '.'
      return (
        'A miss removes one of ' +
        n +
        ' numbers. A question at the middle removes at least ' +
        Math.floor(n / 2) +
        '.'
      )
    }
    case 'hunt': {
      const valid = squares(b).filter((j) => b.cells.every((c, t) => !c || distance(t, j, 6) === +c))
      return !valid.includes(k)
        ? 'Earlier distances ruled out this square. ' +
            word(valid.length, 'location') +
            ' still fit the clues.'
        : valid.length === 1
          ? 'All known distances pointed to this square.'
          : word(valid.length, 'square') + ' still fitted every reported distance.'
    }
    case 'ledger': {
      const finish = ledgerFinish(b, k, i)
      if (finish) return finish
      const score = b.score[i] + Number(b.cells[k]),
        left = 4 - Math.ceil(b.round / 2)
      if (score > 25) return 'This pick brought the total to ' + score + ', above the limit of 25.'
      if (left && score + left > 25)
        return 'Even ' + word(left, 'more pick') + ' at one point each would exceed 25.'
      return (
        'This left ' + word(25 - score, 'point') + ' of headroom for ' + word(left, 'more pick') + '.'
      )
    }
    case 'sow': {
      const ring = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4]
      const value = (j) => {
        const count = +b.cells[j],
          last = ring[(ring.indexOf(j) + count) % 12]
        return (last === j ? 0 : +b.cells[last]) + Math.ceil(count / 12)
      }
      const pick = maxBy(squares(b), value)
      return value(pick) > value(k)
        ? square(pick, 4) +
            ' offered ' +
            value(pick) +
            ' seeds immediately. This pit yielded ' +
            value(k) +
            '.'
        : 'This pit matched the largest immediate harvest of ' + word(value(k), 'seed') + '.'
    }
    case 'formula': {
      const match = b.hint.match(/Target (\d+)\s+·\s+Total (—|-?\d+)\s*([+−×]?)/)
      if (!match) return ''
      const target = +match[1],
        total = +match[2],
        op = match[3]
      if (!op || !Number.isInteger(k))
        return b.legal.includes('bank')
          ? 'Banking here would leave a gap of ' + Math.abs(target - total) + ' to the target.'
          : ''
      const val = +marks(b)[k],
        next = op === '×' ? total * val : op === '−' ? total - val : total + val
      return (
        total +
        ' ' +
        op +
        ' ' +
        val +
        ' = ' +
        next +
        '. ' +
        (next === target
          ? 'That reaches the target.'
          : 'The distance to the target was now ' + Math.abs(next - target) + '.')
      )
    }
    case 'seven':
      return b.lit?.length && Number.isInteger(k)
        ? 'Balanced lines changed from ' +
            b.score[0] +
            ' to ' +
            after.score[0] +
            ' out of 16. Check both affected rows and columns.'
        : ''
  }
  return ''
}
function deduction(game, b, after, past) {
  if (!after.note) return ''
  // The display only holds six clues. Earlier completed attempts in this
  // same player's history still constrain the seventh and eighth guesses.
  const clues = [...new Set([...(b.log || []), ...past.map((e) => e.after?.note).filter(Boolean)])]
  const before = codeOptions(game, clues)
  const left = codeOptions(game, [after.note, ...clues])
  if (!left.length) return ''
  const plural = game === 'order' ? 'orders' : 'codes'
  if (left.length === 1) {
    const solved =
      game === 'order' ? /5 exact$/.test(after.note) : after.note.endsWith('●'.repeat(left[0].length))
    if (solved) return 'All ' + left[0].length + ' positions matched on attempt ' + b.round + '.'
    return (
      'Only one arrangement fits the recorded clues. Its first two digits are ' +
      left[0].slice(0, 2).join(' and ') +
      '.'
    )
  }
  const progress =
    left.length === before.length
      ? 'All ' + left.length + ' ' + plural + ' still fit. This guess gave no new information.'
      : 'This clue narrowed ' + before.length + ' possible ' + plural + ' to ' + left.length + '.'
  const fixed = left[0].findIndex((v, i) => left.every((row) => row[i] === v))
  if (fixed >= 0)
    return (
      progress + ' Every remaining option has ' + left[0][fixed] + ' in position ' + (fixed + 1) + '.'
    )
  if (b.round >= 8) return progress
  // Minimize the largest group that any answer could leave. Only prior
  // visible clues and the current reveal are available here.
  let probe,
    limit = left.length
  for (const guess of left) {
    const worst = Math.max(...codeGroups(guess, left, game === 'order'))
    if (worst < limit) {
      probe = guess
      limit = worst
    }
  }
  return probe
    ? progress +
        ' Trying ' +
        probe.join(' ') +
        ' next would leave at most ' +
        word(limit, 'possibility', 'possibilities') +
        '.'
    : progress
}

export function coach(record, event, moveIndex) {
  const b = event?.before,
    i = event?.seat,
    id = event?.id,
    game = record?.game,
    after = event?.after
  if (
    !game ||
    !after ||
    !Array.isArray(b?.legal) ||
    !b.legal.includes(id) ||
    !Number.isInteger(i) ||
    i !== record.seat ||
    event.type !== 'move' ||
    game === 'crown'
  )
    return ''
  // A partially restored decision can still be read without a hint.
  // Never infer an empty board or hand from a missing observation.
  if (
    typeof b.hint !== 'string' ||
    !Number.isFinite(b.score?.[i]) ||
    !Number.isFinite(after.score?.[i])
  )
    return ''
  if (
    (b.cells || b.cols != null || b.lit) &&
    (!Number.isInteger(b.cols) || !Array.isArray(b.cells) || !Array.isArray(b.lit))
  )
    return ''
  if (after.answer != null) return quiz(game, b, after)
  function previous() {
    // The review cursor can include controls, and a caller may not provide
    // an index at all. A sequence number is the authoritative cutoff.
    const rows = (record.events || []).filter((e) => e.type === 'move' && e.seat === i)
    if (Number.isInteger(event.seq)) return rows.filter((e) => e.seq < event.seq)
    const end = rows.indexOf(event)
    return rows.slice(0, end >= 0 ? end : Number.isInteger(moveIndex) ? Math.max(0, moveIndex) : 0)
  }
  const k = Number(id)
  switch (game) {
    case 'lock':
    case 'cipher':
    case 'order':
      if (!Number.isInteger(k) || marks(b).filter((c) => c === '·').length !== 1) return ''
      return deduction(game, b, after, previous())
    case 'stock': {
      const rows = previous()
      const earlier = rows.find((e) => e.round === event.round - 3)
      const first = event.round <= 3
      const prices = first ? after.note : (earlier?.after?.note ?? b.log?.[2])
      const quote = prices?.match(/Silk \/ Salt \/ Tea\s+(\d+) · (\d+) · (\d+)/)
      if (!quote) return ''
      const values = quote.slice(1).map(Number),
        high = values.indexOf(9)
      if (high < 0 || !values.includes(5) || !values.includes(2)) return ''
      const firm = ['Silk', 'Salt', 'Tea'][high]
      if (first)
        return (
          firm +
          ' paid nine. This was the first look at prices that will return on day ' +
          (event.round + 3) +
          '.'
        )
      return firm + ' paid nine three days earlier. It pays nine again here, or four if both invest.'
    }
    case 'pairs': {
      const first = b.lit?.[0]
      const past = previous()
      const seen = seenTiles([
        ...(b.log || []),
        ...past.flatMap((e) => e.before?.log || []),
        ...past.map((e) => e.after?.note).filter(Boolean),
      ])
      // A guest may remember their own first flip in an older partial review.
      for (const e of past) {
        const j = e.before?.lit?.[0]
        if (j != null) seen.set(j, e.before.cells[j])
      }
      const legal = squares(b)
      if (first == null) {
        const pair = legal.find(
          (j) => seen.has(j) && legal.some((z) => z !== j && seen.get(j) === seen.get(z)),
        )
        if (pair == null) return ''
        const other = legal.find((j) => j !== pair && seen.get(j) === seen.get(pair))
        return (
          square(pair, 4) +
          ' and ' +
          square(other, 4) +
          ' had both shown ' +
          seen.get(pair) +
          '. A match keeps the turn.'
        )
      }
      const glyph = b.cells[first]
      const mate = legal.find((j) => seen.get(j) === glyph)
      if (mate != null)
        return (
          'The earlier reveal at ' +
          square(mate, 4) +
          ' matched ' +
          glyph +
          ' at ' +
          square(first, 4) +
          '.'
        )
      if (seen.has(k) && legal.some((j) => !seen.has(j)))
        return (
          square(k, 4) +
          ' had shown ' +
          seen.get(k) +
          '. An unseen tile could have matched ' +
          glyph +
          ' or given you a new clue.'
        )
      return (
        square(first, 4) +
        ' showed ' +
        glyph +
        '. ' +
        (after.score[i] > b.score[i]
          ? 'Matching the pair keeps the turn.'
          : 'Remember that location for the next turn.')
      )
    }
    case 'five':
    case 'blind':
    case 'stack': {
      const earlier = game === 'blind' ? previous() : []
      return lines(game, b, k, i, earlier, !record.partial)
    }
    case 'garden':
    case 'walls':
    case 'trail':
    case 'orbit':
      return territory(game, b, k, i, after)
    case 'mill':
    case 'goats':
      return mover(game, b, k, i)
    case 'fence':
      return edge(b, k)
    case 'cube':
      return roll(b, k)
    case 'dice':
    case 'river':
    case 'memory':
      return cards(game, b, k)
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
      return bid(game, b, k, i, after)
    case 'maze':
    case 'path':
    case 'tour':
    case 'route':
    case 'constellation':
      return path(game, b, k, i)
    case 'relay':
    case 'eclipse':
      return lights(b, k)
    default:
      return study(game, b, k, id, i, after)
  }
}
