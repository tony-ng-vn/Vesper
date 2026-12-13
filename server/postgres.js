import { createDelivery } from './stream.js'
// Small private houses share a single serializable game history. Each function
// processes one batch at a time. A row lock orders bots, joins and player moves.
// Private events are addressed to server-generated socket ids, never a client id.
import pg from 'pg'
import { randomUUID } from 'node:crypto'
// The row lock still orders every batch. Reuse only the exact tuple seen in
// a recent committed transaction. Replacements by another worker, a backup
// restore or a legacy writer produce a new tuple. Limit the lifetime well
// below a possible wrap of PostgreSQL's transaction identifiers.
const revision = "tableoid::text || '/' || xmin::text || '/' || ctid::text"
// If no worker has mail, avoid sending every socket UUID on each poll.
// A concurrent commit becomes visible to the next poll, as in DELETE.
// Seeing any pending row falls back to the addressed claim for this cache.
const idle = `SELECT NOT EXISTS(SELECT FROM vesper_outbox) AS empty
  FROM vesper_house WHERE id=1 AND (${revision})=$1`
const lockHouse = `SELECT ${revision} AS stamp,
  CASE WHEN (${revision}) = $1 THEN NULL ELSE body::text END AS snapshot
  FROM vesper_house WHERE id=1 FOR UPDATE`
// Remove one JSONB wrapper in PostgreSQL. An ordered JSON string and a
// legacy JSON array both arrive as the plain text of [event, value].
const packetColumns = "seq,socket,event #>> '{}' AS event"
// A quiet worker still has to collect remote messages. The tuple check
// and DELETE share a snapshot. If the house changed, leave every message
// for the normal locked batch that follows.
const quiet = `WITH same AS (SELECT 1 FROM vesper_house WHERE id=1 AND (${revision})=$1),
  pending AS (DELETE FROM vesper_outbox WHERE socket=ANY($2::uuid[]) AND EXISTS(SELECT FROM same)
    RETURNING ${packetColumns})
  SELECT socket,event FROM same LEFT JOIN pending ON true ORDER BY seq`
function quietUntil(db, now, local) {
  let next = now + 4000
  for (const match of Object.values(db.matches)) {
    if (match.closed) continue
    // A human-only table cannot advance without input until a deadline.
    // Keep the ordinary tick for every bot, auto seat and custom clock.
    if (
      !match.human ||
      match.auto?.length ||
      match.s.expiry ||
      !Number.isFinite(match.deadline) ||
      match.ids.some((id) => !db.users[id])
    )
      return 0
    next = Math.min(next, match.deadline)
  }
  for (const season of Object.values(db.seasons))
    if (Object.keys(season.rejoining || {}).length) return 0
  for (const [id, entry] of Object.entries(db.online || {})) {
    if (db.presence?.[id]?.motion || Object.keys(db.users[id].invitations || {}).length) return 0
    next = Math.min(next, entry.until - (local.has(entry.id) ? 16000 : 0))
  }
  return next
}
// Updating the row and forwarding events normally cost three round trips.
// Local and remote socket sets are disjoint. A single statement can claim
// the local queue, forward to peers and return the newly written revision.
async function exchange(query, peers, remote, text) {
  const values = [peers]
  const steps = [
    `claimed AS (DELETE FROM vesper_outbox WHERE socket=ANY($1::uuid[])
    RETURNING ${packetColumns})`,
  ]
  if (text) {
    steps.push(`saved AS (UPDATE vesper_house SET body=$2 WHERE id=1 RETURNING ${revision} AS stamp)`)
    values.push(text)
  }
  if (remote.length) {
    const part = values.length + 1
    // Keep JSON packets together. JSON.stringify escapes every embedded
    // newline, so one separator always advances exactly one socket and
    // one ordering flag. The arrays and payload are bound parameters.
    values.push(
      remote.map((m) => m.socket),
      remote.map((m) => !!m.ordered),
      remote.map(({ event }) => (typeof event === 'string' ? event : JSON.stringify(event))).join('\n'),
    )
    // Capable recipients decode JSON text. Older peers still receive a
    // normal JSONB array, including any public roster addressed to them.
    steps.push(`sent AS (INSERT INTO vesper_outbox(socket,event)
      SELECT socket, CASE WHEN ordered THEN to_jsonb(packet) ELSE packet::jsonb END
      FROM unnest($${part}::uuid[], $${part + 1}::boolean[],
        string_to_array($${part + 2}::text, E'\\n')) WITH ORDINALITY AS m(socket,ordered,packet,ord)
      ORDER BY ord)`)
  }
  const stamp = text ? '(SELECT stamp FROM saved)' : 'NULL'
  const { rows } = await query(
    `WITH ${steps.join(',')}
    SELECT version.stamp,socket,event FROM (SELECT ${stamp} AS stamp) version
    LEFT JOIN claimed ON true ORDER BY seq`,
    values,
  )
  return { stamp: rows[0].stamp, events: rows[0].socket ? rows : [] }
}
// Keep all results under the same house transaction. The slot identifies
// the requesting socket callback, never a seat selected by the browser.
// Detail lookups check membership before fetching any private move body.
async function archive(query, completed, lookups) {
  if (completed.length)
    await query(
      `INSERT INTO vesper_records(id,ended,owners,header,body)
      SELECT header->>'id',(header->>'ended')::bigint,owners,header,body
      FROM json_to_recordset($1::json) AS r(owners text[],header jsonb,body jsonb)
      ON CONFLICT(id) DO NOTHING`,
      [JSON.stringify(completed)],
    )
  if (!lookups.length) return
  const responses = lookups.map(() => []),
    details = [],
    pages = []
  lookups.forEach(({ user, key, offset }, slot) => {
    if (key) details.push({ slot, guest: user, requested: key })
    else pages.push({ slot, guest: user, skiprows: offset })
  })
  if (details.length) {
    const { rows } = await query(
      `SELECT q.slot,r.owners,r.header,r.body
      FROM json_to_recordset($1::json) AS q(slot int,guest text,requested text)
      JOIN vesper_records r ON r.id=q.requested AND r.owners @> ARRAY[q.guest]`,
      [JSON.stringify(details)],
    )
    for (const { slot, ...row } of rows) responses[slot].push(row)
  }
  if (pages.length) {
    const { rows } = await query(
      `SELECT q.slot,r.owners,r.header
      FROM json_to_recordset($1::json) AS q(slot int,guest text,skiprows int)
      CROSS JOIN LATERAL (SELECT id,ended,owners,header FROM vesper_records
        WHERE owners @> ARRAY[q.guest]
        ORDER BY ended DESC,id DESC LIMIT 16 OFFSET q.skiprows) r
      ORDER BY q.slot,r.ended DESC,r.id DESC`,
      [JSON.stringify(pages)],
    )
    for (const { slot, ...row } of rows) responses[slot].push(row)
  }
  lookups.forEach((req, slot) => req.send(responses[slot]))
}
export function attachDatabase(io, house, emptyHouse) {
  const deliver = createDelivery()
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
  })
  pool.on('error', (e) => console.error('Database connection lost', e.code))
  let initialized = false,
    working = false,
    queue = [],
    nextSweep = 0
  const local = new Map(),
    worker = randomUUID()
  // Optional on a direct, session-persistent PostgreSQL connection.
  // The empty notification is a hint. Socket ownership, row locks and the
  // periodic poll remain authoritative if a notice is late or lost.
  let alert = process.env.VESPER_PG_WAKE === '1'
  const listeners = new WeakSet()
  function disableAlerts(error) {
    alert = false
    console.warn('Using periodic PostgreSQL delivery', error.code || error.name)
  }
  function recipients() {
    return [...local.keys(), worker]
  }
  function sendOne(socket, name, value) {
    const target = local.get(socket)
    if (!target) return
    if (name === 'replaced') target.disconnect(true)
    else deliver(target, name, value)
  }
  function dispatchCommitted(messages) {
    for (const { socket, event } of messages) {
      if (socket !== worker && !local.has(socket)) continue
      const [name, value] = typeof event === 'string' ? JSON.parse(event) : event
      if (socket === worker && name === 'roster') {
        for (const id of value.to) sendOne(id, 'people', value.people)
      } else sendOne(socket, name, value)
    }
  }
  let cache,
    scheduled = false,
    urgent = false
  // Movement stays coalesced on the fixed poll. Decisions, invitations and
  // history lookups can run as soon as the prior transaction has settled.
  function wake() {
    urgent = true
    if (working || scheduled) return
    scheduled = true
    setImmediate(() => {
      scheduled = false
      if (urgent) pump()
    })
  }
  // A single broadcast of the last position per socket is enough for each
  // 125 ms batch. Preserve every command boundary so a walk followed by a
  // chat or seating request observes the correct location.
  const movement = new Map()
  const enqueue = (id, event, body) => {
    const moving = event === 'do' && body?.verb === 'move'
    const prior = movement.get(id)
    if (moving && prior && prior.body.owner === body.owner) {
      if ([body.x, body.z, body.yaw].every(Number.isFinite)) prior.body = body
      return
    }
    if (event === 'do' && queue.length >= 1000) {
      // Break a saturated connection rather than silently swallowing a
      // decision. Only a still-legal, revision-scoped turn may be retried.
      const socket = local.get(id)
      socket?.emit('notice', 'House is busy. Reconnecting to confirm the table.')
      socket?.conn.close()
      return
    }
    const item = { id, event, body }
    if (moving) movement.set(id, item)
    else movement.clear()
    queue.push(item)
    if (!moving) wake()
  }
  io.on('connection', (socket) => {
    const id = randomUUID()
    local.set(id, socket)
    const { token, book } = socket.handshake.auth || {}
    enqueue(id, 'connect', { token, book: typeof book === 'string' ? book.slice(0, 64) : undefined })
    socket.on('do', (d) => enqueue(id, 'do', d))
    socket.on('disconnect', () => {
      local.delete(id)
      enqueue(id, 'bye')
    })
  })
  async function pump() {
    if (working || (!local.size && !queue.length)) return
    working = true
    urgent = false
    const tasks = queue.splice(0)
    movement.clear()
    let client
    try {
      client = await pool.connect()
      const query = (sql, values) => client.query(sql, values)
      if (alert && !listeners.has(client)) {
        try {
          const inbox = 'vesper_mail_' + worker
          await query('LISTEN ' + pg.escapeIdentifier(inbox))
          listeners.add(client)
          client.on('notification', ({ channel }) => {
            if (alert && local.size && !queue.length && channel === inbox) wake()
          })
        } catch (error) {
          disableAlerts(error)
        }
      }
      const valid = cache?.client === client && cache.until > Date.now()
      if (!tasks.length && valid && cache.quiet > Date.now()) {
        if (!cache.pending) {
          const { rows } = await query(idle, [cache.stamp])
          if (rows[0]?.empty) return
          // An obsolete revision still requires a locked refresh below.
          cache.pending = rows.length > 0
        }
        if (cache.pending) {
          const { rows } = await query(quiet, [cache.stamp, recipients()])
          if (rows.length) {
            if (rows[0].socket) dispatchCommitted(rows)
            return
          }
        }
      }
      await client.query('BEGIN')
      if (!initialized) {
        await query('SELECT pg_advisory_xact_lock(466701731)')
        await query(`CREATE TABLE IF NOT EXISTS vesper_house(id integer PRIMARY KEY, body json NOT NULL);
          CREATE TABLE IF NOT EXISTS vesper_records(id text PRIMARY KEY, ended bigint NOT NULL, owners text[] NOT NULL, header jsonb NOT NULL, body jsonb NOT NULL);
          CREATE INDEX IF NOT EXISTS vesper_records_time ON vesper_records(ended DESC);
          CREATE INDEX IF NOT EXISTS vesper_records_owners ON vesper_records USING gin(owners);
          CREATE TABLE IF NOT EXISTS vesper_outbox(seq bigserial PRIMARY KEY, socket uuid NOT NULL, event jsonb NOT NULL, added timestamptz DEFAULT now());
          CREATE INDEX IF NOT EXISTS vesper_recipient ON vesper_outbox(socket);`)
        // CREATE INDEX IF NOT EXISTS still locks the outbox. Even a no-op
        // INSERT ON CONFLICT can wait on the house row's current writer.
        // Release every DDL lock before either inserting or locking that row
        // so cold starts never reverse a live worker's house → outbox order.
        await query('COMMIT')
        await query('BEGIN')
        await query('INSERT INTO vesper_house VALUES(1,$1) ON CONFLICT DO NOTHING', [emptyHouse()])
      }
      const locked = (await query(lockHouse, [valid ? cache.stamp : null])).rows[0]
      // Commands queued during a connection or row-lock wait can use the
      // same locked revision. Never wait to fill a batch. Bound additional
      // work for the next writer and keep the original arrival order.
      if (tasks.length < 128 && queue.length) {
        tasks.push(...queue.splice(0, 128 - tasks.length))
        movement.clear()
        if (!queue.length) urgent = false
      }
      let saved =
        locked.snapshot == null
          ? cache
          : { stamp: locked.stamp, text: locked.snapshot, until: Date.now() + 24000 }
      // Never reuse a live JS object. Failed requests, rejected inputs and
      // incomplete transactions cannot silently change a future game.
      const db = JSON.parse(saved.text)
      const now = Date.now(),
        sockets = new Map(),
        byId = new Map(),
        output = []
      let changed = false
      // One immutable public snapshot per receiving worker. Keep the exact
      // socket IDs, so a later arrival or replacement cannot inherit earlier
      // messages. Workers from older versions keep individual deliveries.
      const rosters = new WeakMap()
      const alerts = alert ? new Set() : null
      function peer(id, user, owner) {
        return {
          id,
          user,
          owner,
          emit(event, value) {
            if (event === 'people' && owner) {
              // publish() builds fresh public projections after the last
              // command. Keep that snapshot, never a live player object.
              let groups = rosters.get(value)
              if (!groups) rosters.set(value, (groups = new Map()))
              let group = groups.get(owner)
              if (!group) {
                group = { to: [], people: value }
                groups.set(owner, group)
                // One socket advertising ordered JSON identifies the
                // exact receiving worker as a text-capable reader.
                output.push({ socket: owner, event: ['roster', group], ordered: ordered.has(id) })
              }
              group.to.push(id)
              return
            }
            // Keep movement broadcasts on their normal coalescing interval.
            if (owner && owner !== worker) alerts?.add(owner)
            // Capture now, before another command mutates this guest's
            // hand. The owner decodes in sequence after a successful commit.
            output.push({
              socket: id,
              event: JSON.stringify([event, value]),
              ordered: event === 'state' && ordered.has(id),
            })
          },
        }
      }
      // Only the receiving server advertises capability, on its exact
      // socket lease. A legacy writer may drop it and safely send arrays.
      const ordered = new Set()
      for (const [user, entry] of Object.entries(db.online || {})) {
        if (entry.ordered === true) ordered.add(entry.id)
        const p = peer(entry.id, user, local.has(entry.id) ? worker : entry.owner)
        sockets.set(user, p)
        byId.set(entry.id, p)
        if (local.has(entry.id) && entry.until < now + 16000) {
          entry.until = now + 24000
          changed = true
        }
      }
      const h = house(db, sockets, null, true)
      for (const [user, entry] of Object.entries(db.online || {})) {
        if (entry.until <= now) {
          h.disconnect(sockets.get(user))
          changed = true
        }
      }
      for (const { id, event, body } of tasks) {
        if (event === 'connect') {
          changed = true
          const p = peer(id, undefined, worker)
          byId.set(id, p)
          h.connect(p, body)
        } else if (byId.has(id)) {
          const p = byId.get(id)
          if (event === 'do') h.receive(p, body)
          else {
            changed = true
            h.disconnect(p)
          }
        }
      }
      h.tick()
      h.publish()
      let text
      if (h.changed() || changed) {
        db.online = Object.fromEntries(
          [...sockets].map(([user, p]) => [
            user,
            {
              id: p.id,
              owner: p.owner,
              ordered: local.has(p.id) || ordered.has(p.id) || undefined,
              // Renew local guests together on a write we already owe.
              // Another worker's guests must still expire after a crash.
              until:
                !local.has(p.id) && db.online?.[user]?.id === p.id
                  ? db.online[user].until
                  : now + 24000,
            },
          ]),
        )
        text = JSON.stringify(db)
      }
      if (h.completed.length || h.lookups.length) await archive(query, h.completed, h.lookups)
      const peers = recipients()
      const remote = output.filter((m) => m.socket !== worker && !local.has(m.socket))
      const { stamp, events } = await exchange(query, peers, remote, text)
      if (text) saved = { stamp, text, until: Date.now() + 24000 }
      if (now > nextSweep) {
        await query("DELETE FROM vesper_outbox WHERE added < now()-interval '60 seconds'")
        nextSweep = now + 30000
      }
      await query('COMMIT')
      cache = local.size
        ? { ...saved, client, quiet: Math.min(nextSweep, quietUntil(db, now, local)) }
        : undefined
      initialized = true
      dispatchCommitted(events)
      dispatchCommitted(output)
      // Never make a game commit depend on notification queue capacity.
      if (alerts?.size)
        await query(
          "SELECT pg_notify('vesper_mail_' || id::text, '') FROM unnest($1::uuid[]) AS t(id)",
          [[...alerts]],
        ).catch(disableAlerts)
    } catch (e) {
      await client?.query('ROLLBACK').catch(() => {})
      console.error('House transaction failed', e.code || e.name)
      // Reconnect for a fresh committed view. Never replay a gift on an ambiguous commit.
      for (const socket of local.values()) socket.conn.close()
      initialized = false
      cache = undefined
    } finally {
      client?.release()
      working = false
      if (urgent) wake()
    }
  }
  setInterval(pump, 125).unref()
}
