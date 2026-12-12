import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('A soak resumes only while the actual nested rules and policies still match', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-rules-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const part of ['server', 'public'])
    cpSync(new URL('../' + part, import.meta.url), join(dir, part), {
      recursive: true,
      filter: (file) => /\.(?:m?js|json)$/.test(file) || statSync(file).isDirectory(),
    })
  mkdirSync(join(dir, 'tests'))
  cpSync(new URL('./bot-soak.js', import.meta.url), join(dir, 'tests', 'bot-soak.js'))
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  const result = join(dir, 'run.json')
  const helper = join(dir, 'threshold.mjs')
  appendFileSync(join(dir, 'public', 'plan.js'), "\nimport '../threshold.mjs'\n")
  writeFileSync(helper, 'export const score = 1')
  const run = (...args) =>
    spawnSync(
      process.execPath,
      ['tests/bot-soak.js', '--hours=.001', '--games=bid', '--output=' + result, ...args],
      { cwd: dir, encoding: 'utf8' },
    )
  let check = run()
  assert.equal(check.status, 0, check.stderr)
  writeFileSync(join(dir, 'public', 'unrelated.js'), 'export const color = 3')
  check = run('--resume')
  assert.equal(check.status, 0, check.stderr)
  const saved = readFileSync(result)
  writeFileSync(helper, 'export const score = 2')
  check = run('--resume')
  assert.notEqual(check.status, 0)
  assert.match(check.stderr, /Rules changed since the checkpoint/)
  assert.deepEqual(readFileSync(result), saved)
})
