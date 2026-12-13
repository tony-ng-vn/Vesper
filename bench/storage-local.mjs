import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { relay, root, output, repeat } from './local.mjs'

export async function withHouse(run) {
  const count = Number(process.env.STORAGE_PG_WORKERS || 0)
  assert.ok([0, 1, 2].includes(count))
  assert.equal(repeat, 1, 'Use a fresh wrapper per profile, so no two runs share a database or output.')
  if (count) {
    const url = new URL(process.env.TEST_DATABASE_URL)
    assert.equal(url.hostname, 'localhost')
    assert.equal(url.username, 'bench')
    assert.equal(url.pathname, '/postgres')
    assert.equal(url.searchParams.get('host'), dirname(tmpdir()))
    assert.match(dirname(tmpdir()), /\/vesper-pg\.[a-zA-Z0-9]+$/)
  }
  await mkdir(output, { recursive: true })
  const home = await mkdtemp(join(tmpdir(), 'private-'))
  const workers = [],
    proxies = []
  try {
    for (let i = 0; i < (count || 1); i++) {
      const env = {
        ...process.env,
        PORT: '0',
        VESPER_SAVE: join(home, 'bench.sqlite'),
        VESPER_PREVIEW: '0',
        STORAGE_PROBE: join(output, 'probe-' + i + '.json'),
        DATABASE_URL: count ? process.env.TEST_DATABASE_URL : '',
      }
      for (const name of ['TEST_DATABASE_URL', 'VESPER_SAVE_KEY', 'VERCEL']) delete env[name]
      const probe =
        count === 2 && process.env.STORAGE_METER === '1' ? 'storage-pg.mjs' : 'storage-probe.mjs'
      const args = process.env.STORAGE_NO_PROBE === '1' ? [] : ['--import', resolve('bench', probe)]
      const p = spawn(process.execPath, [...args, 'server/index.js'], {
        cwd: root,
        env,
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      workers.push(p)
      const greeting = await Promise.race([once(p.stdout, 'data'), once(p, 'close').then(() => [])])
      assert.match(String(greeting[0]), /^Vesper listening \d+\s*$/)
      proxies.push(await relay(Number(String(greeting[0]).trim().split(' ').at(-1))))
    }
    let i = 0,
      clock = performance.now()
    const totals = (fn) => {
      const out = { sent: 0, received: 0, total: 0 }
      for (const item of proxies.map(fn)) for (const k of Object.keys(out)) out[k] += item[k]
      return out
    }
    const result = await run({
      get url() {
        return proxies[i++ % proxies.length].url
      },
      phases: {},
      quiet() {
        return Promise.all(proxies.map((p) => p.quiet()))
      },
      mark(name) {
        this.phases[name] = {
          ...totals((p) => p.mark(name)),
          ms: Math.round(performance.now() - clock),
        }
        clock = performance.now()
      },
      snapshot() {
        return totals((p) => p.snapshot())
      },
    })
    assert.ok(
      workers.every((p) => p.exitCode == null && p.signalCode == null),
      'isolated server exited during test',
    )
    return result
  } finally {
    await Promise.all(proxies.map((p) => p.close()))
    for (const p of workers)
      if (p.exitCode == null && p.signalCode == null) {
        const exited = once(p, 'exit')
        p.kill('SIGTERM')
        await exited
      }
    await rm(home, { recursive: true, force: true })
  }
}
