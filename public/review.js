import { signal, lesson } from './patterns.js'
import { crownRank, crownWinner, leader } from './scoring.js'
import { crownPair } from './crown-pair.js'
import { scoreQuestion } from './ruling.js'
import { seasonTitle, stageName } from './plan.js'
import { rollComparison } from './rolling-review.js'
// The no-database preview keeps only the current guest's filtered reviews.
// A normal house always reads its authoritative archive via the server.
const pageSize = 15
let cache
function archive() {
  if (cache) return cache
  // A blocked upgrade may still succeed after the fallback appears. Close
  // that late connection so it cannot block a future migration or a retry.
  const opening = new Promise((resolve, reject) => {
    const request = indexedDB.open('vesper-reviews', 1)
    let cancelled = false
    function unavailable() {
      cancelled = true
      clearTimeout(timeout)
      reject(new Error('Review database unavailable'))
    }
    const timeout = setTimeout(unavailable, 2400)
    request.onblocked = unavailable
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('games'))
        db.createObjectStore('games', { keyPath: ['owner', 'id'] }).createIndex('timeline', [
          'owner',
          'ended',
        ])
    }
    request.onsuccess = () => {
      const db = request.result
      if (cancelled) return db.close()
      clearTimeout(timeout)
      db.onversionchange = db.onclose = () => {
        if (cache === opening) cache = null
        db.close()
      }
      resolve(db)
    }
    request.onerror = unavailable
  })
  cache = opening
  opening.catch(() => {
    if (cache === opening) cache = null
  })
  return opening
}
function transaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('games', mode)
    const timeout = setTimeout(() => {
      try {
        tx.abort()
      } catch {}
      reject(new Error('Review transaction timed out'))
    }, 4000)
    tx.onabort = () => {
      clearTimeout(timeout)
      reject(tx.error || new Error('Review transaction aborted'))
    }
    tx.oncomplete = () => clearTimeout(timeout)
    action(tx, (v) => {
      clearTimeout(timeout)
      resolve(v)
    })
  })
}
async function storeReview(owner, review) {
  const db = await archive()
  return transaction(db, 'readwrite', (tx, resolve) => {
    tx.objectStore('games').put({ owner, ...review })
    tx.oncomplete = resolve
  })
}
async function readReviews(owner, key, offset, extra = 0) {
  const db = await archive()
  return transaction(db, 'readonly', (tx, resolve) => {
    const records = tx.objectStore('games')
    const rows = []
    const request = key
      ? records.get([owner, key])
      : records
          .index('timeline')
          .openCursor(IDBKeyRange.bound([owner, 0], [owner, Number.MAX_SAFE_INTEGER]), 'prev')
    request.onsuccess = () => {
      const result = request.result
      if (!result) return resolve(rows)
      if (key) {
        const { owner, ...record } = result
        return resolve([record])
      }
      if (offset) {
        result.advance(offset)
        offset = 0
        return
      }
      const { owner, events, ...header } = result.value
      rows.push(header)
      if (rows.length > pageSize + extra) resolve(rows)
      else result.continue()
    }
  })
}
const edition = (r) => {
  const home = r.setting ? r.setting.world + ' · S' + r.setting.season + ' · ' : ''
  const t = r.twelve
  if (r.mode !== 'season' || ![1, 2, 3].includes(t?.edition)) return home
  if (t.stage === 'heat' && !Number.isInteger(t.day)) return home
  if (t.stage === 'final' && !Number.isInteger(t.leg)) return home
  const part = stageName(t)
  if (typeof part !== 'string') return home
  return home + seasonTitle(t) + ' · ' + part + ' · '
}
const placing = (r) => r.game === 'crown' && crownRank(r.score, r.seat)
const result = (r) => placing(r)?.label || (r.winner < 0 ? 'Draw' : r.winner === (r.coop ? 0 : r.seat) ? 'Win' : 'Loss')
// Live duels put the current player on the left. Preserve seat order for
// groups and never reorder a record used by export, swaps or coaching.
export function scores(r, score) {
  if (!Array.isArray(score) || !score.length) return '—'
  if (r.game === 'constellation')
    return score.length === 2 ? 'Suns ' + score[0] + ' · Moons ' + score[1] : '—'
  if (r.mode === 'solo' || r.coop) return score[0]
  if (score.length === 2 && r.seat === 1) return score[1] + ' – ' + score[0]
  return score.join(' – ')
}
const dieValue = (glyph) => (/^[⚀-⚅]$/.test(glyph) ? '⚀⚁⚂⚃⚄⚅'.indexOf(glyph) + 1 : 0)
const when = (ms) =>
  new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const endings = {
  resigned: 'Concession',
  timeout: 'Turn timed out',
  expired: 'Time expired',
  limit: 'Move limit',
}

// Legacy rounds stored the prize kind only in the prompt. Don't infer a
// high-card win or invent a lesson when neither source survived.
function ashRound(event) {
  const ash = event?.after?.reveal?.ash
  if (typeof ash === 'boolean') return ash
  const hint = event?.before?.hint
  if (typeof hint === 'string') {
    if (hint.startsWith('Ash')) return true
    if (hint.startsWith('Crown')) return false
  }
}
function hasChoices(event) {
  return Array.isArray(event?.before?.legal) && event.before.legal.length > 0
}
function knownPrize(event) {
  const result = event?.after?.reveal
  return (
    Array.isArray(result?.ranks) &&
    result.ranks.length > 1 &&
    Number.isInteger(result.winner) &&
    Number.isFinite(result.points) &&
    ashRound(event) != null
  )
}

// No peek at the final reveal. Compare the two seals against all the
// orders a guest could have deduced from their own first five rounds.
function finalPairLesson(record, event) {
  const { seat, before, after } = event
  if (
    before.round !== 6 ||
    record?.game !== 'crown' ||
    record.partial ||
    record.seat !== seat ||
    !Array.isArray(record.events) ||
    after.reveal.ranks[seat] !== Number(event.id) ||
    before.strip?.[5]?.text !== (ashRound(event) ? '♨ ' : '♛ ') + after.reveal.points
  )
    return
  const earlier = record.events.filter(
    (e) => e?.type === 'move' && e.seat === seat && e.seq < event.seq,
  )
  if (earlier.some((e, i) => e.round !== i + 1)) return
  const pair = crownPair(
    before.score,
    seat,
    before.legal,
    before.strip,
    earlier.map((e) => e.after?.reveal?.ranks),
    { byPlace: before.score?.length > 2 },
  )
  if (!pair || pair.preferred < 0) return
  const { options, ways, preferred } = pair
  const a = options[preferred],
    b = options[1 - preferred]
  const lead = `Seal ${a.rank} first`
  if (a.wins === ways)
    return `${lead} to lock in first place outright. Starting with ${b.rank} lets a rival catch you.`
  // Survival and The Twelve pay a shared lead differently. Older records
  // identify both as season play, so explain the rank that is certain.
  if (a.top === ways && b.top < ways && before.score.length > 2)
    return `${lead} to guarantee at least a share of first place. You win outright in ${a.wins} of ${ways} possible rival orders.`
  if (!a.low && b.low)
    return `${lead} to avoid finishing alone in last place. Starting with ${b.rank} leaves a way to finish last.`
  const [field, label] =
    a.wins > b.wins
      ? ['wins', 'win outright']
      : a.top > b.top
        ? ['top', 'take or share the lead']
        : ['low', 'finish alone in last place']
  return `With ${a.rank} first you ${label} in ${a[field]} of ${ways} possible rival orders. With ${b.rank} first, ${b[field]} of ${ways}.`
}
// Hindsight only. Compute the least extreme winning rank from the actual
// legal hand, holding every other revealed card fixed, including group ties.
export function crownLesson(event, record) {
  if (
    !knownPrize(event) ||
    !hasChoices(event) ||
    !Number.isInteger(event.seat) ||
    event.seat !== record?.seat ||
    !event.before.legal.includes(event.id) ||
    Number(event.after.reveal.ranks[event.seat]) !== Number(event.id)
  )
    return { outcome: '', tip: '' }
  const { seat, before, after } = event
  const { winner, ranks, points } = after.reveal
  const ash = ashRound(event)
  const others = ranks.map(Number).filter((_, i) => i !== seat)
  const best = ash ? Math.min(...others) : Math.max(...others)
  const wins = before.legal.map(Number).filter((n) => (ash ? n < best : n > best))
  const enough = ash ? Math.max(...wins) : Math.min(...wins)
  const selected = Number(event.id)
  const outcome =
    winner === seat
      ? 'You won +' + points
      : winner < 0
        ? 'Tie · Prize burned'
        : others.length === 1
          ? 'Rival won +' + points
          : 'Seat ' + (winner + 1) + ' won +' + points
  const pair = finalPairLesson(record, event)
  if (pair) return { outcome, tip: pair }
  let tip = 'No card in your hand could beat ' + best + '.'
  if (!wins.length && others.filter((r) => r === best).length > 1)
    tip = 'Your rivals tied at ' + best + '. Every available card would have burned this prize.'
  else if (!wins.length && before.legal.includes(String(best)))
    tip = `Matching ${best} ${selected === best ? 'burned' : 'would have burned'} the prize and kept your rival from scoring.`
  if (wins.length)
    tip =
      enough === selected
        ? 'You used the ' + (ash ? 'highest' : 'lowest') + ' rank that could still win.'
        : winner === seat
          ? 'A ' + enough + ' also beats ' + best + '. You could have saved your ' + selected + '.'
          : 'A ' + enough + ' would have beaten ' + best + '.'
  return { outcome, tip }
}
// Exchange two of your actual cards. Re-score both prizes with the same
// tie rule as the server and hold all revealed opponent choices fixed.
export function exchangeRank(match, index, rank) {
  if (
    match?.game !== 'crown' ||
    match.reason !== 'completed' ||
    match.partial ||
    !Array.isArray(match.score)
  )
    return
  const moves = match.events.filter((e) => e.type === 'move')
  const first = moves[index]
  if (!hasChoices(first) || rank === first.id || !first.before.legal.includes(rank)) return
  const second = moves.find((e, i) => i > index && e.id === rank)
  if (!knownPrize(first) || !knownPrize(second)) return
  const score = match.score.slice(),
    seat = match.seat
  const rounds = []
  for (const [event, card] of [
    [first, rank],
    [second, first.id],
  ]) {
    const prior = event.after.reveal
    const ranks = prior.ranks.slice()
    ranks[seat] = Number(card)
    const winner = crownWinner(ranks, ashRound(event))
    if (prior.winner >= 0) score[prior.winner] -= prior.points
    if (winner >= 0) score[winner] += prior.points
    rounds.push({ round: event.round, winner, card, points: prior.points })
  }
  return { score, winner: leader(score), rounds }
}
export function reviews({
  socket,
  send,
  getData,
  mode,
  panel,
  esc,
  button,
  actions,
  actionFace,
  icon,
  name,
  toast,
}) {
  let key = null,
    offset = 0,
    current,
    moves,
    index = 0,
    version = 0,
    drill = false,
    attempt = null
  let awaiting, historyOwner, candidates

  // Load analysis only for moves without a built-in lesson. History lists,
  // reveals and simple answers stay local. A slow load never blocks play,
  // a saved score or the quiz answer. Fill the current lesson in place
  // so a late download cannot reset a scrub, a retry or the active seat.
  let coach, loading
  function prepareCoach() {
    if (loading) return
    loading = import('./coach.js').then(
      (module) => {
        coach = module.coach
        if (!current || drill || mode() !== 'history' || historyOwner !== getData()?.me?.id) return
        const node = document.querySelector('.chronicle .record-turn [data-await-coach]')
        if (!node) return
        const tip = coach(current, moves[index], index)
        if (tip) {
          node.textContent = tip
          node.className = 'lesson-tip'
          node.hidden = false
        }
      },
      () => {
        loading = null
      },
    )
  }
  function advice(e) {
    const text = (e.after.answer !== undefined && lesson(current.game, e)) || coach?.(current, e, index)
    if (text) return '<div class="lesson-tip">' + esc(text) + '</div>'
    if (coach || current.game === 'crown') return ''
    prepareCoach()
    return '<div hidden data-await-coach></div>'
  }
  const unsaved = new Map()
  socket.on('reviewSaved', ({ owner, review }) => {
    const id = owner + '/' + review.id
    // Bound this fallback even when a browser consistently refuses writes.
    // Store checkpoints as well as complete records. Missing parts are
    // identified as partial when the participant opens the match.
    unsaved.delete(id)
    unsaved.set(id, review)
    if (unsaved.size > 48) unsaved.delete(unsaved.keys().next().value)
    storeReview(owner, review).then(
      () => {
        unsaved.delete(id)
        if (socket.connected) socket.emit('do', { verb: 'reviewAck', id: review.id, owner })
      },
      () => toast('Browser history unavailable. Download this review to keep a copy.'),
    )
  })
  const back = () =>
    getData().match?.over ? button('Result', 'interact') : button('Profile', 'profile')
  const render = (title, body, tag = 'Match history') => panel('history', tag, title, body, 'chronicle')
  function scoreLine(r, score) {
    if (!Array.isArray(score) || score.length <= 2 || r.game !== 'crown')
      return esc(scores(r, score))
    return score
      .map((n, i) =>
        i === r.seat ? '<strong class="your-score">' + esc(n) + ' (you)</strong>' : esc(n),
      )
      .join(' – ')
  }
  function roundScores(r, before, after) {
    if (r.game !== 'crown' || !crownRank(before, r.seat) || !crownRank(after, r.seat) ||
        before.length !== after.length)
      return (
        '<div class="record-score">' +
        (r.game === 'constellation' ? 'Steps ' : 'Score &nbsp;') +
        esc(scores(r, before)) + ' &nbsp; → &nbsp; ' + esc(scores(r, after)) +
        '</div>'
      )
    // Line up each seat's two scores so a narrow window never changes
    // which player appears under a label. Never infer rival names.
    const row = (name, values, tag = 'td') =>
      '<tr><th scope="row">' + name + '</th>' +
      values.map((value, i) =>
        '<' + tag + (tag === 'th' ? ' scope="col"' : '') +
        (i === r.seat ? ' class="your-score"' : '') + '>' + esc(value) + '</' + tag + '>',
      ).join('') + '</tr>'
    const seats = before.map((_, i) => i === r.seat ? 'You' : '#' + (i + 1))
    return (
      '<table class="record-score seat-scores" aria-label="Score by seat">' +
      row('Seat', seats, 'th') + row('Before', before) + row('After', after) + '</table>'
    )
  }
  function showList(rows) {
    const links = rows
      .slice(0, pageSize)
      .map((r) =>
        button(
          '<span>' +
            esc(name(r.game)) +
            '<em>' +
            esc(edition(r)) +
            (r.skill && !r.coop ? esc(r.skill) + ' · ' : '') +
            esc(when(r.ended)) +
            '</em></span>' +
            '<span>' +
            result(r) +
            '<em>' +
            scoreLine(r, r.score) +
            '</em></span>',
          'review',
          r.id,
          'record-link',
        ),
      )
      .join('')
    render(
      'Match history',
      '<div class="reviews">' +
        (links || '<p>Finish a match to review your moves here.</p>') +
        '</div>' +
        actions(
          offset ? button('Newer', 'recordsPage', offset - pageSize) : '',
          back(),
          rows.length > pageSize ? button('Older', 'recordsPage', offset + pageSize) : '',
        ),
      getData().receipt ? 'Your browser history' : 'Your completed games',
    )
  }
  function swap(rank) {
    const trial = exchangeRank(current, index, rank)
    const target = document.querySelector('.record-comparison')
    if (!target) return
    const active = document.querySelector('.record-hand [aria-pressed=true]')
    const toggle = active?.dataset.v === rank
    active?.setAttribute('aria-pressed', 'false')
    const instruction = target.previousElementSibling
    target.hidden = !trial || toggle
    instruction.hidden = !target.hidden
    if (target.hidden) return
    const card = document.querySelector('.record-hand [data-v="' + Number(rank) + '"]')
    card?.setAttribute('aria-pressed', 'true')
    const [a, b] = trial.rounds
    const outcome = (r) =>
      r.winner === current.seat
        ? 'You +' + r.points
        : r.winner === -1
          ? 'Burned'
          : current.seats.length === 2
            ? 'Rival +' + r.points
            : 'Seat ' + (r.winner + 1) + ' +' + r.points
    const line = (r) => 'R' + r.round + ' · Play ' + r.card + ' → ' + outcome(r)
    target.innerHTML =
      '<strong>Swap with round ' +
      b.round +
      '</strong><br>' +
      esc(line(a)) +
      '<br>' +
      esc(line(b)) +
      '<div class="trial-score">' +
      esc(result({ ...current, ...trial })) +
      ' · ' +
      scoreLine(current, trial.score) +
      '</div><em>Other players keep their original cards.</em>'
  }
  function tryBids(r, e) {
    return (
      (r?.game === 'bid' || (r?.game === 'bound' && e?.before?.splitLots)) &&
      !r.partial &&
      r.reason === 'completed' &&
      e?.seat === r.seat &&
      e?.after &&
      e.before?.legal?.length > 1
    )
  }
  // Use the six faces from this seat's own record. The generic list of 15
  // encoded pairs would repeat the same positions without showing the cards.
  function memoryFaces({ before, id }) {
    const faces = before.memorize
    if (
      !before.overlapLow ||
      !Array.isArray(faces) ||
      faces.length !== 6 ||
      !faces.every((label) => /^[A2-9TJQK][♠♥♣♦]$/.test(label)) ||
      !before.legal.includes(id)
    )
      return ''
    return (
      '<div class="record-choices record-hand memory-faces" role="group" aria-label="Remembered cards">' +
      faces
        .map((label, k) => {
          const kept = k === Math.floor(id / 10) || k === id % 10
          const face = esc(label.replace(/^T/, '10'))
          return (
            '<span role="img" class="' +
            (kept ? 'chosen' : '') +
            '" aria-label="Position ' +
            (k + 1) +
            ', ' +
            face +
            (kept ? ', kept' : '') +
            '"><b>' +
            (k + 1) +
            '</b>' +
            face +
            '</span>'
          )
        })
        .join('') +
      '</div>'
    )
  }
  function options(e) {
    if (!hasChoices(e)) return ''
    const b = e.before
    if (
      current.game === 'dice' &&
      actionFace &&
      b.labels?.length === 4 &&
      b.labels.every(dieValue) &&
      b.labels[b.legal.indexOf(e.id)] === e.label
    ) {
      return (
        '<div class="record-dice" role="group" aria-label="Your original roll">' +
        b.labels
          .map((label, i) => {
            const dropped = e.id === b.legal[i]
            return (
              '<span class="pip-die' +
              (dropped ? ' dropped' : '') +
              '" role="img" aria-label="' +
              (dropped ? 'Discarded ' : 'Kept ') +
              dieValue(label) +
              '">' +
              actionFace({ kind: 'die', label }) +
              '</span>'
            )
          })
          .join('') +
        '</div>'
      )
    }
    const picture = current.game === 'flags' ? signal(b.cells?.[0]) : null
    const squares = new Set(b.cellActions || (!b.labels ? b.legal : []))
    let board = ''
    if (picture)
      board = '<img src="' + picture.file + '" class="signal" alt="' + picture.description + '">'
    else if (b.cells && b.cols) {
      const n = b.cols
      const links = b.lines
        ?.map(
          ([a, z]) =>
            '<line x1="' +
            ((a % n) + 0.5) +
            '" y1="' +
            (Math.floor(a / n) + 0.5) +
            '" x2="' +
            ((z % n) + 0.5) +
            '" y2="' +
            (Math.floor(z / n) + 0.5) +
            '"/>',
        )
        .join('')
      board =
        '<div class="record-board" data-game="' +
        current.game +
        '" style="--n:' +
        Number(n) +
        '">' +
        (links ? '<svg viewBox="0 0 ' + Number(n) + ' ' + Number(n) + '">' + links + '</svg>' : '') +
        b.cells
          .map(
            (v, i) =>
              '<span class="' +
              (squares.has(String(i)) && e.id === String(i)
                ? 'chosen'
                : squares.has(String(i))
                  ? 'available'
                  : '') +
              (b.lit?.includes(i) ? ' marked' : '') +
              '">' +
              esc(v) +
              '</span>',
          )
          .join('') +
        '</div>'
    }
    if (drill) {
      const choices = b.legal
        .map((id, i) => button(esc(b.labels?.[i] ?? id), 'practiceAnswer', i))
        .join('')
      return board + '<div class="record-choices rehearsal">' + choices + '</div>'
    }
    if (!b.labels && board) return board
    const crown = current.game === 'crown'
    if (
      crown &&
      current.reason === 'completed' &&
      !current.partial &&
      b.legal.length > 1 &&
      Array.isArray(current.score) &&
      knownPrize(e) &&
      b.legal.every(
        (rank) => rank === e.id || moves.some((m, i) => i > index && m.id === rank && knownPrize(m)),
      )
    ) {
      return (
        '<div class="record-choices record-hand">' +
        b.legal
          .map((v) =>
            e.id === v
              ? '<span class="chosen">' + esc(v) + '</span>'
              : '<button type="button" data-do="swapRank" data-v="' +
                Number(v) +
                '" aria-label="Try playing ' +
                Number(v) +
                ' instead" aria-pressed="false">' +
                Number(v) +
                '</button>',
          )
          .join('') +
        '</div><div class="record-hint">Choose another card to try a swap.</div><div class="record-comparison" role="status" hidden></div>'
      )
    }
    return (
      board +
      '<div class="record-choices ' +
      (crown ? 'record-hand' : '') +
      '">' +
      b.legal
        .map((v, i) =>
          squares.has(v)
            ? ''
            : '<span class="' +
              (e.id === v ? 'chosen' : '') +
              '">' +
              esc(crown ? v : (b.labels?.[i] ?? v)) +
              '</span>',
        )
        .join('') +
      '</div>'
    )
  }
  const moveTime = (event) => {
    const seconds = Math.floor(Math.max(0, event.ms || 0) / 1000)
    return Math.floor(seconds / 60) + '∶' + String(seconds % 60).padStart(2, '0')
  }
  function moveTrack(moves, selected) {
    if (moves.length < 2) return ''
    const label = 'Move ' + (selected + 1) + ' of ' + moves.length
    return (
      '<div class="move-track"><input type="range" aria-label="Go to move" min="1" step="1" max="' +
      moves.length +
      '" value="' +
      (selected + 1) +
      '" aria-valuetext="' +
      label +
      '" style="--at:' +
      (100 * selected) / (moves.length - 1) +
      '%">' +
      '<time title="Elapsed match time">' +
      moveTime(moves[selected]) +
      '</time></div>'
    )
  }
  function bindTrack(moves) {
    const control = document.querySelector('.move-track input')
    if (!control) return
    // Avoid rebuilding the slider while it owns a pointer capture.
    control.oninput = () => {
      const m = Number(control.value) - 1
      if (!moves[m]) return
      const label = 'Move ' + (m + 1) + ' of ' + moves.length
      control.setAttribute('aria-valuetext', label)
      control.style.setProperty('--at', (m * 100) / (moves.length - 1) + '%')
      document.querySelector('.review-nav b').textContent = label
      control.nextElementSibling.textContent = moveTime(moves[m])
    }
    control.onchange = () => {
      const to = Number(control.value) - 1
      if (!moves[to]) return
      step(to - index)
      document.querySelector('.move-track input')?.focus({ preventScroll: true })
    }
    control.onpointercancel = () => {
      control.value = String(index + 1)
      control.oninput()
    }
  }
  function focusStep(delta) {
    document
      .querySelector('[data-do=reviewStep][data-v="' + delta + '"]')
      ?.focus({ preventScroll: true })
  }
  function step(delta = 0) {
    if (!current) return
    if (delta) {
      drill = false
      attempt = null
    }
    const r = current
    const turn = moves && document.querySelector('.chronicle .record-turn')
    if (!moves) moves = r.events.filter((e) => e.type === 'move')
    index = Math.min(moves.length - 1, Math.max(0, index + delta))
    const e = moves[index]
    let body = ''
    if (e) {
      const b = e.before || {}
      const incomplete = !hasChoices(e) || (r.game === 'crown' && e.after?.reveal && !knownPrize(e))
      const sale = tryBids(r, e)
      const answer = e.after?.answer
      const reveal = e.after?.reveal
      const previous = button('Previous', 'reviewStep', -1)
      const next = button('Next', 'reviewStep', 1)
      const nav =
        '<div class="review-nav">' +
        (index ? previous : '<span></span>') +
        '<b>Move ' +
        (index + 1) +
        ' of ' +
        moves.length +
        '</b>' +
        (index + 1 < moves.length ? next : '<span></span>') +
        '</div>'
      const remembered = !incomplete && !drill && r.game === 'memory' && memoryFaces(e)
      const discarded = r.game === 'dice' && dieValue(e.label)
      const source = discarded
        ? { human: 'You discarded', timeout: 'Timer discarded', auto: 'Auto-play discarded' }[
            e.source
          ] || 'Discarded'
        : { human: 'You played', timeout: 'Timer played', auto: 'Auto-play chose' }[e.source] ||
          'Played'
      const strip = (b.strip || [])
        .map((x) => {
          const ash = String(x.text).startsWith('♨')
          const token =
            r.game === 'crown' ? icon(ash ? 'ash' : 'crown') + esc(x.text.slice(2)) : esc(x.text)
          return (
            '<span class="' +
            (ash ? 'ash-chip ' : '') +
            (x.lit ? 'now' : x.done ? 'past' : '') +
            '">' +
            token +
            '</span>'
          )
        })
        .join('')
      const prompt =
        [b.hint, b.prize ? '+' + b.prize : ''].filter(Boolean).join(' · ') ||
        b.prompt ||
        'Round ' + e.round
      let detail =
        '<small>' +
        esc(prompt) +
        '</small>' +
        (strip ? '<div class="record-strip">' + strip + '</div>' : '') +
        (!drill && !remembered && b.memorize
          ? '<p class="before-choice">To remember &nbsp; ' + esc(b.memorize.join(' · ')) + '</p>'
          : '') +
        (b.hint && b.prompt && !reveal ? '<p class="before-choice">' + esc(b.prompt) + '</p>' : '') +
        (b.log?.length
          ? '<details class="move-notes"><summary>Clues so far</summary><ol>' +
            b.log.map((v) => '<li>' + esc(v) + '</li>').join('') +
            '</ol></details>'
          : '') +
        (drill
          ? sale
            ? '<p>Test a bid against its toughest reply. Your score stays the same.</p>'
            : '<p>Try the original question. Your score stays the same.</p>'
          : '<h3>' + source + ' ' + esc(discarded || e.label || e.id || '—') + '</h3>') +
        (remembered || options(e))
      if (incomplete) {
        detail += '<p>Part of this move is missing from the record.</p>'
      } else if (sale && drill) {
        detail += '<div data-sale-result></div>' + button('Back to move', 'rehearse')
      } else if (answer !== undefined) {
        if (drill) {
          detail += button('Show solution', 'practiceAnswer', 'show')
        } else {
          detail +=
            '<p><strong>' +
            (attempt == null
              ? e.id === answer
                ? 'Correct'
                : 'Answer · ' + esc(answer)
              : attempt === answer
                ? 'Correct on retry'
                : 'You tried ' + esc(attempt) + ' · Answer ' + esc(answer)) +
            '</strong></p>' +
            advice(e) +
            button('Try again', 'rehearse')
        }
      } else if (reveal) {
        const { outcome, tip } = crownLesson(e, r)
        const others = reveal.ranks.filter((_, i) => i !== r.seat)
        detail +=
          '<p>' +
          (others.length === 1 ? 'Rival played ' : 'Others played ') +
          esc(others.join(', ')) +
          ' &nbsp;·&nbsp; <strong>' +
          esc(outcome) +
          '</strong></p><div class="lesson-tip">' +
          esc(tip) +
          '</div>'
      } else
        detail +=
          '<p>' +
          esc(e.after?.note || (e.after ? 'Move resolved' : 'Match ended before the reveal.')) +
          '</p>'
      const ruling = e.after?.ruling
      if (
        !incomplete && !drill && e.seat === r.seat &&
        Array.isArray(ruling?.gain) &&
        ruling.gain.every((n, i) => n === e.after.score?.[i] - b.score?.[i])
      )
        detail += scoreQuestion(r.game, r.seat, e.round, ruling, esc)
      if (!incomplete && !drill && !reveal && answer === undefined && e.after)
        detail += advice(e) + rollComparison(r, e)
      if (!drill && e.after)
        detail += roundScores(r, b.score, e.after.score)
      if (sale && !drill) detail += button('Test a bid', 'rehearse')
      // A replay scrub changes one decision. Retain the glass panel, slider,
      // current focus and live region instead of replaying the opening.
      if (turn) {
        const rail = document.querySelector('.review-nav')
        // Keep the focused button until it reaches an endpoint.
        const edge = (el, visible, html) => {
          if (el.matches('button') !== visible) el.outerHTML = visible ? html : '<span></span>'
        }
        edge(rail.firstElementChild, index > 0, previous)
        edge(rail.lastElementChild, index + 1 < moves.length, next)
        const track = document.querySelector('.move-track input')
        if (track) {
          track.value = String(index + 1)
          track.oninput()
        }
        turn.innerHTML = detail
        if (delta) focusStep(delta)
        return
      }
      body +=
        nav +
        moveTrack(moves, index) +
        '<div class="record-turn" aria-live="polite">' +
        detail +
        '</div>'
    } else body += '<p>This match ended before your first move.</p>'
    const tally = scoreLine(r, r.score)
    let total =
      '<div class="record-total"><b>' +
      result(r) +
      ' · ' +
      tally +
      '</b><span>' +
      (placing(r) && r.winner === -1 ? 'Table draw · ' : '') +
      esc(endings[r.reason] || when(r.ended)) +
      '</span></div>'
    if (r.partial) total += '<p>Only part of this match is available.</p>'
    render(
      esc(name(r.game)),
      total +
        body +
        actions(
          button('History', 'recordsPage', offset),
          button('Save JSON', 'downloadReview'),
          back(),
        ),
      esc(edition(r)) +
        'Seat ' +
        (r.seat + 1) +
        (r.skill && !r.coop ? ' · ' + esc(r.skill) : '') +
        ' · Review',
    )
    bindTrack(moves)
    if (delta) focusStep(delta)
  }
  function receive(payload) {
    if (mode() !== 'history' || key !== payload.key || payload.offset !== offset) return
    if (historyOwner !== getData().me.id) return
    awaiting = null
    if (candidates) {
      // A match can end before a player gets to choose. Try at most three
      // recent records, using the same participant-only reads as History.
      if (!key)
        candidates = payload.rows
          .filter((row) => row.moves !== 0)
          .slice(0, 3)
          .map((row) => row.id)
      else {
        current = payload.rows[0]
        moves = current?.events?.filter((e) => e.type === 'move') || []
        index = moves.findLastIndex((e) => e.source === 'human')
        if (index >= 0) {
          candidates = null
          return step()
        }
      }
      if (candidates.length) return open(candidates.shift(), 0, candidates)
      candidates = current = moves = null
      return render(
        'A blank scroll',
        '<p>No recent decision to read here. Play a round, then come back and see what you chose.</p>' +
          actions(
            button('Visit ' + esc(name('formula')), 'sit', 'formula', 'primary'),
            button('Watch how to play', 'watch', 'formula'),
            button('History', 'recordsPage', 0),
          ),
        'Scriptorium',
      )
    }
    if (!key) return showList(payload.rows)
    moves = null
    current = payload.rows[0]
    if (current) step()
    else
      render(
        'Review unavailable',
        '<p>This match has no saved review for this guest.</p>' +
          actions(button('History', 'recordsPage', offset), back()),
      )
  }
  socket.on('records', receive)
  async function open(id = '', page = 0, recent = null) {
    candidates = recent
    key = id || null
    offset = key ? offset : page
    index = 0
    moves = current = null
    drill = false
    attempt = null
    const request = ++version
    render('Match history', '<p role="status">Opening records…</p>')
    const { receipt, me } = getData()
    historyOwner = me.id
    awaiting = null
    if (!receipt) {
      awaiting = { key, offset }
      send('records', awaiting)
      return
    }
    const owner = me.id
    let rows = []
    // A delayed write participates in the timeline at its real timestamp.
    // A pending item may already be indexed, so deduplicate before paging.
    // Once all writes settle, use the indexed cursor's direct page seek.
    const pending = []
    for (const [id, item] of unsaved) {
      if (id.startsWith(owner + '/') && item.ended && (!key || item.id === key)) pending.push(item)
    }
    try {
      rows = await readReviews(owner, key, pending.length ? 0 : offset, pending.length ? offset : 0)
    } catch {
      if (!pending.length) toast('Browser history is unavailable.')
    }
    if (request !== version || owner !== getData().me.id) return
    if (pending.length) {
      const combined = new Map([...pending, ...rows].map((row) => [row.id, row]))
      rows = [...combined.values()].sort((a, b) => b.ended - a.ended || b.id.localeCompare(a.id))
      if (!key) rows = rows.slice(offset, offset + pageSize + 1)
    }
    if (key && rows[0]?.parts?.length) {
      const record = { ...rows[0] }
      const parts = await Promise.all(
        record.parts.map(
          async (id) =>
            unsaved.get(owner + '/' + id) || (await readReviews(owner, id, 0).catch(() => []))[0],
        ),
      )
      if (request !== version || owner !== getData().me.id) return
      if (parts.some((p) => !p)) record.partial = true
      record.events = parts.flatMap((p) => p?.events || []).concat(record.events)
      delete record.parts
      rows = [record]
    }
    receive({ key, rows, offset })
  }
  function download() {
    if (!current) return
    const link = document.createElement('a')
    link.download = 'vesper-' + current.game + '-' + current.id + '.json'
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }),
    )
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  }
  async function rehearse(choice) {
    const event = moves?.[index]
    if (tryBids(current, event)) {
      if (mode() !== 'history' || historyOwner !== getData()?.me?.id) return
      if (choice === undefined) {
        drill = !drill
        return step()
      }
      const node = document.querySelector('.chronicle .record-turn [data-sale-result]')
      const bid = Number(event.before.legal[Number(choice)])
      if (!drill || !node || !Number.isInteger(bid)) return
      node.className = 'lesson-tip'
      const pending = 'Testing bid ' + bid + '…'
      node.textContent = pending
      try {
        const { bidLesson } = await (current.game === 'bound'
          ? import('./gold-review.js')
          : import('./auction-review.js'))
        if (
          node.textContent !== pending ||
          !node.isConnected ||
          historyOwner !== getData()?.me?.id ||
          mode() !== 'history'
        )
          return
        node.textContent =
          bidLesson(event.before, event.seat, bid) || 'This record lacks the original balances or lots.'
      } catch {
        if (node.textContent === pending)
          node.textContent = 'The drill could not load. Choose a bid to retry.'
      }
      return
    }
    if (!hasChoices(event) || event.after?.answer === undefined) return
    drill = choice === undefined
    attempt = drill || choice === 'show' ? null : event.before.legal[Number(choice)]
    step()
  }
  function connected(owner, resumed) {
    if (!historyOwner) return
    if (historyOwner !== owner) {
      version++
      awaiting = key = historyOwner = moves = current = null
      unsaved.clear()
      if (mode() === 'history') open()
    } else if (resumed && awaiting && mode() === 'history') send('records', awaiting)
  }
  return { open, recent: () => open('', 0, []), step, download, swap, rehearse, connected }
}
