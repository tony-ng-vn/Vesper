import { buildWire } from './asset-wire.js'
import { browserFiles } from './browser-build.js'
import { createHash, randomBytes } from 'node:crypto'
import {
  readdirSync,
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  copyFileSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

const stat = (path) => lstatSync(path, { throwIfNoEntry: false })
const marker = '.vesper-dist'
const previous = stat('dist')
if (previous && !previous.isDirectory()) throw new Error('Expected an ordinary dist directory')
if (!stat('public')?.isDirectory() || !stat('server')?.isDirectory())
  throw new Error('Expected ordinary public and server directories')
for (const path of ['public/index.html', 'public/style.css'])
  if (!stat(path)?.isFile()) throw new Error('Missing regular file ' + path)
if (stat('server/preview.js') && !stat('server/preview.js').isFile())
  throw new Error('Expected a regular server/preview.js file')
const known = stat(marker)
const recorded = known?.isFile() && known.size < 128 ? readFileSync(marker, 'utf8') : ''
if (known && !/^vesper-v1 [a-f0-9]{64}\n$/.test(recorded))
  throw new Error('Unrecognized build marker ' + marker)

// Record only a fingerprint of file identities and revisions, outside the
// publication. Never open unknown files or follow links in an old dist.
function fingerprint(root) {
  const hash = createHash('sha256')
  function visit(dir) {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name)
      const s = lstatSync(path, { bigint: true })
      if (!s.isDirectory() && !s.isFile()) return false
      hash.update(
        JSON.stringify([
          path.slice(root.length),
          String(s.dev),
          String(s.ino),
          String(s.size),
          String(s.ctimeNs),
        ]),
      )
      if (s.isDirectory() && !visit(path)) return false
    }
    return true
  }
  try {
    return visit(root) ? 'vesper-v1 ' + hash.digest('hex') + '\n' : null
  } catch (error) {
    // An unreadable or concurrently changed prior tree is never ours to retire.
    if (root !== old) throw error
    return null
  }
}

const stage = mkdtempSync('.vesper-build-')
const output = join(stage, 'next')
const old = join(stage, 'previous')
function asset(src, dest) {
  const target = join(output, dest)
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(src, target)
}

function media(dir, allowed) {
  const source = 'public/' + dir
  if (!stat(source)?.isDirectory()) throw new Error('Missing ordinary directory ' + source)
  mkdirSync(join(output, dir), { recursive: true })
  for (const e of readdirSync(source, { withFileTypes: true })) {
    if (e.isFile() && allowed.test(e.name)) asset(source + '/' + e.name, dir + '/' + e.name)
  }
}

function assemble() {
  // Match the flat browser modules and styles served by the local server.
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
    join(output, 'index.html'),
    readFileSync('public/index.html', 'utf8')
      .replace('<html lang="en">', '<html lang="en" data-host="vercel">')
      .replace('/socket.io/socket.io.min.js', '/lib/socket.io.min.js'),
  )
  media(
    'materials',
    /^(?:[a-zA-Z0-9-]+\.(?:webp|png|ao|svg)|(?:atelier|watch|cast-ao|probes)\.bin|vistas\.vst)$/,
  )
  media('lessons', /^(?:[a-zA-Z0-9-]+\.mp4|index\.html|player\.(?:js|css)|chapters\.json)$/)
  const subtrees = {
    'materials/audio': /^[a-zA-Z0-9-]+\.mp3$/,
    'materials/voices': /^[a-zA-Z0-9-]+\.mp3$/,
    'materials/baize': /^[a-zA-Z0-9-]+\.webp$/,
    'materials/bounce': /^[a-z]+\.vgi$/,
    'materials/compact': /^[a-zA-Z0-9-]+\.webp$/,
    'materials/flags': /^(?:[a-zA-Z0-9-]+\.svg|LICENSE)$/,
    'materials/rooms': /^[a-zA-Z0-9-]+\.webp$/,
    'materials/table': /^[a-zA-Z0-9-]+\.webp$/,
    'materials/wear': /^[a-zA-Z0-9-]+\.webp$/,
    'lessons/art': /^[a-zA-Z0-9-]+(?:\.(?:svg|woff2|webp)|-LICENSE\.txt)$/,
    'lessons/posters': /^[a-zA-Z0-9-]+\.webp$/,
  }
  for (const [dir, allowed] of Object.entries(subtrees))
    if (stat('public/' + dir)?.isDirectory()) media(dir, allowed)
  if (stat(join(output, 'materials/bounce'))) {
    // Read the filtered copy. A source link named like a packed mesh must
    // never introduce files from outside the public media set.
    const wire = join(stage, 'wire')
    buildWire(wire, { source: output, gzipBins: true })
    cpSync(wire, output, { recursive: true })
    rmSync(wire, { recursive: true })
  }
}

try {
  assemble()
  const { files, modules } = await browserFiles(output)
  for (const name of modules) rmSync(join(output, name))
  for (const [name, bytes] of files) writeFileSync(join(output, name), bytes)
  writeFileSync(join(stage, 'marker'), fingerprint(output))
  // Each function instance of a preview must use the same secret.
  // This module belongs to the private Node bundle only, never dist/.
  const generate = process.env.VERCEL && !process.env.DATABASE_URL && !process.env.VESPER_SAVE_KEY
  const preview = join(stage, 'preview.js')
  if (generate || !stat('server/preview.js'))
    writeFileSync(
      preview,
      'export default ' + (generate ? JSON.stringify(randomBytes(32).toString('hex')) : 'null') + '\n',
      { mode: 0o600 },
    )

  // Use same-filesystem renames. On a failed swap restore the prior tree.
  // Only delete a previous build if every entry still belongs to it.
  if (previous) renameSync('dist', old)
  let installed = false
  let marked = false
  try {
    renameSync(output, 'dist')
    installed = true
    renameSync(join(stage, 'marker'), marker)
    marked = true
    if (stat(preview)) renameSync(preview, 'server/preview.js')
  } catch (error) {
    if (installed) renameSync('dist', output)
    if (previous) renameSync(old, 'dist')
    if (marked) {
      if (known) {
        writeFileSync(join(stage, 'marker'), recorded)
        renameSync(join(stage, 'marker'), marker)
      } else rmSync(marker)
    }
    throw error
  }
  if (previous && known && recorded === fingerprint(old)) rmSync(old, { recursive: true })
} finally {
  if (stat(old)) console.warn('Preserved prior dist outside the publication at ' + old)
  else rmSync(stage, { recursive: true, force: true })
}
