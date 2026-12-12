// Socket.IO preserves order within a connection. Every new connection gets
// full snapshots first, including after an interrupted turn or a deployment.
export const wire = 2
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
      next[index] = change.length === 2 ? x : { ...people[index], x, z, yaw }
    }
    dispatch('people', (people = next))
  })
  socket.on('update', (fields) => dispatch('state', (state = { ...state, ...fields })))
}
