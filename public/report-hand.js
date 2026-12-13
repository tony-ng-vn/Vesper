// Only the information available before today’s duel. The two sets of
// replies are loaded separately, after choosing an opening at that table.
export const hands = [
  { names: ['Noor', 'Iris'], source: 'Mara', cards: [6, 2, 8, 7, 3, 5, 1, 4], rank: 11, pieces: 2 },
  { names: ['Silas', 'Perrin'], source: 'Juno', cards: [6, 8, 4, 7, 5, 2, 3, 1], rank: 5, pieces: 7 },
]

export function rounds({ moves }) {
  let mine = 0,
    theirs = 0
  return moves.match(/../g).map((pair) => {
    const [a, b] = Array.from(pair, Number)
    if (a !== b) {
      const adjacent = Math.abs(a - b) === 1
      const points = adjacent ? 3 : 2
      if (adjacent ? a < b : a > b) mine += points
      else theirs += points
    }
    return { a, b, mine, theirs }
  })
}
const score = ({ score }) => score.join('–')
const result = ({ score: [a, b] }) => (a === b ? 'Draw' : a > b ? 'Win' : 'Loss')
const rank = (n) => 'Rank ' + n
function choose(selected) {
  const cards = Array.from({ length: 8 }, (_, i) => i + 1).map(
    (n) =>
      '<button type="button" data-do="twelveDecide" data-v="' +
      n +
      '" aria-label="Play ' +
      n +
      '"' +
      (selected ? ' aria-pressed="' + (selected === n) + '"' : '') +
      '>' +
      n +
      '</button>',
  )
  return '<div class="xr-hand" role="group" aria-label="Opening card">' + cards.join('') + '</div>'
}
function ledger(plays, rival) {
  const rows = plays.map(
    ({ a, b, mine, theirs }, i) =>
      '<tr><th scope="row">' +
      (i + 1) +
      '</th><td>' +
      a +
      '</td><td>' +
      b +
      '</td><td>' +
      mine +
      '–' +
      theirs +
      '</td></tr>',
  )
  return (
    '<details class="xii-preview" data-fold="report-rounds"><summary>All eight rounds</summary><table><thead><tr><th>Round</th><th>You</th><th>' +
    rival +
    '</th><th>Score</th></tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table></details>'
  )
}
function reveal({ a, b, mine, theirs }, rival) {
  const caption =
    mine + theirs === 0
      ? 'Equal cards score nothing.'
      : (mine ? 'You score ' : rival + ' scores ') +
        (mine || theirs) +
        (mine + theirs === 3 ? ' with the lower card.' : ' with the higher card.')
  return (
    '<div class="xr-pair"><div>You<b>' +
    a +
    '</b></div><span>' +
    caption +
    '</span><div>' +
    rival +
    '<b>' +
    b +
    '</b></div></div>'
  )
}
export function exercise({ show, button, group, txt, hint, split, toast }) {
  function present(index, card = 0, lines = null) {
    const {
      names: [me, rival],
      source,
      cards,
      pieces,
      rank: place,
    } = hands[index]
    const foot = button('Play as ' + hands[1 - index].names[0], 'twelveDecide', 'next')
    let left,
      right,
      waiting = false
    const title = card ? 'The opening revealed' : 'Trust the report?'
    if (!card) {
      const strip = cards.map((n) => '<b>' + n + '</b>').join(' ')
      left =
        group(
          'Day 3 · The Procession',
          '<h3>You are ' +
            me +
            ', facing ' +
            rival +
            '.</h3>' +
            txt(rank(place) + ' of 12 · ' + pieces + ' pieces. Top four skip the play-in.') +
            hint('A win pays 6 pieces, a draw 3 and a loss 0.'),
        ) +
        group(
          source + '’s report',
          txt(rival + ' played these cards yesterday, in order.') +
            '<div class="xr-note">' +
            strip +
            '</div>' +
            hint('Both get 1–8 again. Use each card once.'),
        )
      right = group(
        'Choose your first card',
        txt('Play in secret. Higher wins 2. Consecutive ranks give the lower card 3. Ties score 0.') +
          choose(0) +
          txt('Most points after eight rounds wins.') +
          hint('Residents finish your duel. The five other results stay fixed.'),
      )
    } else {
      const line = lines[card - 1]
      const plays = rounds(line)
      const repeat = plays[0].b === cards[0]
      const standing = line.rank <= 4 ? 'Through to day 4' : 'Play-in'
      left =
        group(
          'Round 1 · You are ' + me,
          '<h3 tabindex="-1" data-report-result>' +
            rival +
            (repeat ? ' repeats the six.' : ' switches to seven.') +
            '</h3>' +
            reveal(plays[0], rival),
        ) +
        group(
          'After eight rounds',
          '<h3>' +
            result(line) +
            ' ' +
            score(line) +
            ' · ' +
            standing +
            '</h3>' +
            txt(line.pieces + ' pieces · ' + rank(line.rank) + ' of 12.') +
            hint('You started at rank ' + place + '. Only the top four skip the play-in.') +
            ledger(plays, rival),
        )
      right =
        group(
          'What ' + me + ' played',
          '<div class="xr-compare"><span>With ' +
            source +
            '’s report</span><b>5</b><span>' +
            result(lines[4]) +
            ' ' +
            score(lines[4]) +
            '</span>' +
            '<span>Without it</span><b>7</b><span>' +
            result(lines[6]) +
            ' ' +
            score(lines[6]) +
            '</span></div>' +
            hint('A five beats another six. A seven loses to it.'),
        ) +
        group(
          'Try another opening',
          choose(card) +
            hint(rival + ' opens the same way. Both residents can play differently from round two.'),
        )
    }
    show({
      title,
      body: '<div class="xr">' + split(left, right) + '</div>',
      foot,
      step: 'report-' + index + '-' + card,
      choose: async (value) => {
        if (waiting) return
        if (value === 'next') return present(1 - index)
        if (!/^[1-8]$/.test(value) || Number(value) === card) return
        waiting = true
        try {
          const data =
            lines ||
            (index === 0 ? await import('./report-noor.js') : await import('./report-silas.js')).lines
          present(index, Number(value), data)
        } catch {
          waiting = false
          toast('Could not open the result. Choose a card to retry.')
        }
      },
    })
  }
  present(0)
}
