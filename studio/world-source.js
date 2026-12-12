// The CPU geometry tools supply their own Three objects, plans and assets.
// Give each tool a fresh eye point without booting the browser or opening
// a renderer. Older control sources still declare their camera in world.js.
import { readFileSync } from 'node:fs'
import { me } from '../public/navigation.js'

export function worldSource(path, workshop = '') {
  return readFileSync(path, 'utf8')
    .replace(/^export const workshopReady = loadWorkshop\(\)$/m, workshop)
    .replace(/^export \* from '\.\/navigation\.js'$/m, 'const me = ' + JSON.stringify(me))
    .replace(/^export /gm, '')
    .replace(/^import .*$/gm, '')
}
