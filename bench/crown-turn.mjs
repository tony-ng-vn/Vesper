// From the project root, run PYTHON=python3 node bench/crown-turn.mjs software 3.
// Also exercise the 4-sample path with node bench/crown-turn.mjs pressure 2.
// Each capture is independent. ANCHOR may name an earlier .../software or
// .../pressure capture with the same eye and at least the requested density.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { output, withHouse } from './local.mjs'

const [, , profile = 'software', scale = '3'] = process.argv
assert.ok(['software', 'pressure'].includes(profile), 'choose software or pressure')
assert.ok(['2', '3', '4'].includes(scale), 'choose a reference density of 2, 3 or 4')
let shots = process.env.SHOTS
if (!shots) {
  await mkdir(output, { recursive: true })
  shots = await mkdtemp(join(output, 'crown-'))
}
const dir = resolve(shots, profile)
assert.ok(!existsSync(dir), 'use a new SHOTS folder for this run')
console.log('Saving native and independent ' + scale + '× frames to', dir)
async function run(tool, args, env = process.env) {
  const child = spawn(tool, args, { env, stdio: 'inherit' })
  const [code, signal] = await once(child, 'exit')
  assert.equal(signal, null, tool + ' interrupted')
  return code
}
await withHouse(async ({ url }) => {
  const env = {
    ...process.env,
    PORT: new URL(url).port,
    WIDTH: '960',
    DPR: '1',
    LOCATIONS: 'salon',
    YAW_PATH: 'tests/fixtures/crown-turn.json',
    YAW_SCALE: scale,
    SHOTS: shots,
    NO_HUD: '1',
  }
  assert.equal(await run(process.execPath, ['tests/sightline.js', profile], env), 0)
})
const anchor = process.env.ANCHOR ? ['--anchor', process.env.ANCHOR] : []
// Keep measuring the other surfaces even if the first gate rejects a frame.
for (const [name, ...flags] of [
  ['yaw', '--critical', '--rooms', 'salon'],
  ['salon_detail'],
  ['crown_detail', '--critical'],
]) {
  const args = ['tests/' + name + '.py', dir, ...flags, ...anchor]
  if (await run(process.env.PYTHON || 'python3', args)) process.exitCode = 1
}
