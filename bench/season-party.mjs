// Full human-seat seasons through the shipping socket and persistence paths.
// The other guests are stationary witnesses to public occupancy changes.
// Only an ephemeral loopback server created by withHouse can be targeted.
import { io } from 'socket.io-client'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { delay, repeat, root, save, withHouse as ordinaryHouse } from './local.mjs'
const withHouse =
  process.env.STORAGE_PROFILE === '1' ? (await import('./storage-local.mjs')).withHouse : ordinaryHouse
const { onStream, wire } = await import(join(root, 'public/stream.js'))
const { tableArrival } = await import(join(root, 'public/plan.js'))
const size = +(process.env.GUESTS || 100)
const tables = +(process.env.SEASONS || Math.floor(size / 12))
assert.ok(
  Number.isInteger(size) &&
    Number.isInteger(tables) &&
    tables >= 1 &&
    size <= 100 &&
    tables * 12 <= size,
)

// Keep the ordinary single-server and SQLite harnesses independent of
// PostgreSQL setup, even in a shell with other profiling variables set.
const meter =
  process.env.STORAGE_PROFILE === '1' &&
  process.env.STORAGE_PG_WORKERS === '2' &&
  process.env.STORAGE_METER === '1'
    ? await import('./storage-returns.mjs')
    : null
const returning = meter && process.env.WARM === '1' ? await meter.prior(tables, root) : []
const now = () => performance.now()
const quantiles = (times) => {
  const ordered = [...times].sort((a, b) => a - b)
  const at = (p) => Math.round(100 * ordered[Math.ceil(ordered.length * p) - 1]) / 100
  return { n: times.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) }
}
async function visit(conn) {
  const errors = [],
    response = [],
    chapters = [],
    guests = [],
    matches = new Set()
  const count = { deals: 0, exchanges: 0, reviews: 0, denied: 0, acts: 0, duplicates: 0 }
  async function wait(reason, test, details) {
    const until = now() + 55000
    while (!test()) {
      if (errors.length) throw Error(errors.slice(0, 3).join('; '))
      if (now() > until) throw Error('Stalled on ' + reason + ' ' + JSON.stringify(details?.()))
      await delay(5)
    }
  }
  function joinHouse(i) {
    const socket = io(conn.url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: returning[i] ? { wire, token: returning[i].token } : { wire },
    })
    const g = {
      i,
      socket,
      states: 0,
      send(verb, body = {}) {
        const { me, season } = g.state
        const { key, seq, phase, day } = season || {}
        socket.emit('do', { owner: me.id, verb, key, seq, phase, day, ...body })
      },
    }
    onStream(socket, (label, data) => {
      if (label === 'people') {
        g.roster = data
        return
      }
      if (label !== 'state') return
      g.state = data
      g.states++
      const { match: m, season: t } = data
      if (t && (t.draw || t.matches || t.sheet?.desk?.report?.facts))
        errors.push('Unprojected season data')
      if (m && (m.prepared || m.recalled || m.pending || m.scout?.facts))
        errors.push('Unprojected match data')
      if (
        g.pending &&
        (!m || m.key !== g.pending.key || m.rev !== g.pending.rev || !m.play || m.over)
      ) {
        response.push(now() - g.pending.time)
        g.pending = null
      }
    })
    for (const k of ['records', 'seasonBook'])
      socket.on(k, (value) => {
        g[k] = value
      })
    for (const k of ['notice', 'connect_error', 'disconnect'])
      socket.on(k, (v) => {
        if (k === 'notice' && v.startsWith('Invitation sent to ')) return
        if (!g.closed) errors.push(i + ' ' + k + ' ' + v)
      })
    return g
  }
  try {
    for (let i = 0; i < size; i++) guests.push(joinHouse(i))
    await wait('arrivals', () => guests.every((g) => g.state && g.roster?.length === size))
    await conn.quiet()
    conn.mark('admission')
    for (const [i, old] of returning.entries()) {
      const me = guests[i].state.me
      assert.equal(me.id, old.id)
      assert.equal(me.pieces, old.pieces)
      assert.equal(me.hasBook, true)
      assert.equal(me.lastBook, undefined)
      assert.equal(me.bookRef, undefined)
    }
    const house = Array.from({ length: tables }, (_, j) => guests.slice(12 * j, 12 * j + 12))
    const outside = guests.slice(12 * tables)
    const captains = house.map(([g]) => g)
    for (const [i, host] of captains.entries()) {
      host.send('move', tableArrival('crown'))
      host.send('create', {
        game: 'crown',
        mode: 'private',
        config: { format: 'twelve', edition: 1 + (i % 3) },
      })
    }
    await wait('private lobbies', () => captains.every((g) => g.state.lobby))
    for (const [host, invitee] of house)
      host.send('invite', { key: host.state.lobby.key, to: invitee.state.me.id })
    await wait('invitations', () => house.every(([_, g]) => g.state.invitations.length))
    for (const [host, ...rest] of house) {
      const code = host.state.lobby.key
      const invite = rest[0].state.invitations[0]
      assert.equal(invite.key, code)
      assert.equal(invite.capacity, 12)
      for (const [j, g] of rest.entries()) g.send('join', { code, invited: j === 0 })
    }
    await wait('seating', () => captains.every((g) => g.state.lobby.ids.length === 12))
    for (const g of captains) g.send('launch', { key: g.state.lobby.key })
    await wait('season', () => house.every((team) => team.every((g) => g.state.season?.seq === 1)))
    await conn.quiet()
    conn.mark('invitations')
    const base = outside.map((g) => g.states)
    async function season(team) {
      const { key, config } = team[0].state.season
      const completion = () => team.every((g) => g.state.season.phase === 'complete')
      const bySeat = (n) => team.find((g) => g.state.me.id === team[0].state.season.members[n - 1].id)
      for (let step = 1; !completion(); step++) {
        assert.ok(step <= 11)
        const start = now()
        const first = team.find((g) => g.state.season.sheet.desk?.eligible.length)
        if (first) {
          for (const swap of [true, false]) {
            const desk = first.state.season.sheet.desk
            const target = swap ? desk.peer : desk.eligible[0]
            if (!target) continue
            const peer = bySeat(target)
            first.send('accord', { op: swap ? 'swap' : desk.kind, target })
            await wait('proposal', () => peer.state.season.sheet.desk.offers.length > 0)
            const offer = peer.state.season.sheet.desk.offers[0]
            for (const g of team)
              if (g !== first && g !== peer)
                assert.equal(g.state.season.sheet.desk?.offers.length || 0, 0)
            peer.send('accord', { op: 'accept', offer: offer.id })
            await wait('signed', () =>
              [first, peer].every((g) => g.state.season.sheet.desk[swap ? 'report' : 'signed']),
            )
            if (swap) count.exchanges++
            else count.deals++
          }
        }
        for (const g of team) {
          assert.equal(g.state.season.key, key)
          assert.equal(g.state.season.seq, step)
          g.send('ready')
        }
        const evidence = () =>
          team.map(({ state: { match: m, season: t } }) => [
            t.seq,
            t.running,
            m?.id,
            m?.rev,
            m?.play,
            m?.over,
          ])
        await wait(
          'round ' + step,
          () => {
            let done = true
            for (const g of team) {
              const { match: m, season: t } = g.state
              if (!m && t.seq > step) continue
              done = false
              if (!m) continue
              matches.add(m.key)
              if (m.over && g.dismissed !== m.key) {
                g.dismissed = m.key
                g.send('dismiss', { key: m.key })
              } else if (m.play && !g.pending && !m.over) {
                const id = m.actions[(m.seat + m.rev + g.i) % m.actions.length].id
                const cmd = { key: m.key, seat: m.seat, rev: m.rev, id }
                g.pending = { ...cmd, time: now() }
                g.send('act', cmd)
                if (++count.acts % 17 === 0) {
                  g.send('act', cmd)
                  count.duplicates++
                }
              }
            }
            return done
          },
          evidence,
        )
        chapters.push({ edition: config.edition, step, ms: Math.round(now() - start) })
      }
      const winner = team[0].state.season.winner
      assert.ok(winner)
      assert.equal(
        team.filter((g) => g.state.me.pieces === 10 + (returning[g.i]?.pieces ?? 3)).length,
        1,
      )
      assert.ok(
        team.every(
          (g) =>
            g.state.me.pieces === (g.state.me.id === winner ? 10 : 0) + (returning[g.i]?.pieces ?? 3),
        ),
      )
    }
    await Promise.all(house.map(season))
    await conn.quiet()
    conn.mark('competition')
    const idleUpdates = outside.reduce((n, g, i) => n + g.states - base[i], 0)
    if (process.env.STRICT) assert.equal(idleUpdates, 0)
    for (const g of house.flat()) g.send('end')
    await wait('return', () =>
      guests.every((g) => !g.state.season && !g.state.match && g.roster.every((p) => !p.busy)),
    )
    for (const g of house.flat()) g.send('seasonBook')
    await wait('archives', () => house.flat().every((g) => g.seasonBook))
    for (const g of house.flat()) {
      assert.equal(g.seasonBook.owner, g.state.me.id)
      assert.ok([10, 11].includes(g.seasonBook.rows.length))
      if (meter) {
        const finals = g.seasonBook.rows.filter((r) => r.gallery)
        assert.ok(finals.length >= 2)
        for (const row of finals) assert.deepEqual(row.gallery.at(-1).slice(0, 2), row.tables[0].score)
      }
      g.send('records', { key: g.seasonBook.rows[0].record })
    }
    await wait('reviews', () => house.flat().every((g) => g.records))
    for (const team of house) {
      const own = team[0].seasonBook.rows[0].record
      for (const g of team) {
        assert.equal(g.records.rows.length, 1)
        assert.equal(g.records.rows[0].id, g.seasonBook.rows[0].record)
        count.reviews++
      }
      const other = team.find((g) => g.seasonBook.rows[0].record !== own)
      other.records = null
      other.send('records', { key: own })
      await wait('denial', () => other.records)
      assert.deepEqual(other.records.rows, [])
      count.denied++
    }
    await conn.quiet()
    conn.mark('archives')
    assert.deepEqual(errors, [])
    assert.equal(count.acts, response.length)
    return {
      size,
      tables,
      matches: matches.size,
      ...count,
      idleUpdates,
      response: quantiles(response),
      ...(meter && { responseMs: response.map((t) => Math.round(t * 100) / 100) }),
      chapters,
      phases: conn.phases,
      total: conn.snapshot(),
      errors,
    }
  } finally {
    for (const g of guests) {
      g.closed = true
      g.socket.close()
    }
  }
}
for (let i = 0; i < repeat; i++) {
  const result = await withHouse(visit)
  if (meter) result.audit = await meter.auditBooks(result, root)
  await save('season-party-' + size + '-' + tables + '-' + i, result)
  const { chapters, responseMs, ...short } = result
  console.log(JSON.stringify(short))
}
