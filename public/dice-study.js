import { reply, titles } from './dice-books.js'
import { results, counters } from './dice-findings.js'

const rolls = Array.from({ length: 216 }, (_, k) => [36, 6, 1].map((u) => 1 + (Math.floor(k / u) % 6)))
const label = (r) => (r ? Math.ceil(r / 6) + ' × ' + (1 + ((r - 1) % 6)) : 'Challenge')
const token = (i) => '<img alt="" src="/materials/table/' + titles[i].toLowerCase() + '.webp">'
const choice = (text, id, style = '') =>
  '<button class="btn ' + style + '" type="button" data-answer="' + id + '">' + text + '</button>'
function rollPicker() {
  const options = rolls
    .filter(([a, b, c]) => a <= b && b <= c)
    .map((roll) => '<option value="' + roll.join('') + '">' + roll.join(' · ') + '</option>')
    .join('')
  return '<select id="scoutRoll"><option value="">Any roll</option>' + options + '</select>'
}
function picker(id, initial) {
  return (
    '<select id="' +
    id +
    '">' +
    (id === 'scoutClaim' ? '<option value="0">They open</option>' : '') +
    results[0]
      .map(
        (_, i) =>
          '<option value="' +
          (i + 1) +
          '"' +
          (initial === i + 1 ? ' selected' : '') +
          '>' +
          label(i + 1) +
          '</option>',
      )
      .join('') +
    '</select>'
  )
}
export function forecast(book, last) {
  const votes = Array(37).fill(0)
  for (const i of book == null ? [0, 1] : [book])
    for (const roll of rolls) votes[reply(i, roll, last)]++
  const count = Math.max(...votes)
  return { r: votes.indexOf(count), count }
}

// Everything in this notebook can be written down by the human. The
// rival's hand enters only after the server publishes the completed round.
export function notes(m) {
  const logs = m.log.slice().reverse()
  const pages = []
  let possible = [0, 1],
    turns = []
  for (const call of m.study.calls) {
    turns.push(call)
    if (call) continue
    const faces = /[/] ([1-6]) ([1-6]) ([1-6])/.exec(logs[pages.length])?.slice(1).map(Number)
    if (!faces) break
    const rows = []
    for (let i = (pages.length + 1) % 2; i < turns.length; i += 2) {
      const last = turns[i - 1] || 0
      const answers = titles.map((_, book) => reply(book, faces, last))
      rows.push({ last, actual: turns[i], answers })
      possible = possible.filter((book) => answers[book] === turns[i])
    }
    pages.push({ faces, rows, possible })
    turns = []
  }
  return { pages, possible, turns }
}

// Read the current claim without knowing the actual roll. A consistent
// book and roll pair has unit weight, including repeats of the same dice.
export function readClaim(m, forget = false) {
  const { pages, possible, turns } = notes(m)
  const last = turns.at(-1)
  if (!m.play || !last) return
  const face = ((last - 1) % 6) + 1
  const count = Math.ceil(last / 6) - m.strip.filter((d) => +d.text === face).length
  let total = 0,
    honest = 0
  for (const book of forget ? [0, 1] : possible)
    for (const roll of rolls) {
      let valid = true
      for (let j = (pages.length + 1) % 2; j < turns.length; j += 2)
        if (reply(book, roll, turns[j - 1] || 0) !== turns[j]) {
          valid = false
          break
        }
      if (valid) {
        total++
        if (roll.filter((x) => x === face).length >= count) honest++
      }
    }
  if (total) return { total, honest }
}

function odds({ total, honest }) {
  const wins = total - honest
  const percent = Number(((100 * wins) / total).toFixed(1))
  return wins + ' of ' + total + ' cases (' + percent + '%)'
}

function coach(calls, bid) {
  const played = bid === calls[0]
  const r = played ? calls[1] : forecast(null, bid).r
  if (!r)
    return played ? 'They challenged your first bid.' : 'Their most frequent reply is a challenge.'
  const answer = counters[bid]?.[r]
  const move = answer ? 'raises to ' + label(answer) : 'challenges'
  return (
    (played ? 'They bid ' : 'Their most frequent reply is ') + label(r) + '. The coach ' + move + '.'
  )
}

export async function studio({ panel, button, actions, actionFace, tone }) {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = '/dice-study.css'
  await new Promise((ready, failed) => {
    link.onload = ready
    link.onerror = () => {
      link.remove()
      failed()
    }
    document.head.append(link)
  })
  let key, answer, ready
  function invite() {
    panel(
      'study',
      'Liar’s Dice · Private masterclass',
      'The masked rival',
      '<p>Your first roll is three ones. A coin toss seats one of two champions from our self-play league. Can you read your rival before they score twice?</p>' +
        '<section class="scout-dice"><div class="study-probe"><label for="scoutClaim">Test bid ' +
        picker('scoutClaim', 1) +
        '</label><label for="scoutRoll">Their dice ' +
        rollPicker() +
        '</label></div><div class="book-pair" aria-live="polite"></div><p>Try any bid to see each rival’s most frequent reply. Pick a roll for an exact example. A bid of 1 × 5 means at least one five between you.</p></section>' +
        actions(
          button('Back to table', 'sit', 'doubt'),
          button('Take the first turn', 'startStudy', '', 'primary'),
        ) +
        '<p class="study-terms">Only your first roll is set. All other rolls are fair. This lesson awards no pieces and stays out of your record.</p>',
      'study-intro',
    )
    const select = document.getElementById('scoutClaim')
    const candidate = document.getElementById('scoutRoll')
    function show() {
      select.closest('section').querySelector('.book-pair').innerHTML = titles
        .map((name, i) => {
          const roll = [...candidate.value].map(Number)
          const { r, count } = roll.length
            ? { r: reply(i, roll, +select.value) }
            : forecast(i, +select.value)
          return (
            '<div>' +
            token(i) +
            '<b>' +
            name +
            '</b><strong>' +
            label(r) +
            '</strong><span>' +
            (count ? count + ' of 216 rolls' : 'Exact reply') +
            '</span></div>'
          )
        })
        .join('')
    }
    select.addEventListener('change', show)
    candidate.addEventListener('change', show)
    show()
  }
  function question(root, page, resume) {
    const felt = root.querySelector('.felt')
    const status = root.querySelector('.matchTitle [role=status]')
    const original = status.firstChild.data
    status.firstChild.data = 'Read the first reveal'
    const deck = document.createDocumentFragment()
    for (const child of [...felt.children]) if (!child.classList.contains('score')) deck.append(child)
    const quiz = document.createElement('section')
    quiz.className = 'reading-test'
    const dice = page.faces
      .map(
        (d) =>
          '<span class="pip-die">' + actionFace({ kind: 'die', label: '⚀⚁⚂⚃⚄⚅'[d - 1] }) + '</span>',
      )
      .join('')
    quiz.innerHTML =
      '<small>Their revealed dice</small><div class="study-roll" role="img" aria-label="' +
      page.faces.join(', ') +
      '">' +
      dice +
      '</div>' +
      '<h3 id="studyQuestion">Whose replies fit the hand?</h3>' +
      '<table aria-label="Expected and actual replies"><thead><tr><th>You bid</th><th>Amber</th><th>Onyx</th><th>Actual</th></tr></thead><tbody>' +
      page.rows
        .map(
          (row) =>
            '<tr>' +
            [row.last, ...row.answers, row.actual].map((r) => '<td>' + label(r) + '</td>').join('') +
            '</tr>',
        )
        .join('') +
      '</tbody></table>' +
      '<div class="study-pick" role="group" aria-labelledby="studyQuestion" aria-live="polite"></div>'
    felt.append(quiz)
    const pick = quiz.querySelector('.study-pick')
    const correct = page.possible.length === 1 ? page.possible[0] : 2
    function reveal() {
      const explanation =
        correct === 2
          ? 'Both would make every reply shown. Keep watching.'
          : 'Only ' + titles[correct] + ' would make these replies with that roll.'
      pick.innerHTML =
        '<p>' +
        (answer === correct ? 'Good read. ' : '') +
        explanation +
        '</p>' +
        choice('Play round two', 'next', 'primary')
    }
    if (answer == null)
      pick.innerHTML = titles.map((s, i) => choice(token(i) + s, i)).join('') + choice('Either', 2)
    else reveal()
    pick.onclick = (e) => {
      const b = e.target.closest('[data-answer]')
      if (!b) return
      tone('click')
      if (b.dataset.answer === 'next') {
        ready = true
        quiz.remove()
        felt.append(deck)
        status.firstChild.data = original
        resume()
        root.querySelector('[data-do=act]')?.focus({ preventScroll: true })
      } else {
        answer = +b.dataset.answer
        reveal()
        pick.querySelector('button').focus({ preventScroll: true })
      }
    }
    // A named question receives focus so neither candidate appears
    // selected before the player has read the evidence.
    const heading = quiz.querySelector('h3')
    heading.tabIndex = -1
    heading.onkeydown = (e) => {
      if (e.key !== 'Tab' || e.shiftKey) return
      e.preventDefault()
      pick.querySelector('button').focus()
    }
    heading.focus({ preventScroll: true })
  }
  function finish(root, m) {
    root.querySelector('.rival:not(.you) span').textContent = titles[m.study.book]
    const first = m.study.calls[0]
    const known = notes(m).pages[0]?.possible.length === 1
    const file = document.createElement('section')
    file.className = 'study-result'
    file.innerHTML =
      '<div class="unmasked">' +
      token(m.study.book) +
      '<h3>You played ' +
      titles[m.study.book] +
      '</h3></div>' +
      '<p>You opened with <b>' +
      label(first) +
      '</b>. ' +
      (known
        ? 'The first reveal ruled out ' + titles[1 - m.study.book] + '.'
        : 'Both rivals still fit the first reveal.') +
      '</p>' +
      '<div class="compare-study"><label for="studyBid">Compare ' +
      picker('studyBid', first) +
      '</label><label><input type="checkbox"> Toss again each round?</label></div>' +
      '<div class="study-odds" aria-live="polite"></div>'
    const select = file.querySelector('select'),
      reset = file.querySelector('input')
    function compare() {
      const records = results[+reset.checked]
      const current = +select.value
      const bids = [...new Set([7, 2, current])]
      file.querySelector('.study-odds').innerHTML =
        '<table><caption>Best follow-up play · 432 cases across two rivals</caption><thead><tr><th>Bid</th><th>Round wins</th><th>Identified</th><th>Match win</th></tr></thead><tbody>' +
        bids
          .map((r) => {
            const [wins, known, score] = records[r - 1]
            return (
              '<tr' +
              (r === current ? ' aria-current="true"' : '') +
              '><td>' +
              label(r) +
              '</td><td>' +
              wins +
              '</td><td>' +
              known +
              '</td><td>' +
              (score / 100).toFixed(2) +
              '%</td></tr>'
            )
          })
          .join('') +
        '</tbody></table><p>' +
        (reset.checked
          ? 'A fresh toss erases the value of that tell. The certain point with 2 × 1 wins out.'
          : '2 × 1 can force the point. Bidding 1 × 2 without a single two loses just once in 432 and identifies the rival in 300 more cases.') +
        '</p><p class="counter-study">' +
        coach(m.study.calls, current) +
        '</p>'
    }
    file.onchange = compare
    compare()
    const felt = root.querySelector('.felt')
    felt.querySelector('.strip')?.remove()
    const last = felt.querySelector('.last-play div')
    if (last && m.winner === 1)
      last.textContent = last.textContent.replace('Masked rival', titles[m.study.book])
    const controls = felt.querySelector('[data-do=dismiss]').parentElement
    controls.before(file)
  }
  function mount(root, m) {
    if (key !== m.key) {
      key = m.key
      ready = false
      answer = undefined
    }
    if (m.over) {
      if (m.study.book != null) finish(root, m)
      return
    }
    const { pages, possible, turns } = notes(m)
    function resume() {
      const claim = readClaim(m)
      const ledger = root.querySelector('.logs')
      if (claim) {
        const details = document.createElement('details')
        details.className = 'study-note'
        const note =
          possible.length === 1
            ? 'With only this round’s bids, it wins in ' + odds(readClaim(m, true)) + '.'
            : 'Each case pairs a rival with a roll that fits the bids.'
        details.innerHTML =
          '<summary>Read this bid</summary><span>A challenge wins in ' +
          odds(claim) +
          '. ' +
          note +
          '</span>'
        ledger.prepend(details)
      }
      if (possible.length === 1) {
        const name = root.querySelector('.rival:not(.you) span')
        if (name) name.textContent = titles[possible[0]]
      }
    }
    if (!ready && m.round === 2 && pages.length === 1 && turns.length < 2) {
      if (m.play && turns.length === 1) question(root, pages[0], resume)
    } else resume()
  }
  return { invite, mount }
}
