import { buildWire } from './asset-wire.js'
import {
  readdirSync,
  cpSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'
function asset(src, dest) {
  const target = 'dist/' + dest
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(src, target)
}
// Match the flat browser modules and styles served by the local server.
// Only published media subtrees are copied below. Skip hidden files, links,
// build inputs, saves and arbitrary extra directories.
for (const entry of readdirSync('public', { withFileTypes: true }))
  if (entry.isFile() && /^[a-z][a-z0-9-]*\.(js|css|svg)$/.test(entry.name))
    asset('public/' + entry.name, entry.name)
for (const name of ['three.core.min.js', 'three.module.min.js'])
  asset('node_modules/three/build/' + name, 'lib/' + name)
for (const [, file] of readFileSync('public/style.css', 'utf8').matchAll(
  /url\(\/fonts\/([a-z0-9/-]+\.woff2)\)/g,
))
  asset('node_modules/@fontsource/' + file, 'fonts/' + file)
asset('node_modules/socket.io/client-dist/socket.io.min.js', 'lib/socket.io.min.js')
writeFileSync(
  'dist/index.html',
  readFileSync('public/index.html', 'utf8')
    .replace('<html lang="en">', '<html lang="en" data-host="vercel">')
    .replace('/socket.io/socket.io.min.js', '/lib/socket.io.min.js'),
)
for (const name of ['materials', 'lessons'])
  cpSync('public/' + name, 'dist/' + name, { recursive: true })
if (existsSync('public/materials/bounce')) buildWire('dist', { gzipBins: true })
// On Vercel each function instance of a preview must use the same secret.
// This module is part of the private Node bundle only, never dist/.
if (process.env.VERCEL && !process.env.DATABASE_URL && !process.env.VESPER_SAVE_KEY) {
  const { randomBytes } = await import('node:crypto')
  writeFileSync(
    'server/preview.js',
    'export default ' + JSON.stringify(randomBytes(32).toString('hex')),
  )
}
if (!existsSync('server/preview.js')) writeFileSync('server/preview.js', 'export default null\n')
