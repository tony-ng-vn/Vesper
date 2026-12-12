// Alternating order for samples on a single host. One browser, one local
// server and one disposable database per observation. Never start a game
// against an existing save or a live deployment.
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cpus, platform } from 'node:os'
import assert from 'node:assert/strict'

const [a, b, ...requested] = process.argv.slice(2)
assert.ok(a && b, 'Pass the original and revised local game directories')
const runs = Number(process.env.REPEAT || 4)
assert.ok(Number.isSafeInteger(runs) && runs >= 1)
const profiles = requested.length ? requested : ['desktop', 'phone', 'fallback', 'rooms', 'gardens']
assert.equal(profiles.length, new Set(profiles).size, 'Duplicate profile')
const out = resolve(process.env.RESULTS || 'captures/paired')
const sources = { before: resolve(a), after: resolve(b) }
await mkdir(out, { recursive: true })
assert.deepEqual(await readdir(out), [], 'Select an empty RESULTS directory')
function revision(cwd) {
  try {
    const git = (...args) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return { commit: git('rev-parse', 'HEAD'), dirty: Boolean(git('status', '--porcelain')) }
  } catch {
    return null
  }
}
const dates = []
const info = {
  node: process.version,
  platform: platform(),
  processor: cpus()[0]?.model,
  runs,
  profiles,
  before: revision(sources.before),
  after: revision(sources.after),
  dates,
}
async function run(script, args, env = {}) {
  const file = fileURLToPath(new URL(script, import.meta.url))
  const child = spawn(process.execPath, [file, ...args], {
    env: { ...process.env, ...env },
    stdio: 'inherit',
  })
  const [status, signal] = await once(child, 'exit')
  assert.equal(status, 0, script + ' failed (' + (signal || status) + ')')
}
for (let id = 0; id < runs; id++) {
  for (const [index, name] of profiles.entries()) {
    const order = (index + id) % 2 === 0 ? ['before', 'after'] : ['after', 'before']
    for (const tag of order) {
      const when = new Date().toISOString()
      console.log(when, tag, name, id)
      await run('visit.mjs', [name], {
        INDEX: String(id),
        REPEAT: '1',
        SOURCE_DIR: sources[tag],
        RESULTS: join(out, tag),
      })
      dates.push({ tag, name, id, when, end: new Date().toISOString() })
      await writeFile(join(out, 'pairs.json'), JSON.stringify(info, null, 2) + '\n')
    }
  }
}
await run('compare.mjs', [join(out, 'before'), join(out, 'after')])
