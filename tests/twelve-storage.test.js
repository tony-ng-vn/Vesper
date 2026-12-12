import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { testDirectory } from './test-directory.js'
import { emptyHouse, house } from '../server/network.js'
import { openStore } from '../server/sqlite.js'
import { tableArrival } from '../public/plan.js'

// Reopen a real SQLite file, not a clone of the current game. Keep the
// simulated browser's credentials, commands and private view on its side.
test('A full twelve-guest season survives store reopens with private agreements and seat-only reviews', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const file = join(testDirectory(t), 'house.sqlite')
  let store = openStore(file)
  let db = emptyHouse()
  let h = house(db, new Map())
  function joinGuest(token) {
    const socket = {
      emit(name, body) {
        if (name === 'welcome') this.token = body.token
        if (['state', 'seasonBook', 'records'].includes(name)) this[name] = structuredClone(body)
      },
      send(verb, values = {}) {
        const { key, day, phase, seq } = this.state.season || {}
        h.receive(this, { verb, owner: this.user, key, day, phase, seq, ...values })
      },
      play() {
        const m = this.state.match
        if (!m?.actions.length) return
        const { key, rev, seat } = m
        const id = m.actions[(seat + rev) % m.actions.length].id
        this.send('act', { key, rev, seat, id })
        // A transport retry cannot commit another decision on this turn.
        this.send('act', { key, rev, seat, id })
      },
    }
    h.connect(socket, { token })
    return socket
  }
  const guests = Array.from({ length: 12 }, () => joinGuest())
  function restart() {
    store.commit(db, h.completed)
    store.close()
    store = openStore(file)
    db = store.data
    h = house(db, new Map())
    for (const [i, old] of guests.entries()) {
      const next = (guests[i] = joinGuest(old.token))
      assert.equal(next.user, old.user)
      assert.deepEqual(next.state.match, old.state.match)
      assert.deepEqual(next.state.season?.sheet, old.state.season?.sheet)
    }
  }
  function records(s, key) {
    s.send('records', { key })
    const req = h.lookups.shift()
    req.send(store.records(req))
    return s.records.rows
  }
  try {
    const [host] = guests
    Object.assign(db.users[host.user], tableArrival('crown'))
    host.send('create', { game: 'crown', mode: 'private', config: { format: 'twelve', edition: 2 } })
    const { key } = host.state.lobby
    for (const s of guests.slice(1)) s.send('join', { code: key })
    host.send('launch', { key })
    const season = () => guests[0].state.season
    const bySeed = (n) => guests.find((s) => s.user === season().members[n - 1].id)
    const balances = [36, 72, 108, 108, 132, 156, 156, 156, 156, 156, 156]
    let contacts = 0
    while (season().phase !== 'complete') {
      const { seq, sheet, waiting, day } = season()
      assert.ok(seq <= 11)
      if (sheet.stage === 'heat' && day > 1) {
        const from = season().members.find((m) => m.alive).seed
        const desk = bySeed(from).state.season.sheet.desk
        const op = desk.peer ? 'swap' : desk.kind
        const to = desk.peer || desk.eligible[0]
        bySeed(from).send('accord', { op, target: to })
        const [offer] = bySeed(to).state.season.sheet.desk.offers
        assert.equal(offer.from, from)
        restart()
        bySeed(to).send('accord', { op: 'accept', offer: offer.id })
        for (const m of season().members.filter((m) => m.alive && ![from, to].includes(m.seed))) {
          const other = bySeed(m.seed).state.season.sheet.desk
          assert.deepEqual(other.offers, [])
          assert.equal(other.signed, null)
          assert.equal(other.report, null)
        }
        if (op === 'swap') {
          contacts++
          const received = bySeed(from).state.season.sheet.desk.report
          assert.equal(received.source, to)
          assert.equal(received.lines.length > 0, true)
          assert.equal(received.facts, undefined)
        } else assert.equal(bySeed(from).state.season.sheet.desk.signed, to)
      }
      const seats = guests.filter((s) => waiting.includes(s.user))
      assert.ok(seats.length)
      for (const s of seats) s.send('ready')
      assert.equal(season().running, true)
      const first = seats.find((s) => s.state.match.actions.length)
      first.play()
      if (seq === 1) {
        assert.ok(first.state.match.sealed)
        for (const s of seats) if (s !== first) assert.equal(s.state.match.sealed == null, true)
      }
      restart()
      for (let i = 0; season().running; i++) {
        assert.ok(i < 120, 'No progress in stage ' + seq)
        for (const s of guests) s.play()
      }
      assert.equal(season().seq, seq + 1)
      assert.equal(
        season().members.reduce((sum, m) => sum + m.pieces, 0),
        balances[seq - 1],
      )
      for (const s of guests) {
        assert.equal(s.state.season.draw, undefined)
        if (s.state.match) s.send('dismiss', { key: s.state.match.key })
      }
    }
    restart()
    assert.equal(contacts, 2)
    assert.equal(guests.filter((s) => s.state.me.pieces === 13).length, 1)
    const earned = season().members.find((m) => m.id === season().winner).seed
    for (const s of guests) s.send('end')
    restart()
    const archive = new Set()
    for (const s of guests) {
      assert.equal(s.state.season, null)
      s.send('seasonBook')
      const { seed, rows, winner } = s.seasonBook
      assert.equal(winner, earned)
      assert.deepEqual(
        new Set(records(s).map((r) => r.id)),
        new Set(rows.flatMap((r) => r.record || [])),
      )
      for (const row of rows) {
        const table = row.tables.find((x) => x.seeds.includes(seed))
        if (!table) {
          assert.equal(row.record, undefined)
          continue
        }
        const [review] = records(s, row.record)
        archive.add(row.record)
        assert.equal(review.seat, table.seeds.indexOf(seed))
        assert.ok(review.events.every((e) => e.seat === review.seat))
        assert.equal(new Set(review.events.map((e) => e.rev)).size, review.events.length)
      }
    }
    for (const s of guests) {
      const keys = s.seasonBook.rows.map((r) => r.record)
      const foreign = [...archive].find((k) => !keys.includes(k))
      assert.deepEqual(records(s, foreign), [])
    }
    assert.deepEqual(Object.keys(db.matches), [])
    assert.deepEqual(Object.keys(db.seasons), [])
  } finally {
    store.close()
  }
})
