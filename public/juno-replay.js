import { opalBuyer } from './programme.js'
import { account, prior } from './juno-bid.js'

// Last two lots replayed through both residents. Preserve all earlier
// offers and their random streams. The alternative changes Iona’s sixth bid.
export function finish(mine, changed) {
  const other = changed ? 4 : 3
  const tail =
    mine === other
      ? [
          [4, 5],
          [4, 3],
        ]
      : mine > other
        ? [
            [0, 1],
            [0, 1],
          ]
        : [
            [4, 4],
            [4, changed ? 4 : 5],
          ]
  return [...prior, [mine, other], ...tail]
}

export function reveal({ button, group, txt, hint, split, ledger, bids, gem }, mine, changed) {
  const history = finish(mine, changed)
  const other = history[5][1]
  const [a, b] = account(history).at(-1).score
  const advance = a > b || (a === b && opalBuyer(history) === 0)
  const choice =
    mine === other
      ? 'Jade is discarded. Iona buys Amber for five. Your second Onyx adds only three.'
      : mine > other
        ? 'You spend your last four coins on Jade. Iona buys both remaining jewels. Your first purchase breaks the tie.'
        : changed
          ? 'Iona buys Jade. Both of you have four coins left. Both later lots are discarded on equal bids. You bought first.'
          : 'Iona buys Jade. You both bid four on Amber, so it’s discarded. Iona has five left to buy Onyx.'
  const left = group(
    changed ? 'What if Iona bid 4?' : 'Iona’s recorded bid',
    '<h3 tabindex="-1" data-bid-result>You bid ' +
      mine +
      '. Iona bid ' +
      other +
      '.</h3>' +
      '<div class="xj-result">' +
      gem('Jade') +
      '<b>' +
      a +
      '–' +
      b +
      ' · ' +
      (advance ? 'You advance' : 'Iona advances') +
      '</b></div>' +
      txt(choice) +
      ledger(history),
  )
  const right =
    group(
      'Recorded season',
      txt('Juno bid 4 and drew 10–10. Eleventh after day three, she beat Mara 5–1 for the title.'),
    ) +
    group(
      'Try another bid',
      bids(mine) +
        txt('Iona’s offer was hidden. A 4 beats her 3, but a 3 works against her 4.') +
        hint(
          'Both residents play the last two lots. Against perfect play, mixing 3 and 4 equally gives Juno a 50% chance.',
        ),
    )
  return {
    title: changed ? 'Another sealed bid' : 'The bids revealed',
    body: split(left, right),
    foot: button(changed ? 'Restore Iona’s 3' : 'What if Iona bid 4?', 'twelveDecide', 'switch'),
  }
}
