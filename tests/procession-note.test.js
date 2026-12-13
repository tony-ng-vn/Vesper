import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { start, view, play, playBot } from '../server/games.js'
import { prepareTable, witnessReport } from '../server/accords.js'
import { reportedProcession } from '../server/procession.js'
import { hands } from '../public/report-hand.js'
import { atRoll } from './fixtures.js'

const study = JSON.parse(readFileSync(new URL('../docs/checks/procession-note.json', import.meta.url)))
const ranks = [1, 2, 3, 4, 5, 6, 7, 8]
const close = (x, y) => assert(Math.abs(x - y) < 1e-8, x + ' vs ' + y)

function table({ names: [name], source, cards }, seat, swap = true) {
  const members = [
    { name: source, id: 'witness', seed: 1, resident: true },
    { name: 'Guest', id: 'subject', seed: 2 },
    { name, id: 'reader', seed: 3, resident: true },
  ]
  const prior = start('stairs', [source, 'Guest'])
  for (const [i, x] of cards.entries()) {
    assert(play(prior, 0, String(i + 1)))
    assert(play(prior, 1, String(x)))
  }
  const report = witnessReport('stairs', [1, 2], 0, prior.recalled)
  assert.deepEqual(report.facts, cards)
  const draw = { samples: { 1: report }, desk: { swaps: swap ? [[1, 3]] : [] } }
  const pair = seat ? [members[1], members[2]] : [members[2], members[1]]
  const s = start(
    'stairs',
    pair.map((m) => m.name),
  )
  prepareTable({ members, draw }, { s, ids: pair.map((m) => m.id) })
  assert.equal(s.skill, 'expert')
  assert(!s.prepared?.[1 - seat])
  assert.deepEqual(s.prepared?.[seat]?.facts, swap ? cards : undefined)
  return s
}
function reply(s, seat, ordinary, read) {
  let answer
  atRoll(ordinary, () =>
    assert(
      playBot(
        s,
        seat,
        (_, a) => {
          answer = Number(a.id)
        },
        read,
      ),
    ),
  )
  return answer
}

test('The dealer draws a private mixed answer to yesterday’s six before seeing today’s card', () => {
  for (const [i, hand] of hands.entries())
    for (const seat of [0, 1]) {
      const note = table(hand, seat),
        plain = table(hand, seat, false)
      assert.deepEqual(view(note, 1 - seat), view(plain, 1 - seat))
      const { opening } = study.cases[i]
      const { chance, policy } = reportedProcession([], [], hand.cards, opening.weight / 100)
      close(chance, i === 0 ? 0.72 : 0.52)
      for (const card of [null, ...ranks]) {
        const s = structuredClone(note)
        if (card) assert(play(s, 1 - seat, String(card)))
        assert.deepEqual(view(s, seat), view(plain, seat))
        let start = 0
        for (const [j, p] of policy.entries()) {
          if (p > 1e-8) {
            const u = chance * (start + p / 2)
            assert.equal(
              reply(structuredClone(s), seat, 0.98, () => u),
              j + 1,
            )
          }
          start += p
          assert.equal(
            reply(structuredClone(s), seat, (j + 0.5) / 8, () => chance + 1e-7),
            j + 1,
          )
        }
        close(start, 1)
      }
    }
})

test('One deviation retires the note. Two public ranks can start a streak without being counted twice', () => {
  for (const seat of [0, 1])
    for (const [facts, current, active] of [
      ['6287', '4', false],
      ['6287', '42', false],
      ['6287', '428', false],
      ['6287', '6', true],
      ['6287', '62', true],
      ['6287', '628', true],
      ['6287', '6287', false],
      ['1234', '1', true],
      ['1234', '12', false],
      ['8765', '87', false],
      ['1243', '124', false],
    ]) {
      const s = start('stairs')
      s.skill = 'expert'
      s.prepared = []
      s.prepared[seat] = { name: 'Noor', game: 'stairs', facts: Array.from(facts, Number) }
      for (let i = 0; i < current.length; i++) {
        assert(play(s, seat, '5381'[i]))
        assert(play(s, 1 - seat, current[i]))
      }
      const plain = structuredClone(s)
      delete plain.prepared
      for (const q of [0.025, 0.375, 0.55, 0.995]) {
        const expected = reply(structuredClone(plain), seat, q, assert.fail)
        let calls = 0
        const got = reply(structuredClone(s), seat, q, () => {
          calls++
          return 0.99
        })
        assert.equal(calls, Number(active))
        assert.equal(got, expected)
      }
    }
})

test('The opening protects both entries to an ordinary streak even when the report names a different card', () => {
  for (const x of ranks) {
    const { policy } = reportedProcession([], [], [x], 0.72)
    for (const y of ranks) {
      const points = policy.reduce((v, p, i) => v + (p * study.first[i][y - 1]) / study.total, 0)
      assert(points >= ([1, 8].includes(y) ? 0.5 : 0.48) - 1e-8)
      if (y === x) assert(points > 0.53)
    }
  }
})

test('The strongest adaptive counter drops to 52% for each of the two exchanged reports', () => {
  const path = fileURLToPath(new URL('../scripts/procession-note.js', import.meta.url))
  const results = JSON.parse(execFileSync(process.execPath, [path], { encoding: 'utf8' }))
  assert.deepEqual(results, study)
  for (const { name, four, opening, cards, unrestricted, guardedSecond } of results.cases) {
    assert.equal(guardedSecond, 112)
    const { responses } = four.adaptive
    assert.deepEqual(
      responses.map((r) => r.length),
      [1, 8, 56, 336],
    )
    assert.equal(responses[0], '4')
    assert.equal(responses[1], name === 'Noor' ? '22222332' : '66666686')
    close(four.adaptive.share, name === 'Noor' ? 0.8551154009047619 : 0.7328301547619047)
    assert.equal(four.fixed.count, 1620)
    const { mixed, stop } = four
    assert.equal(opening.pick, 4)
    assert.equal(cards[0], 6)
    close(opening.share, stop.adaptive.best)
    assert(four.adaptive.share > 0.73 && four.fixed.share > 0.72)
    assert(stop.adaptive.best > 0.65)
    assert(mixed.adaptive.best <= 0.52)
    assert(mixed.adaptive.repeat < 0.14)
    assert(mixed.adaptive.repeat > four.repeat)
    close(mixed.fixed, mixed.classes[4])
    const { adaptive, extra } = unrestricted
    close(adaptive.earlier, four.adaptive.share)
    close(adaptive.stop, opening.share)
    close(adaptive.mixed, 0.52)
    assert.equal(extra.visited, 57920)
    assert(extra.starts.every((r) => r.earlier < four.fixed.share))
    assert.equal(extra.prefix, '124')
    assert(extra.top > mixed.worst && extra.top < 0.52)
  }
})
