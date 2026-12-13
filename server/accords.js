import { shuffle } from './games.js'
import { prospects } from './prospects.js'
import { clinched, editions, rankSeats } from '../public/programme.js'
import { appetite } from './rivals.js'

// The information desk can certify only a pattern of *revealed* play.
// Cards, bids and challenged numbers are taken from the same public history
// as the table policy. Never carry a pending choice or a private prediction.
export function witnessReport(game, [a, b], observer, observed) {
  if (!Array.isArray(observed) || !observed.length) return null
  const source = observer ? b : a
  const subject = observer ? a : b
  const rival = 1 - observer
  const facts = []
  if (game === 'claim') {
    for (const [who, said, actual] of observed) if (who === rival) facts.push([said, actual])
  } else if (['stairs', 'small', 'gems', 'bid', 'bingo'].includes(game)) {
    for (const pair of observed) facts.push(pair[rival])
  }
  if (!facts.length) return null
  const lines =
    game === 'claim'
      ? facts.map(([said, actual]) => 'Claimed ' + said + ' · revealed ' + actual)
      : [(game === 'stairs' || game === 'small' ? 'Cards' : 'Bids') + ' in order · ' + facts.join('  ')]
  return { source, subject, game, lines, facts }
}

const other = (pairs, n) => pairs.find((pair) => pair.includes(n))?.find((x) => x !== n)
const seat = (t, n) => t.members[n - 1]
const label = (kind) => ({ swap: 'notes', cover: 'cover', partner: 'partnership' })[kind]
const involved = (offer, n) => offer.from === n || offer.to === n
const affected = (desk, from, to, kind) => {
  const ids = new Set([from, to])
  for (const o of desk.offers)
    if (o.kind === kind && (involved(o, from) || involved(o, to))) {
      ids.add(o.from)
      ids.add(o.to)
    }
  return ids
}
function note(t, n, text) {
  const log = (t.draw.desk.notes[n] ??= [])
  log.push(text)
}
function cancelOthers(t, from, to, kind) {
  const d = t.draw.desk
  d.offers = d.offers.filter((o) => {
    if (o.kind !== kind || (!involved(o, from) && !involved(o, to))) return true
    for (const id of [o.from, o.to]) {
      const peer = id === o.from ? o.to : o.from
      note(t, id, 'The ' + label(kind) + ' offer with ' + seat(t, peer).name + ' expired.')
    }
    return false
  })
}
function seal(t, { from, to, kind }) {
  const d = t.draw.desk
  if (kind === 'swap') d.swaps.push([from, to])
  else d.signed.push([from, to])
  for (const id of [from, to]) {
    const partner = seat(t, id === from ? to : from)
    note(
      t,
      id,
      (kind === 'swap' ? 'Exchanged notes' : kind === 'cover' ? 'Signed cover' : 'Agreed to play') +
        ' with ' +
        partner.name +
        '.',
    )
  }
  cancelOthers(t, from, to, kind)
}

function peerFor(t, n) {
  const d = t.draw
  if (!d.samples?.[n]) return
  const target = other(d.pairs, n)
  const witness = other(d.pairs, d.samples[n].subject)
  if (witness !== n && d.samples[witness]?.subject === target) return witness
}
const reports = (t, n) => t.draw.samples?.[other(t.draw.desk.swaps, n)]
function offerId(seq, from, to, kind) {
  // A global proposal counter would reveal activity in other conversations.
  return ((seq * 13 + from) * 13 + to) * 2 + Number(kind === 'swap')
}
function available(t, n) {
  const p = seat(t, n)
  return p?.alive && !t.ready.includes(p.id)
}
function eligible(t, n, kind) {
  const d = t.draw.desk
  const swap = kind === 'swap'
  if (d.closed || !available(t, n) || other(swap ? d.swaps : d.signed, n)) return []
  const choices = swap ? [peerFor(t, n)] : t.members.map((a) => a.seed)
  return choices.filter(
    (to) =>
      to &&
      to !== n &&
      other(t.draw.pairs, n) !== to &&
      available(t, to) &&
      !d.used.includes(offerId(t.seq, n, to, kind)) &&
      !d.offers.some((o) => o.kind === kind && o.to === n && o.from === to),
  )
}

// The same projection goes to a resident and a human guest. An offer to a
// different seat is never sufficient to observe someone else's dossier.
export function dealFor(t, n) {
  const d = t.draw.desk
  if (!d || !seat(t, n).alive) return null
  const signed = other(d.signed, n) ?? null
  const report = reports(t, n)
  const notes = d.notes[n] || []
  return {
    kind: d.kind,
    signed,
    notes,
    report: report
      ? { source: report.source, subject: report.subject, game: report.game, lines: report.lines }
      : null,
  }
}
export function deskView(t, n) {
  const desk = dealFor(t, n)
  if (!desk || t.running) return null
  return {
    ...desk,
    eligible: eligible(t, n, desk.kind),
    peer: eligible(t, n, 'swap')[0] ?? null,
    offers: t.draw.desk.offers.filter((o) => involved(o, n)),
  }
}

function board(t) {
  return t.members
    .filter((p) => p.alive)
    .sort(rankSeats)
    .map(({ seed, pieces, wins }) => ({ seed, pieces, wins }))
}
function ratings(t, policy) {
  const standings = board(t)
  const game = editions[t.config.edition - 1].heats[t.day - 1]
  const forecast = prospects(standings, t.day, t.draw.pairs, game, t.draw.opalPriority)
  return (n, to, kind, asking = false) => {
    const history = t.draw.rows.map(({ accounts }) => accounts[n]?.signed)
    return policy(
      seat(t, n).name,
      n,
      to,
      kind,
      standings,
      history,
      t.day,
      t.draw.pairs,
      forecast,
      asking,
    )
  }
}

// Return the seats whose private inboxes changed. No table action or
// roster broadcast is needed when two people agree on a term.
export function negotiate(t, n, request) {
  return answer(t, n, request)
}
function answer(t, n, request, rating) {
  const d = t.draw?.desk
  if (!d || d.closed || !available(t, n)) return 'The terms for this heat are closed.'
  const { op, target, offer } = request
  if (op === 'accept' || op === 'decline' || op === 'cancel') {
    const index = d.offers.findIndex((o) => o.id === offer)
    const o = d.offers[index]
    if (!o || (op === 'cancel' ? o.from : o.to) !== n || !available(t, o.from) || !available(t, o.to))
      return 'That offer is no longer available.'
    const changed = affected(d, o.from, o.to, o.kind)
    d.offers.splice(index, 1)
    if (op === 'accept') seal(t, o)
    else {
      const reply = op === 'cancel' ? ' withdrew the ' : ' declined the '
      for (const k of [o.from, o.to]) note(t, k, seat(t, n).name + reply + label(o.kind) + ' offer.')
    }
    return changed
  }
  if (op !== d.kind && op !== 'swap') return 'This agreement is not available today.'
  if (!Number.isInteger(target) || !eligible(t, n, op).includes(target))
    return 'Choose an available guest from another table.'
  if (d.offers.some((o) => o.kind === op && o.from === n)) return 'Withdraw your earlier offer first.'
  const id = offerId(t.seq, n, target, op)
  const o = { from: n, to: target, kind: op, id }
  d.used.push(id)
  const person = seat(t, target)
  const changed = new Set([n, target])
  const committed = other(op === 'swap' ? d.swaps : d.signed, target)
  if (committed || (person.resident && (rating ?? ratings(t, appetite))(target, n, op) < 0)) {
    // The offer may never have reached the guest. Attribute a refusal
    // only after an explicit reply and keep the other contract private.
    note(t, n, 'The ' + label(op) + ' offer to ' + person.name + ' could not be completed.')
    return new Set([n])
  }
  if (person.resident) {
    const inboxes = affected(d, n, target, op)
    seal(t, o)
    return inboxes
  }
  d.offers.push(o)
  return changed
}

export function openDesk(t, policy = appetite) {
  const rating = ratings(t, policy)
  const d = (t.draw.desk = {
    kind: t.day === 4 ? 'partner' : 'cover',
    offers: [],
    signed: [],
    swaps: [],
    used: [],
    notes: {},
    closed: false,
  })
  // Give each resident one independent first proposal per market. An
  // unanswered one expires when either party commits to their table.
  for (const kind of t.draw.samples ? ['swap', d.kind] : [d.kind]) {
    for (const p of shuffle(t.members)) {
      if (!p.resident || !p.alive) continue
      const choices = eligible(t, p.seed, kind).map((n) => ({
        n,
        value: rating(p.seed, n, kind, true),
      }))
      choices.sort((a, b) => b.value - a.value)
      const best = choices[0]
      if (best && best.value > 0) answer(t, p.seed, { op: kind, target: best.n }, rating)
    }
  }
}

export function leaveDesk(t, n) {
  const d = t.draw?.desk
  if (!d || d.closed) return
  cancelOthers(t, n, n, 'swap')
  cancelOthers(t, n, n, d.kind)
}
export function closeDesk(t) {
  const d = t.draw.desk
  for (const { from } of d.offers) leaveDesk(t, from)
  d.closed = true
}

// Prepare only the material that arrived in the acting seat's own inbox.
// The raw engine and its opponent's dossier never reach the policy.
export function prepareTable(t, m) {
  m.s.skill = 'expert'
  if (m.s.id === 'bound' && t.phase === 'duel') m.s.drawSeat = 0
  if (m.s.id === 'bid') {
    // Cuts seat the higher qualifier first. The series alternates seats,
    // so its draw beneficiary must be found by seed, not by position.
    if (t.phase === 'duel') m.s.drawSeat = 0
    if (t.phase === 'final') {
      const seed = clinched(t.draw.final, t.draw.leg)
      if (seed) m.s.drawSeat = m.ids.indexOf(seat(t, seed).id)
    }
  }
  if (m.s.id === 'gems' && t.draw.stage === 'playoff' && t.draw.opalPriority) m.s.opalPriority = true
  let forecast
  function opalDraw(a) {
    if (t.phase === 'duel') return m.ids[0] === a.id ? 1 : -1
    if (t.phase === 'final') {
      const seed = clinched(t.draw.final, t.draw.leg)
      return seed == null ? 0 : seed === a.seed ? 1 : -1
    }
    forecast ??= prospects(board(t), t.day, t.draw.pairs, 'gems')
    const signed = other(t.draw.desk.signed, a.seed)
    // Coarse estimates avoid false precision about the rest of the field.
    return Math.round(2 * forecast(a.seed, signed, 'draw')) / 2 || 0
  }
  const prepared = m.ids.map((id) => {
    const a = t.members.find((p) => p.id === id)
    if (!a.resident) return null
    if (m.s.id === 'crown' && m.ids.length === 4) return { name: a.name, game: 'crown', facts: [] }
    const report = t.draw.desk && reports(t, a.seed)
    const facts =
      report && report.game === m.s.id && m.ids.includes(seat(t, report.subject).id) ? report.facts : []
    if (m.s.id === 'gems') return { name: a.name, game: 'gems', facts, draw: opalDraw(a) }
    return m.s.id === 'small' || facts.length ? { name: a.name, game: m.s.id, facts } : null
  })
  if (prepared.some(Boolean)) m.s.prepared = prepared
}
