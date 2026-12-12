// Build inside a temporary directory. Never reuse a live preview's keys.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  copyFileSync,
  linkSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  statSync,
  symlinkSync,
} from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { execFileSync } from 'node:child_process'
import { testDirectory } from './test-directory.js'

test('published entry point links all flat browser dependencies, omitting private and test fixtures', (t) => {
  const home = testDirectory(t)
  const folder = (name) => join(home, name)
  mkdirSync(folder('server'))
  symlinkSync(resolve('node_modules'), folder('node_modules'), 'dir')
  const assets = stagePublic(home)
  for (const name of ['.secret.js', 'guest.sqlite', 'render.log', '_dev.js'])
    writeFileSync(folder('public/' + name), 'private')
  writeFileSync(folder('server/preview.js'), 'export default null\n')
  symlinkSync(folder('server/preview.js'), folder('public/link.js'))
  const env = { ...process.env }
  delete env.VERCEL
  delete env.DATABASE_URL
  delete env.VESPER_SAVE_KEY
  execFileSync(process.execPath, [resolve('scripts/vercel.js')], { cwd: home, env })
  const dist = (name) => folder('dist/' + name)
  const read = (name) => readFileSync(dist(name), 'utf8')
  assert.match(read('index.html'), /data-host="vercel"/)
  assert.match(read('index.html'), /\/lib\/socket\.io\.min\.js/)
  assert.equal(readFileSync(folder('server/preview.js'), 'utf8'), 'export default null\n')
  for (const forbidden of [
    '.secret.js',
    '_dev.js',
    'guest.sqlite',
    'render.log',
    'link.js',
    'tests',
    'server',
    'preview.js',
  ])
    assert.equal(existsSync(dist(forbidden)), false, forbidden)

  // Dynamic game and film asset URLs cannot all be inferred from source
  // text. Check the entire media inventory against the files that shipped.
  for (const [name, size] of assets) {
    if (name !== 'index.html') assert.equal(statSync(dist(name)).size, size, name)
    if (/\.(?:css|html)$/.test(name)) checkReferences(name, read(name), dist)
  }
  execFileSync(process.execPath, ['--experimental-vm-modules', resolve('tests/published-imports.js')], {
    cwd: dist(''),
    env,
  })
})

// The build only reads its media inputs. Link those files to avoid a second
// full copy of all the films when the temporary directory shares a device.
function stagePublic(home) {
  const assets = new Map()
  for (const file of readdirSync('public', { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const src = join(file.parentPath, file.name)
    const name = relative('public', src).split(sep).join('/')
    const media = /^(?:materials|lessons)\//.test(name)
    if (!media && name !== 'index.html' && !/^[a-z][\w-]*\.(?:js|css|svg)$/.test(name)) continue
    const dest = join(home, 'public', name)
    mkdirSync(dirname(dest), { recursive: true })
    assets.set(name, statSync(src).size)
    if (media) {
      try {
        linkSync(src, dest)
        continue
      } catch (e) {
        if (!['EXDEV', 'EPERM', 'EACCES', 'ENOTSUP', 'EMLINK'].includes(e.code)) throw e
      }
    }
    copyFileSync(src, dest)
  }
  return assets
}

function checkReferences(name, source, dist) {
  const page = new URL(name, 'https://vesper.test/')
  function check(path) {
    const url = new URL(path, page)
    if (url.origin === page.origin)
      assert.ok(existsSync(dist(url.pathname)), name + ' needs ' + url.pathname)
  }
  if (name.endsWith('.html')) {
    for (const [, path] of source.matchAll(
      /<(?:script|link|img)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi,
    ))
      check(path)
    source = [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n')
  }
  const styles = source.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, path] of styles.matchAll(/(?:url\(\s*["']?|@import\s+["'])([^"')]+)["']?/gi))
    check(path.trim())
}
