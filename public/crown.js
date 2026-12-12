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
    prize,
    rules,
    season,
    heading,
    again,
    seatAvailable,
    atChair,
  },
) {
  const i = m.seat,
    group = m.names.length > 2,
    ash = m.strip[m.round - 1].text.startsWith('♨')
  const rival = 1 - i
  const who = (p) => (p === i ? 'You' : esc(m.names[p]))
  const score = (p) =>
    '<div class="royal-seat ' +
    (i === p ? 'mine-seat' : '') +
    '"><span>' +
    who(p) +
    '</span><strong>' +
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
    group && m.over ? (m.winner < 0 ? 'Draw' : m.winner === i ? 'Victory' : 'Defeat') : heading
  const rule = ash ? 'Lowest card wins' : 'Highest card wins'
  const hero =
    '<div class="royal-focus ' +
    (ash ? 'embers' : '') +
    '">' +
    (ash
      ? '<div class="brazier" aria-hidden="true"></div>'
      : '<img class="diadem" src="/materials/diadem.webp" alt="">') +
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
              : 'Final score'
      : rule) +
    '</div></div>'
  const r = m.reveal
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
  const tracker =
    '<div class="royal-path" aria-label="Prize order">' + m.strip.map(prize).join('') + '</div>'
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
          ? 'data-do="act" data-v="' + esc(value) + '" aria-label="Seal ' + esc(value) + '"'
          : '') +
        ' style="--tilt:' +
        offset * 1.35 +
        'deg;--rise:' +
        Math.pow(offset, 2) * 0.7 +
        '%">' +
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
      actions(learn(m.id), button('Back to game', 'rules', '', 'primary')) +
      '<b id="timer"></b></div>'
  } else if (m.over) {
    content +=
      '<div class="royal-result">' +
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
      '<div class="hand ' +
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
