// One coaching point, computed locally from a participant's own decision.
// Do not use a later position or a hidden simulator state to judge a move.
import { cellName as square, signal, seenTiles, oracleTests, codeOptions } from './patterns.js'
import { compareProbes } from './code-probes.js'
import { marks, nums, squares, word } from './counterplay.js'
import { twinRisk } from './twins.js'
import { formulaChart, pairOffer, threeDigitHands } from './formula-pairs.js'
import { formulaPlan } from './deduction.js'
import { boardLesson } from './coach-board.js'
import { tableLesson } from './coach-table.js'

// A sealed offer is judged against the other claim only after both
// lock. The rival's hand is never inferred from a subsequent total.
function pairLesson(offer, hand, id, note) {
  if (hand.length !== 3 || !hand.every((x) => Number.isInteger(x) && x >= 1 && x <= 9)) return ''
  const { target, low, high } = offer
  const blocked = note?.startsWith('Both claimed ')
  if (!blocked && !note?.startsWith('Pairs split ')) return ''
  const chosen = Number(id.at(-1))
  const other = chosen === low ? high : low
  const rival = blocked ? chosen : other
  const chart = formulaChart(target, low, high)
  const improved = rival === low ? chart.left : chart.right
  const count = threeDigitHands.reduce(
    (n, { weight }, i) => n + (chart.base[i] >= 3 && improved[i] < 3 ? weight : 0),
    0,
  )
  function best(pair) {
    const cards = pair ? [...hand, pair, pair] : hand
    const proof = {}
    formulaPlan('Target ' + target + '  ·  Total —  ·  0 of ' + cards.length, cards, true, proof)
    return proof.line + ' = ' + proof.value
  }
  const free = blocked ? other : chosen
  const base = best(),
    added = best(free)
  const difference =
    base === added
      ? 'Either way, your best was ' + base
      : blocked
        ? 'Blocking left ' + base + '. With ' + free + 's, you had ' + added
        : 'With ' + free + 's, you had ' + added + '. A block leaves ' + base
  return (
    'Read left to right. ' +
    difference +
    '. Two ' +
    rival +
    's turn a miss into an exact hit on ' +
    count +
    ' of 729 starting rolls.'
  )
}

function quiz(game, b, after, id) {
  const answer = after.answer,
    c = b.cells
  switch (game) {
    case 'flags':
      return signal(c[0])?.description || ''
    case 'word': {
      const missing = c.find(
        (ch) => c.filter((t) => t === ch).length > [...id].filter((t) => t === ch).length,
      )
      if (missing && /^[A-Z]{6}$/.test(id))
        return (
          'The original choice ' +
          id +
          ' was short of ' +
          missing +
          '. The tray held ' +
          word(c.filter((t) => t === missing).length, 'copy', 'copies') +
          ' of that letter.'
        )
      return (
        'The letters in alphabetical order are ' +
        [...c].sort().join(' ') +
        '. Compare repeated letters as well as the first one.'
      )
    }
    case 'pyramid': {
      const k = c.indexOf('?')
      if (k >= 0)
        return 'Add the two stones under the gap. ' + c[k + 6] + ' + ' + c[k + 8] + ' = ' + answer + '.'
      break
    }
    case 'recall':
      if (b.memorize?.length === 8 && id !== answer && b.memorize.includes(id))
        return (
          'The original choice ' +
          id +
          ' was in position ' +
          (1 + b.memorize.indexOf(id)) +
          '. Counting from the left, position ' +
          nums(b.hint)[0] +
          ' held ' +
          answer +
          '.'
        )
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
  // An impossible probe uses an attempt. Only recommend one for a
  // strict reduction in the largest group, with time left to answer.
  const { choice, worst, direct } = compareProbes(game, left, [], b.round === 7)
  const probe = worst?.guess || choice
  if (!probe) return progress
  if (worst?.outside && worst.max < direct) {
    return (
      progress +
      ' ' +
      probe.join('') +
      ' is ruled out. Trying it leaves at most ' +
      worst.max +
      '. Any surviving guess can leave ' +
      direct +
      ' or more.'
    )
  }
  if (b.round === 7) return progress + ' For the last attempt, ' + probe.join('') + ' still fits.'
  return (
    progress +
    ' Trying ' +
    probe.join(' ') +
    ' next would leave at most ' +
    word(worst?.max ?? 1, 'possibility', 'possibilities') +
    '.'
  )
}

const boardGames = new Set([
  'five',
  'blind',
  'stack',
  'garden',
  'walls',
  'trail',
  'orbit',
  'mill',
  'goats',
  'fence',
  'cube',
  'bingo',
  'maze',
  'path',
  'tour',
  'route',
  'constellation',
  'relay',
  'eclipse',
  'hunt',
  'ledger',
  'sow',
  'seven',
  'pairs',
])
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
  if (typeof id !== 'string') return ''
  if (after.answer != null) return Array.isArray(b.cells) ? quiz(game, b, after, id) : ''
  if (boardGames.has(game) && (!b.cells || b.cells.length !== b.cols ** 2)) return ''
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
      const risk = !record.partial && twinRisk(legal, seen, first, glyph, b.score, i, b.round)
      if (risk) {
        const repeat = seen.has(k) ? k : risk.known[0]
        return (
          'Of ' +
          risk.hidden +
          ' unseen tiles, one matched ' +
          glyph +
          '. ' +
          risk.known.length +
          ' would reveal a pair your rival could take. A deliberate miss at ' +
          square(repeat, 4) +
          ' would leave them that risk.'
        )
      }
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
    case 'oracle': {
      const possible = squares(b),
        n = possible.length
      if (n === 1) return 'Only ' + possible[0] + ' fit the clues. A direct guess would settle it.'
      if (b.round >= 23)
        return 'This was your last turn. A question could narrow the list, but only a guess could win.'
      if (id.startsWith('q')) {
        const options = oracleTests(possible)
        const [label, test] = options[+id[1]]
        const yes = possible.filter(test).length
        if (!yes || yes === n)
          return (
            'Every remaining number gave the same answer. Asking “' +
            options[0][0] +
            '?” would split them into groups of ' +
            Math.ceil(n / 2) +
            ' and ' +
            Math.floor(n / 2) +
            '.'
          )
        if (n === 2)
          return (
            'Only ' +
            possible.join(' and ') +
            ' remained. Guessing either could win immediately. Even a miss would leave one, just like this question.'
          )
        // Only describe the reply in this participant's private notebook.
        const reply = after.note
        if (reply === label + '?  Yes' || reply === label + '?  No') {
          const kept = possible.filter((j) => test(j) === reply.endsWith('Yes'))
          if (kept.length === 1)
            return (
              'That answer ruled out all but ' +
              kept[0] +
              '. A direct guess on your next turn would win if the game continued.'
            )
          if (kept.length === 2)
            return (
              'The reply left only ' +
              kept.join(' and ') +
              '. A direct guess could now win, and a miss would leave just one.'
            )
          if (kept.length <= 4)
            return (
              'The reply left only ' +
              kept.join(', ') +
              '. Asking “' +
              oracleTests(kept)[0][0] +
              '?” next splits the list into ' +
              Math.ceil(kept.length / 2) +
              ' and ' +
              Math.floor(kept.length / 2) +
              '.'
            )
        }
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
        ' numbers. Asking “' +
        oracleTests(possible)[0][0] +
        '?” removes at least ' +
        Math.floor(n / 2) +
        '.'
      )
    }
    case 'formula': {
      if (!b.strip?.length) return ''
      const digits = marks(b).map(Number)
      const offer = pairOffer(b.hint, b.legal)
      if (offer) return pairLesson(offer, digits, id, after.note)
      const plan = {}
      const action = formulaPlan(b.hint, digits, true, plan)
      if (action == null || !b.legal.includes(String(action))) return ''
      const gap = Math.abs(plan.target - plan.value)
      const chosen = String(action) === id ? plan : {}
      if (chosen !== plan && formulaPlan(b.hint, digits, true, chosen, id) == null) return ''
      const miss = Math.abs(plan.target - chosen.value)
      const finish = gap ? 'the closest finish, ' + gap + ' away' : 'an exact finish'
      if (miss > gap || (miss === gap && chosen.digits > plan.digits)) {
        const route =
          action === 'bank'
            ? 'Banking ' + plan.value
            : 'Going left to right, ' + plan.line + ' = ' + plan.value
        if (miss === gap)
          return (
            'The same gap takes fewer digits. ' +
            route +
            ' used ' +
            plan.digits +
            ' instead of ' +
            chosen.digits +
            '.'
          )
        return 'This choice left a minimum gap of ' + miss + '. ' + route + ' gave ' + finish + '.'
      }
      if (id === 'bank')
        return 'Banking ' + chosen.value + ' secured ' + finish + '. No extra digit could improve it.'
      if (['+', '−', '×'].includes(id))
        return (
          'With ' +
          id +
          ' selected, a ' +
          chosen.digit +
          ' next kept ' +
          finish +
          ' at ' +
          chosen.value +
          ' within reach.'
        )
      return (
        'From this digit, reading left to right, ' +
        chosen.line +
        ' = ' +
        chosen.value +
        ' gave ' +
        finish +
        '.'
      )
    }

    default:
      return boardGames.has(game) && game !== 'bingo'
        ? boardLesson(game, b, k, i, after, previous, !record.partial)
        : tableLesson(game, b, id, i, after, previous, !record.partial, event.round)
  }
}
