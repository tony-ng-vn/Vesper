// A final as the other ten guests may see it. The numbers in every row
// came from the dealer after the reveal, never from a simulated rematch.
import { card, poker, pokerNames, pokerEdge } from './scoring.js'

const point = (value) => (value === 1 ? '1 point' : value + ' points')
const face = (value, mark = '') =>
  '<b class="xf-face">' + value + (mark ? '<i>' + mark + '</i>' : '') + '</b>'
const word = (value) => '<b class="xf-face xf-word">' + value + '</b>'
function fan(numbers) {
  return (
    '<span class="xf-fan">' +
    numbers
      .map((n) => {
        const [rank, suit] = card(n)
        return (
          '<b class="xf-card' +
          ('♥♦'.includes(suit) ? ' xf-red' : '') +
          '">' +
          (rank === 'T' ? '10' : rank) +
          '<i>' +
          suit +
          '</i></b>'
        )
      })
      .join('') +
    '</span>'
  )
}

export function reveal(id, row, previous, names) {
  const [a, b, x, y, lot] = row
  const next = [a, b].map((score, i) => score - (previous?.[i] || 0))
  const winner = next.findIndex((n) => n > 0)
  const mark = ['bid', 'gems', 'bingo'].includes(id) ? 'Bid' : ''
  const both = [x, y].map((n) => face(n, mark))
  let center
  let note
  switch (id) {
    case 'claim': {
      // An honest eight has the same public outcome for Trust and Check.
      const witness = x
      both[witness] = face(y, 'Claim')
      both[1 - witness] =
        winner !== witness || (next[winner] === 8 && y !== 8)
          ? word('Check')
          : y === 8 && lot === 8
            ? face('—', 'Reply')
            : word('Trust')
      center = face(lot, 'Shown')
      note = lot === y ? 'The claim was true.' : 'The claim exceeded the hidden number.'
      if (y === 8 && lot === 8) note = 'An honest eight scores the same either way.'
      break
    }
    case 'river': {
      const flop = row.slice(6),
        hands = [row.slice(2, 4), row.slice(4, 6)]
      const values = hands.map((h) => poker([...h, ...flop]))
      both[0] = fan(hands[0])
      both[1] = fan(hands[1])
      center = fan(flop)
      const edge = pokerEdge(...values)
      const hand = winner >= 0 && pokerNames[Math.floor(values[winner] / 1e7)]
      note =
        winner < 0
          ? 'The hands tied.'
          : edge
            ? 'Same hand type. ' + edge + '.'
            : names[winner] + ' won with ' + hand + '.'
      break
    }
    case 'crown':
      center = face(Math.abs(lot), lot < 0 ? 'Ash' : 'Crown')
      note =
        winner < 0
          ? 'Equal ranks burned the prize.'
          : lot < 0
            ? 'The lower card took the ash.'
            : 'The higher card took the crown.'
      break
    case 'weights':
      center = face(lot, 'Limit')
      note =
        x === y
          ? 'Equal weights. Neither scored.'
          : x + y > lot
            ? 'Over the limit. The lighter weight wins.'
            : 'Within the limit. The heavier weight wins.'
      break
    case 'bid':
      center = face(lot, 'Lot')
      note =
        winner < 0
          ? 'Equal bids. Neither paid.'
          : names[winner] + ' paid ' + row[2 + winner] + ' for the lot.'
      break
    case 'gems':
      center = face(['☀', '♦', '●'][lot], 'Jewel')
      note =
        winner < 0
          ? 'Equal bids. The jewel left play.'
          : next[winner] === 1
            ? 'First of its kind.'
            : next[winner] - 1 + ' bonus points for earlier matches.'
      break
    case 'bingo':
      center = face(lot + 1, 'Tile')
      note =
        winner < 0
          ? 'Equal bids. Both paid.'
          : next[winner] > 1
            ? 'Completed ' + (next[winner] === 5 ? 'a line.' : (next[winner] - 1) / 4 + ' lines.')
            : 'One new mark. Both paid.'
      break
    case 'bells':
      center = face('1', 'Bell')
      both[0] = face(x, 'sec')
      both[1] = face(y, 'sec')
      note = 'Both spent their time.' + (winner < 0 ? ' Neither took the bell.' : '')
      break
  }
  const payoff = winner < 0 ? 'No points' : names[winner] + ' earned ' + point(next[winner])
  return { scores: [a, b], next, both, center, note, payoff }
}

export function watchFinal(root, row, names) {
  const rounds = row.gallery
  const last = rounds.length - 1
  root.innerHTML =
    '<div class="xf-shot" aria-live="polite" aria-atomic="true"></div>' +
    '<div class="xf-controls"><button type="button" aria-label="Previous reveal">‹</button>' +
    '<input type="range" min="1" max="' +
    rounds.length +
    '" value="1" aria-label="Round in this game">' +
    '<button type="button" aria-label="Next reveal">›</button></div>'
  const shot = root.querySelector('.xf-shot')
  const [prev, next] = root.querySelectorAll('button')
  const slider = root.querySelector('input')
  function show(index) {
    index = Math.max(0, Math.min(last, index))
    const frame = reveal(row.game, rounds[index], rounds[index - 1], names)
    const round = 'Round ' + (index + 1) + ' of ' + rounds.length
    function player(i) {
      const active = frame.next[i] > 0
      return (
        '<div class="xf-player xf-side' +
        i +
        (active ? ' xf-earned' : '') +
        '"><span>' +
        names[i] +
        '</span><div>' +
        frame.both[i] +
        '</div><strong><small>Score</small>' +
        frame.scores[i] +
        '</strong></div>'
      )
    }
    slider.value = index + 1
    slider.setAttribute('aria-valuetext', round)
    if (
      (document.activeElement === next && index === last) ||
      (document.activeElement === prev && index === 0)
    )
      slider.focus({ preventScroll: true })
    prev.disabled = index === 0
    next.disabled = index === last
    shot.innerHTML =
      '<div class="xf-counter">' +
      round +
      '</div><div class="xf-baize">' +
      player(0) +
      '<div class="xf-center">' +
      frame.center +
      '</div>' +
      player(1) +
      '</div><h3>' +
      frame.payoff +
      '</h3><p>' +
      frame.note +
      '</p>'
  }
  prev.onclick = () => show(Number(slider.value) - 2)
  next.onclick = () => show(Number(slider.value))
  slider.oninput = () => show(Number(slider.value) - 1)
  root.onkeydown = (e) => {
    if (e.target === slider || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      show(Number(slider.value) + (e.key === 'ArrowLeft' ? -2 : 0))
    }
  }
  show(0)
  slider.focus({ preventScroll: true })
}
