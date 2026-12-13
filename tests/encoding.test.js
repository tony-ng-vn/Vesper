// Validate actual HTTP responses including the browser's validators.
import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { once } from 'node:events'
import { get } from 'node:http'
import { mkdtemp, mkdir, rm, writeFile, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { encoding } from '../server/encoding.js'

test('a public module survives negotiation, concurrent readers, ranges, revalidation and replacement', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'vesper-http-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'public')
  await mkdir(path)
  const body = 'export const title = "Vesper • the living house"\\n'.repeat(64)
  await writeFile(join(path, 'game.js'), body)
  await writeFile(join(path, 'index.html'), '<title>Vesper</title>')
  await mkdir(join(path, 'lessons'))
  await writeFile(join(path, 'lessons', 'index.html'), '<title>Rule films</title>')
  const app = express()
  const chunk = '/play-G71LXZQ8.js'
  const compiled = Buffer.from('export const table="Crown"')
  app.use(encoding(root, new Map([[chunk.slice(1), compiled]])))
  app.get('/save', (_, res) => res.send('private'))
  app.use(express.static(path))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  function read(path, codec, headers = {}, method = 'GET') {
    return new Promise((resolve, reject) => {
      get(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path,
          headers: { 'Accept-Encoding': codec, ...headers },
          method,
        },
        (res) => {
          const chunks = []
          res.on('data', (c) => chunks.push(c))
          res.on('end', () =>
            resolve({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks) }),
          )
          res.on('error', reject)
        },
      ).on('error', reject)
    })
  }
  const identity = await read(chunk, 'identity')
  assert.deepEqual(identity.bytes, compiled)
  assert.equal(identity.headers['cache-control'], 'public, max-age=0')
  const partial = { Range: 'bytes=0-5', 'If-Range': identity.headers.etag }
  const start = await read(chunk, 'br', partial)
  assert.equal(start.status, 206)
  assert.equal(start.bytes.toString(), 'export')
  assert.equal(start.headers['content-range'], 'bytes 0-5/' + compiled.length)
  assert.equal((await read(chunk, 'br', { Range: 'bytes=999-' })).status, 416)
  assert.equal((await read(chunk, 'br', { ...partial, 'If-Range': '"old"' })).status, 200)
  for (const [codec, decode] of [
    ['gzip', gunzipSync],
    ['br', brotliDecompressSync],
  ]) {
    const out = await read(chunk, codec)
    assert.deepEqual(decode(out.bytes), compiled)
    assert.notEqual(out.headers.etag, identity.headers.etag)
    assert.equal((await read(chunk, codec, {}, 'HEAD')).bytes.length, 0)
    assert.equal((await read(chunk, codec, { 'If-None-Match': out.headers.etag })).status, 304)
  }
  const html = await read('/', 'br')
  assert.match(html.headers['content-type'], /^text\/html/)
  assert.equal(brotliDecompressSync(html.bytes).toString(), '<title>Vesper</title>')
  const gallery = await read('/lessons/', 'br')
  assert.match(gallery.headers['content-type'], /^text\/html/)
  assert.equal(brotliDecompressSync(gallery.bytes).toString(), '<title>Rule films</title>')
  const samePage = { 'If-None-Match': gallery.headers.etag }
  assert.equal((await read('/lessons/index.html', 'br', samePage)).status, 304)
  assert.equal((await read('/lessons/', 'br', { Range: 'bytes=0-6' })).status, 206)
  const url = '/game.js?one'
  const group = await Promise.all(Array.from({ length: 16 }, () => read(url, 'br, gzip')))
  const { bytes, headers } = group[0]
  assert.match(headers['content-type'], /javascript/)
  assert.match(headers.vary, /Accept-Encoding/)
  assert.ok(bytes.length < Buffer.byteLength(body) / 2)
  assert.equal(brotliDecompressSync(bytes).toString(), body)
  for (const x of group) assert.deepEqual(x.bytes, bytes)
  const conditional = { 'If-None-Match': headers.etag }
  assert.equal((await read('/game.js?two', 'br', conditional)).status, 304)
  const head = await read(url, 'br', {}, 'HEAD')
  assert.equal(head.bytes.length, 0)
  assert.equal(+head.headers['content-length'], bytes.length)
  const zip = await read(url, 'gzip, br;q=0', conditional)
  assert.notEqual(zip.headers.etag, headers.etag)
  assert.equal(gunzipSync(zip.bytes).toString(), body)
  assert.equal((await read(url, 'identity', conditional)).bytes.toString(), body)
  assert.equal((await read(url, 'identity;q=0, *;q=0')).status, 406)
  const range = await read(url, 'gzip', { Range: 'bytes=0-5' })
  assert.equal(range.status, 206)
  assert.equal(range.bytes.toString(), 'export')
  assert.equal((await read('/save', 'br')).headers['content-encoding'], undefined)
  assert.equal((await read('/missing.js', 'br')).status, 404)
  const newer = body.replaceAll('Vesper', 'Aurora')
  await writeFile(join(path, 'next'), newer)
  await rename(join(path, 'next'), join(path, 'game.js'))
  const edited = await read(url, 'br', conditional)
  assert.equal(edited.status, 200)
  assert.equal(brotliDecompressSync(edited.bytes).toString(), newer)
})
