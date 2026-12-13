// Rebuild the two synthetic day-three cases in docs/REPORTS.md, including
// the reply to every legal opening. Only one seat's report is exported.
import assert from 'node:assert/strict'
import { hands } from '../public/report-hand.js'
import { lines as noor } from '../public/report-noor.js'
import { lines as silas } from '../public/report-silas.js'
import { keyed } from './bot-tools.js'
import { playFixture, fixtureStreams } from './twelve-streams.js'
import { start, play } from '../server/games.js'
import { openTwelve, twelveStage, resolveTwelve } from '../server/twelve.js'
import { roster } from '../server/survival.js'
import { dealFor, prepareTable } from '../server/accords.js'
import { rankSeats } from '../public/programme.js'

const stream = (...keys) => keyed(['the-twelve-v1', 31, 1, ...keys])
const result = (ids, { s }) => ({ ids, winner: s.winner, score: s.score, observed: s.recalled })
function opening({ t, game, names, ids, index, earlierRanks }, card) {
  const { deal, turn } = fixtureStreams(stream, t.seq, index, 'matched', earlierRanks)
  Math.random = deal
  const s = start(game, names)
  prepareTable(t, { s, ids })
  assert(play(s, 0, String(card)))
  assert(turn(s, 1))
  for (let j = 1; j < 8; j++) assert(turn(s, 0) && turn(s, 1))
  assert(s.over)
  return result(ids, { s })
}
function place(t, seed) {
  const sorted = [...t.members].sort(rankSeats)
  const i = sorted.findIndex((p) => p.seed === seed)
  return { rank: i + 1, pieces: sorted[i].pieces }
}
function exercise({ fixture, played }, results) {
  const { t, ids, names, index } = fixture
  const [me, rival] = ids.map((id) => t.members.find((p) => p.id === id))
  const { report, signed } = dealFor(t, me.seed)
  assert.equal(signed, null)
  assert.equal(report.subject, rival.seed)
  const cards = played.s.prepared[0].facts
  assert(report.lines[0].endsWith(cards.join('  ')))
  const source = t.members.find((p) => p.seed === report.source).name
  const muted = playFixture(fixture, 0)
  const lines = Array.from({ length: 8 }, (_, i) => {
    const line = opening(fixture, i + 1)
    const outcome = structuredClone(t)
    Math.random = stream('next', t.seq)
    resolveTwelve(
      outcome,
      results.map((r, k) => (k === index ? line : r)),
    )
    const standing = place(outcome, me.seed)
    const moves = line.observed.map((pair) => pair.join('')).join('')
    return { moves, score: line.score, ...standing }
  })
  const actual = played.s.recalled[0][0],
    without = muted.s.recalled[0][0]
  assert.deepEqual([actual, without], [5, 7])
  for (const [card, match] of [
    [actual, played],
    [without, muted],
  ]) {
    assert.deepEqual(lines[card - 1].score, match.s.score)
    assert.equal(lines[card - 1].moves, match.s.recalled.flat().join(''))
  }
  return { names, source, cards, ...place(t, me.seed), lines }
}
function capture() {
  Math.random = stream('draw')
  const t = openTwelve([], roster, 1)
  for (let day = 1; day <= 3; day++) {
    Math.random = stream('heats', day)
    const { pairs, game } = twelveStage(t)
    const tables = pairs.map((ids, index) => {
      const names = ids.map((id) => t.members.find((p) => p.id === id).name)
      const fixture = { t, stream, streams: 'matched', index, game, ids, names, earlierRanks: true }
      return { fixture, played: playFixture(fixture) }
    })
    const results = tables.map(({ fixture, played }) => result(fixture.ids, played))
    if (day === 3) {
      assert.equal(game, 'stairs')
      return [1, 4].map((i) => exercise(tables[i], results))
    }
    Math.random = stream('next', day)
    resolveTwelve(t, results)
  }
}
const original = Math.random
try {
  const sample = capture()
  assert.deepEqual(
    sample,
    hands.map((hand, i) => ({ ...hand, lines: i === 0 ? noor : silas })),
  )
  console.log(JSON.stringify(sample))
} finally {
  Math.random = original
}
