import { courseMoves, rollGain, rollPlan } from './rolling.js'
import { stackOptions } from './high-ground.js'
// Spatial tactics and route proofs. A board tip receives no future
// state or opposing hand, even for a masked or cooperative position.
import { cellName as square } from './patterns.js'
import { starEnds, starRoutes } from './stars.js'
import { knightCounts } from './knight.js'
import { ledgerMoves } from './ledger.js'
import { fenceMoves } from './fence.js'
import { lanternPlan } from './lantern.js'
import { fiveThreats, lightPlan, openFive, pathPairing } from './deduction.js'
import { exchanges, wallExchanges, nums, piece, squares, word, maxBy } from './counterplay.js'

const range = (n) => Array.from({ length: n }, (_, k) => k)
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

function lines(id, b, k, seat, history, complete) {
  const n = b.cols,
    goal = id === 'stack' ? 4 : 5
  const board = b.cells.map((c) => (c ? (piece(0) === c[0] ? 0 : 1) : -1)),
    legal = squares(b)
  if (id === 'blind') {
    if (
      !complete ||
      b.round - 1 !== board.length - legal.length ||
      history.length !== Math.floor((b.round - 1) / 2)
    )
      return ''
    for (let j = 0; j < board.length; j++) if (board[j] >= 0) board[j] = 1 - seat
    for (const e of history) {
      if (board[+e.id] !== 1 - seat) return ''
      board[+e.id] = seat
    }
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

  if (id === 'stack') {
    const options = stackOptions(b.cells, seat, legal, b.stackGuard)
    const chosen = options.find((move) => move.k === k)
    if (!chosen) return ''
    const q = chosen.loss
    if (q != null) {
      const block = options.find((move) => move.loss == null)
      const way = (q === k || b.cells[q] ? 'covering ' : 'playing ') + square(q, n)
      return (
        'Your rival could win by ' +
        way +
        '. ' +
        (block
          ? square(block.k, n) + ' would have stopped every immediate win.'
          : 'Every legal move left a winning reply.')
      )
    }
    const forced = chosen.forced ? chosen : options.find((move) => move.forced)
    if (forced) {
      const cell = square(forced.k, n)
      const guard = b.stackGuard && b.cells[forced.k][1] === '1'
      const intro = guard
        ? 'Covering ' + cell + ' protects it for one reply.'
        : 'Consider ' + cell + '.'
      return (
        intro +
        ' After any of the ' +
        forced.forced +
        ' replies, you could complete four on your next turn.'
      )
    }
    if (!b.cells[k]) return 'A new stack can still be covered twice.'
    if (!b.stackGuard)
      return 'Covering ' + square(k, n) + ' raises this stack to ' + (+b.cells[k][1] + 1) + ' of 3.'
    const status =
      b.cells[k][1] === '1' ? '2. It is safe for one reply.' : '3. That square is yours for good.'
    return 'Covering ' + square(k, n) + ' raises this stack to ' + status
  }
  // Reconstruct the pre-move position above, never the final reveal.
  // An older full-board game can continue after every line is closed.
  board[k] = seat
  const closed = !openFive(board, n, 1 - seat)
  board[k] = -1
  if (closed) {
    const live = openFive(board, n, seat)
    if (!live) return ''
    const [a, z] = live
    const line = square(a, n) + '–' + square(z, n)
    const blocked = k >= a && k <= z && (k - a) % ((z - a) / 4) === 0
    const reason = blocked
      ? square(k, n) + ' blocked ' + line + '.'
      : 'After ' + square(k, n) + ' you had too few turns to fill ' + line + '.'
    return reason + ' Neither side could make five. Longest runs cannot break a draw.'
  }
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
  const attack = fiveThreats(board, n, seat)
  const fork = attack.fork()
  if (fork) {
    const [j, a, z] = fork.map((q) => square(q, n))
    return (
      j + ' would have opened winning lines at ' + a + ' and ' + z + '. One reply cannot block both.'
    )
  }
  const rival = fiveThreats(board, n, 1 - seat).fork
  const reply = rival(k, threatsNext[0])
  if (reply) {
    const [j, a, z] = reply.map((x) => square(x, n))
    const start = `Your rival could play ${j} to threaten both ${a} and ${z}. `
    const safe = [...reply, ...legal].find((q) => !rival(q, attack.finish(q)))
    if (safe == null) return start + 'Every available move left a double threat.'
    const target = attack.finish(safe)
    return (
      start +
      (target == null
        ? `${square(safe, n)} would have stopped that fork.`
        : `${square(safe, n)} would have forced a block at ${square(target, n)} instead.`)
    )
  }
  if (threatsNext.length)
    return square(threatsNext[0], n) + ' would complete your line next turn. Watch for a block there.'
  const stopped = rival()
  if (stopped) {
    const [j, a, z] = stopped.map((x) => square(x, n))
    return `Your stone stopped a double threat. At ${j} your rival could have opened both ${a} and ${z}.`
  }
  return ''
}

function exchange(id, b, k, i) {
  if (!b.cells || b.cols !== (id === 'sow' ? 4 : 6)) return ''
  const options = exchanges(id, b, i)
  const current = options.find((m) => m.pick === k)
  const best = maxBy(options, (m) => m.net)
  if (!current) return ''
  const cell = (j) => square(j, b.cols)
  // At the end of a round a smaller harvest can keep the turn. Name
  // who actually receives the next pit in each two-pick comparison.
  if (current.again) {
    const tied = b.score[i] + current.gain === b.score[1 - i]
    return (
      cell(k) +
      ' took ' +
      current.gain +
      '. ' +
      (tied ? 'Tied totals switch starters.' : 'The lower score starts the next round.') +
      ' You had the next pick and could take ' +
      current.cost +
      ' at ' +
      cell(current.reply) +
      '.'
    )
  }
  if (best.again && best.net > current.net && current.reply != null)
    return (
      cell(k) +
      ' gave your rival the next pick. ' +
      cell(best.pick) +
      ' took ' +
      best.gain +
      ' but kept the turn. ' +
      cell(best.reply) +
      ' offered ' +
      best.cost +
      ' more.'
    )
  if (current.reply != null && best.net > current.net && best.cost < current.cost) {
    const theirs =
      best.reply == null ? 'ends play' : 'allows at most ' + best.cost + ' back on the next turn'
    return (
      cell(k) +
      ' scored ' +
      current.gain +
      ' but let your rival take ' +
      current.cost +
      ' at ' +
      cell(current.reply) +
      '. ' +
      cell(best.pick) +
      ' scores ' +
      best.gain +
      ' and ' +
      theirs +
      '.'
    )
  }
  if (id !== 'sow') return ''
  const high = maxBy(options, (m) => m.gain)
  if (current.net === best.net && current.gain < high.gain)
    return (
      cell(high.pick) +
      ' paid ' +
      high.gain +
      ' but allowed ' +
      high.cost +
      ' back. This smaller harvest matched the best two-turn margin against the largest reply.'
    )
  if (high.gain > current.gain)
    return (
      cell(high.pick) +
      ' offered ' +
      high.gain +
      ' seeds immediately. This pit yielded ' +
      current.gain +
      '.'
    )
  return 'This pit matched the largest immediate harvest of ' + word(current.gain, 'seed') + '.'
}
function wallLesson(b, k) {
  if (b.cols !== 6 || !Number.isInteger(k)) return ''
  const offers = wallExchanges(b)
  const here = offers.find((m) => m.pick === k)
  if (!here || !Number.isFinite(here.net)) return ''
  const best = maxBy(offers, (m) => m.net)
  const cell = (j) => square(j, 6)
  const sign = (x) => (x > 0 ? '+' + x : String(x))
  const score =
    cell(k) +
    ' earned you ' +
    here.gain +
    '. ' +
    (here.wall == null
      ? 'No wall formed.'
      : 'The wall at ' + cell(here.wall) + ' gave your rival ' + here.credit + '.')
  if (best.net > here.net && best.reply != null && here.reply != null) {
    return (
      score +
      ' Against the strongest reply, ' +
      cell(best.pick) +
      ' would change the two-turn margin from ' +
      sign(here.net) +
      ' to ' +
      sign(best.net) +
      '.'
    )
  }
  return score + ' Your margin changed by ' + sign(here.margin) + '.'
}

function territory(id, b, k, i, after) {
  if (id === 'walls' && b.wallCredit) return wallLesson(b, k)
  const n = b.cols,
    c = b.cells,
    a = adjacent(k, n),
    free = a.filter((j) => +c[j] > 0)
  if (id === 'garden' || id === 'walls') {
    const offer = exchange(id, b, k, i)
    if (offer) return offer
  }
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

  if (id === 'trail') {
    if (b.round === 24)
      return 'This was the last step. Only its ' + word(+c[k], 'point') + ' counted now.'
    const rival = b.lit.find((j) => c[j] === piece(1 - i))
    if (rival != null) {
      const exits = adjacent(rival, n).filter((j) => +c[j] > 0)
      if (exits.length === 1) {
        const j = exits[0]
        if (j === k)
          return (
            'Taking ' +
            square(k, n) +
            ' closed the rival’s only exit. ' +
            (free.length ? 'You could move again.' : 'Neither path could grow.')
          )
        if (squares(b).includes(j))
          return (
            square(j, n) +
            ' would have closed the rival’s last exit at ' +
            square(rival, n) +
            '. That path could never grow again.'
          )
      }
    }
    return free.length
      ? 'After this step, ' + word(free.length, 'exit') + ' remained before the next move.'
      : 'This was a dead end. With no free neighbour, your path cannot grow.'
  }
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
// A jump needs both halves of a straight line on the recorded board.
function tigerPaths(b) {
  const neighbours = b.cells.map(() => [])
  for (const [a, z] of b.lines) {
    neighbours[a].push(z)
    neighbours[z].push(a)
  }
  function landing(cells, tiger) {
    for (const q of neighbours[tiger]) {
      const beyond = 2 * q - tiger
      if (cells[q] === '♙' && cells[beyond] === '·' && neighbours[q].includes(beyond)) return beyond
    }
  }
  const free = (cells, tiger) =>
    neighbours[tiger].some((q) => cells[q] === '·') || landing(cells, tiger) != null
  return { free, landing }
}

// Compare the four tigers' legal exits before and after a placement or move.
function trap(b, k, from) {
  const { free } = tigerPaths(b)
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
      const fifth = b.score[1] === 4
      if (jump(k))
        return (
          'This jump captured the goat at ' +
          square((from + k) / 2, 5) +
          (fifth ? '. Your fifth capture won the match.' : '. Five captures end the match.')
        )
      const capture = squares(b).find(jump)
      if (capture != null)
        return (
          'A jump to ' +
          square(capture, 5) +
          (fifth ? ' would have won with your fifth capture.' : ' could have captured a goat.')
        )
      // Choosing a piece is reversible. Judge only the committed destination.
      if (fifth && b.legal.includes('back')) {
        const { landing } = tigerPaths(b)
        for (const j of b.cells.keys()) {
          if (j === from || b.cells[j] !== '♜') continue
          const to = landing(b.cells, j)
          if (to != null)
            return (
              'Switching to the tiger on ' +
              square(j, 5) +
              ' and jumping to ' +
              square(to, 5) +
              ' would have won with your fifth capture.'
            )
        }
      }
      return ''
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
    // Placement and any removal share a turn. White places its ninth
    // stone on turn 17 and black on 18, so an earlier low count alone
    // cannot establish a win or the right to fly.
    if (Number.isInteger(b.round) && b.round >= 19 - seat) {
      const taken = 'Removing ' + square(k, 7)
      if (b.score[1 - seat] === 3)
        return taken + ' left two opposing stones and none in reserve. You won the match.'
      if (b.score[1 - seat] === 4)
        return (
          taken +
          ' left three opposing stones. ' +
          (b.round < 180
            ? 'Your rival could now fly any of them to an open intersection.'
            : 'The turn limit ended play before your rival could fly.')
        )
    }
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

function edge(b, k, seat) {
  const legal = squares(b)
  if (legal.length <= 13) {
    const choices = fenceMoves(legal)
    const chosen = choices.find((a) => a.id === k)
    if (chosen?.net == null || !Number.isInteger(b.score[1 - seat])) return ''
    const best = maxBy(choices, (a) => a.net)
    const immediate = Math.max(...choices.map((a) => a.gain))
    const greedy = maxBy(
      choices.filter((a) => a.gain === immediate),
      (a) => a.net,
    )
    function result(move) {
      const margin = b.score[seat] - b.score[1 - seat] + move.net
      return (9 + margin) / 2 + '–' + (9 - margin) / 2
    }
    const describe = (a) =>
      square(a.id, 7) + (a.gain ? ' closes ' + word(a.gain, 'square') + ' now' : ' scores nothing now')
    if (chosen.net < best.net)
      return (
        describe(chosen) +
        '. With best play from there, you finish ' +
        result(chosen) +
        '. Playing ' +
        square(best.id, 7) +
        ' instead gives you ' +
        result(best) +
        '.'
      )
    if (greedy.gain > chosen.gain && greedy.net < chosen.net)
      return (
        describe(greedy) +
        ' but leaves you ' +
        result(greedy) +
        ' with best play. By choosing ' +
        square(k, 7) +
        ' you can finish ' +
        result(chosen) +
        '.'
      )
    return (
      describe(chosen) +
      '. With best play you finish ' +
      result(chosen) +
      '. No other edge gives you a better score.'
    )
  }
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
  const unsafe = (j) => boxes(j).some((q) => openings(q) === 2)
  if (unsafe(k)) {
    const safe = squares(b).find((j) => !unsafe(j))
    const target = boxes(k).find((q) => openings(q) === 2)
    const close = adjacent(target, 7).find((j) => j !== k && b.cells[j] === '')
    return (
      'Your rival could close a square at ' +
      square(close, 7) +
      ' and move again. ' +
      (safe != null
        ? square(safe, 7) + ' avoided giving away a third side.'
        : 'Every open edge offered a closure.')
    )
  }
  return 'No square received a third side, so this move left no new immediate closure.'
}

// Reconstruct both public dice before the player sealed a direction.
// Even in review, the advice does not need the other player's choice.
function crossing(b, k, i) {
  const course = b.course
  const plan = rollPlan(course, b.score[i] - b.score[1 - i])
  if (!plan) return ''
  const { rows, cols, payoffs, p, value, mixed } = plan
  const index = rows.indexOf(k)
  if (index < 0) return ''
  const pct = (x) => Math.round(1000 * x) / 10 + '%'
  const points = (x) => pct((1 + x) / 2)
  const [a, d] = payoffs.slice(index * 2, index * 2 + 2)
  const worst = Math.min(a, d)
  const counter = cols[d < a ? 1 : 0]
  if (mixed) {
    const split = 'Try ' + pct(p) + ' right and ' + (1000 - Math.round(1000 * p)) / 10 + '% down.'
    return (
      split +
      ' If you always pick ' +
      square(k, 5) +
      ', the reply ' +
      square(counter, 5) +
      ' can hold you to ' +
      points(worst) +
      ' of match points with best play later.'
    )
  }
  if (rows.length === 2 && worst < value - 1e-8) {
    const alternative = square(rows[1 - index], 5)
    return (
      alternative +
      ' can secure ' +
      points(value) +
      ' of match points with best play later. A predictable ' +
      square(k, 5) +
      ' risks ' +
      points(worst) +
      ' against ' +
      square(counter, 5) +
      '.'
    )
  }
  const mine = courseMoves(course)[index]
  const meeting = courseMoves(course, 1).find((x) => x.at === k)
  const right = k === course.at[0] + 1
  const face =
    (right ? 'Right lifts the west face' : 'Down lifts the north face') + ' for a ' + mine.top + '. '
  const gain = mine.top * (course.gold.includes(k) ? 2 : 1)
  const place = square(k, 5)
  if (!meeting)
    return (
      face +
      'Your rival cannot reach ' +
      place +
      ' on this step, so it pays ' +
      word(gain, 'point') +
      '.'
    )
  const intro =
    cols.length === 1
      ? 'You meet at ' + place + '. '
      : place + ' pays ' + word(gain, 'point') + ' alone. '
  if (meeting.top === mine.top)
    return face + intro + 'With equal faces, you each keep your own ' + word(gain, 'point') + '.'
  const [us, them] = rollGain([k, k], [mine.top, meeting.top], course.gold)
  return (
    face +
    intro +
    'In a meeting with their ' +
    meeting.top +
    ', ' +
    (us ? 'you take ' : 'they take ') +
    word(us || them, 'point') +
    '.'
  )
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

  const top = (j) => (j === pos + 1 ? 7 - orientation[2] : orientation[1])
  const options = squares(b).map((j) => ({ j, value: score(pos, orientation, j) }))
  const best = maxBy(options, (t) => t.value)
  const value = options.find((t) => t.j === k)?.value
  if (best.value > value)
    return (
      square(best.j, 5) +
      ' put ' +
      top(best.j) +
      ' on top instead of ' +
      top(k) +
      '. Including this roll, it raised the best possible sum from ' +
      value +
      ' to ' +
      word(best.value, 'point') +
      '.'
    )
  const reason =
    k === pos + 1
      ? 'Right lifts the west face, opposite ' + orientation[2] + '.'
      : 'Down lifts the north face.'
  return (
    reason +
    ' The ' +
    word(top(k), 'point') +
    ' here counted toward a possible ' +
    word(value, 'point') +
    ' from this position.'
  )
}

// Analyse each move from the same public board as the server player.
// In a path game, fewer exits need not be better than a forced reply.
function thread(b, k) {
  const open = b.cells.map((c) => !c)
  const analyse = pathPairing(open)
  const { winning, exits, partner } = analyse(k)
  if (!exits.length) return 'This move left no legal reply.'
  if (winning) {
    const j = exits[0]
    return (
      square(k, 5) +
      ' kept a winning pairing. Answer ' +
      square(j, 5) +
      ' with ' +
      square(partner[j], 5) +
      '. Each step into a pair leaves its partner open.'
    )
  }
  const target = squares(b).find((j) => analyse(j).winning)
  open[k] = false
  const check = pathPairing(open)
  const answer = exits.find((j) => check(j).winning)
  if (answer == null) return ''
  return (
    square(answer, 5) +
    ' gave your rival a forced win after this move. ' +
    (target != null
      ? 'You could force a win by stepping to ' + square(target, 5) + ' instead.'
      : 'Every available step allowed a winning reply.')
  )
}

// With both endpoints already known, a tile with just two neighbours
// must use both edges. A forced chain between the endpoints that misses
// even one square proves a complete tour impossible.
function trappedEnds(rest, near, ends) {
  if (ends.length !== 2 || ends.some((j) => near[j].length !== 1)) return
  const [a, b] = ends
  const paths = new Map([[a, [a]]])
  for (const [j, path] of paths) {
    if (j === b) return path.length < rest.length ? path : undefined
    for (const v of near[j])
      if (!paths.has(v) && (near[j].length <= 2 || near[v].length <= 2)) paths.set(v, [...path, v])
  }
}

function tour(b, k) {
  const counts = knightCounts(b.cells)
  if (counts?.[k] == null) return ''
  if (b.score[0] === 24) return 'This step visited the last square.'
  if (!b.score[0] && k % 2)
    return 'This start cannot cover all 25 squares. A knight alternates colours. Start on the colour of A1, which has 13 squares.'
  const rest = range(25).filter((j) => j !== k && !b.cells[j])
  const neighbour = (a, j) =>
    ((a % 5) - (j % 5)) ** 2 + (Math.floor(a / 5) - Math.floor(j / 5)) ** 2 === 5
  const exits = rest.filter((j) => neighbour(k, j))
  const near = range(25).map((j) => rest.filter((t) => neighbour(j, t)))
  const ends = rest.filter((j) => near[j].length <= 1)
  if (!counts[k]) {
    const options = squares(b).filter((j) => counts[j])
    if (!options.length)
      return 'No jump could complete a tour from here. Look back for the first move that lost every finish.'
    const other = maxBy(options, (j) => counts[j])
    const tryInstead =
      ' ' + square(other, 5) + ' would have kept ' + word(counts[other], 'full tour') + '.'
    const chain = trappedEnds(rest, near, ends)
    if (chain && chain.length <= 8)
      return (
        'The two ends each had just one exit. Two-exit squares then forced ' +
        chain.map((j) => square(j, 5)).join('–') +
        ', leaving ' +
        word(rest.length - chain.length, 'square') +
        ' outside the path.' +
        tryInstead
      )
    if (!exits.length) return 'This square had no unvisited knight exit.' + tryInstead
    if (ends.length > 2)
      return (
        'This left ' +
        ends.length +
        ' squares with at most one unvisited neighbour. Only two can be ends.' +
        tryInstead
      )
    return square(k, 5) + ' ruled out every full tour.' + tryInstead
  }
  const result = square(k, 5) + ' kept ' + word(counts[k], 'full tour') + '.'
  if (ends.length === 2) {
    const first = ends.filter((j) => exits.includes(j))
    if (first.length === 1)
      return (
        result +
        ' Continue to ' +
        square(first[0], 5) +
        '. The other end at ' +
        square(
          ends.find((j) => j !== first[0]),
          5,
        ) +
        ' is out of reach this turn.'
      )
  }
  if (exits.length > 1) {
    const cells = [...b.cells]
    cells[k] = b.score[0] + 1
    const next = knightCounts(cells)
    const viable = exits.filter((j) => next?.[j])
    if (viable.length === 1)
      return (
        result +
        ' Of the ' +
        exits.length +
        ' legal jumps, only ' +
        square(viable[0], 5) +
        ' could come next.'
      )
  }
  return result + ' Check the corners before leaving a square that gives them an exit.'
}

function stars(b, k, seat, ends, shortest) {
  const [, sun, start, moon] = ends
  const routes = starRoutes(b.cells, b.lit[0], seat)
  const route = routes?.[k]
  if (!route) return ''
  if (seat && k === moon) return 'Both pairs are connected. The two paths share no square.'
  if (route.count) {
    if (k === sun)
      return (
        'The suns joined. Your partner still had ' +
        word(route.count, 'route') +
        ' from ' +
        square(start, 5) +
        ' to ' +
        square(moon, 5) +
        '.'
      )
    const alone = shortest(k)
    if (!seat && alone < route.sun - 1)
      return (
        'The suns could meet in ' +
        word(alone, 'more step') +
        '. Leaving the moons a route required at least ' +
        (route.sun - 1) +
        ' more steps for the suns.'
      )
    if (seat)
      return (
        square(k, 5) +
        ' left ' +
        word(route.count, 'route') +
        ' to the second moon. The shortest needed ' +
        word(route.steps - 1, 'more step') +
        '.'
      )
    return (
      square(k, 5) +
      ' left ' +
      word(route.count, 'way') +
      ' to connect both pairs. The shortest finish needed ' +
      word(route.steps - 1, 'more step') +
      ' between you.'
    )
  }
  const alternatives = squares(b).filter((j) => routes[j]?.count)
  const other = alternatives.length ? maxBy(alternatives, (j) => routes[j].count) : null
  const suggestion =
    other != null
      ? ' ' + square(other, 5) + ' would have kept ' + word(routes[other].count, 'way') + ' to finish.'
      : ''
  if (!seat && !isFinite(shortest(start, moon, k)) && isFinite(shortest(start, moon)))
    return 'Taking ' + square(k, 5) + ' cut the last route between the moons.' + suggestion
  if (other == null)
    return 'There was no complete solution even before this move. Look earlier for the last step that left both pairs a route.'
  if (!seat && isFinite(shortest(k)) && isFinite(shortest(start, moon, k))) {
    // Each route still exists alone. Is there a particular free square
    // that both must use? Remove it in each independent search to prove it.
    const shared = b.cells.findIndex(
      (x, j) =>
        !x && j !== k && !isFinite(shortest(k, sun, j)) && !isFinite(shortest(start, moon, k, j)),
    )
    return (
      (shared >= 0
        ? square(k, 5) + ' left both pairs needing ' + square(shared, 5) + '. Only one path can use it.'
        : 'Each pair could still connect alone, but every sun path would block the moons.') + suggestion
    )
  }
  return (
    'From ' +
    square(k, 5) +
    ' there was no way to reach the other ' +
    (seat ? 'moon.' : 'sun.') +
    suggestion
  )
}

function path(game, b, k, seat) {
  const ends = game === 'constellation' ? starEnds(b.cells) : null
  if (game === 'constellation' && !ends) return ''
  const end = game === 'route' ? 35 : ends ? ends[seat ? 3 : 1] : 24
  if (k === end && !ends && game !== 'tour' && game !== 'path') return 'This step reached the goal.'
  if (!Number.isInteger(k)) return ''
  if (game === 'tour') return tour(b, k)
  if (game === 'path') return thread(b, k)
  const n = b.cols
  function shortest(start, goal = end, blocked = -1, also = -1) {
    const frontier = [start],
      distance = Array(b.cells.length).fill(Infinity)
    distance[start] = 0
    for (const p of frontier) {
      if (p === goal) return distance[p]
      const d = game === 'route' ? +b.cells[p] : 1
      for (const q of [step(p, n, d, 0), step(p, n, -d, 0), step(p, n, 0, d), step(p, n, 0, -d)]) {
        if (
          q < 0 ||
          q === blocked ||
          q === also ||
          Number.isFinite(distance[q]) ||
          (q !== goal && game !== 'route' && b.cells[q] && b.cells[q] !== '♟')
        )
          continue
        distance[q] = distance[p] + 1
        frontier.push(q)
      }
    }
    return Infinity
  }
  if (ends) return stars(b, k, seat, ends, shortest)
  const remain = shortest(k),
    choices = squares(b),
    best = Math.min(...choices.map((j) => shortest(j)))
  // Older Star Chart records could keep a stale score immediately after
  // Undo. The number of steps in the prompt always followed the live path.
  const budget = game === 'route' ? Number(b.hint.match(/(\d+) steps left$/)?.[1]) : 16 - b.score[0]
  if (!Number.isInteger(budget) || budget < 1) return ''
  const left = budget - 1
  if (!Number.isFinite(remain) && best > left)
    return game === 'route' && left > 0
      ? 'No path from this square reached the star. Undo restores the previous square and its step.'
      : 'No remaining route could reach the goal in time.'
  if (Number.isFinite(remain) && remain > left)
    return (
      'This left ' +
      word(left, 'step') +
      ' for a route needing ' +
      remain +
      '. ' +
      (best <= left
        ? square(
            choices.find((j) => shortest(j) === best),
            n,
          ) + ' still fit the budget.'
        : game === 'route' && left > 0
          ? 'Undo can recover a step.'
          : 'An earlier detour spent the spare steps.')
    )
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

function lights(b, k, cap) {
  const plan = lightPlan(b.cells)
  if (!plan.length) return ''
  const ordered = plan.includes(k)
  const rest = ordered ? plan.filter((j) => j !== k) : [k, ...plan]
  if (!rest.length) return 'This press extinguished the last lights.'
  const needed = rest.length,
    left = cap - b.round
  if (needed > left)
    return (
      'This left ' +
      word(left, 'press', 'presses') +
      ' for a board needing ' +
      needed +
      '. ' +
      (plan.length <= left + 1
        ? 'Pressing ' + square(plan[0], 3) + ' instead would still fit the limit.'
        : 'The board was already beyond the limit.')
    )
  return ordered
    ? 'This kept the shortest solution. Press ' +
        rest.map((j) => square(j, 3)).join(', ') +
        ' once each in any order.'
    : square(k, 3) +
        ' must be pressed again to cancel this move. Starting at ' +
        square(plan[0], 3) +
        ' allowed a solution in ' +
        word(plan.length, 'press', 'presses') +
        '.'
}
// The final personal total can be a poor guide. Even the seventh pick
// chooses which row and column the opponent may use to finish.
function ledgerReply(b, k, i) {
  const plan = ledgerMoves(b.cells, squares(b), b.score, i, b.round)
  if (!plan || b.round === 8) return ''
  const selected = plan.choices.find((m) => m.id === k)
  const best = plan.choices.find((m) => m.score === plan.best)
  if (!selected) return ''
  const cell = (n) => square(n, 5)
  const better = (m) =>
    cell(m.id) + (m.score ? ' lets you force a win.' : ' guarantees at least a draw.')
  const reply = (m) =>
    cell(m.id) +
    ' lets your rival ' +
    (m.score ? 'force a win' : 'hold a draw') +
    (m.reply == null ? '' : ' by replying at ' + cell(m.reply)) +
    '.'
  if (selected.score < plan.best) return reply(selected) + ' ' + better(best)
  if (b.round === 7) {
    const higher = plan.choices.find(
      (m) =>
        m.score < selected.score && +b.cells[m.id] > +b.cells[k] && b.score[i] + +b.cells[m.id] <= 25,
    )
    if (higher) return better(selected) + ' Taking more at ' + reply(higher)
  }
  return ''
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

// A selected tile can affect a row, a column and both diagonals. Subtract
// the change on any shared line so an in-row swap preserves its total.
function squareSwap(b, k, after) {
  const a = b.lit?.[0]
  if (a == null || !Number.isInteger(k) || b.cells.length !== 49) return ''
  if (a === k) return 'Picking the same tile twice cancelled the selection. No line changed.'
  const totals = Array(16).fill(0)
  function lines(j) {
    const x = j % 7,
      y = Math.floor(j / 7)
    return [y, x + 7, ...(x === y ? [14] : []), ...(x + y === 6 ? [15] : [])]
  }
  for (let j = 0; j < 49; j++) for (const t of lines(j)) totals[t] += +b.cells[j]
  const balanced = (t) => t.filter((x) => x === 175).length
  function swap(j) {
    const copy = totals.slice(),
      delta = b.cells[j] - b.cells[a]
    for (const t of lines(a)) copy[t] += delta
    for (const t of lines(j)) copy[t] -= delta
    return copy
  }
  const result = swap(k),
    score = balanced(result)
  if (balanced(totals) !== b.score[0] || score !== after.score[0]) return ''
  const others = squares(b).filter((j) => j !== a)
  if (!others.length) return ''
  const best = maxBy(others, (j) => balanced(swap(j)))
  if (balanced(swap(best)) > score)
    return (
      'With ' +
      square(a, 7) +
      ' selected, exchanging it with ' +
      square(best, 7) +
      ' left ' +
      balanced(swap(best)) +
      ' lines at 175. This swap left ' +
      score +
      '.'
    )
  const t = totals.findIndex((v, j) => v !== 175 && result[j] === 175)
  const row =
    t < 7
      ? 'row ' + (t + 1)
      : t < 14
        ? 'column ' + 'ABCDEFG'[t - 7]
        : t === 14
          ? 'the A1–G7 diagonal'
          : 'the G1–A7 diagonal'
  if (t >= 0)
    return (
      'This corrected ' +
      row +
      ' from ' +
      totals[t] +
      ' to 175, leaving ' +
      score +
      ' balanced lines out of 16.'
    )
  return (
    'This swap left ' + score + ' lines at 175. No exchange with ' + square(a, 7) + ' alone left more.'
  )
}

export function boardLesson(game, b, k, i, after, previous, complete) {
  switch (game) {
    case 'five':
    case 'blind':
    case 'stack': {
      const earlier = game === 'blind' ? previous() : []
      return lines(game, b, k, i, earlier, complete)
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
      return edge(b, k, i)
    case 'cube':
      return b.course ? crossing(b, k, i) : roll(b, k)
    case 'maze':
    case 'path':
    case 'tour':
    case 'route':
    case 'constellation':
      return path(game, b, k, i)
    case 'relay':
    case 'eclipse':
      return lights(b, k, game === 'relay' ? 18 : 15)
    case 'hunt': {
      const plan = lanternPlan(b.cells)
      if (!plan || plan.wins[k] == null) return ''
      const { possible, picks, wins, best, direct } = plan
      const n = possible.length
      const point = square(picks.includes(k) ? k : picks[0], 6)
      if (best > direct) {
        const reason =
          n === 4
            ? 'Either distance leaves your rival two possible squares.'
            : 'All three targets give the same distance, so your rival faces the same choice.'
        return (
          point +
          ' cannot hold the lantern. ' +
          reason +
          ' With best replies, this wins ' +
          best +
          ' of ' +
          n +
          ' possible locations. A direct guess wins only ' +
          direct +
          '.'
        )
      }
      if (n === 1) return 'All known distances pointed to ' + point + '.'
      if (wins[k] < best) {
        const sizes = []
        for (const t of possible)
          if (t !== picks[0]) {
            const d = distance(picks[0], t, 6)
            sizes[d] = (sizes[d] || 0) + 1
          }
        const why = sizes.includes(1)
          ? ''
          : 'At ' + point + ' every miss leaves your rival at least two possible squares. '
        return (
          why +
          'With best replies, ' +
          point +
          ' wins ' +
          best +
          ' of ' +
          n +
          ' possible locations. ' +
          square(k, 6) +
          ' wins ' +
          wins[k] +
          '.'
        )
      }
      return (
        (possible.includes(k) ? '' : 'This could only be a miss. ') +
        'With best replies, ' +
        square(k, 6) +
        ' wins ' +
        best +
        ' of ' +
        n +
        ' possible locations. No other move wins more.'
      )
    }
    case 'ledger': {
      const finish = ledgerFinish(b, k, i)
      if (finish && b.round < 7) return finish
      const reply = ledgerReply(b, k, i)
      if (reply || finish) return reply || finish
      const score = b.score[i] + Number(b.cells[k]),
        left = 4 - Math.ceil(b.round / 2)
      if (score > 25) return 'This pick brought the total to ' + score + ', above the limit of 25.'
      if (left && score + left > 25)
        return 'Even ' + word(left, 'more pick') + ' at one point each would exceed 25.'
      return (
        'This left ' + word(25 - score, 'point') + ' of headroom for ' + word(left, 'more pick') + '.'
      )
    }
    case 'sow':
      return exchange(game, b, k, i)
    case 'seven':
      return squareSwap(b, k, after)
  }
  return ''
}
