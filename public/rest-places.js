// Pivots on the actual upholstery, in world metres. The standard game chairs
// are registered separately, including those in the Library and Council.
import { room } from './plan.js'

export const domesticPlaces = []
function add(id, kind, label, roomId, x, z, yaw, height) {
  const origin = room(roomId)
  domesticPlaces.push({
    id,
    kind,
    label,
    room: roomId,
    x: origin.x + x,
    z: origin.z + z,
    yaw,
    height,
  })
}

// The hand-set throws have different offsets on each bed. These are the
// measured heights at the eight cushion pivots, including the stitched trim.
const covers = [0.9722, 0.9752, 0.9687, 0.9747, 0.9738, 0.9855, 0.9725, 0.965]
let sofa = 0,
  bed = 0,
  chair = 0
for (const side of [-1, 1]) {
  const forward = side > 0 ? 0 : Math.PI
  // The front of each padded bench sits 0.735 m from the back frame.
  // Offset the outer places slightly inwards, away from the loose pillows.
  for (const pad of [-1, 0, 1]) {
    sofa++
    add(
      'sofa-' + sofa,
      'sofa',
      'Sofa · ' + sofa,
      'home',
      -6 + pad * 1.73,
      5.6 + side * (2.17 - 0.43),
      forward,
      pad === 0 ? 0.756 : 0.7542,
    )
  }
  // Each canopy covers a pair of mattresses. Sit at the inner corner of
  // the folded throw and turn toes away from the travelling trunks.
  for (const bay of [-1, 1])
    for (const half of [-1, 1]) {
      bed++
      add(
        'bed-' + bed,
        'bed',
        'Bed ' + bed,
        'dorm',
        bay * 6.222 + half * 0.687,
        side * (8.573 - 0.714),
        forward + side * half * 0.18,
        covers[bed - 1],
      )
    }
  // These are the smaller chairs at the supper table, distinct from the
  // game chairs in the same room. Seat depth and height use its 0.78 scale.
  for (let x = -5; x <= 5; x += 2) {
    chair++
    add(
      'supper-' + chair,
      'stool',
      'Dining chair ' + chair,
      'kitchen',
      x,
      5.8 + side * (1.46 - 0.033 * 0.78),
      forward,
      0.698 * 0.78,
    )
  }
}

add('home-tea', 'service', 'Tea table', 'home', -3.91, 5.954, Math.PI / 2, 0.671)
add('kitchen-tea', 'service', 'Refectory counter', 'kitchen', 5.73, -9.69, 0, 1.4095)
