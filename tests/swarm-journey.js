// A virtual guest has the same command channel, private view, walking plan,
// timeouts and inventory as a live guest. No listener, save or database opens.
import { emptyHouse, house } from '../server/network.js'
import { games, bot } from '../server/games.js'
import { playerRecord } from '../server/records.js'
import { guestStyles } from '../public/wardrobe.js'
import {
  clear,
  traversable,
  route,
  table,
  tableArrival,
  distance,
  sight,
  roomAt,
  level,
} from '../public/plan.js'
import { places, refreshments, seatsAt } from '../public/life.js'

const service = places.filter((p) => p.kind === 'service')
const furniture = places.filter((p) => ['sofa', 'bed', 'stool'].includes(p.kind))
const gamesList = Object.keys(games).sort()
const paths = new Map()
const flags = new Set(['back', 'undo', 'reset', 'shuffle'])
const stages = ['main', 'duel', 'exile', 'final']
const count = (obj, key, n = 1) => (obj[key] = (obj[key] ?? 0) + n)
function expect(ok, text) {
  if (!ok) throw Error(text)
}

export function totals() {
  return {
    sessions: 0,
    guests: 0,
    steps: 0,
    probes: 0,
    routes: 0,
    rooms: {},
    orders: {},
    used: 0,
    returned: 0,
    seated: 0,
    gifts: 0,
    seasonGifts: 0,
    withdrawals: 0,
    expiredInvites: 0,
    rematches: 0,
    openProbes: 0,
    blockedProbes: 0,
    challenges: 0,
    matches: 0,
    flips: 0,
    moves: 0,
    guestMoves: 0,
    houseMoves: 0,
    finishes: {},
    games: {},
    modes: {},
    rewards: 0,
    returns: 0,
    staleRejected: 0,
    seasons: 0,
    stages: {},
    seasonArrivals: {},
    standing: 0,
    championRewards: 0,
  }
}

// The scenario RNG only drives the simulated guests. The rules and built-in
// bots get an independent stream, so changing a gesture cannot reshuffle cards.
function generator(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let a = Math.imul(s ^ (s >>> 15), 1 | s)
    a ^= a + Math.imul(a ^ (a >>> 7), 61 | a)
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296
  }
}
export function session(seed, index, stats = totals(), recordResult) {
  const caseSeed = (seed + Math.imul(index, 0x9e3779b9)) >>> 0
  const rng = generator(caseSeed)
  const pick = (xs) => xs[Math.floor(rng() * xs.length)]
  const rnd = Math.random,
    now = Date.now
  let clock = Date.UTC(2026, 11, 12)
  const campaign = index % 100 === 99
  const game = campaign ? 'crown' : gamesList[(index + seed) % gamesList.length]
  const guests = [],
    users = new Map()
  const trail = []
  const db = emptyHouse(),
    live = new Map()
  const h = house(db, live)
  function step(ms = 1000) {
    clock += ms
    h.tick()
  }
  function socket(token) {
    const s = {
      emit(type, value) {
        if (type === 'welcome') this.token = value.token
        if (type === 'state') this.state = value
        if (type === 'people') this.people = value
      },
    }
    h.connect(s, { token })
    return s
  }
  function guest() {
    const peer = socket()
    const g = {
      peer,
      id: peer.user,
      no: guests.length,
      pieces: 3,
      wins: 0,
      played: 0,
      get data() {
        return db.users[this.id]
      },
      get me() {
        return this.peer.state.me
      },
      get pose() {
        return this.peer.people.find((p) => p.id === this.id)
      },
      send(verb, fields = {}) {
        if (verb !== 'move') {
          if (trail.length >= 14) trail.shift()
          trail.push([this.no, verb, fields.id ?? fields.game ?? ''])
        }
        h.receive(this.peer, { owner: this.id, verb, ...fields })
      },
    }
    guests.push(g)
    users.set(g.id, g)
    stats.guests++
    return g
  }
  function resume(g) {
    const old = g.peer
    const color = g.me.color
    h.disconnect(old)
    g.peer = socket(old.token)
    expect(g.peer.user === g.id, 'reconnect lost guest')
    expect(g.me.color === color, 'reconnect changed wardrobe')
    const total = g.data.pieces
    h.receive(old, { verb: 'gift', to: guests.find((c) => c !== g).id })
    expect(g.data.pieces === total, 'stale socket transferred a piece')
    expect(!g.me.rest && !g.me.holding && !g.me.motion, 'restored obsolete presence')
    stats.returns++
  }
  function balances() {
    for (const g of guests) {
      const p = g.data
      expect(Number.isSafeInteger(p.pieces) && p.pieces >= 0, 'invalid house piece count')
      expect(
        p.pieces === g.pieces && p.wins === g.wins,
        'house payout disagrees with recorded outcomes',
      )
      const rows = Object.values(p.ledger ?? {})
      expect(
        rows.reduce((sum, r) => sum + r.wins + r.draws + r.losses, 0) === g.played,
        'double-counted or missing game',
      )
      expect(rows.reduce((sum, r) => sum + r.wins, 0) === g.wins, 'wins disagree with ledger')
      expect(!p.lobby || !p.match, 'simultaneous lobby and game')
    }
  }
  function gift(from, to) {
    const sum = from.data.pieces + to.data.pieces
    from.send('gift', { to: to.id })
    if (from !== to && from.pieces > 0) {
      from.pieces--
      to.pieces++
      stats.gifts++
    }
    expect(from.data.pieces + to.data.pieces === sum, 'non-conserving house gift')
    balances()
  }

  // The route solver is deterministic. Reuse exact anchor-to-anchor paths
  // across guests, then vary stride length and validate every accepted step.
  function walk(g, destination, radius = 2.13) {
    const start = g.data
    const key = [start.x, start.z, destination.id, radius, start.open].join('/')
    let path = paths.get(key)
    if (!path) {
      path = route(start, destination, radius, start.open).map(({ x, z }) => ({ x, z }))
      expect(path.length > 0, 'no route to ' + destination.id)
      paths.set(key, path)
    }
    stats.routes++
    for (const end of path) {
      const { x, z, open } = g.data
      expect(traversable({ x, z }, end, open), 'blocked planned segment to ' + destination.id)
      const dx = end.x - x,
        dz = end.z - z,
        n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (0.54 + 0.84 * rng())))
      const yaw = Math.atan2(-dx, -dz)
      for (let i = 1; i <= n; i++) {
        const p = { x: i === n ? end.x : x + (dx * i) / n, z: i === n ? end.z : z + (dz * i) / n, yaw }
        const prior = g.data,
          area = roomAt(p.x, p.z)
        expect(area && Math.abs(p.x - area.x) <= 12 && Math.abs(p.z - area.z) <= 12, 'outside a room')
        expect(open || area.id !== 'vault', 'crossed the locked gate')
        expect(level(p.x, p.z) >= -3.6 && level(p.x, p.z) <= 0, 'invalid floor level')
        expect(
          Math.abs(level(p.x, p.z) - level(prior.x, prior.z)) <= distance(prior, p) * 0.4 + 1e-8,
          'impossible floor-height jump',
        )
        expect(traversable(prior, p, open), 'planned route clips on a short step')
        for (const fraction of [0.25, 0.5, 0.75]) {
          expect(
            clear(prior.x + (p.x - prior.x) * fraction, prior.z + (p.z - prior.z) * fraction, open),
            'blocked intermediate point',
          )
          stats.probes++
        }
        g.send('move', p)
        expect(g.data.x === p.x && g.data.z === p.z, 'server rejected a checked stride')
        count(stats.rooms, area.id)
        stats.steps++
      }
    }
    const pos = g.data
    expect(
      distance(pos, destination) <= radius && roomAt(pos.x, pos.z)?.id === destination.room,
      'wrong arrival room or radius',
    )
    expect(sight(pos, destination, roomAt(pos.x, pos.z)), 'approached from behind a wall')
    return pos
  }

  function aroundHouse(a, b) {
    const color = guestStyles[index % guestStyles.length].id
    a.send('wardrobe', { id: color })
    a.send('wardrobe', { id: -1 })
    expect(a.me.color === color && a.pose.color === color, 'wardrobe mismatch')
    if (index % 27 === 0) walk(a, { id: 'terrace', room: 'promenade', x: 8.55, z: 74.9 }, 0.8)
    const spot = pick(service),
      item = pick(refreshments).id
    a.send('serve', { id: item })
    expect(a.me.holding === null, 'remote order accepted')
    walk(a, spot)
    a.send('serve', { id: item })
    count(stats.orders, item)
    expect(a.me.holding === item && a.pose.holding === item, 'order not delivered')
    step(1201)
    a.send('serve', { id: item === 'tea' ? 'coffee' : 'tea' })
    expect(a.me.holding === item, 'second order replaced a full hand')
    a.send('gesture', { id: 'toast' })
    expect((a.me.motion?.id === 'toast') === (item !== 'cake'), 'invalid toast')
    if (index % 9 === 0) {
      const place = furniture[Math.floor(index / 9) % furniture.length]
      walk(a, place)
      a.send('sit', { id: place.id })
      expect(a.me.rest === place.id && a.me.holding === item, 'seat lost item')
      stats.seated++
      a.send('rise')
      expect(!a.me.rest, 'rise did not free seat')
    }
    const t = table(game)
    if (t.room === 'vault') {
      walk(a, table('seal'), 3)
      a.send('unlock', { code: '000' })
      expect(!a.me.open, 'vault opened on a wrong code')
      a.send('unlock', { code: '739' })
      expect(a.me.open, 'gate refused a valid code')
    }
    walk(a, t, t.radius + 1.54)
    const old = { x: a.data.x, z: a.data.z }
    // A free-look stride in an arbitrary direction may hit an obstacle.
    // A legal segment must also work in reverse, including near a doorway.
    const ray = { x: old.x + rng() * 10 - 5, z: old.z + rng() * 10 - 5 }
    const free = traversable(old, ray, a.data.open)
    expect(free === traversable(ray, old, a.data.open), 'direction-dependent collision')
    count(stats, free ? 'openProbes' : 'blockedProbes')
    if (free) {
      for (let i = 1; i <= 48; i++) {
        expect(
          clear(old.x + ((ray.x - old.x) * i) / 48, old.z + ((ray.z - old.z) * i) / 48, a.data.open),
          'obstacle inside approved segment',
        )
        stats.probes++
      }
    }
    for (const invalid of [
      { x: t.x, z: t.z },
      { x: 1e6, z: 1e6 },
      { x: NaN, z: old.z },
    ]) {
      a.send('move', { ...invalid, yaw: 0 })
      expect(old.x === a.data.x && old.z === a.data.z, 'invalid position accepted')
    }
    expect(a.pose.holding === item, 'walking lost an item')
    if (rng() < 0.33) {
      a.send('returnCup')
      stats.returned++
    } else {
      a.send('sip', { id: 'forged' })
      const { motion } = a.me
      expect(
        motion?.item === item && motion.id === (item === 'cake' ? 'eat' : 'sip'),
        'consumed incorrect item',
      )
      stats.used++
    }
    expect(!a.me.holding && !a.pose.holding, 'item still held after use')
    const stamp = a.me.motion?.at
    a.send('sip')
    expect(a.me.motion?.at === stamp, 'consumed empty hand')
    step(2401)
    expect(!a.me.motion && !a.pose.motion, 'gesture never expired')
    gift(a, a)
    for (let j = 0, n = Math.floor(rng() * 5); j < n; j++) gift(a, b)
    gift(b, a)
  }

  function join(a, b, config) {
    const practice = !config && (games[game].solo || index % 5 === 0)
    a.send('create', { game, mode: practice ? 'practice' : 'private', config })
    if (!practice) {
      const code = a.data.lobby
      expect(code && a.peer.state.lobby.key === code, 'missing lobby')
      a.send('invite', { to: b.id, key: code })
      expect(
        b.peer.state.invitations.some((i) => i.key === code),
        'lost invitation',
      )
      if (index % 17 === 3 || index % 37 === 11) {
        if (index % 17 === 3) {
          a.send('withdraw', { key: code, to: b.id })
          step(1201)
          stats.withdrawals++
        } else {
          step(120001)
          stats.expiredInvites++
        }
        b.send('join', { code, invited: true })
        expect(
          !b.data.match && !b.data.lobby && !b.peer.state.invitations.length,
          'accepted a withdrawn or expired invite',
        )
        a.send('invite', { to: b.id, key: code })
      }
      b.send('join', { code, invited: true })
      if (config) {
        for (const c of guests.slice(2)) c.send('join', { code })
        a.send('launch', { key: code })
      }
    }
    if (!config) {
      expect(a.data.match && (practice || a.data.match === b.data.match), 'match did not form')
      const seats = seatsAt(game)
      if (seats.length) {
        const id = pick(seats).id
        a.send('sit', { id, auto: true })
        expect(a.me.rest === id, 'player could not sit at current table')
        stats.seated++
        if (!practice) {
          const arrival = tableArrival(game)
          b.send('move', arrival)
          expect(b.data.x === arrival.x && b.data.z === arrival.z, 'invited guest landed in furniture')
          b.send('sit', { id, auto: true })
          expect(b.me.rest && b.me.rest !== a.me.rest, 'chair assigned twice')
          stats.seated++
        }
      }
    }
  }

  function play(key, m, tournament = false) {
    const { s, ids, record } = m
    const challenge = !tournament && m.human && index % 53 === 1
    let attempts = 0
    while (!s.over && attempts++ < 900) {
      if (challenge) {
        if (index % 2 === 0) step(91001)
        else users.get(ids[0]).send('resign', { key })
        stats.challenges++
        expect(s.over, 'terminal challenge did not settle')
        break
      }
      const choices = ids.map((id) => users.get(id)).filter((g) => g?.peer.state.match?.play)
      if (!choices.length) {
        step(900)
        continue
      }
      const g = pick(choices)
      const memory = g.peer.state.match
      if (s.id === 'memory' && m.turned) {
        // Turning the cards is a private reveal, not a scored decision.
        const { seat, rev, deadline } = memory
        expect(memory.strip == null && memory.memorize?.length === 6, 'early shared cards')
        expect(memory.actions.length === 1 && memory.actions[0].id === 'turn', 'missing turnover')
        const other = users.get(ids[1 - seat])
        const previous = other?.peer.state
        const count = record.events.length
        const flip = { id: 'turn', key, seat, rev }
        g.send('act', flip)
        g.send('act', flip)
        const pair = g.peer.state.match
        expect(pair.memorize == null && pair.strip?.length === 3, 'bad turnover')
        expect(pair.actions.length === 15 && pair.play, 'unplayable pair')
        expect(record.events.length === count && rev === pair.rev, 'turnover counted as a move')
        expect(deadline === pair.deadline && other?.peer.state === previous, 'turnover changed another seat or the clock')
        stats.flips++
      }
      const { seat, actions, rev } = g.peer.state.match
      expect(ids[seat] === g.id && actions.length > 0, 'unplayable active turn')
      const allowed = actions.filter((a) => !flags.has(a.id))
      const id =
        games[s.id].solo || games[s.id].coop
          ? bot(s, seat)
          : pick(allowed.length ? allowed : actions).id
      expect(
        actions.some((a) => a.id === id),
        'decision absent from private view',
      )
      const cmd = { id, key, seat, rev }
      const before = record.events.length
      if (attempts === 1) {
        g.send('act', { ...cmd, seat: -1 })
        g.send('act', { ...cmd, id: 'not-a-choice' })
        expect(record.events.length === before, 'accepted invalid decision')
      }
      g.send('act', cmd)
      expect(record.events.length === before + 1, 'move did not produce exactly one decision')
      if (s.rev === rev && !s.over) {
        expect(g.peer.state.match.sealed === id, 'missing private confirmation')
        for (const [i, user] of ids.entries()) {
          const other = users.get(user)
          if (other && i !== seat && s.pending[i] === null)
            expect(other.peer.state.match.sealed == null, 'unsealed opponent saw a rank')
        }
      }
      if (attempts === 1 || rng() < 0.05) {
        g.send('act', cmd)
        expect(record.events.length === before + 1, 'replayed a duplicate turn')
        stats.staleRejected++
      }
      if (!tournament && !s.over && attempts === 1 && index % 13 === 0) resume(g)
    }
    expect(s.over && m.closed, 'nonterminating game: ' + s.id)
    expect(
      Number.isInteger(s.winner) &&
        s.winner >= -1 &&
        s.winner < ids.length &&
        s.score.every(Number.isFinite),
      'invalid outcome',
    )
    const rows = h.completed.filter((row) => row.header.id === key)
    expect(rows.length === 1, 'incorrect match archive count')
    const row = rows[0]
    expect(
      row.header.winner === s.winner && s.score.every((score, i) => score === row.header.score[i]),
      'record and table disagree',
    )
    let sequence = 0,
      decisions = 0
    for (const e of row.body.events) {
      expect(e.seq === ++sequence, 'decision sequence gap')
      if (e.type === 'move') {
        expect(e.before.legal.includes(e.id), 'illegal decision archived')
        stats[e.source === 'human' ? 'guestMoves' : 'houseMoves']++
        decisions++
      }
    }
    expect(decisions === row.header.moves, 'decision count mismatch')
    stats.matches++
    stats.moves += decisions
    count(stats.finishes, row.header.reason)
    count(stats.games, s.id)
    count(stats.modes, row.header.mode)
    // Include the decisions and results in the run digest. Generated guest,
    // lobby and match identifiers would make the same seed ambiguous.
    recordResult?.([
      index,
      s.id,
      s.score,
      s.winner,
      row.header.reason,
      row.body.events.map((e) => [e.type, e.source, e.seat, e.rev, e.id]),
    ])
    for (const [seat, id] of ids.entries()) {
      const g = users.get(id)
      if (!g) continue
      const view = playerRecord(row, id)
      expect(
        view?.seat === seat && view.events.every((e) => e.seat === seat),
        'foreign private decision',
      )
      const won = s.winner === (games[s.id].coop ? 0 : seat)
      g.played++
      if (won) {
        g.wins++
        if (!tournament) {
          g.pieces++
          stats.rewards++
        }
      }
      if (row.header.reason === 'resigned' && seat === 0)
        expect(!won, 'resignation paid the resigning seat')
      g.send('resign', { key })
      expect(h.completed.filter((r) => r.header.id === key).length === 1, 'double settlement')
    }
    if (!tournament) balances()
  }

  // An independent ledger attributes transfers to the phase in which they
  // occurred. The spendable guest wallet is distinct from the season bank.
  function campaignRun(a, b) {
    const n = 3 + (Math.floor(index / 100) % 6)
    while (guests.length < n) guest()
    const config = {
      count: n,
      group: rng() < 0.5,
      exile: rng() < 0.64,
      knockout: rng() < 0.67,
      pieces: pick([1, 3, 5, 8]),
      playlist: ['crown', 'dice'],
      duel: 'stairs',
      final: index % 200 === 99 ? 'bid' : 'crown',
    }
    join(a, b, config)
    const key = a.data.season,
      t = db.seasons[key]
    expect(
      t && t.members.length === n && t.members.every((p) => p.pieces === config.pieces),
      'incorrect starting bank',
    )
    let stagesPlayed = 0
    while (t.phase !== 'complete' && stagesPlayed++ < 8 * n) {
      const phase = t.phase
      expect(stages.includes(phase) && !t.running, 'invalid tournament phase')
      count(stats.stages, phase)
      const bank = new Map(t.members.map((p) => [p.id, { ...p }]))
      const candidates = t.members.filter((m) => m.alive)
      const rich = candidates.find((m) => m.pieces > 0)
      if (rich) {
        const other = candidates.find((m) => m.id !== rich.id)
        users.get(rich.id).send('gift', { to: other.id })
        if (phase === 'main') {
          bank.get(rich.id).pieces--
          bank.get(other.id).pieces++
          count(stats, 'seasonGifts')
        }
        expect(
          t.members.every((p) => p.pieces === bank.get(p.id).pieces),
          'wrong bank or illegal season transfer',
        )
        balances()
      }
      for (const g of guests) if (!t.running) g.send('ready', { key, day: t.day, phase })
      expect(t.running && t.matches.length > 0, 'season stalled between days')
      a.send('gift', { to: b.id })
      expect(
        t.members.every((p) => p.pieces === bank.get(p.id).pieces),
        'in-play transfer altered standings',
      )
      const pairings = t.matches.map((k) => [k, db.matches[k]])
      // Physical chairs are shared by every pairing in the same room. A
      // full room must still allow all the logical participants to play.
      const expected =
        phase === 'main'
          ? config.playlist[(t.day - 1) % config.playlist.length]
          : phase === 'exile'
            ? 'magic'
            : config[phase]
      const arrival = tableArrival(expected),
        chairs = seatsAt(expected),
        assigned = new Set()
      step(501)
      for (const [, m] of pairings) {
        expect(m.s.id === expected, 'wrong venue for the selected season game')
        for (const id of m.ids) {
          const g = users.get(id)
          if (!g) continue
          g.send('move', arrival)
          expect(g.data.x === arrival.x && g.data.z === arrival.z, 'blocked season landing')
          count(stats.seasonArrivals, expected)
          g.send('sit', { id: chairs[0].id, auto: true })
          if (assigned.size < chairs.length) {
            expect(g.me.rest && !assigned.has(g.me.rest), 'missing or shared seat in a season')
            assigned.add(g.me.rest)
            stats.seated++
          } else {
            expect(!g.me.rest && g.data.match, 'incorrect overflow seating')
            stats.standing++
          }
        }
      }
      for (const [k, m] of pairings) play(k, m, true)
      expect(!t.running && t.matches.length === 0, 'finished phase did not close all tables')
      for (const [, m] of pairings) {
        const seats = m.ids.map((id) => bank.get(id))
        const { score, winner } = m.s
        if (phase === 'main') {
          const highest = Math.max(...score),
            lowest = Math.min(...score)
          for (let i = 0; i < seats.length; i++) {
            const p = seats[i]
            if (!p) continue
            const win = seats.length > 2 ? score[i] === highest && lowest !== highest : winner === i
            const loss =
              seats.length > 2 ? score[i] === lowest && lowest !== highest : winner >= 0 && winner !== i
            if (win) {
              p.pieces += 2
              p.wins++
            }
            if (loss) p.pieces = Math.max(0, p.pieces - 1)
          }
        } else if (phase === 'exile') {
          if (winner === 0) seats[0].pieces = Math.max(2, seats[0].pieces)
          expect(
            t.members.find((p) => p.id === seats[0].id).alive === (winner === 0),
            'wrong exile result',
          )
        } else {
          const winnerSeat =
            winner < 0
              ? [...seats].sort((a, b) => b.pieces - a.pieces || b.wins - a.wins || a.seed - b.seed)[0]
              : seats[winner]
          if (phase === 'duel') winnerSeat.pieces++
          else {
            expect(t.winner === winnerSeat.id && t.phase === 'complete', 'incorrect champion')
            users.get(winnerSeat.id).pieces += 10
            stats.championRewards += 10
          }
        }
      }
      expect(
        t.members.every(
          (p) =>
            Number.isSafeInteger(p.pieces) &&
            p.pieces >= 0 &&
            bank.get(p.id).pieces === p.pieces &&
            bank.get(p.id).wins === p.wins,
        ),
        'wrong stage payout',
      )
      const alive = t.members.filter((p) => p.alive)
      expect(
        alive.length <= candidates.length && alive.length >= candidates.length - 1,
        'unexpected elimination count',
      )
      balances()
      for (const g of guests)
        if (g.data.match) {
          g.send('dismiss', { key: g.data.match })
          expect(!g.me.rest, 'a tournament seat survived departure')
        }
    }
    expect(t.phase === 'complete' && t.members.filter((p) => p.alive).length === 1, 'missing final')
    for (const g of guests) g.send('end', { key })
    expect(!db.seasons[key], 'completed season still referenced')
    stats.seasons++
  }
  try {
    Math.random = generator(caseSeed ^ 0x85ebca6b)
    Date.now = () => clock
    const a = guest(),
      b = guest()
    aroundHouse(a, b)
    if (campaign) campaignRun(a, b)
    else {
      join(a, b)
      let key = a.data.match
      play(key, db.matches[key])
      if (index % 23 === 6 && db.matches[key].human) {
        const old = key
        a.send('rematch', { key, request: true })
        expect(b.peer.state.match.rematch?.offered, 'missing rematch offer')
        b.send('rematch', { key, request: true })
        key = a.data.match
        const fresh = db.matches[key]
        expect(
          key !== old && b.data.match === key && fresh.ids[0] === b.id && fresh.ids[1] === a.id,
          'incorrect seat after rematch',
        )
        a.send('resign', { key: old })
        expect(!fresh.closed, 'stale control closed the next match')
        play(key, fresh)
        stats.rematches++
      }
      for (const g of guests)
        if (g.data.match) {
          g.send('dismiss', { key })
          g.send('dismiss', { key })
          expect(!g.me.rest, 'lingering chair after leaving')
        }
    }
    if (index % 19 === 0) resume(a)
    step(95000)
    balances()
    expect(
      !Object.keys(db.matches).length &&
        !Object.keys(db.lobbies).length &&
        !Object.keys(db.seasons).length,
      'orphaned table after departure',
    )
    for (const g of guests) h.disconnect(g.peer)
    expect(!live.size, 'presence leaked')
    stats.sessions++
    return stats
  } catch (error) {
    error.repro = {
      seed,
      index,
      caseSeed,
      game,
      stage: campaign ? 'season' : 'independent',
      message: error.message,
      trail,
    }
    throw error
  } finally {
    Date.now = now
    Math.random = rnd
  }
}
