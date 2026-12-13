// Public information at the start of the sixth lot, Juno on the left.
// The sealed offers and every continuation load only after a bid.
export const order = ['Jade', 'Jade', 'Amber', 'Onyx', 'Amber', 'Jade', 'Amber', 'Onyx']
export const prior = [
  [6, 5],
  [5, 4],
  [3, 5],
  [3, 2],
  [4, 5],
]

export function account(bids) {
  const sets = [{}, {}]
  const coins = [18, 18]
  const score = [0, 0]
  return bids.map(([a, b], i) => {
    const jewel = order[i]
    if (a !== b) {
      const seat = a > b ? 0 : 1
      const count = sets[seat][jewel] || 0
      score[seat] += 1 + 2 * count
      sets[seat][jewel] = count + 1
      coins[seat] -= Math.max(a, b)
    }
    return { jewel, a, b, score: [...score], coins: [...coins] }
  })
}
function ledger(bids) {
  const rows = account(bids).map(
    ({ jewel, a, b, score }) =>
      '<tr><th scope="row">' +
      jewel +
      '</th><td>' +
      a +
      '</td><td>' +
      b +
      '</td><td>' +
      score.join('–') +
      '</td></tr>',
  )
  return (
    '<details class="xii-preview" data-fold="juno-lots"><summary>' +
    (bids.length === 5 ? 'First five lots' : 'All eight lots') +
    '</summary><p class="xii-note">Each colour scores 1 for one jewel, 4 for a pair and 9 for three.</p><table><thead><tr><th>Lot</th><th>You</th><th>Iona</th><th>Score</th></tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table></details>'
  )
}
function bids(selected) {
  const choices = [0, 1, 2, 3, 4].map(
    (n) =>
      '<button type="button" data-do="twelveDecide" data-v="bid-' +
      n +
      '" aria-label="Bid ' +
      n +
      (n === 1 ? ' coin' : ' coins') +
      '"' +
      (selected == null ? '' : ' aria-pressed="' + (n === selected) + '"') +
      '>' +
      n +
      '</button>',
  )
  return (
    '<div class="xj-bids" role="group" aria-label="Your bid in coins">' + choices.join('') + '</div>'
  )
}
function gem(jewel) {
  return '<img alt="" width="60" height="60" src="/materials/table/' + jewel.toLowerCase() + '.webp">'
}
export function exercise(ui) {
  const { group, txt, hint, split, show, toast } = ui
  const left = group(
    'Edition III · Opal play-off',
    '<h3>You’re Juno, ahead 5–4.</h3>' +
      txt('You bought first. A draw sends you through.') +
      '<div class="xj-purse"><b>You</b><span>2 Jade, 1 Onyx</span><span>4 coins</span>' +
      '<b>Iona</b><span>2 Amber</span><span>8 coins</span></div>' +
      '<div class="xj-rail">' +
      order
        .slice(5)
        .map((jewel) => '<span>' + gem(jewel) + jewel + '</span>')
        .join('') +
      '</div>',
  )
  const right = group(
    'Bid on Jade · Lot 6 of 8',
    txt('A third Jade adds 5 for you. Iona can gain 5 on Amber next.') +
      bids() +
      hint('Bid in secret. High bid wins and pays. Ties discard the lot.') +
      ledger(prior),
  )
  function present(replay, mine, changed = false) {
    let waiting = false
    const screen = replay
      ? replay({ ...ui, ledger, bids, gem }, mine, changed)
      : {
          title: 'The third Jade',
          body: split(left, right),
          foot: '',
        }
    show({
      ...screen,
      body: '<div class="xr xj">' + screen.body + '</div>',
      step: 'juno-' + mine + '-' + changed,
      choose: async (value) => {
        if (waiting) return
        if (replay && value === 'switch') return present(replay, mine, !changed)
        if (typeof value !== 'string' || !/^bid-[0-4]$/.test(value)) return
        const next = Number(value.at(-1))
        if (next === mine) return
        waiting = true
        try {
          const reveal = replay || (await import('./juno-replay.js')).reveal
          present(reveal, next, changed)
        } catch {
          waiting = false
          toast('Could not open the result. Choose a bid to retry.')
        }
      },
    })
  }
  present()
}
