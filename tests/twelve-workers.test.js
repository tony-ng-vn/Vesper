// Run with bash tests/storage-check.sh twelve. The wrapper creates an
// isolated cluster and removes only its own files after both workers stop.
import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { io } from 'socket.io-client'
import { wire, onStream } from '../public/stream.js'
import { tableArrival } from '../public/plan.js'
import { servers, until } from './continuity-fixture.js'

test(
  'Two PostgreSQL workers preserve twelve credentials, a sealed rank and a private contract through crashes',
  {
    skip: !process.env.TEST_DATABASE_URL || process.env.VESPER_TWELVE_PG !== '1',
    timeout: 180000,
  },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL)
    assert.equal(url.hostname, 'localhost')
    assert.equal(url.username, 'bench')
    assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
    assert.match(dirname(tmpdir()), /\/vesper-pg\.[a-zA-Z0-9]+$/)
    const start = servers(t, 'pg')
    const workers = [await start(), await start()]
    const guests = []
    const links = []
    async function connect(index, token) {
      assert.match(workers[index % 2].url, /^http:\/\/127\.0\.0\.1:\d+$/)
      const peer = io(workers[index % 2].url, {
        auth: { token, wire },
        forceNew: true,
        transports: ['websocket'],
        reconnection: false,
        autoConnect: false,
      })
      links.push(peer)
      onStream(peer, (event, data) => {
        if (event === 'state') peer.state = data
      })
      peer.on('welcome', (w) => {
        peer.token = w.token
      })
      peer.on('seasonBook', (book) => {
        peer.book = book
      })
      peer.on('records', (data) => {
        peer.records = data
      })
      peer.sendCommand = (verb, body = {}) => {
        const { key, day, phase, seq } = peer.state.season || {}
        peer.emit('do', { verb, owner: peer.state.me.id, key, day, phase, seq, ...body })
      }
      let failure
      peer.once('connect_error', (error) => {
        failure = error
      })
      peer.connect()
      await until(() => peer.state || failure)
      if (failure) throw failure
      return peer
    }
    const barrier = (fn) => until(() => guests.every((p) => fn(p.state)))
    async function replaceWorker(index) {
      await workers[index].crash()
      workers[index] = await start()
      await Promise.all(
        guests.map(async (old, k) => {
          if (k % 2 !== index) return
          const peer = await connect(k, old.token)
          assert.equal(peer.state.me.id, old.state.me.id)
          assert.equal(peer.state.season.seq, old.state.season.seq)
          assert.deepEqual(peer.state.match, old.state.match)
          assert.deepEqual(peer.state.season.sheet.desk, old.state.season.sheet.desk)
          guests[k] = peer
        }),
      )
      await barrier((s) => s.season.online.length === 12)
    }
    try {
      guests.push(...(await Promise.all(Array.from({ length: 12 }, (_, i) => connect(i)))))
      const [host] = guests
      host.sendCommand('move', tableArrival('crown'))
      host.sendCommand('create', {
        game: 'crown',
        mode: 'private',
        config: { format: 'twelve', edition: 3 },
      })
      await until(() => host.state.lobby)
      const { key } = host.state.lobby
      for (const s of guests.slice(1)) s.sendCommand('join', { code: key })
      await barrier((s) => s.lobby?.names.length === 12)
      host.sendCommand('launch', { key })
      await barrier((s) => s.season?.waiting.length === 12)
      const turns = new Set()
      const current = () => guests[0].state.season
      const seat = (p) => current().members.find((a) => a.id === p.state.me.id).seed
      let partner
      while (current().phase !== 'complete') {
        const { seq, day, sheet, waiting } = current()
        assert.ok(seq <= 11)
        if (day === 4 && sheet.stage === 'heat') {
          const active = guests.filter((p) => waiting.includes(p.state.me.id))
          const from = active[0]
          const to = active.find((p) => guests.indexOf(p) % 2 !== guests.indexOf(from) % 2)
          partner = [seat(from), seat(to)]
          from.sendCommand('accord', { op: 'partner', target: partner[1] })
          await until(() => to.state.season.sheet.desk.offers.length === 1)
          const [offer] = to.state.season.sheet.desk.offers
          to.sendCommand('accord', { op: 'accept', offer: offer.id })
          await until(
            () =>
              from.state.season.sheet.desk.signed === partner[1] &&
              to.state.season.sheet.desk.signed === partner[0],
          )
          await replaceWorker(1)
          for (const s of guests)
            if (!partner.includes(seat(s))) assert.ok(!s.state.season.sheet.desk?.signed)
        }
        for (const s of guests) if (waiting.includes(s.state.me.id)) s.sendCommand('ready')
        await barrier((s) => s.season.running)
        if (day === 4 && sheet.stage === 'heat')
          assert.ok(current().sheet.teams.some((team) => partner.every((seed) => team.includes(seed))))
        if (day === 5 && sheet.stage === 'heat')
          assert.ok(current().sheet.pairs.some((team) => partner.every((seed) => team.includes(seed))))
        function act(s) {
          if (s.state.season.seq !== seq) return
          const m = s.state.match
          if (!m?.actions.length) return
          const { key, rev, seat } = m
          const turn = [key, rev, seat].join('/')
          if (turns.has(turn)) return
          turns.add(turn)
          const id = m.actions[(seat + rev) % m.actions.length].id
          s.sendCommand('act', { key, rev, seat, id })
          s.sendCommand('act', { key, rev, seat, id })
        }
        if (seq === 1) {
          act(host)
          await until(() => host.state.match.sealed)
          await replaceWorker(0)
          assert.ok(guests[0].state.match.sealed)
          for (const peer of guests.slice(1)) assert.ok(peer.state.match.sealed == null)
        }
        const end = Date.now() + 25000
        while (guests.some((s) => s.state.season.seq === seq)) {
          assert.ok(Date.now() < end, 'Stalled at stage ' + seq)
          for (const s of guests) act(s)
          await delay(15)
        }
        for (const peer of guests)
          if (peer.state.match) {
            assert.equal(peer.state.match.over, true)
            peer.sendCommand('dismiss', { key: peer.state.match.key })
          }
        await barrier((s) => !s.match && s.season.seq === seq + 1)
      }
      assert.equal(guests.filter((s) => s.state.me.pieces === 13).length, 1)
      for (const peer of guests) peer.sendCommand('end')
      await barrier((s) => !s.season)
      for (const peer of guests) {
        peer.sendCommand('seasonBook')
        peer.sendCommand('records')
      }
      await until(() => guests.every((s) => s.book && s.records))
      let decisions = 0
      const all = new Set()
      for (const peer of guests) {
        assert.equal(peer.book.owner, peer.state.me.id)
        assert.equal(peer.book.active, false)
        const owned = new Set(peer.book.rows.flatMap((r) => r.record || []))
        assert.deepEqual(new Set(peer.records.rows.map((r) => r.id)), owned)
        for (const id of owned) all.add(id)
        decisions += Object.values(peer.state.me.ledger).reduce((sum, row) => sum + row.moves, 0)
      }
      assert.equal(turns.size, decisions)
      for (const peer of guests) {
        const foreign = [...all].find((id) => !peer.book.rows.some((r) => r.record === id))
        peer.sendCommand('records', { key: foreign })
        await until(() => peer.records.key === foreign)
        assert.deepEqual(peer.records.rows, [])
      }
      t.diagnostic(
        [
          all.size + ' tables',
          turns.size + ' accepted decisions',
          guests[0].book.rows.length + ' stages',
        ].join(', '),
      )
    } finally {
      for (const client of links) client.disconnect()
    }
  },
)
