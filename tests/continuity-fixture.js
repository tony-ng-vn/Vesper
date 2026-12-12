import assert from 'node:assert/strict'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io } from 'socket.io-client'

export async function until(read) {
  const end = Date.now() + 15000
  while (!read()) {
    if (Date.now() > end) assert.fail('Timeout ' + read)
    await delay(20)
  }
}

// Shared token with isolated browser clients, real persistence, no mocked
// transport. TEST_DATABASE_URL must point to a disposable Postgres database.
export function servers(t, mode) {
  const file = join(mkdtempSync(join(tmpdir(), 'vesper-continuity-')), 'state.sqlite')
  const secret = randomBytes(32).toString('hex')
  const clients = [],
    processes = []
  t.after(async () => {
    for (const c of clients) c.close()
    await Promise.all(
      processes
        .filter((p) => p.exitCode == null && !p.killed)
        .map((p) => {
          const stopped = once(p, 'exit')
          p.kill()
          return stopped
        }),
    )
  })
  return async () => {
    const child = spawn(process.execPath, ['server/index.js'], {
      env: {
        ...process.env,
        PORT: 0,
        VESPER_SAVE: file,
        VESPER_PREVIEW: mode === 'preview' ? '1' : '0',
        VESPER_SAVE_KEY: secret,
        DATABASE_URL: mode === 'pg' ? process.env.TEST_DATABASE_URL : '',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    processes.push(child)
    const first = String((await once(child.stdout, 'data'))[0]).trim()
    assert.match(first, /^Vesper listening \d+$/)
    const url = 'http://127.0.0.1:' + first.split(' ').at(-1)
    return {
      async open(auth = {}) {
        const peer = io(url, { forceNew: true, transports: ['websocket'], reconnection: false, auth })
        clients.push(peer)
        peer.chats = []
        peer.on('welcome', (m) => (peer.token = m.token))
        peer.on('state', (s) => (peer.s = s))
        peer.on('chat', (m) => peer.chats.push(m))
        peer.on('records', (m) => (peer.records = m))
        peer.on('reviewSaved', (m) => (peer.saved = m))
        peer.sendAction = (verb, opts = {}) => peer.emit('do', { verb, owner: peer.s.me.id, ...opts })
        peer.act = (id) => {
          const { key, rev, seat } = peer.s.match
          peer.sendAction('act', { id, key, rev, seat })
        }
        await until(() => peer.s)
        return peer
      },
      async samples(key) {
        const { stdout } = await promisify(execFile)(
          process.execPath,
          ['scripts/export-decisions.js', 'crown'],
          {
            env: {
              ...process.env,
              VESPER_SAVE: file,
              DATABASE_URL: mode === 'pg' ? process.env.TEST_DATABASE_URL : '',
            },
          },
        )
        return stdout
          .trim()
          .split('\n')
          .map((line) => JSON.parse(line))
          .filter((r) => r.match === key)
      },
      async crash() {
        const end = once(child, 'exit')
        child.kill('SIGKILL')
        await end
      },
    }
  }
}
