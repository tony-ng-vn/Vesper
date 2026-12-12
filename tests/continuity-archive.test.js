import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { mkdtempSync, existsSync, readFileSync, statSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { snapshot, verify } from '../scripts/backup.js'
import { openStore } from '../server/sqlite.js'
import { beginRecord, completeRecord, recordMove, decisions } from '../server/records.js'
import { start } from '../server/games.js'

const state = { users: {}, matches: {}, seasons: {}, lobbies: {} }
function sample(id) {
  const users = { a: { training: true }, b: { training: false } }
  const m = { ids: ['a', 'b'], human: true, s: start('crown', ['PrivateA', 'PrivateB']) }
  m.record = beginRecord(m, users)
  for (let i = 0; i < 7; i++) {
    assert.ok(recordMove(m, 0, String(7 - i), 'human'))
    assert.ok(recordMove(m, 1, String(7 - i), 'human'))
  }
  return completeRecord(id, m, users)
}
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-archive-'))
  const source = join(dir, 'house.sqlite')
  const target = join(dir, 'crown.jsonl')
  const backup = join(dir, 'copy.sqlite')
  function run(...args) {
    return spawnSync(process.execPath, ['scripts/export-decisions.js', 'crown', ...args], {
      encoding: 'utf8',
      env: { ...process.env, VESPER_SAVE: source, DATABASE_URL: '' },
    })
  }
  return { dir, source, target, run, backup }
}
function legacyInsert(db, row) {
  const { header, body, owners } = row
  db.prepare('INSERT INTO vesper_records VALUES(?,?,?,?,?)').run(
    header.id,
    header.ended,
    JSON.stringify(owners),
    JSON.stringify(header),
    JSON.stringify(body),
  )
}
function parse(text) {
  return text
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}

test('pristine legacy files stay read-only, then accept five-column writers after an upgrade', () => {
  const { source, run } = fixture()
  const legacy = new DatabaseSync(source)
  legacy.exec(
    'CREATE TABLE vesper_records(id text primary key, ended integer not null, owners text not null, header text not null, body text not null); CREATE TABLE revisions(id integer primary key, body text not null, hash text not null, created integer not null)',
  )
  const json = JSON.stringify(state)
  legacy
    .prepare('INSERT INTO revisions VALUES(1,?,?,0)')
    .run(json, createHash('sha256').update(json).digest('hex'))
  legacyInsert(legacy, sample('before'))
  legacy.close()
  const pristine = readFileSync(source)
  assert.equal(verify(source).reviews, 1)
  assert.equal(parse(run().stdout).length, 7)
  assert.deepEqual(readFileSync(source), pristine)
  const store = openStore(source)
  store.commit(state, [sample('current')])
  store.close()
  const oldWriter = new DatabaseSync(source)
  legacyInsert(oldWriter, sample('after'))
  oldWriter.close()
  const restored = openStore(source)
  assert.equal(restored.records({ user: 'a' }).length, 3)
  assert.equal(restored.records({ user: 'other' }).length, 0)
  restored.close()
  assert.equal(verify(source).reviews, 3)
  const lines = parse(run().stdout)
  assert.equal(lines.length, 21)
  assert.ok(lines.every((row) => row.seat === 0))
  assert.doesNotMatch(JSON.stringify(lines), /Private/)
})

test('file export is complete, private, opt-in only and never overwrites a previous export', () => {
  const { source, target, run, dir } = fixture()
  const db = openStore(source)
  const partial = sample('partial')
  partial.header.partial = true
  db.commit(state, [sample('ok'), partial])
  db.close()
  const write = run('--output', target)
  assert.equal(write.status, 0, write.stderr)
  assert.equal(write.stdout, '')
  assert.equal(statSync(target).mode & 0o777, 0o600)
  const text = readFileSync(target, 'utf8')
  assert.equal(parse(text).length, 7)
  assert.ok(parse(text).every((r) => r.match === 'ok' && r.seat === 0 && r.action))
  assert.equal(text, run().stdout)
  assert.notEqual(run('--output', target).status, 0)
  assert.equal(readFileSync(target, 'utf8'), text)
  assert.ok(!readdirSync(dir).some((s) => s.startsWith('.vesper-export-')))
  const row = sample('bad-opt-in')
  row.body.training = ['false', null]
  assert.deepEqual([...decisions(row)], [])
})

test('an edited body cannot expose more seats or reach a snapshot or export, even when JSON is valid', async (t) => {
  const { source, target, backup, run } = fixture()
  const db = openStore(source)
  db.commit(state, [sample('ok'), sample('bad')])
  db.close()
  const edit = new DatabaseSync(source)
  edit.exec("UPDATE vesper_records SET body=json_set(body,'$.training[1]',json('true')) WHERE id='bad'")
  edit.close()
  const warnings = t.mock.method(console, 'warn', () => {})
  const house = openStore(source)
  assert.equal(house.records({ user: 'a', key: 'ok' }).length, 1)
  assert.deepEqual(house.records({ user: 'a', key: 'bad' }), [])
  assert.equal(warnings.mock.calls.length, 1)
  house.close()
  await assert.rejects(snapshot(source, backup), /Unverified match review/)
  assert.equal(existsSync(backup), false)
  const stream = run()
  assert.notEqual(stream.status, 0)
  assert.equal(stream.stdout, '')
  assert.match(stream.stderr, /Unverified match review/)
  assert.notEqual(run('--output', target).status, 0)
  assert.equal(existsSync(target), false)
})

test('damaged headers and missing verification rows withhold only affected history', (t) => {
  const { source } = fixture()
  const db = openStore(source)
  db.commit(state, ['changed', 'missing', 'broken', 'ok'].map(sample))
  db.close()
  const edit = new DatabaseSync(source)
  edit.exec(`UPDATE vesper_records SET header=json_set(header,'$.winner',0) WHERE id='changed';
   DELETE FROM vesper_review_seals WHERE id='missing';
   UPDATE vesper_records SET owners='["PrivateName]' WHERE id='broken';`)
  edit.close()
  const warnings = t.mock.method(console, 'warn', () => {})
  const house = openStore(source)
  assert.deepEqual(
    house.records({ user: 'a' }).map((r) => r.header.id),
    ['ok'],
  )
  assert.deepEqual(house.records({ user: 'a', key: 'changed' }), [])
  assert.equal(warnings.mock.calls.length, 1)
  assert.doesNotMatch(JSON.stringify(warnings.mock.calls[0].arguments), /PrivateName/)
  house.close()
  assert.throws(() => verify(source), /Unverified/)
})

test('a valid closing review cannot escape a damaged revision before recovery runs', (t) => {
  const { source, run } = fixture()
  const db = openStore(source)
  db.commit(state, [sample('verified')])
  db.commit(state, [sample('unconfirmed')])
  db.close()
  const edit = new DatabaseSync(source)
  edit.exec("UPDATE revisions SET hash='broken' WHERE id=2")
  edit.close()
  const pending = run()
  assert.notEqual(pending.status, 0)
  assert.match(pending.stderr, /Unverified latest revision/)
  assert.equal(pending.stdout, '')
  t.mock.method(console, 'warn', () => {})
  const back = openStore(source)
  back.close()
  const safe = run()
  assert.equal(safe.status, 0, safe.stderr)
  assert.ok(parse(safe.stdout).every((r) => r.match === 'verified'))
})
