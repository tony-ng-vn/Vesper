import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { start, play, playBot, view } from '../server/games.js'
import { keyed } from '../scripts/bot-tools.js'
import { studyChoice as earlier } from '../scripts/twelve-20261212.js'
import { fixtureStreams, playFixture, compareReports } from '../scripts/twelve-streams.js'

const stream = (...keys) => keyed(['the-twelve-v1', 31, 1, ...keys])
function sixCards(mode, extra, consult = false) {
  const saved = Math.random
  const { deal, turn, draws } = fixtureStreams(stream, 6, 0, mode)
  const dealer = [],
    moves = []
  try {
    Math.random = deal
    const s = start('small', ['Mara', 'Edda'])
    s.skill = 'expert'
    while (!s.over) {
      dealer.push(s.dealer)
      for (const i of [0, 1]) {
        if (consult && i === 0) {
          const report = { game: 'small', name: 'Mara', facts: [3, 6, 5, 4, 7, 2] }
          assert.equal(earlier(view(s, i), s.recalled || [], report), undefined)
        }
        assert(
          turn(s, i, (v, a) => {
            moves.push(a.id)
            // Simulate a policy doing extra random work after deciding.
            if (extra && i === 0) for (let j = 0; j < s.round; j++) Math.random()
          }),
        )
      }
    }
    return { moves, dealer, draws, score: s.score }
  } finally {
    Math.random = saved
  }
}

test('The old schedule changed a later dealer even when no tip was offered', () => {
  const a = sixCards('legacy', false)
  const b = sixCards('legacy', false, true)
  assert.deepEqual(a.moves.slice(0, 2), b.moves.slice(0, 2))
  assert.deepEqual(a.dealer, [3, 5, 9, 5, 4, 4])
  assert.deepEqual(b.dealer, [3, 6, 5, 4, 7, 2])
  assert.deepEqual(a.score, [5, 6])
  assert.deepEqual(b.score, [6, 6])
})

test('Matched trials keep later deals, the other player and the next turn on their own streams', () => {
  const legacy = sixCards('legacy', false)
  assert.notDeepEqual(sixCards('legacy', true).dealer, legacy.dealer)
  const matched = sixCards('matched', false)
  assert.deepEqual(matched, sixCards('matched', true))
  assert.equal(matched.dealer.length, 6)
  const original = stream('table', 6, 0)
  assert.deepEqual(matched.draws, Array.from({ length: 6 }, original))
  assert.deepEqual(
    matched.dealer,
    matched.draws.map((x) => 1 + Math.floor(9 * x)),
  )
})

test('The next round is keyed independently of earlier repeated raises', () => {
  const keys = []
  const watched = (...key) => {
    keys.push(key)
    return stream(...key)
  }
  const context = fixtureStreams(watched, 8, 1, 'matched')
  const state = start('doubt')
  for (const round of [1, 1, 2]) {
    const s = structuredClone(state)
    s.round = round
    assert(context.turn(s, 0))
  }
  assert.deepEqual(keys, [
    ['table', 8, 1],
    ['turn', 8, 1, 1, 0, 0],
    ['turn', 8, 1, 1, 0, 1],
    ['turn', 8, 1, 2, 0, 0],
  ])
})

test('Passing on an exchanged report leaves the next Over / Under guess unchanged', (t) => {
  const s = start('small', ['Mara', 'Edda'])
  for (const [dealer, card] of [
    [1, 9],
    [2, 8],
  ]) {
    s.dealer = dealer
    assert(play(s, 0, String(2 * dealer)) && play(s, 1, String(2 * card)))
  }
  s.dealer = 3
  const normal = t.mock.method(Math, 'random', () => 0.05)
  function choose(facts, coin) {
    const state = structuredClone(s)
    state.prepared = [{ game: 'small', name: 'Mara', facts }, null]
    let choice,
      consulted = 0
    const prior = normal.mock.callCount()
    assert(
      playBot(
        state,
        0,
        (_, a) => {
          choice = a.id
        },
        () => {
          consulted++
          return coin
        },
      ),
    )
    return { choice, consulted, ordinary: normal.mock.callCount() - prior }
  }
  assert.deepEqual(choose([], 1), { choice: '6', consulted: 0, ordinary: 1 })
  assert.deepEqual(choose([9, 8, 6], 0.99), { choice: '6', consulted: 1, ordinary: 1 })
  assert.deepEqual(choose([9, 8, 6], 0), { choice: '7', consulted: 1, ordinary: 0 })
})

test('A rejected False Witness tip and no tip consume the same ordinary random choices', (t) => {
  const s = start('claim', ['Mara', 'Edda'])
  s.h[0] = [1]
  assert(play(s, 0, '4'))
  s.skill = 'expert'
  const normal = t.mock.method(Math, 'random', () => 0.3)
  const attempts = []
  for (const facts of [[], [[4, 1]]]) {
    const trial = structuredClone(s)
    trial.prepared = [null, { game: 'claim', name: 'Edda', facts }]
    const draw = normal.mock.callCount()
    let consulted = 0,
      decision
    assert(
      playBot(
        trial,
        1,
        (_, a) => {
          decision = a.id
        },
        () => {
          consulted++
          return 0.99
        },
      ),
    )
    assert.equal(consulted, facts.length)
    attempts.push({ decision, draws: normal.mock.callCount() - draw, next: trial.h })
  }
  assert.deepEqual(attempts[0], attempts[1])
})

test('Muting notes leaves an Opal qualifier’s tie benefit in the prepared decision', () => {
  const ids = ['a', 'b'],
    names = ['Noor', 'Silas']
  const t = {
    members: ids.map((id, i) => ({ id, seed: i + 1, resident: true, name: names[i] })),
    seq: 7,
    phase: 'duel',
    draw: {},
  }
  const fixture = { t, stream, streams: 'matched', index: 0, game: 'gems', ids, names }
  const original = playFixture(fixture),
    muted = playFixture(fixture, 'all')
  assert.deepEqual(
    original.s.prepared.map((p) => p.draw),
    [1, -1],
  )
  assert.deepEqual(muted.s.prepared, original.s.prepared)
  assert.deepEqual(original.moves, muted.moves)
  assert.deepEqual(original.draws, muted.draws)
  assert.throws(() => compareReports({}, { ...fixture, streams: 'legacy' }, original, 31))
})

test('A report replay leaves the primary trajectory unchanged. Day three shows both directions', () => {
  const executable = fileURLToPath(new URL('../scripts/twelve-swarm.js', import.meta.url))
  const run = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [executable, '--seed=31', '--count=1', ...args], {
        encoding: 'utf8',
      }),
    )
  function compare(...flags) {
    const full = run('--streams=matched', ...flags)
    const probe = run('--streams=matched', '--probe=reports', ...flags)
    const { interventions, ...primary } = probe
    assert.deepEqual(primary, full)
    return interventions.stairs
  }
  const current = compare()
  assert.equal(current.better + current.same + current.worse, current.reports)
  const row = compare('--earlierRanks=1')
  assert.equal(row.better + row.same + row.worse, row.reports)
  assert.equal(row.helped.chosen, '5')
  assert.equal(row.hurt.chosen, '5')
  assert.equal(row.helped.alternate, '7')
  assert.equal(row.hurt.alternate, '7')
  assert.deepEqual(
    [row.helped.score, row.helped.otherwise],
    [
      [11, 5],
      [6, 13],
    ],
  )
  assert.deepEqual(
    [row.hurt.score, row.hurt.otherwise],
    [
      [6, 8],
      [4, 4],
    ],
  )
})

test('The report trial still reconstructs all sixteen published opening lines', () => {
  const executable = fileURLToPath(new URL('../scripts/report-trial.js', import.meta.url))
  const result = JSON.parse(execFileSync(process.execPath, [executable], { encoding: 'utf8' }))
  assert.deepEqual(
    result.map((item) => [item.names[0], item.lines.length]),
    [
      ['Noor', 8],
      ['Silas', 8],
    ],
  )
})
