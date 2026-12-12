// The four archivolts describe the four rooms immediately off the Grand Arena.
// Number each run left to right when standing inside and facing the doorway.
import { room } from './plan.js'

export const bayCentres = [-7.78, -4.82, 4.82, 7.78]
export const collections = ['prison', 'library', 'cards', 'home'].map(room)
export const cases = collections.flatMap(({ id: target, name }, wall) => {
  const heading = (wall * Math.PI) / 2
  const cos = Math.round(Math.cos(heading)),
    sin = Math.round(Math.sin(heading))
  return bayCentres.map((u, i) => ({
    x: u * cos - 11.28 * sin,
    z: -u * sin - 11.28 * cos,
    y: 1.54,
    room: 'arena',
    target,
    id: 'case-' + target + '-' + (i + 1),
    label: name,
    action: 'Browse ' + (/^the /i.test(name) ? name : 'the ' + name),
  }))
})
