// Measure bytes at a transparent TCP relay, including HTTP headers, polling,
// upgrades and WebSocket framing. The relay never records packet contents.
import { createServer, connect } from 'node:net'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

const loopback = '127.0.0.1'
export const root = resolve(process.env.SOURCE_DIR || process.cwd())
export const repeat = Number(process.env.REPEAT || 1)
assert.ok(Number.isInteger(repeat) && repeat > 0, 'REPEAT must be a positive integer')
export const output = resolve(process.env.RESULTS || 'captures/network')
export const chrome = process.env.CHROME || '/usr/bin/chromium'
export { delay }
export async function save(name, data) {
  await mkdir(output, { recursive: true })
  await writeFile(join(output, name + '.json'), JSON.stringify(data, null, 2) + '\n')
}

export async function relay(port) {
  const active = new Set()
  const tally = { sent: 0, received: 0 }
  let changed = 0
  const proxy = createServer((visitor) => {
    const server = connect(port, loopback)
    for (const [from, to, label] of [
      [visitor, server, 'sent'],
      [server, visitor, 'received'],
    ]) {
      active.add(from)
      from.setNoDelay(true)
      from.on('error', () => to.destroy())
      from.on('close', () => {
        active.delete(from)
        to.destroy()
      })
      from.on('data', (chunk) => {
        tally[label] += chunk.byteLength
        changed = performance.now()
      })
      from.pipe(to)
    }
  })
  proxy.listen(0, loopback)
  await once(proxy, 'listening')
  const snapshot = () => ({ ...tally, total: tally.sent + tally.received })
  const phases = {}
  let last = snapshot()
  return {
    url: 'http://' + loopback + ':' + proxy.address().port,
    snapshot,
    phases,
    mark(label) {
      const now = snapshot()
      phases[label] = Object.fromEntries(Object.keys(now).map((k) => [k, now[k] - last[k]]))
      last = now
      return phases[label]
    },
    async quiet(ms = 150, limit = 10000) {
      const start = performance.now()
      do {
        await delay(ms)
        if (performance.now() - changed >= ms - 1) return
      } while (performance.now() - start < limit)
      throw new Error('Still receiving network traffic after ' + limit + ' ms')
    },
    async close() {
      for (const s of active) s.destroy()
      await new Promise((end) => proxy.close(end))
    },
  }
}

export async function withHouse(run, options = {}) {
  // Always isolate real profiles, ports, and saves, even in a provisioned shell.
  const home = await mkdtemp(join(tmpdir(), 'vesper-measure-'))
  const env = {
    ...process.env,
    PORT: '0',
    VESPER_SAVE: join(home, 'bench.sqlite'),
    VESPER_PREVIEW: '0',
  }
  for (const name of ['DATABASE_URL', 'TEST_DATABASE_URL', 'VESPER_SAVE_KEY', 'VERCEL'])
    delete env[name]
  if (options.preview) {
    env.VESPER_PREVIEW = '1'
    env.VESPER_SAVE_KEY = randomBytes(32).toString('hex')
  }
  let conn,
    stderr = ''
  const house = spawn(process.execPath, ['server/index.js'], {
    cwd: options.cwd ?? root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  house.stderr.on('data', (bytes) => (stderr += bytes))
  try {
    const port = await new Promise((ok, fail) => {
      let text = ''
      house.once('error', fail)
      house.once('exit', () => fail(Error('Server closed before initialization ' + stderr)))
      house.stdout.on('data', (bytes) => {
        text += bytes
        const match = text.match(/Vesper listening (\d+)/)
        if (match) ok(+match[1])
      })
    })
    assert.ok(port > 0)
    conn = await relay(port)
    conn.pid = house.pid
    const result = await run(conn)
    assert.ok(house.exitCode == null && house.signalCode == null, 'isolated server exited during test')
    return result
  } finally {
    if (conn) await conn.close()
    if (house.exitCode == null && house.signalCode == null) {
      const exited = once(house, 'exit')
      house.kill('SIGTERM')
      await exited
    }
    await rm(home, { recursive: true, force: true })
  }
}
