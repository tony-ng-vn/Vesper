import { crownRank } from './scoring.js'
import { tableImage } from './tabletop.js'

// The game server owns legal actions and sealed state. This renderer only
// projects one seat's view, including the last publicly resolved prize.
export function crownTable(
  m,
  {
    where,
    esc,
    button,
    actions,
    icon,
    learn,
    rules,
    season,
    heading,
    again,
    seatAvailable,
    atChair,
    seatMask,
  },
) {
  const i = m.seat,
    group = m.names.length > 2,
    ash = m.strip[m.round - 1].text.startsWith('♨')
  const rival = 1 - i
  const who = (p) => (p === i ? 'You' : esc(m.names[p]))
  const r = m.reveal
  function lastCard(p) {
    // A burnt prize still exposes every seal. Before the first reveal
    // reserve a blank slot so the names and scores stay in place.
    if (!r) return '<em class="last-card" aria-hidden="true"></em>'
    const rank = esc(r.ranks[p])
    const label = 'Round ' + r.round + ' · played ' + rank
    return '<em class="last-card" role="img" aria-label="' + label + '" title="' + label + '">' + rank + '</em>'
  }
  const score = (p) =>
    '<div class="royal-seat ' +
    (i === p ? 'mine-seat' : '') +
    '">' +
    (atChair ? '' : seatMask?.(m.portraits?.[p]) || '') +
    (group ? '<small class="seat-number" aria-label="Seat ' + (p + 1) + '">#' + (p + 1) + '</small>' : '') +
    '<span title="' + who(p) + '">' +
    who(p) +
    '</span>' +
    (group ? lastCard(p) : '') +
    '<strong>' +
    m.score[p] +
    '</strong></div>'
  const scores = group ? m.names.map((_, p) => score(p)).join('') : score(i) + score(rival)
  const tool = (id, label, verb, visible = true) =>
    '<button class="btn" aria-label="' +
    label +
    '" title="' +
    label +
    '" data-do="' +
    verb +
    '">' +
    icon(id) +
    (visible ? '<span>' + label + '</span>' : '') +
    '</button>'
  const bar =
    '<div class="royal-bar">' +
    tool('back', 'House', 'close') +
    '<div class="royal-caption"><div><small class="royal-world">' +
    esc(where) +
    '</small><h2>Crown &amp; Ash</h2></div><small>Round ' +
    m.round +
    ' of 7</small></div>' +
    '<div>' +
    (seatAvailable
      ? '<button class="btn seat-camera" data-do="perspective" aria-pressed="' +
        !!atChair +
        '" title="' +
        (atChair ? 'Table view' : 'Play from your chair') +
        '" aria-label="' +
        (atChair ? 'Table view' : 'Play from your chair') +
        '">' +
        icon(atChair ? 'board' : 'eye') +
        '</button>'
      : '') +
    tool('chat', 'Chat', 'chat', false) +
    tool('book', 'Rules', 'rules') +
    (m.over
      ? ''
      : group
        ? tool(m.auto ? 'mouse' : 'play', m.auto ? 'Take control' : 'Auto-play', 'autoplay')
        : '<button class="btn" data-do="confirmResign" aria-label="Resign" title="Resign"><img src="/materials/concede.svg" alt=""></button>') +
    '</div></div>'
  const title =
    group && m.over ? (m.winner < 0 ? crownRank(m.score, i)?.label || 'Draw' : m.winner === i ? 'Victory' : 'Defeat') : heading
  const rule = ash ? 'Lowest card wins' : 'Highest card wins'
  const shared = group && m.winner === -1 && m.score.some((points) => points > m.score[i])
  const result = shared ? 'Rivals tied for first' : group && m.winner === -1 ? 'Table draw' : 'Final score'
  const hero =
    '<div class="royal-focus ' +
    (ash ? 'embers' : '') +
    '">' +
    (ash
      ? '<div class="brazier" aria-hidden="true"></div>'
      : tableImage('diadem', 'diadem')) +
    '<h3>' +
    (m.over ? title : (ash ? 'Ash' : 'Crown') + ' <b>+' + m.prize + '</b>') +
    '</h3>' +
    '<div class="royal-condition">' +
    (m.over
      ? m.summary?.startsWith('Concession')
        ? 'Match conceded'
        : m.summary === 'Both turns timed out'
          ? 'Both turns timed out'
          : m.summary === 'Turn timed out'
            ? 'Time expired'
            : group && m.winner >= 0 && m.winner !== i
              ? who(m.winner) + ' wins'
              : result
      : rule) +
    '</div></div>'
  let recap = ''
  if (r) {
    const played = (seat) =>
      '<span class="royal-cards"><span>' +
      who(seat) +
      '</span><em class="shown-rank ' +
      (seat ? 'onyx' : 'ruby') +
      '">' +
      esc(r.ranks[seat]) +
      '</em>' +
      (r.winner === seat ? '<b>+' + r.points + '</b>' : '') +
      '</span>'
    recap =
      '<div role="status" class="reveal royal-recap"><span class="recap-label">Round ' +
      r.round +
      '</span>' +
      played(i) +
      (group ? (r.winner >= 0 && r.winner !== i ? played(r.winner) : '') : played(rival)) +
      (r.winner < 0 ? '<b>Tie · Burned</b>' : '') +
      '</div>'
  }
  // A completed coin keeps its value. The winner is the engine's public
  // result for that particular round, including the last one on a draw.
  const prize = (v, k) => {
    const round = k + 1
    const owner = m.awards?.[round] ?? (r?.round === round ? r.winner : undefined)
    const known = owner === -1 || (Number.isInteger(owner) && owner >= 0 && owner < m.names.length)
    const isAsh = v.text.startsWith('♨')
    const value = esc(v.text.slice(2))
    const result = !known ? '' : owner === -1 ? 'burned' : owner === i ? 'own' : 'other'
    const label = !known
      ? ''
      : owner === -1
        ? 'Tie'
        : owner === i
          ? 'You'
          : group
            ? '#' + (owner + 1)
            : 'Rival'
    const lit = v.lit && !m.over
    const detail = known
      ? owner === -1
        ? 'Tie, burned'
        : who(owner) + ' won'
      : lit
        ? 'Current'
        : v.done
          ? 'Played'
          : m.over
            ? 'Unplayed'
            : 'Upcoming'
    const title = 'Round ' + round + ' · ' + (isAsh ? 'Ash ' : 'Crown ') + value + ' · ' + detail
    return (
      '<span class="prize ' +
      (isAsh ? 'ash ' : '') +
      (lit ? 'lit' : v.done || known ? 'spent ' + result : '') +
      '" role="img" aria-label="' +
      title +
      '" title="' +
      title +
      '">' +
      icon(isAsh ? 'ash' : 'crown') +
      '<b>' +
      value +
      '</b>' +
      (known ? '<em>' + label + '</em>' : '') +
      '</span>'
    )
  }
  const tracker =
    '<div class="royal-path" role="group" aria-label="Prize order">' +
    m.strip.map(prize).join('') +
    '</div>'
  const status = m.auto
    ? 'Auto-play is on'
    : m.play
      ? 'Choose a card to seal'
      : m.sealed
        ? 'Card ' + esc(m.sealed) + ' sealed · Waiting'
        : 'Waiting for other players'
  const legal = m.play ? m.actions.map((a) => a.id) : m.hand || []
  const cards = legal
    .map((value, j) => {
      const offset = j - (legal.length - 1) / 2
      const tag = m.play ? 'button' : 'span'
      const sealed = value === m.sealed
      return (
        '<' +
        tag +
        ' class="card ivory ' +
        (i === 0 ? 'ruby ' : 'onyx ') +
        (sealed ? 'sealed' : '') +
        '" ' +
        (m.play
          ? 'aria-describedby="handling" data-do="act" data-v="' + esc(value) + '" aria-label="Seal ' + esc(value) + '"'
          : '') +
        ' style="--place:' +
        offset +
        '">' +
        '<span class="value">' +
        esc(value) +
        '</span><span class="mark">' +
        (i === 0 ? '♦' : '♠') +
        '</span></' +
        tag +
        '>'
      )
    })
    .join('')
  let content = hero + '<div class="royal-scores ' + (group ? 'many' : '') + '">' + scores + '</div>'
  if (rules) {
    content +=
      '<div class="rules royal-rules"><small>How to play</small><h3>Crown &amp; Ash</h3>' +
      '<p>Seal one of your cards each round. The highest rank wins a crown and the lowest wins ash. A tie at the winning rank burns the prize.</p>' +
      '<p>Each rank can be used once. The prize order is visible. Most points after seven rounds wins.</p>' +
      (group ? '<p>The card beside each score shows the last rank played. A tie for first draws the table. Your season settles pieces separately.</p>' : '') +
      '<p>Hold a card to inspect it. Slide it sideways to rearrange your hand. With the keyboard, lift with ↑, move with ← or →, and put it down with ↓. Click, tap or press Enter to seal.</p>' +
      actions(learn(m.id), button('Back to game', 'rules', '', 'primary')) +
      '<b id="timer"></b></div>'
  } else if (m.over) {
    content +=
      '<div class="royal-result">' +
      (m.awards?.[7] != null ? tracker : '') +
      recap +
      actions(
        button('Review moves', 'review', m.key),
        again,
        button(
          season ? 'Standings' : 'Return to world',
          'dismiss',
          '',
          m.rematch?.offered && m.rematch.online ? '' : 'primary',
        ),
      ) +
      '</div>'
  } else {
    content +=
      tracker +
      '<div class="royal-prompt" role="status">' +
      status +
      '<b id="timer"></b>' +
      '</div>' +
      '<span hidden id="handling">Hold to inspect or drag to arrange. Up arrow lifts, left and right move, down puts back. Escape cancels.</span>' +
      '<div role="group" aria-label="Your hand" class="hand ' +
      (!m.play ? 'committed' : '') +
      '">' +
      cards +
      '</div>' +
      recap
  }
  return (
    '<div class="tabletop regalia' +
    (atChair ? ' from-chair' : '') +
    '">' +
    bar +
    '<div class="felt royal-felt ' +
    (m.over ? 'finished ' : '') +
    (group ? 'gathering' : '') +
    '">' +
    content +
    '</div></div>'
  )
}
