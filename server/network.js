import { readBook, saveBooks } from './journals.js'
import { openStudy, studyMove, studyView } from './dice-study.js'
import { practiceRoles } from '../public/practice.js'
import { attachLocal } from './store.js'
import { guestStyles } from '../public/wardrobe.js'
import {
  checkpoint,
  beginRecord,
  finalReveals,
  recordMove,
  recordBotMove,
  completeRecord,
  creditGame,
  control,
  playerRecord,
} from './records.js'
import { randomBytes, randomUUID } from 'node:crypto'
import { attachDatabase } from './postgres.js'
import { sharedLife } from './life.js'
import { catalog, games, view, start, active, clock, finish } from './games.js'
import { catalogDelivery } from './catalog.js'
import { hasSeat, twelveSheet, twelveBook } from './twelve.js'
import { dealFor, leaveDesk, negotiate, prepareTable } from './accords.js'
import { roster, configure, createSeason, stage, resolveStage, stageGame } from './survival.js'
import { residents, table, tableArrival, standingYaw, roomAt, distance, clear } from '../public/plan.js'
const code = () => randomBytes(4).toString('hex').toUpperCase()
const publicGames = catalogDelivery(catalog())
// JSONB rejects embedded NUL and unpaired UTF-16 surrogates. Clean text at
// the edge so a nickname split at an emoji cannot abort a whole DB batch.
const trim = (v, n = 20) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, n)
        .toWellFormed()
    : ''
const joinCode = (v) =>
  typeof v === 'string' && /^[a-f0-9]{8}$/i.test(v.trim()) ? v.trim().toUpperCase() : ''
const lobbyCommands = new Set(['leaveLobby', 'launch', 'invite', 'withdraw'])
const matchCommands = new Set(['resign', 'autoplay', 'dismiss', 'rematch'])
const seasonCommands = new Set(['ready', 'end', 'accord'])
const timed = (m) => m.human || m.timed
// Both a newly finished table and one recovered from an earlier season
// save get the same short public label. A draw row also contains private
// records and account details. Never copy the row into a seat view.
function tableStage(t, row) {
  const { stage, leg } = row || t.draw
  const day = row ? row.day : t.day
  if (!['heat', 'playin', 'playoff', 'semi', 'final'].includes(stage)) return
  if (stage === 'heat' && !(Number.isInteger(day) && day >= 1 && day <= 5)) return
  if (stage === 'final' && !(Number.isInteger(leg) && leg >= 1 && leg <= 3)) return
  return {
    edition: t.config.edition,
    stage,
    ...(stage === 'heat' ? { day } : stage === 'final' ? { leg } : {}),
  }
}
// Turning over is a private change in what a seat can see. The dealer,
// bots and sealed-decision recorder still use the complete remembered deal.
function seatView(m, seat) {
  const v = view(m.s, seat)
  if (!m.turned) return v
  const covered = m.turned[seat] !== v.round
  if (covered) v.strip = null
  if (v.play && covered) {
    // Even a previous browser can submit this single legal action after
    // locally hiding the cards. Offer the new pair picker only afterwards.
    v.overlapLow = false
    v.actions = [{ id: 'turn', label: 'Show shared cards' }]
  } else v.memorize = null
  return v
}
function practicePartner(m, seat) {
  if (m.season || m.ids.length !== 2) return null
  const rival = m.ids[1 - seat]
  return rival?.startsWith('bot') ? rival : null
}
export const emptyHouse = () => ({ users: {}, matches: {}, lobbies: {}, seasons: {} })
export function house(db, sockets, vault, batch = false, requestPublish) {
  const { users, matches, lobbies, seasons } = db
  // Only multiple PostgreSQL workers need to share live occupancy. A
  // single-process game drops it on restart, outside the player's save.
  const life = sharedLife(batch ? (db.presence ??= {}) : {}, sockets)
  const completed = [],
    lookups = []
  // A saved game created before v2.3 can still be finished. Mark partial data.
  function prepare(m, key) {
    // A completed table can remain open across several changes of stage.
    // Match by its private key, never by the latest game or a display name.
    const t = seasons[m.season]
    if (m.closed && m.s.over && !m.twelve && t?.draw && key) {
      const row = t.draw.rows?.find((r) => Array.isArray(r?.records) && r.records.includes(key))?.row
      const label =
        row?.game === m.s.id
          ? tableStage(t, row)
          : t.running && t.matches?.includes(key)
            ? tableStage(t)
            : undefined
      if (label) {
        m.twelve = label
        for (const review of Object.values(m.reviews || {}))
          if (review?.id === key && review.game === m.s.id) review.twelve = label
      }
    }
    if (m.s.id === 'veil' && !m.s.botSeats) m.s.botSeats = m.ids.map((id) => !users[id])
    // A human paired with a bot in a shared season must not hold up all
    // the other tables. Solo practice and solo seasons stay untimed.
    if (m.season && m.timed == null)
      m.timed = seasons[m.season]?.members.filter((a) => users[a.id]).length > 1
    if (!m.closed && !m.record) {
      m.record = { ...beginRecord(m, users), partial: true }
    }
  }
  for (const [key, m] of Object.entries(matches)) prepare(m, key)
  const feed = (db.feed ??= [])
  const io = {
    emit(event, value) {
      for (const sock of sockets.values()) sock.emit(event, value)
    },
  }
  let dirty = false,
    changedPeople = false
  // Preview only. Keep unacknowledged pieces in memory and in the owner's
  // bounded encrypted receipt. Never include these in a public view or DB.
  const awaitingReview = new Map()
  // In a database-free preview, ordinary walking updates the public roster
  // but not the owner's encrypted checkpoint. Reuse the house tick so no
  // guest owns a separate timer. Durable stores already commit movement.
  const walking = vault ? new Map() : null
  function sendReview(owner, review) {
    let pending = awaitingReview.get(owner)
    if (!pending) awaitingReview.set(owner, (pending = new Map()))
    pending.set(review.id, review)
    if (pending.size > 8) pending.delete(pending.keys().next().value)
    sockets.get(owner)?.emit('reviewSaved', { owner, review })
  }
  function person(p) {
    return {
      id: p.id,
      name: p.name,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      color: p.color,
      playing: !!p.match,
      busy: !!(p.match || p.lobby || p.season),
      ...life.view(p.id),
    }
  }
  function broadcast() {
    changedPeople = true
    if (!batch) requestPublish ? requestPublish() : publish()
  }
  function publish() {
    if (!changedPeople) return
    changedPeople = false
    io.emit(
      'people',
      [...sockets.keys()].map((id) => person(users[id])),
    )
  }
  function notice(p, text) {
    sockets.get(p.id)?.emit('notice', text)
  }
  function tableInfo(l) {
    return {
      key: l.key,
      game: l.game,
      season: !!l.config,
      ...(l.config?.format === 'twelve' ? { edition: l.config.edition } : {}),
      count: l.ids.length,
      capacity: l.config?.count || 2,
      host: users[l.ids[0]].name,
    }
  }
  function open(l) {
    return l && sockets.has(l.ids[0]) && l.ids.length < (l.config?.count || 2)
  }
  function myLobby(p, l) {
    const sent = []
    for (const id of sockets.keys()) {
      const invite = users[id].invitations?.[l.key]
      if (invite?.from === p.id && invite.until > Date.now()) sent.push({ id, until: invite.until })
    }
    return {
      ...l,
      names: l.ids.map((id) => users[id].name),
      online: l.ids.filter((id) => sockets.has(id)),
      sent,
    }
  }
  function canRematch(m) {
    return (
      m?.closed &&
      !m.season &&
      m.human &&
      m.ids.length === 2 &&
      m.ids.every((id) => matches[users[id]?.match] === m)
    )
  }
  function rematchInfo(m, id) {
    if (!canRematch(m)) return null
    return {
      requested: m.requester === id,
      offered: !!m.requester && m.requester !== id,
      online: m.ids.every((guest) => sockets.has(guest)),
    }
  }
  function invites(p) {
    if (p.match || p.lobby || p.season) return []
    const result = []
    for (const [key, invite] of Object.entries(p.invitations || {})) {
      const l = lobbies[key]
      if (
        !l ||
        invite.until <= Date.now() ||
        !l.ids.includes(invite.from) ||
        l.ids.length >= (l.config?.count || 2)
      ) {
        delete p.invitations[key]
      } else if (sockets.has(l.ids[0])) {
        result.push({ ...tableInfo(l), from: users[invite.from].name, until: invite.until })
      }
    }
    return result
  }
  function seated(t, a) {
    if (t.draw) return hasSeat(t, a)
    if (!a.alive || t.phase === 'complete') return false
    if (t.phase === 'duel') return t.bottom.includes(a.id)
    if (t.phase === 'exile') return t.out === a.id
    return true
  }
  function waiting(t) {
    if (t.running || t.phase === 'complete') return []
    const now = Date.now()
    return t.members
      .filter(
        (a) =>
          seated(t, a) &&
          users[a.id]?.season === t.key &&
          (sockets.has(a.id) || t.rejoining?.[a.id] > now) &&
          !t.ready.includes(a.id),
      )
      .map((a) => a.id)
  }
  function seasonView(t, id) {
    // State is projected per viewer. Match IDs, back-office data, unused
    // reports and other people's negotiations cannot ride this projection.
    const { matches: keys, key, config, day, phase, members, ready, running, log } = t
    return {
      key,
      config,
      day,
      phase,
      members,
      ready,
      running,
      log,
      ...(t.bottom ? { bottom: t.bottom } : {}),
      ...(t.out ? { out: t.out } : {}),
      ...(t.winner ? { winner: t.winner } : {}),
      ...(t.draw ? { seq: t.seq, sheet: twelveSheet(t, id) } : {}),
      next: stageGame(t),
      online: t.members.map((a) => a.id).filter((id) => users[id]?.season === t.key && sockets.has(id)),
      waiting: waiting(t),
      tables: (keys || []).map((key) => {
        const m = matches[key]
        return {
          game: m.s.id,
          names: [...m.s.names],
          round: m.s.round,
          score: [...m.s.score],
          deadline: timed(m) && !m.s.over ? m.deadline : null,
          over: m.s.over,
        }
      }),
    }
  }
  function update(p, persist = true) {
    if (persist) dirty = true
    if (!p || !sockets.has(p.id)) return
    let m = matches[p.match],
      l = lobbies[p.lobby],
      s = seasons[p.season]
    if (vault) {
      walking.delete(p.id)
      const part = !m?.study && checkpoint(m, p.id)
      if (part) sendReview(p.id, part)
    }
    const scout =
      m && s?.draw?.desk && s.running && s.matches.includes(p.match)
        ? dealFor(s, s.members.find((a) => a.id === p.id).seed)?.report
        : null
    sockets.get(p.id).emit('state', {
      now: Date.now(),
      receipt: vault?.seal(db, p, awaitingReview.get(p.id)),
      invitations: invites(p),
      me: {
        ...person(p),
        pieces: p.pieces,
        open: p.open,
        allies: p.allies,
        offers: p.offers,
        wins: p.wins,
        training: !!p.training,
        ...(p.lastBook || p.bookRef ? { hasBook: true } : {}),
        history: p.history,
        ledger: p.ledger || {},
        partner: p.partner,
      },
      match: m
        ? {
            ...seatView(m, m.ids.indexOf(p.id)),
            ...(m.twelve ? { twelve: m.twelve } : {}),
            ...(m.study ? { study: studyView(m) } : {}),
            ...(scout?.game === m.s.id ? { scout } : {}),
            // Seat order survives both perspectives and repeat names. Existing
            // public wardrobe colours only. Never expose the other seat IDs.
            ...(m.human ? { portraits: m.ids.map((id) => users[id]?.color ?? null) } : {}),
            partnerId: practicePartner(m, m.ids.indexOf(p.id)),
            auto: m.auto?.includes(p.id),
            key: p.match,
            deadline: timed(m) ? m.deadline : null,
            rematch: rematchInfo(m, p.id),
          }
        : null,
      lobby: l ? myLobby(p, l) : null,
      season: s ? seasonView(s, p.id) : null,
      available: Object.values(lobbies)
        .filter((x) => !x.private && open(x))
        .map(({ key, game, ids, config }) => ({
          key,
          game,
          name: users[ids[0]].name,
          config,
          count: ids.length,
          capacity: config?.count || 2,
        })),
    })
  }
  function publishMove(m, prior) {
    for (const id of m.ids) if (users[id]) update(users[id])
    const season = seasons[m.season]
    if (!season || prior === m.s.rev) return
    // Refresh watchers only when a move resolves. Other players should
    // never have a live hand rerendered by activity at a different table.
    for (const { id } of season.members) {
      const p = users[id]
      if (p?.season === season.key && !p.match) update(p, false)
    }
  }
  // The public roster is shared. Private state should be recomputed only
  // for seats and invitations that can change because of this command.
  function refresh(ids, persist = true) {
    for (const id of ids) if (sockets.has(id)) update(users[id], persist)
  }
  function all() {
    refresh(sockets.keys())
    broadcast()
  }
  // A private scoreboard, a seat change and a public lobby listing have
  // different audiences. Keep the roster visible to the entire house.
  function seasonChanged(t, rosterChanged = false) {
    for (const { id } of t.members)
      if (users[id]?.season === t.key && sockets.has(id)) update(users[id])
    if (rosterChanged) broadcast()
  }
  function lobbyChanged(l, also = []) {
    if (!l?.private) return all()
    const ids = new Set([...l.ids, ...also])
    for (const id of sockets.keys()) {
      if (users[id].invitations?.[l.key]) ids.add(id)
    }
    refresh(ids)
    broadcast()
  }
  function clearInvitations(p) {
    const from = Object.values(p.invitations || {}).map((invite) => invite.from)
    p.invitations = {}
    return from
  }
  function message(a, b, text, channel) {
    let msg = { id: randomUUID(), at: Date.now(), from: a.name, text: trim(text, 240), channel }
    if (!msg.text) return
    if (channel === 'Whisper') {
      if (!sockets.has(b.id)) return notice(a, 'That player is offline. Message not sent.')
      sockets.get(b.id)?.emit('chat', msg)
      msg = { ...msg, channel: 'To ' + b.name }
      sockets.get(a.id)?.emit('chat', msg)
    } else if (channel === 'House') {
      feed.push(msg)
      if (feed.length > 20) feed.shift()
      io.emit('chat', msg)
    } else
      for (let id of sockets.keys()) {
        let p = users[id]
        if (
          channel === 'Table'
            ? a.match
              ? p.match === a.match
              : !!a.lobby && p.lobby === a.lobby
            : channel === 'Season'
              ? p.season === a.season
              : roomAt(p.x, p.z) === roomAt(a.x, a.z) &&
                (roomAt(a.x, a.z)?.id !== 'council' ||
                  (Math.sign(a.x - 24) === Math.sign(p.x - 24) &&
                    Math.sign(a.z - 24) === Math.sign(p.z - 24)))
        )
          sockets.get(id).emit('chat', msg)
      }
  }
  function moveBot(m) {
    for (let [i, id] of m.ids.entries())
      if (active(m.s, i) && (!users[id] || m.auto?.includes(id))) {
        let rev = m.s.rev
        if (m.study && i === 1) recordMove(m, i, studyMove(view(m.s, i), m.study.book), 'bot')
        else recordBotMove(m, i, users[id] ? 'auto' : 'bot')
        if (rev !== m.s.rev) {
          m.deadline = clock(90)
          if (m.s.turn === -1) break
        }
      }
  }
  function match(game, ids, season, skill) {
    const key = randomUUID(),
      s = start(
        game,
        ids.map(
          (id) =>
            // Keep the enrolled name across the draw, private agreements,
            // table, concession and chronicle even after a profile rename.
            seasons[season]?.members.find((a) => a.id === id)?.name ||
            users[id]?.name ||
            roster[+id.slice(3)] ||
            'The Keeper',
        ),
      )
    const m = (matches[key] = {
      ids,
      s,
      season,
      human: ids.filter((id) => !!users[id]).length > 1,
      deadline: clock(90),
      think: clock(0.74),
    })
    // Old matches whose guests may already have turned locally keep that flow.
    if (s.overlapLow) m.turned = [0, 0]
    if (!season && !m.human && !games[game].solo && !games[game].coop)
      s.skill = ['relaxed', 'expert'].includes(skill) ? skill : 'house'
    if (seasons[season]?.draw) prepareTable(seasons[season], m)
    m.record = beginRecord(m, users)
    prepare(m, key)
    for (const id of ids)
      if (users[id]) {
        life.changeTable(id, game)
        users[id].match = key
      }
    if (game === 'pact') {
      const seat = ids.findIndex((id) => users[id])
      const partner = practicePartner(m, seat)
      const prior = partner && users[ids[seat]].history?.[partner]
      if (prior?.pact != null) s.history = seat ? [0, prior.pact] : [prior.pact, 0]
    }
    if (ids.every((id) => !users[id])) {
      for (let j = 0; j < 750 && !s.over; j++) moveBot(m)
      if (!s.over) {
        m.reason = 'limit'
        finish(s, -1, 'Draw by move limit')
      }
    }
    return key
  }
  function launch(t) {
    let next = stage(t)
    t.running = true
    t.ready = []
    // A short duel or bot round can finish before a reconnecting spectator
    // comes back to their new seat. Keep that guest's grace until expiry.
    t.matches = next.pairs.map((ids) => match(next.game, ids, t.key))
    // Publish a single consistent scoreboard after all completed tables
    // settle. Intermediate snapshots can contain entire bot histories.
    for (let k of t.matches) settle(k, false)
    seasonChanged(t, true)
  }
  function checkReady(t) {
    if (!t || t.running || t.phase === 'complete') return false
    // Only seated guests can hold up a round. A bot-only stage still waits
    // for an explicit advance from a viewer, including after elimination.
    if (waiting(t).length || !t.ready.some((id) => users[id]?.season === t.key && sockets.has(id)))
      return false
    for (const a of t.members) {
      const p = users[a.id]
      if (!p?.match || !seated(t, a)) continue
      const k = p.match
      p.match = null
      life.rise(p.id)
      cleanup(k)
    }
    launch(t)
    return true
  }
  function settle(key, notify = true) {
    let m = matches[key]
    if (!m || !m.s.over || m.closed) return
    dirty = true
    m.closed = true
    if (m.study) {
      // A preset hand earns no pieces or career results. Keep the public
      // bids for this lesson only, even if the player reloads its ending.
      m.study.calls = studyView(m).calls
      delete m.record
      if (notify) refresh(m.ids)
      return
    }
    const t = seasons[m.season]
    const row = completeRecord(key, m, users)
    // Private history outlives the last season book. Bind the public
    // stage before resolveStage advances it. No other seat or season ID.
    if (t?.draw) m.twelve = row.header.twelve = tableStage(t)
    if (vault) {
      for (const id of row.owners)
        if (id) {
          const review = playerRecord(row, id)
          ;(m.reviews ??= {})[id] = review
          sendReview(id, review)
        }
    } else completed.push(row)
    const s = m.s
    for (let [i, id] of m.ids.entries()) {
      let p = users[id]
      if (!p) continue
      creditGame(p, row, i, m.record)
      let won = games[s.id].coop ? s.winner === 0 : s.winner === i
      if (won) {
        p.wins++
        if (!t) p.pieces++
      }
      const partner = practicePartner(m, i)
      if (partner && !games[s.id].solo) {
        p.history ??= {}
        let h = (p.history[partner] ??= { played: 0, wins: 0 })
        h.played++
        h.wins += +won
        h.last = s.id
        if (s.id === 'pact' && s.history) h.pact = s.history[i]
      }
      if (p.match !== key) continue
      if (t && !sockets.has(id)) p.match = null
    }
    const gallery = t?.draw?.publicFinal && t.phase === 'final' ? finalReveals(m) : null
    delete m.record
    if (t && t.matches.every((k) => matches[k].closed)) {
      let completed = t.matches
      resolveStage(
        t,
        completed.map((k) => ({
          ids: matches[k].ids,
          winner: matches[k].s.winner,
          score: matches[k].s.score,
          ...(t.draw ? { record: k, observed: matches[k].s.recalled } : {}),
        })),
      )
      if (gallery) t.draw.rows.at(-1).gallery = gallery
      if (t.winner && users[t.winner]) users[t.winner].pieces += 10
      if (t.winner && t.draw) {
        const books = []
        for (const a of t.members) {
          const p = users[a.id]
          if (p?.season === t.key) books.push([p, twelveBook(t, a.id)])
        }
        saveBooks(db, books)
      }
      t.matches = []
      for (let k of completed) cleanup(k)
    }
    if (!notify) return
    // Results leave the guests at their existing table. No public roster
    // field changes until a player dismisses the result or joins a rematch.
    if (t) seasonChanged(t)
    else refresh(m.ids)
  }
  function cleanup(key) {
    let m = matches[key]
    if (
      m?.closed &&
      !seasons[m.season]?.matches?.includes(key) &&
      m.ids.every((id) => users[id]?.match !== key)
    )
      delete matches[key]
  }
  function leaveLobby(p) {
    let l = lobbies[p.lobby]
    if (!l) return
    if (l.ids[0] === p.id) {
      for (const id of l.ids) {
        users[id].lobby = null
        life.rise(id)
      }
      delete lobbies[l.key]
    } else {
      l.ids = l.ids.filter((id) => id !== p.id)
      p.lobby = null
      life.rise(p.id)
    }
    lobbyChanged(l, [p.id])
  }
  function begin(l, also) {
    let { ids, config } = l
    for (let id of ids) users[id].lobby = null
    delete lobbies[l.key]
    if (config) {
      let t = (seasons[l.key] = {
        ...createSeason(
          ids.map((id) => users[id]),
          config,
        ),
        key: l.key,
      })
      for (let id of ids) users[id].season = t.key
    } else match(l.game, ids)
    lobbyChanged(l, also)
  }
  function command(p, d) {
    if (!d || typeof d !== 'object' || typeof d.verb !== 'string') return
    let id = p.id,
      m = matches[p.match],
      t = seasons[p.season],
      other = users[trim(d.to, 50)]
    const busy = p.match || p.lobby || p.season
    // Legacy clients omit these guards. Current clients identify the exact
    // guest and table to which an interrupted button press belongs.
    if (d.owner != null && d.owner !== id) return
    if (d.verb === 'seasonBook') {
      let book
      if (t?.draw) book = twelveBook(t, id)
      else {
        try {
          book = readBook(p, db)
        } catch {
          return notice(p, 'The house could not verify that season journal.')
        }
      }
      if (book) sockets.get(id).emit('seasonBook', { ...book, owner: id, active: !!t?.draw })
      else notice(p, 'No season record yet.')
      return
    }
    if (
      seasonCommands.has(d.verb) &&
      t?.draw &&
      (d.owner !== id || d.key !== t.key || d.seq !== t.seq || d.phase !== t.phase || d.day !== t.day)
    )
      return update(p, false)
    if (d.verb === 'accord') {
      if (!t?.draw || m || t.phase !== 'main' || t.running) return update(p, false)
      const self = t.members.find((a) => a.id === id)
      const reply = negotiate(t, self.seed, d)
      if (typeof reply === 'string') return notice(p, reply)
      dirty = true
      refresh(Array.from(reply, (n) => t.members[n - 1].id))
      return
    }
    if (life.handles(d.verb)) {
      if (d.key != null && d.key !== busy) return
      const result = life.act(p, d, m?.s.id ?? lobbies[p.lobby]?.game)
      if (result === true) {
        update(p, batch)
        broadcast()
      } else if (typeof result === 'string') {
        if (batch) dirty = true
        notice(p, result)
      }
      return
    }
    if (
      d.key != null &&
      ((matchCommands.has(d.verb) && d.key !== p.match) ||
        (lobbyCommands.has(d.verb) && d.key !== p.lobby) ||
        (seasonCommands.has(d.verb) && d.key !== p.season))
    )
      return update(p, false)
    if (
      seasonCommands.has(d.verb) &&
      ((d.day != null && d.day !== t?.day) || (d.phase != null && d.phase !== t?.phase))
    )
      return update(p, false)
    // The adjudication timestamp is the server's. A concession that arrives
    // after the horn cannot overturn a completed turn between timer ticks.
    if (
      (d.verb === 'act' || d.verb === 'resign' || d.verb === 'autoplay') &&
      expire(p.match, m, Date.now())
    )
      return
    if (d.verb === 'reviewAck') {
      if (!vault || typeof d.id !== 'string') return
      const pending = awaitingReview.get(id)
      if (pending?.delete(d.id)) {
        if (!pending.size) awaitingReview.delete(id)
        if (m?.reviews?.[id]?.id === d.id) delete m.reviews[id]
        if (!pending.size) update(p, false)
      }
      return
    }
    if (d.verb === 'training' && typeof d.enabled === 'boolean') {
      p.training = d.enabled
      update(p)
      return
    }
    if (d.verb === 'records' && !vault) {
      if (d.key != null && (typeof d.key !== 'string' || !/^[a-f0-9-]{36}$/.test(d.key))) return
      const socket = sockets.get(id)
      const offset = Number.isSafeInteger(d.offset) && d.offset > 0 ? Math.min(1e6, d.offset) : 0
      lookups.push({
        user: id,
        key: d.key ? String(d.key) : null,
        offset: d.key ? 0 : offset,
        send(rows) {
          socket?.emit('records', {
            key: d.key || null,
            offset,
            rows: rows.map((row) => playerRecord(row, id)).filter(Boolean),
          })
        },
      })
      return
    }
    if (d.verb === 'inspectInvite') {
      const l = lobbies[joinCode(d.code)]
      sockets.get(id)?.emit('previewInvite', open(l) ? tableInfo(l) : null)
      return
    }
    if (d.verb === 'withdraw') {
      const l = lobbies[p.lobby]
      if (l && other?.invitations?.[l.key]?.from === id) {
        delete other.invitations[l.key]
        update(other)
        notice(p, 'Invitation withdrawn.')
      }
      return update(p)
    }
    if (d.verb === 'invite') {
      const l = lobbies[p.lobby]
      if (!l?.ids.includes(id) || !sockets.has(l.ids[0]) || l.ids.length >= (l.config?.count || 2))
        return notice(p, 'This table has no open seats.')
      if (
        !other?.id ||
        other === p ||
        !sockets.has(other.id) ||
        other.lobby ||
        other.match ||
        other.season
      )
        return notice(p, 'That player is unavailable.')
      const now = Date.now()
      invites(other)
      if (
        p.lastInvite > now - 1200 ||
        other.invitations?.[l.key]?.until > now ||
        Object.keys(other.invitations || {}).length >= 6
      )
        return notice(p, 'Please wait before inviting again.')
      p.lastInvite = now
      other.invitations ??= {}
      other.invitations[l.key] = { from: id, until: now + 120000 }
      update(other)
      update(p)
      notice(p, 'Invitation sent to ' + other.name + '.')
      return
    }
    if (d.verb === 'decline') {
      const key = joinCode(d.code)
      const invite = p.invitations?.[key]
      if (invite) {
        delete p.invitations[key]
        if (lobbies[key]?.ids.includes(invite.from)) {
          notice(users[invite.from], p.name + ' declined the invitation.')
          update(users[invite.from])
        }
        update(p)
      }
      return
    }
    if (d.verb === 'move') {
      if (![d.x, d.z, d.yaw].every(Number.isFinite) || !clear(d.x, d.z, p.open)) return
      if (d.x === p.x && d.z === p.z && d.yaw === p.yaw) return
      Object.assign(p, { x: d.x, z: d.z, yaw: d.yaw })
      dirty = true
      if (walking && !busy) {
        const now = Date.now()
        const trip = walking.get(id)
        if (trip) trip.idle = now + 750
        else walking.set(id, { idle: now + 750, due: now + 5000 })
      }
      if (life.walk(id, p)) update(p, false)
      broadcast()
      return
    }
    if (d.verb === 'partner') {
      let r = residents.find((q) => q.id === d.to)
      if (!r || distance(p, r) > 4.5) return
      p.partner = p.partner === d.to ? null : r.id
      notice(
        p,
        p.partner ? r.name + ' will join you at practice tables.' : 'Practice partner released.',
      )
      update(p)
      return
    }
    if (d.verb === 'wardrobe') {
      if (!Number.isInteger(d.id) || !guestStyles.some((style) => style.id === d.id)) return
      if (p.color !== d.id) {
        p.color = d.id
        update(p)
        broadcast()
      } else update(p, false)
      return
    }
    if (d.verb === 'name') {
      let name = trim(d.name, 18)
      if (name) p.name = name
      all()
      return
    }
    if (d.verb === 'chat') {
      if (d.to && other?.id) return message(p, other, d.text, 'Whisper')
      if (d.to) return notice(p, 'That player is unavailable. Message not sent.')
      if (d.channel !== 'House' && d.scope != null && d.scope !== (busy || 'room'))
        return notice(p, 'Conversation changed. Open chat again to send.')
      return message(
        p,
        null,
        d.text,
        d.channel === 'House' ? 'House' : m || p.lobby ? 'Table' : t ? 'Season' : 'Room',
      )
    }
    if (d.verb === 'gift' || d.verb === 'ally') {
      if (!other?.id || other === p || !sockets.has(other.id)) return
      if (d.verb === 'gift') {
        if (t?.draw) return notice(p, 'Use the season programme to agree on cover.')
        if (p.season || other.season) {
          if (!t || other.season !== p.season || t.phase !== 'main' || t.running)
            return notice(p, 'Trade between days with fellow contestants.')
          let a = t.members.find((v) => v.id === id),
            b = t.members.find((v) => v.id === other.id)
          if (!a.alive || !b.alive || a.pieces < 1)
            return notice(p, 'Trade requires two active players and a piece.')
          a.pieces--
          b.pieces++
        } else if (p.pieces > 0) {
          p.pieces--
          other.pieces++
        } else return notice(p, 'No pieces to give.')
        notice(other, p.name + ' sent you a piece.')
        notice(p, 'Piece given to ' + other.name)
      } else if (p.allies.includes(other.id)) {
        p.allies = p.allies.filter((k) => k !== other.id)
        other.allies = other.allies.filter((k) => k !== id)
      } else if (p.offers.includes(other.id)) {
        p.offers = p.offers.filter((k) => k !== other.id)
        p.allies.push(other.id)
        other.allies.push(id)
        notice(other, p.name + ' accepted your alliance.')
      } else if (!other.offers.includes(id)) {
        other.offers.push(id)
        notice(other, p.name + ' proposes an alliance. Open Social to accept.')
        notice(p, 'Alliance offered.')
      }
      if (t && d.verb === 'gift') refresh(t.members.map((a) => a.id))
      else refresh([id, other.id])
      return
    }
    if (d.verb === 'unlock' && distance(p, table('seal')) < 4) {
      if (d.code === '739') {
        p.open = true
        update(p)
        notice(p, 'The Reliquary is open.')
      } else notice(p, 'The lock stays shut.')
      return
    }
    if (d.verb === 'create' && !busy) {
      let g = typeof d.game === 'string' && Object.hasOwn(games, d.game) && games[d.game]
      if (!g || !table(d.game) || distance(p, table(d.game)) > table(d.game).radius + 3.3)
        return notice(p, 'Walk closer to this table.')
      if (g.id === 'eclipse' && !p.open) return notice(p, 'The gate is closed.')
      if (d.config && d.game !== 'crown') return
      const from = clearInvitations(p)
      life.changeTable(id, g.id)
      if (d.mode === 'practice' && g.id === 'doubt' && d.study === true) {
        const key = match(g.id, [id, 'study'])
        openStudy(matches[key])
      } else if (!d.config && (d.mode === 'practice' || g.solo)) {
        const partner = p.partner || 'bot' + Math.floor(Math.random() * roster.length)
        const second = d.mode === 'practice' && d.practiceSeat === 1 && practiceRoles(g.id)
        match(g.id, second ? [partner, id] : [id, partner], undefined, d.skill)
      } else {
        let key = code()
        while (lobbies[key] || seasons[key]) key = code()
        p.lobby = key
        const config = d.config ? configure(d.config) : null
        lobbies[key] = { ids: [id], key, game: g.id, config, private: d.mode !== 'open' }
        if (config && d.mode === 'practice') return begin(lobbies[key], from)
        return lobbyChanged(lobbies[key], from)
      }
      refresh(new Set([id, ...from]))
      broadcast()
      return
    }
    if (d.verb === 'join' && !busy) {
      const key = joinCode(d.code)
      if (d.invited && !invites(p).some((i) => i.key === key)) {
        update(p)
        return notice(p, 'This invitation has expired.')
      }
      let l = lobbies[key]
      if (!open(l)) return notice(p, 'Table unavailable. Check your code.')
      if (l.game === 'eclipse' && !p.open) return notice(p, 'Open the Reliquary first.')
      const from = clearInvitations(p)
      life.changeTable(id, l.game)
      l.ids.push(id)
      p.lobby = l.key
      if (!l.config) begin(l, from)
      else lobbyChanged(l, from)
      return
    }
    if (d.verb === 'leaveLobby') return leaveLobby(p)
    if (d.verb === 'launch' && p.lobby && lobbies[p.lobby].ids[0] === id && lobbies[p.lobby].config)
      return begin(lobbies[p.lobby])
    if (
      d.verb === 'act' &&
      m &&
      (!timed(m) || Date.now() < m.deadline) &&
      (!m.s.expiry || Date.now() < m.s.expiry) &&
      d.key === p.match &&
      (d.seat == null || d.seat === m.ids.indexOf(id)) &&
      d.rev === m.s.rev
    ) {
      const seat = m.ids.indexOf(id)
      if (m.turned && m.turned[seat] !== m.s.round) {
        if (d.id !== 'turn' || !active(m.s, seat)) return update(p, false)
        // Commit only this seat’s phase. No reveal to the rival, extra time,
        // bot wakeup, revision or phantom decision in the review.
        m.turned[seat] = m.s.round
        return update(p)
      }
      if (!recordMove(m, seat, d.id, 'human')) return update(p, false)
      m.think = clock(0.6)
      if (m.s.rev !== d.rev) m.deadline = clock(90)
      if (m.s.over) settle(p.match)
      // An unresolved pair changes only its owner's view. Even an empty
      // delivery to the other seat would signal exactly when it was sealed.
      else if (m.turned && m.s.rev === d.rev) update(p)
      else publishMove(m, d.rev)
      return
    }
    if (d.verb === 'rematch' && typeof d.request === 'boolean') {
      if (!canRematch(m)) return notice(p, 'Your opponent has left this table.')
      const otherId = m.ids.find((a) => a !== id)
      if (d.request && !sockets.has(otherId))
        return notice(p, 'Waiting for your opponent to reconnect.')
      if (d.request && m.requester === otherId) {
        const oldKey = p.match
        match(m.s.id, [...m.ids].reverse())
        cleanup(oldKey)
        refresh(m.ids)
        return broadcast()
      }
      if (d.request) m.requester = id
      else if (m.requester === id) delete m.requester
      update(p)
      update(users[otherId])
      return
    }
    if (d.verb === 'autoplay' && m && m.ids.length > 2 && !m.closed) {
      m.auto ??= []
      control(m, m.ids.indexOf(id), m.auto.includes(id) ? 'manual' : 'autoplay')
      m.auto = m.auto.includes(id) ? m.auto.filter((a) => a !== id) : [...m.auto, id]
      update(p)
      return
    }
    if (d.verb === 'resign' && m && !m.closed && m.ids.length === 2) {
      m.reason = 'resigned'
      const seat = m.ids.indexOf(id)
      control(m, seat, 'resign')
      finish(m.s, games[m.s.id].coop ? 1 : 1 - seat, 'Concession by ' + m.s.names[seat])
      return settle(p.match)
    }
    if (d.verb === 'dismiss' && m?.closed) {
      let k = p.match
      p.match = null
      // Commit the return view with dismissal. A reload or a preview
      // checkpoint can happen before the client's next animation frame.
      const stood = life.rise(id)
      if (stood && !t) p.yaw = standingYaw(p, m.s.id) ?? p.yaw
      cleanup(k)
      if (t) update(p)
      else refresh(m.ids)
      broadcast()
      return
    }
    if (d.verb === 'ready' && t && !m && !t.running && t.phase !== 'complete') {
      if (t.draw) leaveDesk(t, t.members.find((a) => a.id === id).seed)
      if (!t.ready.includes(id)) t.ready.push(id)
      if (!checkReady(t)) seasonChanged(t)
      return
    }
    if (d.verb === 'end' && t && !m && !t.running) {
      let a = t.members.find((a) => a.id === id)
      if (t.phase !== 'complete') {
        if (t.draw) {
          leaveDesk(t, a.seed)
          a.resident = true
        }
        let ai = 'standin-' + id
        a.id = ai
        a.name += ' (stand-in)'
        if (t.bottom) t.bottom = t.bottom.map((x) => (x === id ? ai : x))
        if (t.out === id) t.out = ai
      }
      p.season = null
      life.rise(id)
      t.ready = t.ready.filter((a) => a !== id)
      if (t.rejoining) delete t.rejoining[id]
      // A withdrawal can release a waiting round. Its new member list
      // already has a stand-in, so notify the departing guest separately.
      update(p)
      if (!t.members.some((a) => users[a.id]?.season === t.key)) delete seasons[t.key]
      else if (checkReady(t)) return
      seasonChanged(t, true)
      return
    }
    if (busy) update(p, false)
  }
  function connect(sock, auth) {
    let token = trim(auth?.token, 64)
    let p = Object.values(users).find((u) => u.token === token)
    if (!p && vault) p = vault.recover(db, token, auth?.receipt, sendReview)
    if (!p) {
      let id = randomUUID()
      p = users[id] = {
        id,
        token: randomBytes(24).toString('hex'),
        x: 0,
        z: 7.32,
        yaw: 0,
        color: Object.keys(users).length % 4,
        name: 'Guest ' + String(Object.keys(users).length + 1).padStart(2, '0'),
        pieces: 3,
        wins: 0,
        allies: [],
        offers: [],
        open: false,
      }
    }
    // Older saves could stand inside a chair back. Recover on the same
    // table's aisle without granting access to a locked room.
    if (!clear(p.x, p.z, p.open)) {
      const r = roomAt(p.x, p.z)
      const near = r?.games.map(table).find((t) => distance(p, t) < t.radius + 1.4)
      const landing = near && (p.open || r.id !== 'vault') && tableArrival(near.id)
      Object.assign(p, landing || { x: 0, z: 7.32, yaw: 0 })
    }
    let previous = sockets.get(p.id)
    sock.user = p.id
    sockets.set(p.id, sock)
    if (previous) previous.emit('replaced')
    sock.emit('welcome', { token: p.token, ...publicGames(auth?.book), feed })
    const restored = matches[p.match]
    if (restored) prepare(restored, p.match)
    const t = seasons[p.season]
    if (t?.rejoining) delete t.rejoining[p.id]
    const review = vault && restored?.reviews?.[p.id]
    const pending = awaitingReview.get(p.id)
    if (pending)
      for (const item of pending.values()) sock.emit('reviewSaved', { owner: p.id, review: item })
    if (review && !pending?.has(review.id)) sendReview(p.id, review)
    if (expire(p.match, restored, Date.now())) return broadcast()
    if (p.lobby || Object.keys(p.invitations || {}).length) all()
    else if (t) seasonChanged(t, true)
    else {
      if (canRematch(restored)) refresh(restored.ids)
      else update(p)
      broadcast()
    }
  }
  function receive(sock, d) {
    if (sockets.get(sock.user) === sock) command(users[sock.user], d)
  }
  function disconnect(sock) {
    if (sockets.get(sock.user) !== sock) return
    walking?.delete(sock.user)
    sockets.delete(sock.user)
    life.leave(sock.user)
    if (batch) dirty = true
    const p = users[sock.user],
      t = seasons[p.season]
    if (t && t.phase !== 'complete') {
      ;(t.rejoining ??= {})[p.id] = clock(12)
      dirty = true
    }
    if (p.lobby || Object.keys(p.invitations || {}).length) all()
    else if (t) seasonChanged(t, true)
    else {
      const result = matches[p.match]
      if (canRematch(result)) refresh(result.ids, false)
      broadcast()
    }
  }
  function expire(key, m, now) {
    if (!m || m.closed) return false
    if (m.s.expiry && now >= m.s.expiry) {
      m.reason = 'expired'
      control(m, 0, 'expired')
      finish(m.s, 1, 'Time expired')
      settle(key)
      return true
    }
    if (!timed(m) || now < m.deadline) return false
    if (m.ids.length > 2) {
      // Resolve one batch only. A just-opened round has its own deadline.
      const rev = m.s.rev
      const late = m.ids.flatMap((_, i) => (active(m.s, i) ? [i] : []))
      for (const i of late) {
        const id = m.ids[i]
        const source = !users[id] ? 'bot' : m.auto?.includes(id) ? 'auto' : 'timeout'
        recordBotMove(m, i, source)
      }
      m.deadline = clock(90)
      if (m.s.over) settle(key)
      else publishMove(m, rev)
      return true
    }
    const absent = m.ids.flatMap((id, i) => (users[id] && active(m.s, i) ? [i] : []))
    if (!absent.length) return false
    m.reason = 'timeout'
    for (const seat of absent) control(m, seat, 'timeout')
    const winner = games[m.s.id].coop ? 1 : absent.length === 2 ? -1 : 1 - absent[0]
    finish(m.s, winner, winner === -1 ? 'Both turns timed out' : 'Turn timed out')
    settle(key)
    return true
  }
  function tick() {
    const now = Date.now()
    const expiredMotions = life.expire(now)
    if (expiredMotions.length) {
      for (const id of expiredMotions) update(users[id], batch)
      broadcast()
    }
    const refresh = new Set()
    for (const id of sockets.keys()) {
      const p = users[id]
      if (!p.invitations) continue
      for (const [key, invitation] of Object.entries(p.invitations)) {
        if (invitation.until > now) continue
        delete p.invitations[key]
        refresh.add(id)
        refresh.add(invitation.from)
      }
    }
    for (const id of refresh) update(users[id])
    for (const t of Object.values(seasons)) {
      if (!t.rejoining) continue
      let changed = false
      for (const [id, until] of Object.entries(t.rejoining)) {
        if (until > now) continue
        delete t.rejoining[id]
        dirty = changed = true
      }
      if (changed && !t.running && !checkReady(t))
        for (const { id } of t.members) if (users[id]?.season === t.key) update(users[id], false)
    }
    for (let [key, m] of Object.entries(matches)) {
      if (m.closed || expire(key, m, Date.now())) continue
      if (
        m.think < Date.now() &&
        m.ids.some((id, i) => (!users[id] || m.auto?.includes(id)) && active(m.s, i))
      ) {
        const prior = m.s.rev
        moveBot(m)
        m.think = clock(0.64)
        if (m.s.over) settle(key)
        else publishMove(m, prior)
      }
    }
    // A normal state update, ownership handoff or arrival at a table takes
    // precedence. Never send an earlier captured pose to a later connection.
    if (walking?.size) {
      let remaining = 16
      for (const [id, trip] of walking) {
        const p = users[id]
        if (!p || !sockets.has(id) || p.lobby || p.match || p.season) walking.delete(id)
        else if (now >= trip.idle || now >= trip.due) {
          update(p, false)
          // A large party may stop moving together. End the sweep early
          // after expensive saves. Returning walkers rejoin at the end.
          if (--remaining === 0 || Date.now() - now >= 8) break
        }
      }
    }
  }
  return {
    completed,
    lookups,
    connect,
    disconnect,
    receive,
    tick,
    publish,
    changed: () => dirty,
    clean: () => {
      dirty = false
    },
  }
}
export function attach(io, { store, vault } = {}) {
  if (process.env.DATABASE_URL) return attachDatabase(io, house, emptyHouse)
  return attachLocal(io, store, vault, house, emptyHouse)
}
