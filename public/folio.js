// A reading room for the live catalogue. Only the server ledger earns stamps.
// A bookmark is a local preference and never changes tournament state.
import { rooms, setting, chapters } from './plan.js'

export const journeys = [
  {
    ids: ['scale', 'crown', 'relay'],
    venue: 'orangery',
    notes: [
      'Look for a pair of readings that share a weight. Subtracting them removes that weight.',
      'Check the entire prize rail. A low rank can be as valuable as a high one.',
      'Take turns with a partner. Think about which switches will remain available after your move.',
    ],
  },
  {
    ids: ['garden', 'bells', 'hunt'],
    venue: 'horology',
    notes: [
      'Compare the points on the tile with the bonus you would earn from neighbours.',
      'Both bids cost time. Before you spend, count the bells you still need to win.',
      'A missed search narrows the field. Keep the squares that match every distance so far.',
    ],
  },
  {
    ids: ['cubes', 'gems', 'ledger'],
    venue: 'mint',
    notes: [
      'Count the height of every column, including cubes hidden beneath the top layer.',
      'Matching jewels grow in value. Only the winning bid comes out of your purse.',
      'Aim for 25. Before taking a number, check which row and column you leave your rival.',
    ],
  },
]
const gamesPlayed = (r) => (r ? r.wins + r.draws + r.losses : 0)
function personalStats(ids, ledger) {
  const total = { completed: 0, played: 0, moves: 0, wins: 0, draws: 0, losses: 0, clean: 0, expert: 0 }
  for (const id of ids) {
    const row = ledger[id]
    if (!row) continue
    total.completed += Number(row.finished > 0)
    total.played += gamesPlayed(row)
    total.expert += Number(row.skill === 'expert')
    for (const k of ['wins', 'draws', 'losses', 'moves', 'clean']) total[k] += row[k] || 0
  }
  return total
}
function itinerary(ledger, season) {
  const which = journeys[season - 1]
  const done = which.ids.map((id) => !!ledger[id]?.finished)
  return { done, count: done.filter(Boolean).length, next: which.ids[done.indexOf(false)] }
}
const bySeason = (games, n) => Object.keys(games).filter((id) => !n || games[id].setting.season === n)
const cleanText = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[’'&\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const bookmark =
  '<svg viewBox="0 0 20 22" width="20" height="22" fill="none" stroke="currentColor" stroke-width="1.44" stroke-linejoin="round" aria-hidden="true"><path d="M4 2h12v18l-6-4-6 4Z"/></svg>'
function emblems(n) {
  const marks = [
    '<path d="M13 39V25a13 13 0 0 1 26 0v14m-20 0V25a7 13 0 0 1 14 0v14M26 12v27m-13-14h26M11 39h30"/>',
    '<circle cx="26" cy="26" r="15"/><path d="m26 10v4m0 24v4M10 26h4m24 0h4M26 16v10l7 5"/>',
    '<circle cx="26" cy="26" r="8"/>' +
      Array.from(
        { length: 12 },
        (_, j) => '<path transform="rotate(' + j * 30 + ' 26 26)" d="M26 9v6"/>',
      ).join(''),
  ]
  return (
    '<svg class="sealmark" viewBox="0 0 52 52" stroke="currentColor" fill="none" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="26" cy="26" r="24"/><circle cx="26" cy="26" r="21" stroke-width=".6"/>' +
    marks[n - 1] +
    '</svg>'
  )
}
export function openFolio(ctx, initial = 'tables') {
  const { games, me, esc, panel, select, actions, button, learn, seats, settings, storePreferences } =
    ctx
  const ledger = me.ledger || {}
  const marks = new Set(
    Array.isArray(settings.marks) ? settings.marks.filter((id) => Object.hasOwn(games, id)) : [],
  )
  let page = initial
  const q = (s) => document.querySelector('#modal .folio ' + s)
  const tab = (key, label) =>
    '<button type="button" data-collection="' +
    key +
    '" aria-pressed="' +
    (key === page) +
    '">' +
    label +
    '</button>'
  const links = () =>
    '<div class="editions" role="group" aria-label="Journal pages">' +
    tab('tables', 'Tables') +
    tab('visits', 'Journeys') +
    tab('record', 'My record') +
    '</div>'
  function sheet(nextPage) {
    page = nextPage
    panel(
      'book',
      'Vesper · ' + Object.keys(games).length + ' games',
      'Field journal',
      links() + '<div class="leaves"></div>',
      'folio',
    )
    const container = q('.leaves')
    q('.editions').onclick = (e) => {
      const tab = e.target.closest('[data-collection]')
      if (!tab) return
      sheet(tab.dataset.collection)
      q('[aria-pressed=true]')?.focus({ preventScroll: true })
    }
    if (page === 'tables') directory(container)
    else if (page === 'visits') tours(container)
    else record(container)
  }
  function controls(id) {
    const sealed = id === 'eclipse' && !me.open
    return actions(
      button(sealed ? 'Find the gate' : 'Walk to table', 'sit', sealed ? 'seal' : id, 'primary'),
      learn(id),
    )
  }
  function directory(container) {
    container.innerHTML =
      '<div class="directory-controls"><label class="lookup"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.7"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg><input type="search" aria-label="Search games" placeholder="Search tables, rooms or rules" id="filter"></label>' +
      select(
        'whichSeason',
        [['', 'All seasons'], ...chapters.map((_, i) => [i + 1, 'Season ' + (i + 1)])],
        '',
      ) +
      select(
        'filterPlay',
        [
          ['', 'All tables'],
          ['marked', 'Saved'],
          ['new', 'Unplayed'],
          ['solo', 'Solo'],
          ['duel', 'Competitive'],
          ['coop', 'Cooperative'],
          ['won', 'Won'],
        ],
        '',
      ) +
      '</div><div class="journal folio-body"></div>'
    const search = q('#filter'),
      season = q('#whichSeason'),
      kind = q('#filterPlay'),
      list = q('.journal')
    season.setAttribute('aria-label', 'Season')
    kind.setAttribute('aria-label', 'Table filter')
    const stamped = (id) => ledger[id]?.finished > 0
    const eligible = (id, g) => {
      if (!g) return false
      const match = {
        marked: marks.has(id),
        new: !gamesPlayed(ledger[id]),
        solo: g.solo,
        duel: !g.solo && !g.coop,
        coop: g.coop,
        won: !!ledger[id]?.wins,
      }
      if (kind.value && !match[kind.value]) return false
      const text = cleanText(
        [g.name, g.setting.room, g.setting.chapter, g.genre, g.rules, seats(g)].join(' '),
      )
      return cleanText(search.value)
        .split(' ')
        .every((word) => text.includes(word))
    }
    const flag = (id) =>
      '<button class="flag" data-mark="' +
      id +
      '" aria-pressed="' +
      marks.has(id) +
      '" aria-label="Save ' +
      esc(games[id].name) +
      '" title="Save table">' +
      bookmark +
      '</button>'
    function draw() {
      let html = ''
      for (const room of rooms) {
        const s = setting(room.id).season
        if (season.value && +season.value !== s) continue
        const choices = room.games.filter((id) => eligible(id, games[id]))
        if (!choices.length) continue
        html +=
          '<section><div class="room-tab"><img alt="" src="/materials/rooms/' +
          room.id +
          '.webp"><span><small>Season ' +
          s +
          '</small><strong>' +
          esc(room.name) +
          '</strong></span></div>'
        for (const id of choices) {
          const g = games[id],
            row = ledger[id]
          html +=
            '<div class="listing"><details name="rules"><summary><b>' +
            esc(g.name) +
            '</b>' +
            (stamped(id) ? '<i title="Completed" aria-label="Completed">✓</i>' : '') +
            '<span>' +
            esc(seats(g)) +
            '</span></summary>' +
            '<div class="entry">' +
            (gamesPlayed(row)
              ? '<small>' +
                row.wins +
                ' wins · ' +
                row.draws +
                ' draws · ' +
                row.losses +
                ' losses</small>'
              : '') +
            '<p>' +
            esc(g.rules) +
            '</p>' +
            controls(id) +
            '</div></details>' +
            flag(id) +
            '</div>'
        }
        html += '</section>'
      }
      list.innerHTML =
        html ||
        '<p class="blank">' +
          (kind.value === 'marked' && !marks.size
            ? 'Use the bookmark beside any table to save it here.'
            : 'No matching games. Try another room or filter.') +
          '</p>'
      list.scrollTop = 0
    }
    for (const el of [kind, season]) el.onchange = draw
    search.oninput = draw
    list.onclick = (e) => {
      const b = e.target.closest('[data-mark]')
      if (!b) return
      const id = b.dataset.mark
      if (marks.has(id)) marks.delete(id)
      else marks.add(id)
      settings.marks = [...marks]
      storePreferences()
      b.setAttribute('aria-pressed', String(marks.has(id)))
      if (kind.value === 'marked') {
        const old = list.scrollTop
        draw()
        list.scrollTop = old
      }
    }
    draw()
  }
  function tours(container) {
    container.innerHTML =
      '<div class="folio-body routes"><p>Finish the three featured tables in a season to earn its seal. These nine stops work in any order. A loss still counts if you play to the end.</p>' +
      journeys
        .map(({ ids, venue, notes }, i) => {
          const { count, done, next } = itinerary(ledger, i + 1)
          return (
            '<section class="trip' +
            (count === ids.length ? ' complete' : '') +
            '"><div class="route-cover"><img alt="" src="/materials/rooms/' +
            venue +
            '.webp">' +
            emblems(i + 1) +
            '<div><small>Season ' +
            (i + 1) +
            '</small><h3>' +
            esc(chapters[i]) +
            '</h3></div><em>' +
            (count === ids.length ? 'Seal earned' : count + ' / ' + ids.length) +
            '</em></div>' +
            ids
              .map(
                (id, k) =>
                  '<details ' +
                  (next === id ? 'open' : '') +
                  '><summary><b>' +
                  (done[k] ? '✓' : k + 1) +
                  '</b>' +
                  esc(games[id].name) +
                  '<span>' +
                  esc(games[id].setting.room) +
                  '</span></summary><div class="entry"><p>' +
                  esc(notes[k]) +
                  '</p>' +
                  controls(id) +
                  '</div></details>',
              )
              .join('') +
            '</section>'
          )
        })
        .join('') +
      '<p class="fineprint">A manual finish since version 2.4 counts in practice or with guests. Concessions, timeouts and autoplay do not earn stops.</p></div>'
  }
  function record(container) {
    const ids = bySeason(games),
      stats = personalStats(ids, ledger)
    const recent = ids
      .filter((id) => gamesPlayed(ledger[id]))
      .sort((a, b) => ledger[b].last - ledger[a].last)
    const scores = (n, label) => '<div><b>' + n + '</b><span>' + label + '</span></div>'
    container.innerHTML =
      '<div class="folio-body stats"><div class="record-line">' +
      scores(stats.played, 'Matches') +
      scores(stats.wins, 'Wins') +
      scores(stats.draws, 'Draws') +
      scores(stats.losses, 'Losses') +
      '</div><p>' +
      stats.moves.toLocaleString('en') +
      (stats.moves === 1 ? ' decision' : ' decisions') +
      ' · ' +
      stats.expert +
      (stats.expert === 1 ? ' table' : ' tables') +
      ' won against Expert</p>' +
      '<div class="stamps">' +
      chapters
        .map((title, i) => {
          const group = bySeason(games, i + 1),
            count = personalStats(group, ledger).completed
          return (
            '<div class="' +
            (itinerary(ledger, i + 1).count === 3 ? 'complete' : '') +
            '">' +
            emblems(i + 1) +
            '<span><b>' +
            esc(title) +
            '</b><progress value="' +
            count +
            '" max="' +
            group.length +
            '" aria-label="Season ' +
            (i + 1) +
            ' finished tables"></progress></span>' +
            count +
            ' / ' +
            group.length +
            '</div>'
          )
        })
        .join('') +
      '</div><div class="stat-head"><h3>By table</h3>' +
      button('Match history', 'recordsPage', 0) +
      '</div>' +
      (recent.length
        ? '<table><thead><tr><th>Table</th><th>W · D · L</th><th>Top score</th><th>Bot beaten</th></tr></thead><tbody>' +
          recent
            .map((id) => {
              const row = ledger[id]
              return (
                '<tr><td><button data-do="sit" data-v="' +
                id +
                '">' +
                esc(games[id].name) +
                '</button></td><td>' +
                [row.wins, row.draws, row.losses].join(' · ') +
                '</td><td>' +
                (row.finished ? row.best : '–') +
                '</td><td>' +
                esc(row.skill || '–') +
                '</td></tr>'
              )
            })
            .join('') +
          '</tbody></table>'
        : '<p>Your results will appear here after you play.</p>') +
      '<p class="fineprint">Totals start with version 2.4. Season bars count tables finished by hand. The seal marks a completed journey. Earlier games remain in match history.</p></div>'
  }
  sheet(initial)
}
