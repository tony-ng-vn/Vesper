// Build the portable mesh viewer from the same vertex data as the live game.
// Run with node studio/inspector.js [output.html] after rebuilding Atelier.
import { readFileSync as read, writeFileSync } from 'node:fs'
const data = (bytes, mime = 'text/javascript') =>
  'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64')
const core = data(read('node_modules/three/build/three.core.min.js'))
const three = data(
  read('node_modules/three/build/three.module.min.js', 'utf8').replaceAll('./three.core.min.js', core),
)
const src = read('public/world.js', 'utf8')
const kit = src.slice(src.indexOf('const kit = {}'), src.indexOf('function model('))
const models = Buffer.concat([
  read('public/materials/atelier.bin'),
  read('public/materials/watch.bin'),
]).toString('base64')
const plate = data(read('public/materials/diadem.webp'), 'image/webp')
const code = read('studio/viewer.js', 'utf8')
const output = process.argv[2] || 'docs/Atelier.html'
const html = read('studio/inspector.html', 'utf8')
  .replace('%%POSTER%%', plate)
  .replace(
    '%%SCULPT%%',
    () =>
      `import * as T from "${three}"\n${kit}\ndecodeKit(Uint8Array.from(atob("${models}"),c=>c.charCodeAt(0)).buffer)\n${code}`,
  )
writeFileSync(output, html)
