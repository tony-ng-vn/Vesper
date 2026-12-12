import { createDelivery } from './stream.js'

// One writer per local house. Confirmations wait for the same-turn commands
// that produced them and any completed reviews to commit together. Preview
// profiles still receive their signed receipts synchronously.
export function commitQueue(store, state, house, deliver) {
  let events = []
  let scheduled = null
  let publication = null
  let count = 0
  let failed

  // With a durable store, compute each ordered protocol delta against a
  // capture-only peer. Its emit method can only enqueue, never acknowledge.
  // One facade per actual connection preserves the delivery cache boundary.
  // If a write fails the entire queue (including this cache) is terminal.
  const peers = store && !deliver ? new WeakMap() : null
  const encode = deliver || createDelivery()
  function hold(socket, name, value) {
    const snapshot =
      !store || name === 'people' || name === 'roster' ? value : structuredClone(value)
    events.push({ socket, name, snapshot })
  }
  function emit(socket, name, value) {
    if (failed) throw failed
    if (!peers) return hold(socket, name, value)
    let peer = peers.get(socket)
    if (!peer) {
      peer = {
        handshake: socket.handshake,
        emit: (event, data) => hold(socket, event, data),
      }
      peers.set(socket, peer)
    }
    encode(peer, name, value)
  }

  function send() {
    const sending = events
    events = []
    for (const { socket, name, snapshot } of sending) {
      if (name === 'replaced') socket.disconnect(true)
      else if (peers) socket.emit(name, snapshot)
      else encode(socket, name, snapshot)
    }
  }

  // Share one fresh position list per burst. Leave the next barrier in
  // place if a game or profile update arrived before this timer fired.
  function roster() {
    if (publication) return
    publication = setTimeout(() => {
      publication = null
      if (failed) return
      house.publish()
      if (!scheduled) send()
    }, 10).unref()
  }

  function flush() {
    if (failed) throw failed
    if (scheduled) clearImmediate(scheduled)
    scheduled = null
    count = 0
    try {
      if (house.changed()) {
        store?.commit(state, house.completed)
        house.completed.length = 0
        house.clean()
      }
      for (const req of house.lookups.splice(0)) req.send(store?.records(req) ?? [])
    } catch (error) {
      // Never continue with in-memory moves after a failed commit. The
      // process must reopen the last verified save before accepting input.
      events = []
      failed = error
      throw error
    }
    send()
  }

  function stage(movement = false) {
    if (failed) throw failed
    // Position-only changes keep their normal tick. A move must never
    // release a pending hand or profile update before its commit.
    if (movement && !scheduled) return send()
    // Read requests form a boundary so a future turn cannot alter a page
    // requested now. Bound the queued work even during a burst of joins.
    if (!store || house.lookups.length || events.length >= 1024 || ++count >= 128) return flush()
    if (!scheduled) scheduled = setImmediate(flush)
  }
  return { emit, stage, flush, roster }
}

export function attachLocal(io, store, vault, house, emptyHouse) {
  const db = store?.data ?? emptyHouse()
  const h = house(db, new Map(), vault, false, () => writer.roster())
  const writer = commitQueue(store, db, h)
  io.on('connection', (socket) => {
    const peer = { emit: (name, value) => writer.emit(socket, name, value) }
    h.connect(peer, socket.handshake.auth)
    writer.stage()
    socket.on('do', (d) => {
      h.receive(peer, d)
      writer.stage(d?.verb === 'move')
    })
    socket.on('disconnect', () => {
      h.disconnect(peer)
      writer.stage()
    })
  })
  setInterval(() => {
    h.tick()
    writer.flush()
  }, 120).unref()
  if (store)
    for (const signal of ['SIGINT', 'SIGTERM'])
      process.once(signal, () => {
        writer.flush()
        store.close()
        process.exit()
      })
}
