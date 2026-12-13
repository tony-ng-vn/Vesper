import { setting } from '../public/plan.js'
import { cellName } from '../public/patterns.js'
import { seatResult } from '../public/scoring.js'
// Authoritative decisions only. Never serialize the engine, its random deck,
// or a second player's information set into an observation.
import { randomUUID } from 'node:crypto'
import { games, play, playBot } from './games.js'

export function beginRecord(match, users) {
  return {
    schema: 1,
    setting: setting(match.s.id),
    game: match.s.id,
    ...(match.s.skill ? { skill: match.s.skill } : {}),
    started: Date.now(),
    mode: match.season
      ? 'season'
      : games[match.s.id].solo
        ? 'solo'
        : match.human
          ? 'multiplayer'
          : 'practice',
    seats: match.ids.map((id) => (users[id] ? 'human' : 'bot')),
    training: match.ids.map((id) => !users[id] || !!users[id].training),
    events: [],
  }
}

// These mechanics expose prior clues instead of a complete board. Their
// logs contain only engine-generated clues, scoped to one seat for Oracle.
const clueGames = new Set(['oracle', 'stock', 'pairs', 'cipher', 'lock', 'order'])
function observe(v) {
  const { round, rev, score, turn, hint, prompt, prize, strip, cols, lines, memorize } = v
  const observation = {
    round,
    rev,
    score: [...score],
    turn,
    hint,
    prompt,
    ...(v.splitLots ? { splitLots: true } : {}),
    prize,
    // Copy the mutable leaves of the seat view, including its private
    // clue list. Cell text, IDs, labels and memory symbols are primitives.
    strip: strip?.map((c) => ({ ...c })),
    cols,
    lines: lines?.map((edge) => edge.slice()),
    memorize: memorize?.slice(),
  }
  if (v.wallCredit) observation.wallCredit = true
  if (v.stackGuard) observation.stackGuard = v.stackGuard
  if (v.course) observation.course = structuredClone(v.course)
  if (v.stakes) observation.stakes = v.stakes
  if (clueGames.has(v.id) && v.log.length) observation.log = v.log.slice()
  if (v.cells) {
    observation.cells = []
    observation.lit = []
    for (let i = 0; i < v.cells.length; i++) {
      observation.cells.push(v.cells[i].text)
      if (v.cells[i].lit) observation.lit.push(i)
    }
  }
  if (v.harvestPick) observation.harvestPick = v.harvestPick
  // Keep natural labels for hidden hands, bids and quiz choices. Grid
  // actions already have a stable square ID and need no duplicate strings.
  observation.legal = v.actions.map((a) => a.id)
  if (v.actions.some((a) => a.kind !== 'cell')) {
    observation.labels = v.actions.map((a) => a.label)
    if (v.actions.some((a) => a.kind === 'cell'))
      observation.cellActions = v.actions.filter((a) => a.kind === 'cell').map((a) => a.id)
  }
  return observation
}
function anonymize(text, names) {
  if (!text) return
  const namesByLength = names.map((n, i) => [n, i]).sort((a, b) => b[0].length - a[0].length)
  for (const [name, i] of namesByLength) if (name) text = text.replaceAll(name, 'Seat ' + (i + 1))
  return text
}
export function control(m, seat, action) {
  const { started, events } = m.record
  events.push({
    seq: (m.record.base || 0) + events.length + 1,
    type: action,
    seat,
    rev: m.s.rev,
    round: m.s.round,
    ms: Date.now() - started,
  })
}
export function recordMove(m, seat, id, source) {
  return typeof id === 'string' && recordAction(m, seat, source, id)
}
export function recordBotMove(m, seat, source = 'bot') {
  return recordAction(m, seat, source)
}
function recordAction(m, seat, source, requested) {
  const { s, record } = m
  if (!record) return false
  let before, prior, priorCount, answer, id, label
  function capture(v, choice) {
    before = observe(v)
    prior = v.log[0]
    priorCount = v.log.length
    answer = s.q ? s.answer : undefined
    id = choice.id
    label = choice.kind === 'cell' && v.cols ? cellName(Number(id), v.cols) : choice.label
  }
  const accepted =
    requested === undefined ? playBot(s, seat, capture) : play(s, seat, requested, capture)
  if (!accepted) return false
  const { started, events } = record
  events.push({
    seq: (m.record.base || 0) + events.length + 1,
    type: 'move',
    seat,
    source,
    ms: Date.now() - started,
    rev: before.rev,
    round: before.round,
    id,
    label,
    before,
  })
  if (s.rev !== before.rev) {
    // All simultaneous commitments share a revision. No subsequent move or
    // pending choice is visible to any earlier decision in this batch.
    // The Oracle's questions and replies are private to the asking seat.
    // Do not copy either player's raw notebook into the other's review.
    const clues = clueGames.has(s.id)
    const log = s.id === 'oracle' ? s.notes[seat] : s.log
    const changed =
      log.length !== priorCount ||
      log[0] !== prior ||
      (clues && s.id !== 'oracle' && (s.round !== before.round || s.over))
    const effect = {
      score: [...s.score],
      ...(s.ruling?.round === before.round ? { ruling: structuredClone(s.ruling) } : {}),
      answer,
      note: changed ? (clues ? log[0] : anonymize(log[0], s.names)) : undefined,
      reveal:
        s.id === 'crown'
          ? { ...structuredClone(s.reveal), ash: s.pots[s.reveal.round - 1] < 0 }
          : undefined,
    }
    for (let j = events.length - 1; j >= 0 && events[j].rev === before.rev; j--) {
      if (events[j].type === 'move') events[j].after = effect
    }
  }
  return true
}
// Bound an encrypted preview receipt even when a player spends an hour
// on a puzzle. A closed batch has no still-pending simultaneous decisions.
// Part identifiers are unique so restoring an older save cannot splice in
// a different branch. The browser persists each part before the next load.
export function checkpoint(m, owner) {
  const r = m?.record
  if (!r || m.human || r.events.length < 64 || m.s.pending.some((v) => v != null)) return
  const seat = m.ids.indexOf(owner)
  if (seat < 0) return
  const part = { id: 'part-' + randomUUID(), events: r.events.filter((e) => e.seat === seat) }
  r.archivedManual =
    (r.archivedManual || 0) +
    part.events.filter((e) => e.type === 'move' && e.source === 'human').length
  if (part.events.some((e) => e.type === 'move' && e.source !== 'human')) r.assisted = true
  ;(r.parts ??= []).push(part.id)
  r.base = (r.base || 0) + r.events.length
  r.archivedMoves = (r.archivedMoves || 0) + r.events.filter((e) => e.type === 'move').length
  r.events = []
  return part
}
export function completeRecord(key, m, users) {
  const { events, training, base, archivedMoves, archivedManual, assisted, ...meta } = m.record
  const owners = m.ids.map((id) => (users[id] ? id : null))
  const header = {
    ...meta,
    id: key,
    ended: Date.now(),
    winner: m.s.winner,
    score: [...m.s.score],
    coop: !!games[m.s.id].coop,
    reason: m.reason || 'completed',
    moves: (archivedMoves || 0) + events.filter((e) => e.type === 'move').length,
  }
  return { owners, header, body: { training, events } }
}

// Keep one compact summary per game on a player's own profile. Only settle()
// calls this, once, alongside the closing match and its private review. The
// server never trusts a score, seat, skill or counter supplied by a browser.
const levels = ['relaxed', 'house', 'expert']
export function creditGame(p, row, seat, record) {
  const { game, ended, winner, score, reason, mode, skill, coop } = row.header
  const previous = p.ledger?.[game] || {}
  const events = row.body.events
  const mine = events.filter((e) => e.seat === seat)
  const manual =
    (record.archivedManual || 0) + mine.filter((e) => e.type === 'move' && e.source === 'human').length
  const exited = mine.some((e) => e.type === 'resign' || e.type === 'expired')
  const won = !exited && winner === (coop ? 0 : seat)
  const draw = !exited && winner === -1
  const assisted = (e) => e.type === 'move' && (e.source === 'auto' || e.source === 'timeout')
  const finished =
    !record.partial && reason === 'completed' && manual > 0 && !record.assisted && !mine.some(assisted)
  const clean = finished && won && !events.some(assisted)
  const next = {
    wins: (previous.wins || 0) + Number(won),
    draws: (previous.draws || 0) + Number(draw),
    losses: (previous.losses || 0) + Number(!won && !draw),
    moves: (previous.moves || 0) + manual,
    last: ended,
    finished: (previous.finished || 0) + Number(finished),
    clean: (previous.clean || 0) + Number(clean),
  }
  // A long route is not a high score. Older charts only tracked the sun path.
  if (game !== 'constellation') {
    const points = score[coop ? 0 : seat]
    next.best = finished
      ? previous.finished
        ? Math.max(previous.best, points)
        : points
      : (previous.best ?? 0)
  }
  if (previous.skill) next.skill = previous.skill
  if (mode === 'practice' && clean && levels.indexOf(skill) > levels.indexOf(next.skill))
    next.skill = skill
  p.ledger = { ...p.ledger, [game]: next }
}
export function playerRecord(row, user) {
  if (!user || !Array.isArray(row?.owners)) return null
  const seat = row.owners.indexOf(user)
  if (seat < 0) return null
  const record = { ...row.header, seat }
  // A legacy header must never supply a move list. Only a verified seat
  // from the body may contribute events to a guest's private timeline.
  delete record.events
  if (row.body) {
    if (!Array.isArray(row.body.events)) return null
    record.events = row.body.events.filter((e) => {
      if (!Number.isInteger(e?.seat) || e.seat < 0 || e.seat >= row.owners.length) {
        record.partial = true
        return false
      }
      return e.seat === seat
    })
  }
  return record
}
// No guest keys, names, chat, wall-clock times or hidden state in training data.
// Each sample describes one policy input, not the whole match as seen by an oracle.
export function* decisions({ header: h, body }) {
  for (const e of body.events) {
    if (e.type !== 'move' || !e.after || body.training?.[e.seat] !== true) continue
    const { seat, source, seq, id, before, after } = e
    // The Circuit has one shared counter. Each Constellation path has its own.
    const scoreIndex = h.coop && h.game !== 'constellation' ? 0 : seat
    yield {
      schema: h.schema,
      game: h.game,
      ...(h.skill ? { skill: h.skill } : {}),
      setting: h.setting,
      match: h.id,
      mode: h.mode,
      seq,
      seat,
      source,
      observation: before,
      action: id,
      scoreAfter: after.score,
      delta: after.score[scoreIndex] - before.score[scoreIndex],
      finalScore: h.score,
      result: seatResult(h.winner, seat, h.coop),
      termination: h.reason,
    }
  }
}

// A gallery receives the scores at each reveal and only the public faces.
// Never send an event, a hand, an unplayed discard or a record identifier
// to an observer. A partial final still has its official result.
export function finalReveals({ s, record, reason }) {
  if (!s.over || s.score.length !== 2 || reason || record?.base || !record?.events) return
  const rounds = []
  for (const e of record.events) {
    if (e.type !== 'move' || !e.after || e.round <= rounds.length) continue
    if (e.round !== rounds.length + 1) return
    const { ruling: r, reveal, score } = e.after
    const row = [score[0], score[1]]
    if (s.id === 'claim') {
      // The declaration also advances the revision. Only the response
      // changes the score. Even the response itself can remain ambiguous.
      const previous = rounds.at(-1)
      if (row.every((v, i) => v === (previous?.[i] ?? 0))) continue
      const call = s.recalled?.[e.round - 1]
      if (!call) return
      row.push(call[0], call[1], call[2])
    } else if (s.id === 'crown') {
      if (reveal?.round !== e.round) return
      row.push(reveal.ranks[0], reveal.ranks[1], reveal.ash ? -reveal.points : reveal.points)
    } else {
      if (r?.v !== 1 || r.round !== e.round) return
      const [left, right] = r.shown
      if (s.id === 'river')
        row.push(left[0], left[1], right[0], right[1], r.flop[0], r.flop[1], r.flop[2])
      else if (s.id === 'weights') row.push(left, right, r.limit)
      else if (['bid', 'bells', 'bingo', 'gems'].includes(s.id)) row.push(left, right, r.lot)
      else return
    }
    if (!row.every(Number.isSafeInteger)) return
    rounds.push(row)
  }
  if (rounds.length === s.round && rounds.length > 0 && s.score.every((v, i) => v === rounds.at(-1)[i]))
    return rounds
}
