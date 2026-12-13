// A finished player can compare every direction pairing using only the
// scores and dice they saw before making that decision.
import { courseMoves, rollGain, rollPlan } from './rolling.js'

export function rollComparison(record, event) {
  const b = event?.before
  const i = event?.seat
  if (
    record?.game !== 'cube' ||
    record.reason !== 'completed' ||
    record.partial ||
    record.seat !== i ||
    (i !== 0 && i !== 1) ||
    !event.after ||
    event.type !== 'move' ||
    !b?.course ||
    !Array.isArray(b.legal) ||
    !b.legal.includes(event.id) ||
    !Array.isArray(b.score) ||
    !b.score.every(Number.isSafeInteger)
  )
    return ''
  const plan = rollPlan(b.course, b.score[i] - b.score[1 - i])
  if (
    !plan ||
    plan.rows.length < 2 ||
    plan.rows.length !== b.legal.length ||
    plan.rows.some((k, j) => String(k) !== b.legal[j])
  )
    return ''
  const { at, gold } = b.course
  const row = courseMoves(b.course),
    col = courseMoves(b.course, 1)
  const direction = (m, i) => (m.at === at[i] + 1 ? 'right' : 'down')
  const head = col.map((m) => '<th scope="col">Rival ' + direction(m, 1) + '</th>').join('')
  const body = row
    .map((x, j) => {
      const cells = col
        .map((y, k) => {
          const gain = rollGain([x.at, y.at], [x.top, y.top], gold)
          const rate = Math.round(500 * (1 + plan.payoffs[j * 2 + k])) / 10
          return '<td>+' + gain[0] + ' / +' + gain[1] + '<br><b>' + rate + '%</b></td>'
        })
        .join('')
      return '<tr><th scope="row">You ' + direction(x, 0) + '</th>' + cells + '</tr>'
    })
    .join('')
  return (
    '<details class="score-question roll-sheet" name="dealer"><summary>What if we rolled differently?</summary>' +
    '<table><caption>Both gains, yours first. Below each pair is your share of match points with best play from the next roll. A draw pays half. Percentages are rounded.</caption>' +
    '<thead><tr><td></td>' +
    head +
    '</tr></thead><tbody>' +
    body +
    '</tbody></table></details>'
  )
}
