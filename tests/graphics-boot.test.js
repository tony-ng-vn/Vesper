// This fixture uses the production parser and a real HTTP listener. Keep
// only two valid source files so a regression run needn't pack the house.
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  utimesSync,
} from 'node:fs'
import express from 'express'
import { graphics } from '../server/graphics.js'
import { packAsset } from '../scripts/asset-wire.js'

test('First requests share a cold pack, repair stale files and keep the smaller raw light', async () => {
  const root = mkdtempSync(join(tmpdir(), 'vesper-view-'))
  const src = join(root, 'public'),
    out = join(root, '.vesper-wire')
  const watch = 'materials/watch.bin',
    light = 'materials/bounce/vault.vgi'
  let server
  try {
    for (const dir of [join(src, 'materials/bounce'), join(out, 'materials'), join(root, 'scripts')])
      mkdirSync(dir, { recursive: true })
    const script = 'scripts/asset-wire.js'
    copyFileSync(script, join(root, script))
    for (const name of [watch, light]) copyFileSync(join('public', name), join(src, name))
    const raw = readFileSync(join(src, watch))
    const expected = packAsset(watch, raw, { gzipBins: true })
    const original = readFileSync(join(src, light))
    assert.ok(expected.length < raw.length)
    assert.ok(original.length <= packAsset(light, original, { gzipBins: true }).length)
    const stale = join(out, watch)
    writeFileSync(stale, 'stale')
    utimesSync(stale, 1, 1)
    const app = express()
    app.use(graphics(root))
    app.use(express.static(src))
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = 'http://127.0.0.1:' + server.address().port + '/'
    await Promise.all(
      [watch, light, watch].map(async (name) => {
        const res = await fetch(url + name)
        assert.equal(res.status, 200)
        assert.deepEqual(Buffer.from(await res.arrayBuffer()), name === watch ? expected : original)
      }),
    )
    assert.deepEqual(readFileSync(stale), expected)
    assert.deepEqual(readFileSync(join(out, light)), original)
    const partial = await fetch(url + watch, { headers: { Range: 'bytes=3-12' } })
    assert.equal(partial.status, 206)
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()), expected.subarray(3, 13))
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve))
    rmSync(root, { force: true, recursive: true })
  }
})

test('A failed cache cannot delay a waiting client or serve stale bytes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'vesper-no-wire-'))
  const src = join(root, 'public')
  const name = 'materials/watch.bin'
  let server
  try {
    mkdirSync(join(src, 'materials/bounce'), { recursive: true })
    mkdirSync(join(root, 'scripts'))
    copyFileSync('scripts/asset-wire.js', join(root, 'scripts/asset-wire.js'))
    copyFileSync(join('public', name), join(src, name))
    writeFileSync(join(root, '.vesper-wire'), 'not a directory')
    const app = express()
    app.use(graphics(root))
    app.use(express.static(src))
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = 'http://127.0.0.1:' + server.address().port + '/'
    const res = await fetch(url + name, { signal: AbortSignal.timeout(15000) })
    assert.equal(res.status, 200)
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), readFileSync(join(src, name)))
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve))
    rmSync(root, { force: true, recursive: true })
  }
})
