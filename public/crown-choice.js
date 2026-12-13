// Practice table. A player can recover every remaining pair of cards
// from the five public reveals. The sealed ending loads on first play.
export const pots = [3, -4, -2, 5, 2, 1, 4]
export const prior = [
  [4, 6, 3, 4],
  [1, 2, 1, 2],
  [2, 1, 2, 1],
  [7, 5, 7, 3],
  [3, 4, 6, 6],
]
const names = ['Iris', 'Sol', 'Mara', 'You']
export const hands = names.map((_, i) =>
  [1, 2, 3, 4, 5, 6, 7].filter((rank) => !prior.some((row) => row[i] === rank)),
)

function table(labels, rows) {
  const cells = (values, tag) => values.map((v) => '<' + tag + '>' + v + '</' + tag + '>').join('')
  return (
    '<table><thead><tr>' +
    cells(labels, 'th') +
    '</tr></thead><tbody>' +
    rows
      .map(([who, ...values]) => '<tr><th scope="row">' + who + '</th>' + cells(values, 'td') + '</tr>')
      .join('') +
    '</tbody></table>'
  )
}
function scores(result) {
  const points = result?.score || [0, 3, 0, 0]
  const rows = names.map((name, i) => [
    name,
    points[i],
    result ? result.pieces[i] : hands[i].join(' &amp; '),
  ])
  return (
    '<div class="xii-preview xc-score">' +
    table(['Seat', 'Points', result ? 'Pieces' : 'Cards left'], rows) +
    '</div>'
  )
}
function history(result) {
  const rows = (result?.rounds || prior).map((row, i) => [
    (pots[i] < 0 ? 'Ash ' : 'Crown ') + Math.abs(pots[i]),
    ...row,
  ])
  return (
    '<details class="xii-preview" data-fold="crown-rounds"><summary>' +
    (result ? 'All seven rounds' : 'First five rounds') +
    '</summary>' +
    table(['Prize', ...names], rows) +
    '</details>'
  )
}
// Edition II, draw 4420612. Same hands and standings after the first
// five reveals. Show only the matching line after the guest has played.
function seasonFork(txt, hint) {
  return (
    '<details class="xii-preview" data-fold="crown-season"><summary>Where three pieces led</summary>' +
    txt('In a simulated season, Mara held your cards. The leader kept the 7. Mara won the next two matches either way.') +
    table(['Mara’s path', 'Play 5', 'Play 7'], [
      ['Day 1 award', '1 piece', '4 pieces'],
      ['Day 3 rank', '4th', '1st'],
      ['Day 4 rival', 'Silas', 'Rook'],
      ['Finish', 'Out in play-off', 'Champion'],
    ]) +
    hint('With these opening plans across 1,200 draws, the 7 won 128 titles and the 5 won 66. In 50 draws, switching to 7 cost the title.') +
    '</details>'
  )
}
function cards(rank) {
  const buttons = hands[3].map(
    (card) =>
      '<button type="button" data-do="twelveDecide" data-v="rank-' +
      card +
      '" aria-label="Play ' +
      card +
      ' for the one-point crown"' +
      (rank ? ' aria-pressed="' + (card === rank) + '"' : '') +
      '>' +
      card +
      '</button>',
  )
  return (
    '<div class="xr-hand xc-hand" role="group" aria-label="Your sixth card">' +
    buttons.join('') +
    '</div>'
  )
}

export function exercise({ button, group, txt, hint, split, show, toast }) {
  function present(finish, rank, changed = false) {
    let waiting = false
    const result = finish?.(rank, changed)
    const left = group(
      'Day 1 · Crown &amp; Ash',
      (result
        ? '<h3 tabindex="-1" data-crown-result>' + result.place + '</h3>'
        : '<h3>Only Sol has scored.</h3>') + scores(result),
    )
    const right = result
      ? group(
          'One-point crown · Round 6',
          '<h3>You played ' +
            rank +
            '. Sol played ' +
            result.rounds[5][1] +
            '.</h3>' +
            cards(rank) +
            txt(result.line) +
            hint('Sol can guarantee first. A 3 now saves the 7 to win or burn the last crown.') +
            history(result) +
            (changed ? '' : seasonFork(txt, hint)),
        )
      : group(
          'Round 6 of 7',
          '<h3>One point now. Four next.</h3>' +
            txt('Choose a card. Highest wins. A tie at the top burns the crown.') +
            cards() +
            hint('Places pay 6, 4, 2 and 0 pieces. Ties split evenly.') +
            history(),
        )
    show({
      title: result ? 'The last two crowns' : 'The small crown',
      body: '<div class="xr xc">' + split(left, right) + '</div>',
      foot: result ? button(changed ? 'Restore Sol’s 3' : 'Try Sol’s 7', 'twelveDecide', 'swap') : '',
      step: 'crown-' + rank + '-' + changed,
      choose: async (value) => {
        if (waiting) return
        if (finish && value === 'swap') return present(finish, rank, !changed)
        if (value !== 'rank-5' && value !== 'rank-7') return
        const next = Number(value.at(-1))
        if (next === rank) return
        waiting = true
        try {
          const settle = finish || (await import('./crown-ending.js')).finish
          present(settle, next, changed)
        } catch {
          waiting = false
          toast('Result unavailable. Reload to try the decision again.')
        }
      },
    })
  }
  present()
}
