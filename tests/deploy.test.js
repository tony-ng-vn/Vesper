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
  renameSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
function checkout(t) {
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
  const build = (overrides = {}) =>
    execFileSync(process.execPath, [resolve('scripts/vercel.js')], {
      cwd: home,
      env: { ...env, ...overrides },
      stdio: 'pipe',
    })
  const dist = (name) => folder('dist/' + name)
  const read = (name) => readFileSync(dist(name), 'utf8')
  const backups = () => readdirSync(home).filter((f) => f.startsWith('.vesper-build-'))
  return { folder, build, browser, dist, read, backups }
}

test('published entry point links all flat browser dependencies, omitting private and test fixtures', (t) => {
  const { folder, build, browser, dist, read } = checkout(t)
  for (const sub of ['materials/table', 'lessons/art', 'materials/.private', 'lessons/unpublished'])
    mkdirSync(folder('public/' + sub))
  const include = ['materials/table/card.webp', 'lessons/open.mp4', 'lessons/art/test-LICENSE.txt']
  const exclude = [
    'materials/table/.secret.webp',
    'materials/table/guest.sqlite',
    'lessons/secrets.json',
    'lessons/art/build.log',
    'materials/.private/card.webp',
    'lessons/unpublished/trial.mp4',
  ]
  for (const name of [...include, ...exclude]) writeFileSync(folder('public/' + name), name)
  symlinkSync(folder('server/preview.js'), folder('public/lessons/art/leak.webp'))
  symlinkSync(folder('server'), folder('public/materials/wear'), 'dir')
  build()
  for (const name of include) assert.equal(read(name), name)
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
    ...exclude,
    'lessons/art/leak.webp',
    'materials/wear',
  ])
    assert.equal(existsSync(dist(forbidden)), false, forbidden)
  for (const name of browser.filter((name) => /\.(js|css|svg)$/.test(name))) {
    assert.ok(existsSync(dist(name)), name)
    if (!name.endsWith('.js')) continue
    for (const [, src] of read(name).matchAll(/\bfrom\s+['"](?:\.\/|\/)([^'"]+\.js)['"]/g))
      assert.ok(existsSync(dist(src)), name + ' needs ' + src)
  }
})

test('repeat builds retire obsolete output but preserve unrelated and edited files outside publication', (t) => {
  const { folder, build, dist, read, backups } = checkout(t)
  writeFileSync(folder('public/lessons/retired.mp4'), 'old')
  build()
  assert.equal(read('lessons/retired.mp4'), 'old')
  rmSync(folder('public/lessons/retired.mp4'))
  build()
  assert.equal(existsSync(dist('lessons/retired.mp4')), false)
  assert.deepEqual(backups(), [])
  const original = read('index.html')
  writeFileSync(dist('index.html'), 'manual edit')
  writeFileSync(dist('legacy.sqlite'), 'prior data')
  symlinkSync(folder('server'), dist('server'), 'dir')
  build()
  assert.equal(read('index.html'), original)
  assert.equal(existsSync(dist('legacy.sqlite')), false)
  assert.equal(existsSync(dist('server')), false)
  assert.equal(backups().length, 1)
  const saved = (name) => readFileSync(folder(backups()[0] + '/previous/' + name), 'utf8')
  assert.equal(saved('index.html'), 'manual edit')
  assert.equal(saved('legacy.sqlite'), 'prior data')
  build()
  assert.equal(backups().length, 1)
  assert.equal(saved('legacy.sqlite'), 'prior data')
})

test('a failed packing step leaves the prior publication and private key untouched', (t) => {
  const { folder, build, read, backups } = checkout(t)
  build()
  const html = read('index.html')
  writeFileSync(folder('public/index.html'), 'new')
  mkdirSync(folder('public/materials/bounce'))
  symlinkSync(folder('server/preview.js'), folder('public/materials/atelier.bin'))
  assert.throws(() => build({ VERCEL: '1' }), /atelier\.bin/)
  assert.equal(read('index.html'), html)
  assert.equal(readFileSync(folder('server/preview.js'), 'utf8'), 'export default null\n')
  assert.deepEqual(backups(), [])
})

test('unmarked output is preserved, redirects cannot write through dist or private key paths', (t) => {
  const { folder, build, dist, backups } = checkout(t)
  mkdirSync(folder('dist'))
  writeFileSync(dist('untracked.txt'), 'user')
  build()
  assert.equal(existsSync(dist('untracked.txt')), false)
  assert.equal(readFileSync(folder(backups()[0] + '/previous/untracked.txt'), 'utf8'), 'user')
  renameSync(folder('server/preview.js'), folder('sentinel'))
  symlinkSync(folder('sentinel'), folder('server/preview.js'))
  assert.throws(() => build({ VERCEL: '1' }), /preview\.js/)
  assert.equal(readFileSync(folder('sentinel'), 'utf8'), 'export default null\n')
  rmSync(folder('server/preview.js'))
  renameSync(folder('dist'), folder('prior'))
  symlinkSync(folder('server'), folder('dist'), 'dir')
  assert.throws(() => build(), /dist directory/)
  assert.deepEqual(readdirSync(folder('server')), [])
})
