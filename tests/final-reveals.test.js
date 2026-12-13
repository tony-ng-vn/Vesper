import assert from 'node:assert/strict'
import test from 'node:test'
import { start, active, view } from '../server/games.js'
import { beginRecord, recordMove, finalReveals } from '../server/records.js'
import { editions } from '../public/programme.js'
import { reveal } from '../public/final-table.js'
import { seeded } from './fixtures.js'

function match(id, policy) {
  const m = { ids: ['a', 'b'], s: start(id), season: 'local' }
  const { s } = m
  m.record = beginRecord(m, {})
  const observed = []
  while (!s.over) {
    const i = active(s, 0) ? 0 : 1
    const before = view(s, i)
    const choices = before.actions
    const action = policy?.(s, choices) ?? choices[Math.floor(Math.random() * choices.length)].id
    assert(recordMove(m, i, action, 'human'))
    if (!s.over) assert.equal(finalReveals(m), undefined)
    if (s.round === before.round && !s.over) continue
    const a = view(s, 0)
    const b = view(s, 1)
    assert.deepEqual(a.ruling, b.ruling)
    const row = [...a.score]
    if (id === 'claim')
      row.push(1 - i, Number(before.hint.match(/\d+/)[0]), Number(a.log[0].match(/\d+/)[0]))
    else if (id === 'crown')
      row.push(...a.reveal.ranks, before.hint.startsWith('Ash') ? -before.prize : before.prize)
    else if (id === 'river') row.push(...a.ruling.shown.flat(), ...a.ruling.flop)
    else row.push(...a.ruling.shown, a.ruling.limit ?? a.ruling.lot)
    observed.push(row)
  }
  return { m, observed }
}

test('a gallery can reconstruct only faces shown on both sides, never the discarded river cards or the private move record', () => {
  const games = new Set(editions.flatMap((e) => e.finals))
  for (const id of games)
    for (let seed = 1; seed <= 100; seed++) {
      const { m, observed } = seeded(seed, () => match(id))
      const tape = finalReveals(m)
      assert.deepEqual(tape, observed, id + ' seed ' + seed)
      assert.deepEqual(tape.at(-1).slice(0, 2), m.s.score)
      for (const [i, row] of tape.entries()) {
        const previous = tape[i - 1]
        const frame = reveal(id, row, previous, ['N', 'S'])
        assert.deepEqual(frame.scores, observed[i].slice(0, 2))
        assert.deepEqual(
          frame.next,
          frame.scores.map((s, j) => s - (previous?.[j] || 0)),
        )
        for (const value of [...frame.both, frame.center, frame.note, frame.payoff]) {
          assert.ok(value)
          assert.doesNotMatch(value, /undefined|NaN|null/)
        }
      }
      for (const e of m.record.events) {
        e.before = { unplayed: 'canary' }
        e.ms = -1
        e.id = e.label = 'hidden'
        if (e.after?.ruling) e.after.ruling.unreleased = 'canary'
      }
      assert.deepEqual(finalReveals(m), tape)
      assert.equal(finalReveals({ ...m, reason: 'timeout' }), undefined)
      m.record.events.splice(0, 2)
      assert.equal(finalReveals(m), undefined)
    }
})

test('trusting or checking an honest eight leaves the identical gallery, even for the witness', () => {
  const play = (answer) =>
    seeded(42, () =>
      match('claim', (s) => {
        if (!s.claim) {
          s.h[s.turn] = [8]
          return '8'
        }
        return answer
      }),
    )
  const a = finalReveals(play('trust').m)
  assert.equal(a.length, 6)
  assert(a.every((row) => row.at(-1) === 8))
  assert.deepEqual(a, finalReveals(play('check').m))
})

test('equal weights never announce a winning side, even when the load exceeds the limit', () => {
  for (const limit of [6, 11]) {
    const frame = reveal('weights', [2, 3, 4, 4, limit], [2, 3], ['N', 'S'])
    assert.equal(frame.payoff, 'No points')
    assert.match(frame.note, /equal weights/i)
  }
})
