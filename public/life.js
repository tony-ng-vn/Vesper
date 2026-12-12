import { domesticPlaces } from './rest-places.js'
// Each chair is also a real position. The server, actor rig, first-person
// camera and mesh builder all use the same seat centre and orientation.
// Coordinates are world metres, height is relative to the local floor.
import { tables } from './plan.js'
export const gestures = [
  { id: 'wave', label: 'Wave' },
  { id: 'nod', label: 'Nod' },
  { id: 'bow', label: 'Bow' },
  { id: 'clap', label: 'Applaud' },
  { id: 'toast', label: 'Raise a glass' },
]
export const refreshments = [
  { id: 'tea', label: 'Jasmine tea' },
  { id: 'coffee', label: 'Black coffee' },
  { id: 'water', label: 'Spring water' },
  { id: 'cake', label: 'Honey cake' },
]
function chairs(t) {
  if (t.id === 'seal') return []
  const hero = t.id === 'crown'
  const seats = [],
    n = hero ? 8 : 4,
    scale = hero ? 1.06 : 0.86
  for (let i = 0; i < n; i++) {
    if (hero && (i === 0 || i === 7)) continue
    const yaw = ((i + 0.5) * Math.PI * 2) / n
    const offset = t.radius + 0.39
    seats.push({
      id: t.id + '-' + i,
      kind: 'chair',
      room: t.room,
      table: t.id,
      label: 'Chair ' + (seats.length + 1),
      scale,
      yaw,
      x: t.x + Math.sin(yaw) * offset,
      z: t.z + Math.cos(yaw) * offset,
      height: scale * 0.698,
    })
  }
  return seats
}
const gameSeats = new Map(tables.map((t) => [t.id, chairs(t)]))
export function seatsAt(id) {
  return gameSeats.get(id) || []
}
export const places = [...tables.flatMap((t) => seatsAt(t.id)), ...domesticPlaces]
const index = new Map(places.map((p) => [p.id, p]))
export const placeById = (id) => index.get(id)
