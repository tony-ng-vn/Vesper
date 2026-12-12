// Build inside a temporary directory. Never reuse a live preview's keys.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  rmSync,
  copyFileSync,
  symlinkSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
test('published entry point links all flat browser dependencies, omitting private and test fixtures', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'vesper-publish-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const folder = (name) => join(home, name)
  for (const sub of ['public', 'server', 'public/materials', 'public/lessons']) mkdirSync(folder(sub))
  symlinkSync(resolve('node_modules'), folder('node_modules'), 'dir')
  const browser = readdirSync('public', { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
  for (const id of browser) copyFileSync('public/' + id, folder('public/' + id))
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
  for (const name of browser.filter((name) => /\.(js|css|svg)$/.test(name))) {
    assert.ok(existsSync(dist(name)), name)
    if (!name.endsWith('.js')) continue
    for (const [, src] of read(name).matchAll(/\bfrom\s+['"](?:\.\/|\/)([^'"]+\.js)['"]/g))
      assert.ok(existsSync(dist(src)), name + ' needs ' + src)
  }
})
