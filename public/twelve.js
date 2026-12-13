import { chapters, residents, stageName } from './plan.js'
import { editions, rankSeats, settleHeat } from './programme.js'
import { tableImage } from './tabletop.js'

const roman = ['I', 'II', 'III']
const terms = {
  cover:
    'If one of you wins and the other loses, 2 of the winner’s 6 pieces go to the loser. Otherwise you both keep your earnings.',
  partner:
    'Play two duels as a team. You both earn the same number of pieces. Tomorrow you face each other.',
  swap: 'You each receive a report on your next rival from their last opponent.',
}
const payout = 'A win pays 6 pieces, a draw 3 and a loss 0.'
const offers = { cover: 'Mutual cover', partner: 'Partnership', swap: 'Report exchange' }
const stakes = {
  playin: 'The top four sit out. The other eight duel for four places in the next heat.',
  playoff:
    'The top two go straight to the semi-finals. Third through sixth duel for two places. Seventh and eighth are out.',
  semi: 'The highest qualifier faces the lowest. The two winners meet in the final.',
  final:
    'A win earns two points and a draw earns one each. If the series ends level, the higher qualifier wins. The third game is skipped if the result is already certain.',
}
const opalCut =
  'In the Opal Exchange play-off, a draw sends the first buyer through. If no jewel sells, the higher qualifier advances.'
const tiebreak = 'Most pieces first. Ties go to more individual heat wins, then the lower seed.'
const order = (members) => [...members].sort(rankSeats)
const badge = (n) => String(n).padStart(2, '0')
const inPair = (pairs, seed) => pairs.find((p) => p.includes(seed)) || []
const other = (pair, seed) => pair.find((n) => n !== seed)
const residentsById = new Map(residents.map((r) => [r.id, r]))
const crown = '<span class="xii-crown" aria-hidden="true">' + tableImage('diadem') + '</span>'

// Cross the results of the two duels using the house settlement. The first
// two seats here are partners, each facing one of the other two.
const outcomes = ['Win', 'Draw', 'Loss']
const teamRows = outcomes
  .map((label, i) => {
    const cells = outcomes.map((_, j) => {
      const paid = settleHeat(
        [
          { seeds: [1, 3], winner: [1, 0, 3][i] },
          { seeds: [2, 4], winner: [2, 0, 4][j] },
        ],
        [
          [1, 2],
          [3, 4],
        ],
      )
      return '<td>' + paid[1] + '</td>'
    })
    return '<tr><th scope="row">' + label + '</th>' + cells.join('') + '</tr>'
  })
  .join('')

// One programme stays mounted while other tables play. Updating a score must
// never close a disclosure, change the selected page or interrupt an offer.
export function programme({
  panel,
  button,
  esc,
  name,
  icon,
  send,
  create,
  watchTables,
  openRecord,
  getState,
  toast,
}) {
  let edition = 1,
    page = 'today',
    round,
    sheet,
    serial = 0,
    attempt = 0,
    book,
    bookOwner,
    returnTo,
    index
  const game = (id) => esc(name(id))
  const entry = (n) => roman[n - 1] + ' · ' + esc(chapters[n - 1])
  const txt = (s) => '<p>' + s + '</p>'
  const label = (s) => '<small>' + s + '</small>'
  const hint = (s) => '<p class="xii-note">' + s + '</p>'
  const context = (s) => '<span class="xii-context"> ' + s + '</span>'
  const watch = (id) => button(icon('play') + ' How to play', 'watch', id, 'xii-film')
  const pressed = (caption, verb, value, chosen) =>
    `<button data-do="${verb}" data-v="${esc(value)}" aria-pressed="${value === chosen}">${caption}</button>`
  const split = (a, b) => `<div class="xii-spread"><div>${a}</div><div>${b}</div></div>`
  const group = (heading, body) => `<section class="xii-group">${label(heading)}${body}</section>`

  function draw(id, key, tag, title, variant, tab, tabs, html, foot, scores = '') {
    if (!sheet?.root.isConnected || key !== sheet.key) {
      panel(
        id,
        tag,
        title,
        `<nav class="xii-tabs" data-sheet="${++serial}" aria-label="Programme"></nav>
        <div class="xii-page"></div><div class="xii-foot"></div>`,
        'twelve ' + variant,
      )
      const root = document.querySelector('#modal > .twelve')
      sheet = {
        key,
        root,
        tabs: root.querySelector('.xii-tabs'),
        page: root.querySelector('.xii-page'),
        foot: root.querySelector('.xii-foot'),
      }
      if (key !== 'chronicle') book = bookOwner = null
      root.addEventListener('change', (e) => {
        if (e.target.matches('.xii-jump')) dispatch('twelveStep', e.target.value)
      })
      root.addEventListener('keydown', (e) => {
        if (
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.defaultPrevented ||
          e.target.matches('select, input')
        )
          return
        if (key === 'chronicle' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          dispatch('twelveStep', index + (e.key === 'ArrowLeft' ? -1 : 1))
        }
        if (e.key === 'PageUp' || e.key === 'PageDown') {
          e.preventDefault()
          sheet.page.scrollTop += (e.key === 'PageUp' ? -1 : 1) * sheet.page.clientHeight * 0.85
        }
      })
    }
    if (sheet.title !== title) {
      const heading = sheet.root.querySelector('h2')
      if (sheet.title) heading.innerHTML = title
      sheet.root.parentElement.setAttribute('aria-label', heading.textContent)
      sheet.title = title
    }
    const focus = document.activeElement
    const owned = sheet.root.contains(focus)
    const move = tab !== sheet.tab
    const scroll = sheet.tab != null && sheet.pageText !== html ? sheet.page.scrollTop : 0
    const anchor =
      owned && !move && sheet.pageText !== html && sheet.page.contains(focus)
        ? focus.getBoundingClientRect().top
        : null
    function replace(part, content) {
      if (sheet[part + 'Text'] === content) return
      sheet[part + 'Text'] = content
      const node = sheet[part]
      const open = move ? [] : [...node.querySelectorAll('details[open]')].map((d) => d.dataset.fold)
      node.innerHTML = content
      if (open.length)
        for (const d of node.querySelectorAll('details')) d.open = open.includes(d.dataset.fold)
    }
    replace('tabs', tabs)
    replace('page', html)
    replace('foot', foot)
    if (scroll) sheet.page.scrollTop = move ? 0 : scroll
    sheet.tab = tab
    const live = sheet.page.querySelector('.xii-live')
    if (live) {
      // The house clock ticks in place. Only a changed fixture or score
      // warrants rebuilding these small, read-only lines.
      const scoreKey = scores.replace(/(<time [^>]*>)[^<]*/g, '$1')
      if (live !== sheet.live || scoreKey !== sheet.scoreKey) {
        live.innerHTML = scores
        sheet.live = live
        sheet.scoreKey = scoreKey
      }
    }
    if (owned && !focus.isConnected) {
      const same = [...sheet.root.querySelectorAll('button,summary')].find((el) =>
        focus.dataset.do
          ? el.dataset.do === focus.dataset.do && el.dataset.v === focus.dataset.v && !el.disabled
          : el.matches('summary') &&
            el.parentElement.dataset.fold === focus.parentElement?.dataset.fold,
      )
      if (anchor != null && same && sheet.page.contains(same))
        sheet.page.scrollTop += same.getBoundingClientRect().top - anchor
      const jump =
        (focus.matches('.xii-jump') || focus.dataset.do === 'twelveStep') &&
        ((focus.dataset.delta &&
          sheet.tabs.querySelector('[data-delta="' + focus.dataset.delta + '"]:not(:disabled)')) ||
          sheet.tabs.querySelector('.xii-jump'))
      const next =
        same ||
        jump ||
        sheet.tabs.querySelector('[aria-pressed=true]') ||
        sheet.root.querySelector('.close')
      next?.focus({ preventScroll: true })
    }
  }

  function itinerary(n, s) {
    const { heats, cuts, finals } = editions[n - 1]
    const line = (when, id, current) =>
      `<button class="xii-game" data-do="watch" data-v="${esc(id)}" aria-label="${when} · How to play ${game(id)}"${current ? ' aria-current="step"' : ''}>
        <span>${when}</span><b>${game(id)}</b>${icon('play')}</button>`
    const day = s?.stage === 'heat' ? s.day : 0
    return (
      group(
        'First cut · 12 to 8',
        line('Day 1', heats[0], day === 1) +
          line('Days 2 &amp; 3', heats[1], day === 2 || day === 3) +
          line('Play-in', cuts[0], s?.stage === 'playin'),
      ) +
      group(
        'Second cut · 8 to 4',
        line('Days 4 &amp; 5', heats[3], day === 4 || day === 5) +
          line('Play-off', cuts[1], s?.stage === 'playoff'),
      ) +
      group(
        'Championship',
        line('Semi-final', cuts[2], s?.stage === 'semi') +
          finals
            .map((g, i) => line('Final ' + roman[i], g, s?.stage === 'final' && s.leg === i + 1))
            .join(''),
      )
    )
  }

  const rule = (id, title, body) =>
    `<details data-fold="${id}"><summary>${title}</summary>${txt(body)}</details>`
  function regulations(opalPriority) {
    return group(
      'Season rules',
      rule(
        'score',
        'How to earn pieces',
        'On day one, three tables of four play for 6, 4, 2 and 0 pieces in order of finish. Tied players split the prizes for their places equally. On days two to five, a win pays 6 pieces, a draw 3 and a loss 0. ' +
          tiebreak,
      ) +
        rule(
          'deal',
          'Cover and private reports',
          'On days two, three and five you can arrange cover with someone at another table. ' +
            terms.cover +
            ' On days three and five you can also exchange reports with an eligible player. ' +
            terms.swap,
        ) +
        rule(
          'team',
          'Partners become opponents',
          'Choose a partner on day four. The house pairs any players left over. Each team plays two duels against another team. Count a win as one and a draw as half. Both partners get 6 pieces for a team win, 3 for a draw or 0 for a loss. On day five you face your partner.',
        ) +
        rule(
          'cut',
          'Who goes through',
          'After day three the top four advance. The other eight duel for four places.' +
            ' After day five, the top two advance and the bottom two are out. Third through sixth duel for the last two places. ' +
            (opalPriority
              ? opalCut + ' On a draw in any other elimination duel, the higher qualifier advances.'
              : 'In elimination duels, the higher qualifier advances on a draw.'),
        ) +
        rule(
          'cup',
          'The three-game final',
          stakes.final +
            ' The champion earns ten house pieces. Everyone in the season can revisit the public reveals after each game in the final.',
        ),
    )
  }

  function invitation() {
    const tabs = chapters
      .map((text, i) =>
        pressed(`<span>${roman[i]}</span>${esc(text)}`, 'twelveEdition', i + 1, edition),
      )
      .join('')
    const body = `<div class="xii-spread xii-invite">
      <div class="xii-cover">${crown}
        <h3>Choose your partner on day four. Face them on day five.</h3>
        ${txt('Twelve players enter. Eight survive the first cut, four reach the semi-finals and two play for the crown.')}
        ${button('Try a season decision', 'twelveStudy', '', 'xii-sample')}
      </div>
      <div class="xii-route">${itinerary(edition)}</div>
      ${regulations(edition === 3)}
    </div>`
    draw(
      'twelveSetup',
      'invitation',
      'Vesper · Season invitation',
      'The Twelve',
      'xii-setup',
      edition,
      tabs,
      body,
      button('Play with 11 bots', 'twelveCreate', 'practice', 'primary') +
        button('Invite friends', 'twelveCreate', 'private') +
        button('Public lobby', 'twelveCreate', 'open'),
    )
  }

  function setup() {
    if (getState().season) return season()
    invitation()
  }

  // The only book behind a practice decision is a fixed synthetic season.
  // It never goes to the server or replaces a guest’s own saved chronicle.
  async function practice(ordinal) {
    if (![0, 1, 2, 3, 4].includes(ordinal)) return
    const request = ++attempt
    let current = sheet
    const owner = getState().me.id
    const stillHere = () =>
      request === attempt && current === sheet && current.root.isConnected && owner === getState().me.id
    try {
      const { books, problem } = await import('./study-books.js')
      if (!stillHere()) return
      const tabs =
        books
          .map((b, i) =>
            pressed(esc(b.members.find((m) => m.seed === b.seed).name), 'twelveTry', i, ordinal),
          )
          .join('') +
        pressed('Read a report', 'twelveTry', 2, ordinal) +
        pressed('Juno’s bid', 'twelveTry', 3, ordinal) +
        pressed('Crown', 'twelveTry', 4, ordinal)
      if (ordinal >= 2) {
        const { exercise } =
          ordinal === 2
            ? await import('./report-hand.js')
            : ordinal === 3
              ? await import('./juno-bid.js')
              : await import('./crown-choice.js')
        if (!stillHere()) return
        return exercise({
          button,
          group,
          txt,
          hint,
          split,
          toast,
          show: ({ title, body, step, foot, choose }) => {
            if (!stillHere()) return
            draw(
              'twelveSetup',
              'practice',
              'Season practice · Simulation',
              title,
              'xii-practice',
              step,
              tabs,
              body,
              button('Back', 'twelveSetup') + foot,
            )
            current = sheet
            sheet.choose = (value) => {
              if (stillHere()) return choose(value)
            }
            // Opening the last example on a phone can leave all of its
            // contents behind the fixed footer. Scroll only the reading pane.
            const page = sheet.page
            for (const fold of page.querySelectorAll('.xc details')) {
              fold.ontoggle = () => {
                if (!fold.open) return
                const box = fold.getBoundingClientRect()
                const pane = page.getBoundingClientRect()
                if (box.bottom > pane.bottom)
                  page.scrollTop += Math.max(0, Math.min(box.top - pane.top, box.bottom - pane.bottom))
              }
            }
            page
              .querySelector('[data-report-result], [data-bid-result], [data-crown-result]')
              ?.focus({ preventScroll: true })
          },
        })
      }
      const sample = books[ordinal]
      const c = people(sample.members, sample.seed)
      const { cut, row, before, peer, prompt, decide } = problem(sample, c.who)
      const question =
        group('Day ' + row.day + ' · ' + game(row.game), txt(prompt) + txt(cost(row))) +
        group(
          'Cover with ' + c.who(peer) + '?',
          txt(terms.cover) +
            hint('Decide before the duels. Both choices use the same recorded scores.'),
        )
      draw(
        'twelveSetup',
        'practice',
        'Season practice · Simulation',
        'Sign or play alone?',
        'xii-practice',
        ordinal,
        tabs,
        split(question, group('Before the duels', standings(c, before))),
        button('Back', 'twelveSetup') +
          button('Sign cover', 'twelveDecide', 'sign') +
          button('Play alone', 'twelveDecide', 'alone'),
      )
      sheet.choose = (choice) => {
        if (owner !== getState().me.id || !['sign', 'alone'].includes(choice)) return
        const { decision, pieces, duels, payment } = decide(choice === 'sign')
        const outcome = group(
          choice === 'sign' ? 'You signed with ' + c.who(peer) : 'You played alone',
          '<h3>' +
            pieces +
            ' pieces · ' +
            decision +
            '</h3>' +
            txt(duels) +
            txt(payment) +
            hint('The recorded season includes the pact. Only this cut is recalculated.'),
        )
        book = { ...sample, exercise: { ordinal, cut, outcome } }
        bookOwner = owner
        returnTo = null
        index = cut
        sheet = null
        chronicle()
      }
    } catch {
      if (stillHere()) toast('Practice unavailable. Reload after play for the latest version.')
    }
  }

  function people(members, own, t) {
    const at = (seed) => members.find((m) => m.seed === seed)
    const duplicate = (m) => members.some((p) => p.seed !== m.seed && p.name === m.name)
    function who(seed) {
      const m = at(seed)
      if (!m) return 'Seed ' + esc(seed)
      return '<bdi>' + esc(m.name) + '</bdi>' + (duplicate(m) ? ' · #' + esc(seed) : '')
    }
    function status(seed) {
      const m = at(seed)
      if (!t) return ''
      if (
        m.alive &&
        ['playin', 'playoff'].includes(t.sheet.stage) &&
        !inPair(t.sheet.pairs, seed).length
      )
        return '<em>Through</em>'
      if (t.running || m.resident) return ''
      if (t.ready.includes(m.id)) return '<em class="xii-ready">Ready</em>'
      if (t.waiting?.includes(m.id) && !t.online?.includes(m.id)) return '<em>Rejoining</em>'
      return ''
    }
    function scores() {
      // The public score rail receives text, not markup. Disambiguate only
      // when a seat and the public table both identify the same player.
      const tables = (t.tables || []).map((table, i) => ({
        ...table,
        names: table.names.map((text, j) => {
          const m = at(t.sheet.pairs[i]?.[j])
          return m?.name === text && duplicate(m) ? text + ' · #' + m.seed : text
        }),
      }))
      return watchTables({ ...t, tables })
    }
    function face(seed) {
      const m = at(seed)
      const resident = m?.resident && residentsById.get(m.id)
      const guest = seed === own && Number.isInteger(getState().me?.color) ? getState().me.color : -1
      const path = resident
        ? 'cast-' + resident.id + '.webp'
        : guest >= 0 && guest < 8
          ? 'guest-' + guest + '.webp'
          : ''
      return path
        ? `<span class="cameo"><img alt="" src="/materials/${path}"></span>`
        : `<span class="cameo xii-monogram" aria-hidden="true">${esc(badge(seed))}</span>`
    }
    function person(seed, note = '') {
      const me = seed === own
      return `<div class="xii-person${me ? ' xii-me' : ''}">${face(seed)}
        <span><b>${who(seed)}${me ? ' <em>You</em>' : ''}${status(seed)}</b>${note ? '<span>' + note + '</span>' : ''}</span></div>`
    }
    function names(seeds, joiner = ' · ') {
      return seeds.map((n) => (n === own ? '<strong>You</strong>' : who(n))).join(joiner)
    }
    return { at, who, person, names, own, status, scores }
  }

  function standings(c, balances, previous, champion) {
    const rows = order(balances).map((m, i) => {
      const own = m.seed === c.own
      const change = previous ? m.pieces - (previous.find((p) => p.seed === m.seed)?.pieces || 0) : 0
      const mark = m.seed === champion ? 'Winner' : !m.alive ? 'Out' : ''
      return `<tr class="${own ? 'xii-me' : ''} ${!m.alive ? 'xii-out' : ''}">
        <td>${m.alive ? i + 1 : '–'}</td><td>${c.who(m.seed)}${own ? ' <em>You</em>' : ''}${mark ? ' <em>' + mark + '</em>' : c.status(m.seed)}</td>
        <td>${esc(m.seed)}</td><td>${esc(m.wins)}</td><td>${change ? '<span>' + (change > 0 ? '+' : '') + esc(change) + '</span>' : ''}${esc(m.pieces)}</td></tr>`
    })
    return `<table class="xii-ranks" aria-label="Standings">
      <thead><tr><th scope="col" aria-label="Rank">#</th><th scope="col">Player</th><th scope="col">Seed</th><th scope="col">Wins</th><th scope="col">Pieces</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table>${hint(tiebreak)}`
  }

  const notes = (lines) =>
    '<ul class="xii-notes">' + lines.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>'

  // The table gets only the signed report that came to this seat, never a
  // reconstruction from game logs, another player's record or a past book.
  function scout(m) {
    const r = m?.scout
    const { me, match, season } = getState()
    if (
      !r ||
      !r.lines?.length ||
      r.game !== m.id ||
      !match ||
      match.key !== m.key ||
      match.seat !== m.seat
    )
      return ''
    const mine = season?.members.find((p) => p.id === me.id)
    if (!mine) return ''
    const c = people(season.members, mine.seed)
    return `<details class="xii-scout"><summary>Private report on ${c.who(r.subject)}</summary>
      <div>From ${c.who(r.source)}</div>${notes(r.lines)}</details>`
  }

  function privateNotes(c, desk) {
    if (!desk) return ''
    const r = desk.report
    return (
      (desk.signed
        ? group(desk.kind === 'partner' ? 'Your partner' : 'Cover agreed', c.person(desk.signed))
        : '') +
      (r
        ? group(
            'Private report · ' + game(r.game),
            txt('From ' + c.who(r.source) + ' on ' + c.who(r.subject)) + notes(r.lines),
          )
        : '') +
      (desk.notes?.length > 3
        ? `<details data-fold="notes"><summary>${desk.notes.length} private notes</summary>${notes(desk.notes)}</details>`
        : desk.notes?.length
          ? group('Private notes', notes(desk.notes))
          : '')
    )
  }

  function envelope(c, s) {
    const d = s.desk
    const inbox = d.offers.filter((o) => o.to === c.own)
    let text
    if (inbox.length > 1) text = 'Read ' + inbox.length + ' private offers'
    else if (inbox.length) {
      const first = inbox[0]
      text = offers[first.kind] + ' from ' + c.who(first.from)
    } else if (d.report) text = 'Report on ' + c.who(d.report.subject)
    else if (d.peer) text = 'Trade reports with ' + c.who(d.peer)
    else if (d.signed) text = (d.kind === 'partner' ? 'Teamed with ' : 'Cover with ') + c.who(d.signed)
    else if (d.offers.length) text = 'Review sent offers'
    else text = d.kind === 'partner' ? 'Invite a partner' : 'Arrange cover'
    return button(
      `<span class="xii-seal" aria-hidden="true"></span><span>
      <span>For ${c.who(c.own)}</span><b>${text}</b></span>${icon('back')}`,
      'twelvePage',
      'offers',
      'xii-envelope',
    )
  }

  // This comparison contains no odds or estimates. Run just the two split
  // outcomes through the same settlement function that pays a finished heat.
  function compareCover(c, s, peer) {
    const mine = inPair(s.pairs, c.own)
    const theirs = inPair(s.pairs, peer)
    if (!mine.length || !theirs.length) return ''
    const balance = c.at(c.own).pieces
    const row = (win) => {
      const tables = [
        { seeds: mine, winner: win ? c.own : other(mine, c.own) },
        { seeds: theirs, winner: win ? other(theirs, peer) : peer },
      ]
      const alone = settleHeat(tables)[c.own]
      const covered = settleHeat(tables, [], [[c.own, peer]])[c.own]
      return `<tr><td>${win ? 'You win' : 'You lose'}</td>
        <td>${esc(balance + alone)}</td><td>${esc(balance + covered)}</td></tr>`
    }
    return `<details class="xii-preview" data-fold="cover">
      <summary>Your balance with cover</summary>
      <table><thead><tr><th>Split result</th><th>Alone</th><th>Covered</th></tr></thead>
      <tbody>${row(true)}${row(false)}</tbody></table>
      ${hint('Only when one of you wins and the other loses.')}
    </details>`
  }

  function compareTeam(c, peer) {
    const mine = c.at(c.own).pieces
    const difference = peer ? mine - c.at(peer).pieces : 0
    const gap = Math.abs(difference)
    const lead = !peer
      ? 'You and your partner keep the same gap in pieces going into tomorrow’s duel.'
      : 'You’ll start tomorrow’s duel ' +
        (gap
          ? gap + (gap === 1 ? ' piece' : ' pieces') + (difference > 0 ? ' ahead of ' : ' behind ')
          : 'level on pieces with ') +
        c.who(peer) +
        '.'
    return group(
      'Pieces per partner',
      `<div class="xii-preview xii-team">
        <table aria-label="Pieces per partner by duel result"><thead>
          <tr><td></td><th colspan="3" scope="colgroup">${peer ? c.who(peer) : 'Partner'}</th></tr>
          <tr><th scope="col">You</th>${outcomes.map((n) => '<th scope="col">' + n + '</th>').join('')}</tr>
        </thead><tbody>${teamRows}</tbody></table>
        ${hint(lead + ' Individual wins still count in the tiebreak.')}
      </div>`,
    )
  }

  function negotiations(c, s, locked) {
    const d = s.desk
    const incoming = d.offers.filter((o) => o.to === c.own)
    const outgoing = d.offers.filter((o) => o.from === c.own)
    const open = (kind) => !locked && !outgoing.some((o) => o.kind === kind)
    const pending = (peer, kind) => incoming.some((o) => o.from === peer && o.kind === kind)
    const standing = order(getState().season.members)
    const rival = (n) => other(inPair(s.pairs, n), n)
    function proposal(kind, n) {
      if (kind !== 'swap' || !rival(n) || !rival(c.own)) return terms[kind]
      return (
        'You receive a report on ' +
        c.who(rival(c.own)) +
        '. In return, ' +
        c.who(n) +
        ' receives your report on ' +
        c.who(rival(n)) +
        '.'
      )
    }
    function player(seed) {
      const opponent = rival(seed)
      const { pieces } = c.at(seed)
      const place = standing.findIndex((p) => p.seed === seed) + 1
      const balance = esc(pieces) + (pieces === 1 ? ' piece' : ' pieces')
      return c.person(
        seed,
        opponent ? balance + ' · Faces ' + c.who(opponent) : 'Rank ' + place + ' · ' + balance,
      )
    }
    function reply(offer) {
      const mine = offer.from === c.own
      const peer = mine ? offer.to : offer.from
      const detail = context(offers[offer.kind] + (mine ? ' to ' : ' from ') + c.who(peer))
      const choices = locked
        ? ''
        : mine
          ? button('Withdraw' + detail, 'twelveCancel', offer.id)
          : button('Accept' + detail, 'twelveAccept', offer.id, 'xii-agree') +
            button('Decline' + detail, 'twelveDecline', offer.id)
      return `<div class="xii-reply">${player(peer)}<div class="xii-actions">${choices}</div></div>`
    }
    const propose = (seed, kind) => {
      const caption = { cover: 'Offer cover', swap: 'Offer exchange', partner: 'Invite' }[kind]
      return `<div class="xii-choice">${player(seed)}
        ${button(caption + context(c.who(seed)), 'twelvePropose', kind + ':' + seed)}</div>`
    }
    const cover = d.offers.find((o) => o.kind === 'cover')
    const peer = d.signed || d.eligible[0] || (cover && (cover.from === c.own ? cover.to : cover.from))
    const preview = d.kind === 'cover' && peer ? compareCover(c, s, peer) : ''
    const invited = incoming.some((o) => o.kind === d.kind)
    // Read the terms once even when the entire field wants the same partner.
    let left = ''
    for (const kind of ['swap', d.kind]) {
      const list = incoming.filter((o) => o.kind === kind)
      if (!list.length) continue
      const content =
        txt(proposal(kind, list[0].from)) + (kind === 'cover' ? preview : '') + list.map(reply).join('')
      left += group(
        offers[kind] + ' · ' + list.length + ' received',
        `<div class="xii-letter">${content}</div>`,
      )
    }
    for (const o of outgoing)
      left += group('Sent · ' + offers[o.kind], txt(proposal(o.kind, o.to)) + reply(o))
    left += privateNotes(c, d)
    if (!left)
      left = group(
        'Private offers',
        txt(
          locked
            ? 'Negotiations have closed.'
            : 'No offers yet. Choose someone to approach or play without an agreement.',
        ),
      )
    let right = ''
    if (d.peer && !d.report && open('swap') && !pending(d.peer, 'swap'))
      right += group('Trade reports', txt(proposal('swap', d.peer)) + propose(d.peer, 'swap'))
    if (!d.signed && open(d.kind)) {
      const targets = d.eligible.filter((n) => !pending(n, d.kind))
      const partner = d.kind === 'partner'
      if (invited)
        right += group(
          'Your reply',
          txt(
            partner
              ? 'Accept one invitation to form a team. If you start without a partner, the house pairs you.'
              : 'Accepting cover closes your other cover offers.' +
                  (s.day === 2 ? '' : ' You can still exchange a report if one is available.'),
          ),
        )
      if (targets.length || !invited)
        right += group(
          invited ? 'Other players' : partner ? 'Find a partner' : 'Arrange cover',
          (invited ? '' : txt(terms[d.kind]) + preview) +
            (targets.length
              ? targets.map((n) => propose(n, d.kind)).join('')
              : hint('No other players are available.')),
        )
    } else if (!invited) right += group('Terms', txt(terms[d.kind]) + preview)
    if (!right)
      right = group(
        'Your reply',
        txt('Accepting an offer replaces your pending offer on the same terms.'),
      )
    if (d.kind === 'partner') right += compareTeam(c, d.signed)
    return split(left, right)
  }

  function fixtures(c, s, ownTable) {
    const team = s.stage === 'heat' && s.day === 4
    const lines = (team ? s.teams : s.pairs)
      .map((seeds, i) => {
        if (!team && ownTable === seeds) return ''
        return `<div class="xii-line"><span>${badge(i + 1)}</span><div>${c.names(seeds, team ? ' &amp; ' : seeds.length > 2 ? ' · ' : ' vs ')}</div></div>`
      })
      .join('')
    return lines
      ? group(team ? 'Confirmed teams' : ownTable.length ? 'Other tables' : 'Tables', lines)
      : ''
  }

  function results(c, row, selectedOnly = false) {
    const team = inPair(row.teams || [], c.own)
    const tables = row.tables.filter(
      (table) => !selectedOnly || table.seeds.some((n) => n === c.own || team.includes(n)),
    )
    const places = row.stage === 'heat' && row.day === 1 ? settleHeat(row.tables) : null
    const summary = tables
      .map((table) => {
        const tied = !table.winner && table.seeds.length === 2
        const elimination = ['playin', 'playoff', 'semi'].includes(row.stage)
        const lines = table.seeds
          .map((n, i) => {
            const mark = places
              ? '+' + esc(places[n]) + (places[n] === 1 ? ' piece' : ' pieces')
              : n === table.winner
                ? 'Won'
                : ''
            return `<div class="${n === table.winner ? 'xii-won' : ''}"><span>${n === c.own ? 'You' : c.who(n)}</span>
          ${mark ? '<em>' + mark + '</em>' : ''}<b>${esc(table.score[i])}</b></div>`
          })
          .join('')
        const draw = tied
          ? hint(
              table.firstBuyer
                ? 'Draw · ' + c.who(table.firstBuyer) + ' advances as first buyer.'
                : elimination
                  ? 'Draw · ' + c.who(table.seeds[0]) + ' advances on rank.'
                  : 'Draw',
            )
          : ''
        return '<div class="xii-result">' + lines + draw + '</div>'
      })
      .join('')
    let teams = '',
      heading = selectedOnly ? 'Last result · ' + game(row.game) : 'Table scores'
    if (row.stage === 'final') heading = 'Game ' + esc(row.leg) + ' · ' + game(row.game)
    if (selectedOnly && team.length) {
      const paid = settleHeat(row.tables, row.teams)
      heading = 'Team result · ' + esc(paid[c.own]) + ' pieces each'
    } else if (!selectedOnly && row.teams?.length) {
      const paid = settleHeat(row.tables, row.teams)
      teams = group(
        'Teams',
        row.teams.map((p) => txt(c.names(p, ' &amp; ') + ' · ' + esc(paid[p[0]]) + ' each')).join(''),
      )
    }
    const advanced =
      !selectedOnly && row.stage !== 'final' && row.advanced?.length
        ? group('Through', txt(c.names(row.advanced)))
        : ''
    const out = row.out?.length
      ? group(row.stage === 'final' ? 'Runner-up' : 'Eliminated', txt(c.names(row.out)))
      : ''
    return (summary ? group(heading, summary) : '') + teams + advanced + out
  }

  function account(c, row, before) {
    if (row.stage !== 'heat' || !row.tables.some((t) => t.seeds.includes(c.own))) return ''
    const prior = before.find((p) => p.seed === c.own)?.pieces || 0
    const total = row.balances.find((p) => p.seed === c.own).pieces
    const award = settleHeat(row.tables, row.teams)[c.own]
    const change = total - prior - award
    const cover = row.desk?.kind === 'cover' && row.desk.signed
    const source = row.day === 4 ? 'team' : 'table'
    let line = esc(prior) + ' carried in · +' + esc(award) + ' from your ' + source
    if (change && cover) line += (change > 0 ? ' · +2 cover from ' : ' · −2 cover to ') + c.who(cover)
    return group('Your balance · ' + esc(total) + (total === 1 ? ' piece' : ' pieces'), txt(line))
  }

  function cost(s) {
    if (s.stage === 'playoff' && s.opalPriority) return stakes.playoff + ' ' + opalCut
    if (s.stage !== 'heat')
      return (
        stakes[s.stage] + (s.stage === 'final' ? '' : ' A draw sends the higher qualifier through.')
      )
    return [
      '',
      'The four places pay 6, 4, 2 and 0 pieces. Tied players split the prizes for their places equally.',
      payout + ' Tomorrow the game repeats with new opponents.',
      payout + ' The top four skip the play-in.',
      'A win counts as one and a draw as half. Add both duels. Each partner earns 6, 3 or 0 pieces for a team win, draw or loss.',
      payout + ' The top two advance, the bottom two are out and the rest must win a play-off.',
    ][s.day]
  }

  function series(c, points) {
    return group(
      'Series score',
      points
        .map(
          ({ seed, points }) =>
            `<div class="xii-line"><div>${c.names([seed])}</div><b>${esc(points)}</b></div>`,
        )
        .join(''),
    )
  }

  // The final alternates seats, so use the fixed qualifying order in
  // 'final', never the left/right order in the current pairing.
  function finalStakes(c, s) {
    const [first, second] = s.final
    const edge = first.points - second.points
    if (s.leg === 2 && edge > 0)
      return 'A win or draw for ' + c.who(first.seed) + ' settles the series today.'
    if (s.leg === 2 && edge < 0) return 'A win for ' + c.who(second.seed) + ' settles the series today.'
    if (s.leg === 3) {
      const needsWin = edge < 0 ? first : second
      const canDraw = edge < 0 ? second : first
      return c.who(needsWin.seed) + ' must win. A draw gives the crown to ' + c.who(canDraw.seed) + '.'
    }
    return ''
  }

  function decision(row) {
    const [first, second] = row.final
    if (first.points === second.points) return 'Level on points, the higher qualifier took the title.'
    return row.leg === 2 ? 'The series ended in two games.' : 'The series went to three games.'
  }

  function today(c, t, s, assigned, playing, locked) {
    const me = c.at(c.own)
    const partner = s.stage === 'heat' && s.day === 4
    const desk = s.desk
    const ownTeam = other(inPair(s.teams, c.own), c.own) || desk?.signed
    const mark = (seed) => {
      const seat = c.at(seed)
      return c.person(
        seed,
        'Seed ' + esc(seed) + ' · ' + esc(seat.pieces) + (seat.pieces === 1 ? ' piece' : ' pieces'),
      )
    }
    let left = '',
      right = ''
    if (s.stage === 'complete') {
      const winner = t.members.find((p) => p.id === t.winner)
      left = `<div class="xii-cover">${crown}${label('Champion')}
          <h3>${c.who(winner.seed)}</h3>
          ${s.last?.final ? txt(decision(s.last)) : ''}
          ${winner.seed === c.own ? txt('You earn ten house pieces.') : ''}
        </div>`
    } else {
      if (playing && partner)
        left = group(
          'Your team',
          mark(c.own) +
            (ownTeam
              ? mark(ownTeam)
              : txt(
                  locked
                    ? 'The house will pair you when play starts.'
                    : 'Choose a partner or let the house pair you. Tomorrow you face each other.',
                )),
        )
      else if (playing)
        left = group(
          (s.stage === 'heat' && s.day === 5 ? 'Face your partner · Table ' : 'Your table · ') +
            badge(s.pairs.indexOf(assigned) + 1),
          '<div class="xii-seats">' + assigned.map(mark).join('') + '</div>',
        )
      else
        left = group(
          'From the gallery',
          txt(
            me.alive
              ? 'You’re through to the next round.'
              : 'You’ve been eliminated. You can still follow the remaining tables.',
          ),
        )
      if (desk && !locked) left += envelope(c, s)
      if (s.stage === 'final') left += series(c, s.final)
      let tie = ''
      if (playing && s.stage !== 'heat') {
        const lead = s.stage === 'final' ? s.final[0].seed : assigned[0]
        tie = hint(
          s.stage === 'playoff' && s.opalPriority
            ? (lead === c.own ? 'You advance' : c.who(lead) + ' advances') +
                ' if every lot is discarded.'
            : (lead === c.own ? 'You hold' : c.who(lead) + ' holds') + ' the tiebreak.',
        )
      }
      const specific = s.stage === 'final' ? finalStakes(c, s) : ''
      left += group('At stake', txt(specific || cost(s)) + tie + watch(t.next))
    }
    if (t.running) right = group('Live scores', '<div class="xii-live"></div>')
    else if (s.stage !== 'complete') {
      right = fixtures(c, s, assigned)
      if (me.alive && s.stage === 'heat') {
        const field = order(t.members.filter((m) => m.alive))
        const place = field.findIndex((m) => m.seed === c.own) + 1
        const boundary = field[s.day > 3 ? 1 : 3]
        const line =
          s.day === 1
            ? 'The top four after day three skip the play-in.'
            : (s.day > 3 ? 'Second place' : 'Fourth place') +
              ' currently holds ' +
              esc(boundary.pieces) +
              (boundary.pieces === 1 ? ' piece' : ' pieces') +
              ' and ' +
              esc(boundary.wins) +
              (boundary.wins === 1 ? ' win.' : ' wins.')
        right += group(
          s.day === 1 ? 'First cut' : 'Your rank · ' + place + ' of ' + field.length,
          txt(line),
        )
      }
    }
    if (s.stage === 'complete' && s.final?.length) right += series(c, s.final)
    if (s.last) {
      right += results(c, s.last, s.last.stage !== 'final')
      right += button(icon('book') + ' Season chronicle', 'twelveBook', '', 'xii-call')
    }
    if (!right)
      right = group('Field', hint(tiebreak) + button('See standings', 'twelvePage', 'standings'))
    return split(left, right)
  }

  const keyOf = ({ me, season }) =>
    season && JSON.stringify([me.id, season.key, season.seq, season.day, season.phase])
  function season() {
    const state = getState()
    const t = state.season
    const mine = t?.members.find((m) => m.id === state.me.id)
    if (!t?.sheet || !mine) return
    if (round !== keyOf(state)) {
      round = keyOf(state)
      page = 'today'
    }
    const c = people(t.members, mine.seed, t)
    const s = { ...t.sheet, day: t.day }
    const d = s.desk
    const done = s.stage === 'complete'
    const assigned = inPair(s.pairs, c.own)
    const playing = !!assigned.length || (mine.alive && t.day === 4 && s.stage === 'heat')
    const ready = t.ready.includes(mine.id)
    const locked = ready || t.running || !playing || done
    const received = d?.offers.filter((o) => o.to === c.own).length
    const tabs = {
      today: done ? 'Result' : 'Today',
      ...(d ? { offers: 'Offers' + (received && !locked ? ' · ' + received : '') } : {}),
      standings: 'Standings',
      rules: 'Programme',
    }
    if (!Object.hasOwn(tabs, page)) page = 'today'
    const bar = Object.entries(tabs)
      .map(([v, text]) => pressed(text, 'twelvePage', v, page))
      .join('')
    let body
    if (page === 'offers') body = negotiations(c, s, locked)
    else if (page === 'standings') {
      const winner = t.members.find((m) => m.id === t.winner)
      body = standings(c, t.members, null, winner?.seed)
      if (s.last) body += button(icon('book') + ' Season chronicle', 'twelveBook', '', 'xii-call')
    } else if (page === 'rules') {
      body = split(
        itinerary(t.config.edition, s),
        regulations(s.opalPriority) +
          (done || t.running ? '' : button('Leave season', 'confirmEnd', '', 'xii-leave')),
      )
    } else body = today(c, t, s, assigned, playing, locked)
    const waiting = t.waiting?.length || 0
    const guests = t.ready.length + waiting
    const progress = guests > 1 ? t.ready.length + ' of ' + guests + ' guests ready.' : ''
    let rail = ''
    if (d && !locked && (!d.signed || d.peer || d.offers.length))
      rail = hint((progress ? progress + ' ' : '') + 'Unanswered offers expire when you start.')
    else if (t.running) rail = hint('Results post when every table finishes.')
    else if (!done && waiting && (ready || !playing))
      rail =
        waiting < 3
          ? '<div class="xii-wait">' + watchTables(t) + '</div>'
          : hint(progress + ' See standings for names.')
    else if (!done && progress) rail = hint(progress)
    rail += button(icon('chat') + ' Chat', 'chat')
    if (done) rail += button('Return to the house', 'end', '', 'primary')
    else if (!t.running) {
      if (waiting && (ready || !playing))
        rail +=
          '<button class="btn" data-do="ready" disabled>' + (ready ? 'Ready' : 'Waiting') + '</button>'
      else rail += button(playing ? 'Start ' + game(t.next) : 'Advance round', 'ready', '', 'primary')
    } else rail += button('Explore', 'close')
    draw(
      'season',
      round,
      'The Twelve · ' + entry(t.config.edition),
      done ? 'Season complete' : stageName(s) + ' · ' + game(t.next),
      'xii-season',
      page,
      bar,
      body,
      rail,
      page === 'today' && t.running ? c.scores() : '',
    )
  }

  // Read only the selected row and its predecessors. A later elimination or
  // the eventual champion must not be revealed in an earlier day's account.
  function chronicle(replay) {
    const c = people(book.members, book.seed)
    const row = book.rows[index]
    const back = book.active && getState().season
    const exercise = book.exercise
    const decisionDay = exercise?.cut === index
    let body = txt('The first results will appear here when the tables finish.')
    let bar = ''
    let rail = button(back ? 'Back to season' : 'Back to profile', back ? 'interact' : 'profile')
    if (exercise)
      rail =
        button('The Twelve', 'twelveSetup') +
        button('Try the other seat', 'twelveTry', 1 - exercise.ordinal)
    if (row) {
      const jump = (label, delta) =>
        `<button data-do="twelveStep" data-v="${index + delta}" data-delta="${delta}"
          aria-keyshortcuts="${delta < 0 ? 'ArrowLeft' : 'ArrowRight'}"${book.rows[index + delta] ? '' : ' disabled'}>${label}</button>`
      const options = book.rows
        .map(
          (r, i) =>
            `<option value="${i}"${i === index ? ' selected' : ''}>${i + 1} · ${stageName(r)}</option>`,
        )
        .join('')
      bar =
        jump('Previous', -1) +
        '<select class="xii-jump" aria-label="Choose a round">' +
        options +
        '</select>' +
        jump('Next', 1)
      const winner = index === book.rows.length - 1 && book.winner
      let summary = ''
      if (row.final?.length) summary = series(c, row.final)
      if (winner)
        summary += group('Champion', txt(c.who(winner)) + (row.final ? hint(decision(row)) : ''))
      if (row.gallery?.length)
        summary += button(icon('play') + ' Watch the reveals', 'twelveGallery', '', 'xii-call')
      const before = book.rows[index - 1]?.balances || []
      const mine = row.tables.find((t) => t.seeds.includes(c.own))
      let compare = ''
      if (row.stage === 'final') compare = 'Try the other result'
      if (row.stage === 'heat' && mine) {
        if (row.day === 1) compare = new Set(mine.score).size > 1 ? 'Exchange two scores' : ''
        else compare = row.day === 4 ? 'Switch partners' : 'Test a cover agreement'
      }
      const trial = compare
        ? '<details class="xii-recut" data-fold="recut"><summary>' +
          compare +
          '</summary><div></div></details>'
        : ''
      body = split(
        (decisionDay ? exercise.outcome + trial : summary + account(c, row, before) + trial) +
          results(c, row) +
          privateNotes(c, row.desk),
        group(
          exercise ? 'Recorded standings' : 'After this round',
          standings(c, row.balances, before, winner),
        ),
      )
      if (row.record)
        rail += button(icon('play') + ' Review my moves', 'twelveRecord', row.record, 'primary')
    }
    if (replay) {
      body = '<div class="xf" role="region" aria-label="Public table replay"></div>'
      rail = button('Back to result', 'twelveResult')
    }
    draw(
      'twelveBook',
      'chronicle',
      exercise
        ? 'Simulation · You are ' + esc(book.members.find((m) => m.seed === book.seed).name)
        : 'Season chronicle · ' + entry(book.edition),
      row ? stageName(row) + ' · ' + game(row.game) : 'The Twelve',
      'xii-archive',
      replay ? 'replay' + index : index,
      bar,
      body,
      rail,
    )
    if (replay) return replay(sheet.page.querySelector('.xf'), row, row.tables[0].seeds.map(c.who))
    const fold = sheet.page.querySelector('.xii-recut')
    if (!fold) return
    fold.ontoggle = async () => {
      if (!fold.open || fold.querySelector('select')) return
      const output = fold.querySelector('div')
      output.textContent = 'Comparing scores…'
      try {
        const { display } = await import('./recut.js')
        if (fold.isConnected && book?.rows[index] === row && bookOwner === getState().me.id)
          display(output, row, book.rows[index - 1]?.balances || [], book)
      } catch {
        output.textContent = 'Comparison unavailable. Reload after play for the latest version.'
      }
    }
    if (decisionDay) fold.open = true
  }

  function archive(value) {
    if (value?.owner && value.owner !== getState().me.id) return
    if (!value?.rows) return toast('No season record is available yet.')
    book = value
    bookOwner = getState().me.id
    // A trip into Match History should return to the same decision. A new
    // result or a different guest always starts at the latest finished round.
    const saved =
      returnTo && returnTo.owner === bookOwner && returnTo.size === book.rows.length
        ? book.rows.findIndex((row) => row.record === returnTo.record)
        : -1
    index = saved < 0 ? book.rows.length - 1 : saved
    returnTo = null
    sheet = null
    chronicle()
  }

  async function openFinal() {
    const row = book.rows[index],
      current = sheet
    if (!row?.gallery?.length) return
    try {
      const { watchFinal } = await import('./final-table.js')
      if (
        sheet === current &&
        sheet.root.isConnected &&
        book?.rows[index] === row &&
        bookOwner === getState().me.id
      )
        chronicle(watchFinal)
    } catch {
      if (sheet === current && sheet.root.isConnected) toast('Replay unavailable. Reload after play for the latest version.')
    }
  }

  function dispatch(verb, val) {
    if (verb === 'twelveBook') return send('seasonBook')
    if (!sheet?.root.isConnected) return
    if (sheet.key === 'practice') {
      if (verb === 'twelveTry') return practice(Number(val))
      if (verb === 'twelveDecide') return sheet.choose(val)
      return
    }
    if (sheet.key === 'invitation') {
      if (verb === 'twelveStudy') return practice(0)
      if (verb === 'twelveEdition' && editions[Number(val) - 1]) {
        edition = Number(val)
        return invitation()
      }
      if (verb === 'twelveCreate') return create(edition, val)
      return
    }
    if (sheet.key === 'chronicle') {
      if (!book || bookOwner !== getState().me.id) return
      if (verb === 'twelveTry' && book.exercise) return practice(Number(val))
      if (verb === 'twelveGallery') return openFinal()
      if (verb === 'twelveResult') {
        chronicle()
        sheet.page.querySelector('[data-do=twelveGallery]')?.focus()
        return
      }
      if (verb === 'twelveStep' && book.rows[Number(val)]) {
        index = Number(val)
        return chronicle()
      }
      if (verb === 'twelveRecord' && val && book.rows[index]?.record === val) {
        returnTo = { owner: bookOwner, size: book.rows.length, record: val }
        return openRecord(val)
      }
      return
    }
    const current = getState()
    if (round !== keyOf(current) || sheet.key !== round) return
    if (verb === 'twelvePage') {
      page = val
      return season()
    }
    const t = current.season
    const desk = t?.sheet?.desk
    if (!desk || t.running || t.ready.includes(current.me.id)) return
    if (verb === 'twelvePropose') {
      const [op, seed] = val.split(':')
      const target = Number(seed)
      if (
        target &&
        (op === 'swap' ? desk.peer === target : op === desk.kind && desk.eligible.includes(target))
      )
        return send('accord', { op, target })
    }
    const op = { twelveAccept: 'accept', twelveDecline: 'decline', twelveCancel: 'cancel' }[verb]
    const offer = Number(val)
    if (op && desk.offers.some((o) => o.id === offer)) return send('accord', { op, offer })
  }
  return { setup, season, dispatch, archive, scout }
}
