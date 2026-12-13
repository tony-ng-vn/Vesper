import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyHouse, house } from '../server/network.js'
import { receipts } from '../server/vault.js'
import { seasonTableTitle, tableArrival } from '../public/plan.js'

function hotel(count, edition = 1, vault) {
  let db = emptyHouse()
  let h = house(db, new Map(), vault)
  function guest(token) {
    const s = {
      states: 0,
      emit(k, data) {
        if (k === 'state') this.states++
        this[k] = structuredClone(data)
      },
      send(verb, values = {}) {
        const { key, phase, day, seq } = this.state.season || {}
        h.receive(this, { verb, owner: this.user, key, phase, day, seq, ...values })
      },
    }
    h.connect(s, { token })
    return s
  }
  const guests = Array.from({ length: count }, () => guest())
  const host = guests[0]
  Object.assign(db.users[host.user], tableArrival('crown'))
  host.send('create', {
    game: 'crown',
    config: { format: 'twelve', edition },
    mode: count === 1 ? 'practice' : 'private',
  })
  if (count > 1) {
    for (const s of guests.slice(1)) s.send('join', { code: host.state.lobby.key })
    host.send('launch', { key: host.state.lobby.key })
  }
  assert.equal(host.state.season.members.length, 12)
  const key = host.state.season.key
  function recover() {
    db = JSON.parse(JSON.stringify(db))
    h = house(db, new Map(), vault)
    for (let i = 0; i < guests.length; i++) {
      const old = guests[i]
      guests[i] = guest(old.welcome.token)
      assert.equal(guests[i].user, old.user)
    }
  }
  function act(s) {
    const m = s.state.match
    if (!m?.actions.length || m.over) return
    const { key, rev, seat } = m
    assert.equal(m.prepared, undefined)
    assert.equal(m.recalled, undefined)
    const action = m.actions[(rev + seat) % m.actions.length]
    s.send('act', { key, rev, seat, id: action.id })
  }
  function run(restart = false, inspect, keepResult = false) {
    const t = guests[0].state.season
    assert.ok(t && !t.running && t.phase !== 'complete')
    for (const s of guests) {
      if (s.state.season?.seq !== t.seq || s.state.season.running) break
      s.send('ready')
    }
    inspect?.()
    if (restart) {
      guests.forEach(act)
      recover()
    }
    for (let i = 0; guests[0].state.season.running; i++) {
      assert.ok(i < 600, 'No progress in ' + t.next + ' at stage ' + t.seq)
      guests.forEach(act)
      for (const m of Object.values(db.matches)) m.think = 0
      h.tick()
    }
    for (const s of guests) {
      const m = s.state.match
      if (m) {
        assert.ok(m.over)
        const row = s.state.season.sheet.last
        assert.equal(m.twelve.stage, row.stage)
        if (row.stage === 'heat') assert.equal(m.twelve.day, row.day)
        if (row.stage === 'final') assert.equal(m.twelve.leg, row.leg)
        if (!keepResult) s.send('dismiss', { key: m.key })
      }
      assert.equal(s.state.season.seq, t.seq + 1)
    }
  }
  return {
    guests,
    run,
    guest,
    recover,
    get db() {
      return db
    },
    get t() {
      return db.seasons[key]
    },
    get records() {
      return h.completed
    },
  }
}

test('A lone guest can recover a sealed opening, spectate after elimination and keep a private chronicle', () => {
  const v = hotel(1, 3)
  v.run(true)
  const [s] = v.guests
  const records = []
  for (let i = 0; v.t.phase !== 'complete'; i++) {
    assert.ok(i < 11)
    v.run()
    records.push(...v.records.splice(0))
  }
  const book = v.db.users[s.user].lastBook
  assert.equal(book.winner, v.t.members.find((a) => a.id === v.t.winner).seed)
  const owned = records.filter((x) => x.owners.includes(s.user)).map((x) => x.header.id)
  // Read a specific edition and day even after the season has advanced.
  for (const row of book.rows) {
    if (!row.record) continue
    const header = records.find((r) => r.header.id === row.record).header
    assert.deepEqual(header.twelve, {
      edition: 3,
      stage: row.stage,
      ...(row.stage === 'heat' ? { day: row.day } : row.stage === 'final' ? { leg: row.leg } : {}),
    })
  }
  // The opening was recorded after the server restart.
  assert.deepEqual(
    book.rows.flatMap((row) => row.record || []),
    owned,
  )
  const balance = v.t.winner === s.user ? 13 : 3
  for (let i = 0; i < 3; i++) s.send('ready')
  assert.equal(s.state.me.pieces, balance)
  s.send('end')
  assert.equal(s.state.season, null)
  v.recover()
  const [again] = v.guests
  assert.equal(again.state.me.hasBook, true)
  again.send('seasonBook')
  assert.deepEqual(again.seasonBook, { ...book, owner: s.user, active: false })
  const bystander = v.guest()
  bystander.send('seasonBook', { to: s.user })
  assert.equal(bystander.seasonBook, undefined)
})

test('Twelve guests negotiate privately, reject stale commands and preserve the identities of every report', () => {
  const v = hotel(12, 2)
  const outsider = v.guest()
  const { guests } = v
  const seats = () => v.t.members.map((m) => guests.find((s) => s.user === m.id))
  v.run()
  const [a] = seats()
  const eligible = a.state.season.sheet.desk.eligible
  assert.equal(eligible.length, 10)
  const b = seats()[eligible[0] - 1]
  const c = seats()[eligible[1] - 1]
  const unchanged = [c.states, outsider.states]
  a.send('accord', { op: 'cover', target: eligible[0] })
  const [card] = b.state.season.sheet.desk.offers
  assert.equal(card.from, 1)
  assert.deepEqual([c.states, outsider.states], unchanged)
  for (const bad of [{ owner: c.user }, { seq: 0 }, { phase: 'final' }, { key: 'stale' }, { day: 1 }]) {
    b.send('accord', { op: 'accept', offer: card.id, ...bad })
    assert.equal(b.state.season.sheet.desk.signed, null)
  }
  c.send('accord', { op: 'accept', offer: card.id })
  assert.equal(c.state.season.sheet.desk.signed, null)
  b.send('accord', { op: 'accept', offer: card.id })
  assert.equal(a.state.season.sheet.desk.signed, eligible[0])
  v.run(true)
  const [u] = seats()
  const peer = u.state.season.sheet.desk.peer
  assert.ok(peer, 'A rival can testify about the incoming opponent')
  const w = seats()[peer - 1]
  u.send('accord', { op: 'swap', target: peer })
  w.send('accord', { op: 'accept', offer: w.state.season.sheet.desk.offers[0].id })
  assert.equal(u.state.season.sheet.desk.report.source, peer)
  for (const s of guests) {
    const { sheet, draw } = s.state.season
    assert.equal(draw, undefined)
    assert.equal(sheet.desk.report?.facts, undefined)
    if (s !== u && s !== w) assert.equal(sheet.desk.report, null)
  }
  v.run(false, () => {
    for (const s of guests) {
      const { scout } = s.state.match
      if (s === u || s === w) {
        assert.equal(scout.source, s === u ? peer : 1)
        assert.equal(scout.facts, undefined)
        assert.ok(scout.lines.length)
      } else assert.equal(scout, undefined)
    }
  })
  for (const [i, s] of seats().entries()) {
    s.send('seasonBook')
    const book = s.seasonBook
    assert.equal(book.seed, i + 1)
    assert.equal(book.rows.length, 3)
    assert.equal(book.rows[2].desk?.report?.source, s === u ? peer : s === w ? 1 : undefined)
    assert.equal(book.rows[2].desk?.report?.facts, undefined)
    assert.equal(
      book.rows[1].desk.signed,
      s.user === a.user ? eligible[0] : s.user === b.user ? 1 : null,
    )
  }
  for (let i = 0; v.t.phase !== 'complete'; i++) {
    assert.ok(i < 9)
    v.run()
  }
  assert.equal(
    guests.reduce((total, s) => total + s.state.me.pieces, 0),
    46,
  )
  assert.equal(guests.filter((s) => s.state.me.pieces === 13).length, 1)
})

test('A saved practice season survives recovery from a signed preview receipt in a clean house', () => {
  const vault = receipts('12'.repeat(32))
  const v = hotel(1, 1, vault)
  v.run()
  const [s] = v.guests
  const db = emptyHouse()
  const p = vault.recover(db, s.welcome.token, s.state.receipt)
  assert.equal(p.id, s.user)
  assert.equal(db.seasons[p.season].seq, v.t.seq)
  assert.deepEqual(db.seasons[p.season].draw, JSON.parse(JSON.stringify(v.t.draw)))
})

test('A withdrawal can start a round without sending private season updates to a passerby', () => {
  const v = hotel(2)
  const witness = v.guest()
  const before = witness.states
  const [staying, leaving] = v.guests
  staying.send('ready')
  assert.deepEqual(leaving.state.season.waiting, [leaving.user])
  leaving.send('end')
  assert.equal(leaving.state.season, null)
  assert.equal(staying.state.season.running, true)
  assert.equal(staying.state.match.id, 'crown')
  assert.equal(witness.states, before)
  assert.equal(witness.people.find((g) => g.id === staying.user).playing, true)
  assert.equal(witness.people.find((g) => g.id === leaving.user).busy, false)
})

test('A retained result in an older save recovers its own stage without disclosing the journal', () => {
  const vault = receipts('49'.repeat(32))
  const v = hotel(1, 3, vault)
  v.run(false, undefined, true)
  const [guest] = v.guests
  const { key } = guest.state.match
  const m = v.db.matches[key]
  const original = JSON.parse(JSON.stringify(m.reviews[guest.user]))
  assert.equal(guest.state.season.day, 2)
  assert.equal(guest.state.season.sheet.last.day, 1)
  // Simulate an already closed table and unsaved review from before the
  // stage label existed. The private season still knows the record keys.
  delete m.twelve
  delete m.reviews[guest.user].twelve
  const entry = v.t.draw.rows[0]
  const hidden = entry.records.filter((id) => id !== key)
  entry.accounts[1] = { report: 'private-observation' }
  const restored = () => {
    const user = v.db.users[guest.user]
    const receipt = vault.seal(v.db, user)
    const peer = {
      emit(event, data) {
        this[event] = structuredClone(data)
      },
    }
    house(emptyHouse(), new Map(), vault).connect(peer, { token: user.token, receipt })
    return peer
  }
  const verify = (peer) => {
    const { match, season } = peer.state
    assert.deepEqual(match.twelve, { edition: 3, stage: 'heat', day: 1 })
    assert.equal(seasonTableTitle(match, season), 'The Twelve · III · Day 1')
    assert.deepEqual(peer.reviewSaved.review, original)
    const exported = JSON.stringify([match, peer.reviewSaved.review])
    for (const secret of ['private-observation', v.t.key, ...hidden, ...m.ids])
      assert(!exported.includes(secret))
  }
  verify(restored())
  // Even another table of the same game cannot take this table's place.
  v.t.draw.rows.push({ row: { ...entry.row, day: 2 }, records: ['another-table'], accounts: {} })
  verify(restored())
  entry.records = []
  const peer = restored()
  assert.equal(peer.state.match.twelve, undefined)
  assert.equal(peer.reviewSaved.review.twelve, undefined)
  assert.equal(seasonTableTitle(peer.state.match, peer.state.season), 'The Twelve · III')
  assert.equal(seasonTableTitle({ over: false }, peer.state.season), 'The Twelve · III · Day 2')
  assert.equal(
    seasonTableTitle({ over: true, twelve: { edition: 1, stage: 'final', leg: 2 } }, null),
    'The Twelve · I · Final 2',
  )
})
