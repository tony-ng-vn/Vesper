import { domesticPlaces } from './rest-places.js'
// Each chair is also a real position. The server, actor rig, first-person
// camera and mesh builder all use the same seat centre and orientation.
// Coordinates are world metres, height is relative to the local floor.
import { tables, seatsAt } from './plan.js'
export { seatsAt }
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
export const places = [...tables.flatMap((t) => seatsAt(t.id)), ...domesticPlaces]
const index = new Map(places.map((p) => [p.id, p]))
export const placeById = (id) => index.get(id)
