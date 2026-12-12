import assert from 'node:assert/strict'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { io } from 'socket.io-client'
import { testDirectory } from './test-directory.js'

export async function until(read, timeout = 15000) {
  const end = Date.now() + timeout
  while (!read()) {
    if (Date.now() > end) assert.fail('Timeout ' + read)
    await delay(20)
  }
}

// Each test gets its own signing key and save. Restarts within a test share both.
// TEST_DATABASE_URL must point to disposable Postgres. Legacy clients omit owner
// and seat, and use the original .json save path with a SQLite sidecar.
export function servers(t, mode, { legacy = false } = {}) {
  const stops = []
  t.after(() => Promise.all(stops.map((stop) => stop())))
  const file = join(testDirectory(t), legacy ? 'progress.json' : 'state.sqlite')
  const env = {
    ...process.env,
    PORT: '0',
    VESPER_SAVE: file,
    VESPER_PREVIEW: mode === 'preview' ? '1' : '0',
    VESPER_SAVE_KEY: randomBytes(32).toString('hex'),
    DATABASE_URL: mode === 'pg' ? process.env.TEST_DATABASE_URL : '',
  }
  return async () => {
    const clients = []
    const child = spawn(process.execPath, ['server/index.js'], {
      env,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    const closed = once(child, 'close')
    function stop(signal = 'SIGTERM') {
      if (signal !== 'SIGKILL') for (const peer of clients) peer.close()
      if (child.exitCode === null && child.signalCode === null) child.kill(signal)
      return closed
    }
    stops.push(stop)
    // Fail promptly if startup aborts before the first write to stdout.
    const output = await Promise.race([
      once(child.stdout, 'data', { signal: AbortSignal.timeout(15000) }),
      closed.then(() => null),
    ])
    assert.ok(output, 'Server exited before listening: ' + (child.signalCode ?? child.exitCode))
    const first = String(output[0]).trim()
    assert.match(first, /^Vesper listening \d+$/)
    const url = 'http://127.0.0.1:' + first.split(' ').at(-1)
    return {
      url,
      stop,
      async crash() {
        const [, signal] = await stop('SIGKILL')
        assert.equal(signal, 'SIGKILL')
      },
      async open(auth = {}) {
        const peer = io(url, { forceNew: true, transports: ['websocket'], reconnection: false, auth })
        clients.push(peer)
        peer.chats = []
        peer.on('welcome', (m) => (peer.token = m.token))
        peer.on('state', (s) => (peer.s = s))
        peer.on('people', (p) => (peer.people = p))
        peer.on('chat', (m) => peer.chats.push(m))
        peer.on('previewInvite', (m) => (peer.preview = m))
        peer.on('records', (m) => (peer.records = m))
        peer.on('reviewSaved', (m) => (peer.saved = m))
        peer.sendAction = (verb, opts) =>
          peer.emit('do', legacy ? { verb, ...opts } : { verb, owner: peer.s.me.id, ...opts })
        peer.act = (id) => {
          const { key, rev, seat } = peer.s.match
          peer.sendAction('act', legacy ? { id, key, rev } : { id, key, rev, seat })
        }
        let error
        peer.once('connect_error', (e) => (error = e))
        await until(() => peer.s || error)
        if (error) throw error
        return peer
      },
      async samples(key) {
        const { stdout } = await promisify(execFile)(
          process.execPath,
          ['scripts/export-decisions.js', 'crown'],
          { env },
        )
        return stdout
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
          .filter((r) => r.match === key)
      },
    }
  }
}
