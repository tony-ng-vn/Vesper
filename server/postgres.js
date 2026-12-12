import { createDelivery } from './stream.js'
// Small private houses share a single serializable game history. Each function
// processes one batch at a time. A row lock orders bots, joins and player moves.
// Private events are addressed to server-generated socket ids, never a client id.
import pg from 'pg'
import { randomUUID } from 'node:crypto'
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
  const local = new Map()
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
  }
  io.on('connection', (socket) => {
    const id = randomUUID()
    local.set(id, socket)
    enqueue(id, 'connect', { token: socket.handshake.auth?.token })
    socket.on('do', (d) => enqueue(id, 'do', d))
    socket.on('disconnect', () => {
      local.delete(id)
      enqueue(id, 'bye')
    })
    pump()
  })
  async function pump() {
    if (working || (!local.size && !queue.length)) return
    working = true
    const tasks = queue.splice(0)
    movement.clear()
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const query = (sql, values) => client.query(sql, values)
      if (!initialized) {
        await query('SELECT pg_advisory_xact_lock(466701731)')
        await query(`CREATE TABLE IF NOT EXISTS vesper_house(id integer PRIMARY KEY, body jsonb NOT NULL);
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
      const db = (await query('SELECT body FROM vesper_house WHERE id=1 FOR UPDATE')).rows[0].body
      const now = Date.now(),
        sockets = new Map(),
        byId = new Map(),
        output = []
      let changed = false
      function peer(id, user) {
        return {
          id,
          user,
          emit(event, value) {
            output.push({ socket: id, event: [event, structuredClone(value)] })
          },
        }
      }
      for (const [user, entry] of Object.entries(db.online || {})) {
        const p = peer(entry.id, user)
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
          const p = peer(id)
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
      if (h.changed() || changed) {
        db.online = Object.fromEntries(
          [...sockets].map(([user, p]) => [
            user,
            { id: p.id, until: db.online?.[user]?.id === p.id ? db.online[user].until : now + 24000 },
          ]),
        )
        await query('UPDATE vesper_house SET body=$1 WHERE id=1', [db])
      }
      for (const row of h.completed)
        await query('INSERT INTO vesper_records VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO NOTHING', [
          row.header.id,
          row.header.ended,
          row.owners,
          row.header,
          row.body,
        ])
      for (const req of h.lookups) {
        const rows = await query(
          'SELECT owners, header' +
            (req.key ? ', body' : '') +
            ' FROM vesper_records WHERE owners @> ARRAY[$1::text] AND ($2::text IS NULL OR id=$2) ORDER BY ended DESC,id DESC LIMIT 16 OFFSET $3',
          [req.user, req.key, req.offset],
        )
        req.send(rows.rows)
      }
      const peers = [...local.keys()]
      const remote = output.filter((m) => !local.has(m.socket))
      if (remote.length)
        await query(
          `INSERT INTO vesper_outbox(socket,event)
        SELECT socket,event FROM jsonb_to_recordset($1::jsonb) AS m(socket uuid,event jsonb)`,
          [JSON.stringify(remote)],
        )
      const events = peers.length
        ? (
            await query(
              `WITH claimed AS (DELETE FROM vesper_outbox WHERE socket=ANY($1::uuid[]) RETURNING *) SELECT socket,event FROM claimed ORDER BY seq`,
              [peers],
            )
          ).rows
        : []
      if (now > nextSweep) {
        await query("DELETE FROM vesper_outbox WHERE added < now()-interval '60 seconds'")
        nextSweep = now + 30000
      }
      await query('COMMIT')
      initialized = true
      for (const {
        socket,
        event: [name, value],
      } of [...events, ...output]) {
        const target = local.get(socket)
        if (!target) continue
        if (name === 'replaced') target.disconnect(true)
        else deliver(target, name, value)
      }
    } catch (e) {
      await client?.query('ROLLBACK').catch(() => {})
      console.error('House transaction failed', e.code || e.name)
      // Reconnect for a fresh committed view. Never replay a gift on an ambiguous commit.
      for (const socket of local.values()) socket.conn.close()
      initialized = false
    } finally {
      client?.release()
      working = false
    }
  }
  setInterval(pump, 125).unref()
}
