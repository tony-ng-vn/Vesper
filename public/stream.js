import { memoryPairs } from './scoring.js'

// Socket.IO preserves order within a connection. Every new connection gets
// full snapshots first, including after an interrupted turn or a deployment.
export const wire = 7

// The hint lives only for the page that installed this exact catalogue.
// Clearing stale entries also handles a deployment that removed a game.
export const bookFormat = 'b1:'
export function installCatalog(games, auth, { catalog, book, edition }) {
  if (!catalog && !book) return
  const list =
    catalog ||
    book.rows.map(([id, name, genre, location, parts, flags]) => ({
      id,
      name,
      genre,
      setting: { ...book.settings[location] },
      rules: parts.map((p) => (typeof p === 'number' ? book.phrases[p] : p)).join(' '),
      ...flags,
    }))
  for (const id of Object.keys(games)) delete games[id]
  for (const game of list) games[game.id] = game
  auth.book = edition || bookFormat
}

export function onStream(socket, dispatch) {
  let people, state
  socket.on('welcome', () => {
    people = state = undefined
  })
  socket.on('people', (next) => dispatch('people', (people = next)))
  socket.on('state', (next) => dispatch('state', (state = next)))
  socket.on('roster', (changes) => {
    // Peer audio and seat feedback compare the previous roster with the new one.
    const next = people.slice()
    for (const change of changes) {
      const [index, x, z, yaw] = change
      // Membership uses [first, removedCount, insertedGuests]. Following
      // movements are indexed *after* that edit, including a middle leave.
      if (change.length === 3) next.splice(index, x, ...z)
      else next[index] = change.length === 2 ? { ...next[index], ...x } : { ...next[index], x, z, yaw }
    }
    dispatch('people', (people = next))
  })

  socket.on('update', ({ board, deal, profile, ...fields }) => {
    if (board) {
      const { rows, envelope, ...patch } = board
      const before = state.season
      const season = (fields.season = { ...before, ...patch })
      if (rows) {
        season.tables = before.tables.slice()
        for (const [index, row] of rows) season.tables[index] = row
      }
      if (envelope) season.sheet = { ...before.sheet, ...envelope }
      for (const name of ['ready', 'waiting', 'online'])
        if (patch[name]?.length)
          season[name] = patch[name].map((id) => (typeof id === 'number' ? season.members[id].id : id))
    }
    if (deal) {
      fields.match = { ...state.match, ...deal }
      if (deal.actions === 'pairs') fields.match.actions = memoryPairs()
    }
    if (profile) fields.me = { ...state.me, ...profile }
    dispatch('state', (state = { ...state, ...fields }))
  })
}
