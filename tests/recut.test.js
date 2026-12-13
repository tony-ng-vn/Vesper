import { test } from 'node:test'
import assert from 'node:assert/strict'
import { study } from '../public/recut.js'
import { openTwelve, twelveStage, resolveTwelve, twelveBook } from '../server/twelve.js'

const players = Array.from({ length: 12 }, (_, i) => ({ id: 'guest' + i, name: 'Guest' }))
const begin = () => openTwelve(players, [], 2)
function play(season, choose = (_, i) => i % 2) {
  const tables = twelveStage(season).pairs.map((ids, i) => {
    const winner = choose(ids, i)
    return { ids, winner, score: ids.map((_, k) => Number(winner === k)) }
  })
  resolveTwelve(season, tables)
  return season.draw.rows.at(-1).row
}

function compare(season, seat) {
  const book = twelveBook(season, season.members[seat - 1].id)
  const snapshot = structuredClone(book)
  const result = study(book.rows.at(-1), book.rows.at(-2)?.balances || [], seat)
  assert.deepEqual(book, snapshot)
  return result
}

function actual(row, seat) {
  const e = row.balances
    .filter((x) => row.tables.some((t) => t.seeds.includes(x.seed)))
    .sort((a, b) => b.pieces - a.pieces || b.wins - a.wins || a.seed - b.seed)
  const rank = e.findIndex((m) => m.seed === seat) + 1
  let decision = ''
  if (row.day === 3) decision = row.advanced.includes(seat) ? 'Through to Day 4' : 'Play-in'
  if (row.day === 5)
    decision = row.advanced.includes(seat) ? 'Semi-final' : row.out.includes(seat) ? 'Out' : 'Play-off'
  return { rank, pieces: e[rank - 1].pieces, decision }
}

test('An exchanged opening score changes the piece and individual win tiebreaks together', () => {
  const season = begin()
  const saved = structuredClone(season)
  play(season, () => 0)
  const { options } = compare(season, 1)
  assert.equal(options.length, 3)
  for (const { seed, ...change } of options) {
    const repeat = structuredClone(saved)
    const row = play(repeat, (_, i) => (i === 0 ? seed - 1 : 0))
    assert.deepEqual(change, actual(row, 1))
  }
})

test('Undo one contract, clear every contract or sign a different one without revealing other desks', () => {
  const season = begin()
  const checked = []
  for (let round = 0; round < 6; round++) {
    const day = season.day
    if (season.draw.stage !== 'heat' || ![2, 3, 5].includes(day)) {
      play(season)
      continue
    }
    const [[me, opponent], [peer], [x], [y]] = season.draw.pairs
    const saved = structuredClone(season)
    const other = [x, y]
    season.draw.desk.signed = [[me, peer], other]
    const result = play(season)
    const view = compare(season, me)
    assert.deepEqual(view.actual, actual(result, me))
    assert.equal(view.options[0].alone, true)
    assert.equal(view.options[0].pieces, view.actual.pieces + 2)
    assert.equal(view.options.length, day === 5 ? 8 : 12)
    for (const { alone, seed, ...option } of view.options) {
      assert.ok(seed !== me && seed !== opponent)
      const again = structuredClone(saved)
      again.draw.desk.signed = alone ? [other] : seed ? [[me, seed]] : []
      assert.deepEqual(option, actual(play(again), me))
    }
    checked.push(day)
  }
  assert.deepEqual(checked, [2, 3, 5])
})

test('Switching teams preserves the original duels and changes the next opponent', () => {
  const season = begin()
  for (let i = 0; i < 4; i++) play(season)
  twelveStage(season)
  const [[me, peer], [x, y]] = season.draw.teams
  const again = structuredClone(season)
  play(season, (_, k) => k % 2)
  const {
    partner,
    options: [{ seed, ...changed }],
  } = compare(season, me)
  assert.equal(partner, peer)
  assert.equal(seed, y)
  assert.equal(changed.pieces, season.members[me - 1].pieces - 3)
  again.draw.teams.splice(0, 2, [me, y], [x, peer])
  const row = play(again, (_, k) => k % 2)
  assert.deepEqual(changed, actual(row, me))
  assert.ok(again.draw.pairs.some((p) => p.includes(me) && p.includes(y)))
})

test('The runner-up can revisit each final leg with the actual cut and reversed seat order', () => {
  const season = begin()
  while (season.draw.stage !== 'final') play(season)
  for (let i = 0; i < 3; i++) {
    const again = structuredClone(season)
    const me = season.draw.final[1].seed
    play(season, () => 0)
    const {
      options: [outcome],
    } = compare(season, me)
    const row = play(again, () => 1)
    assert.deepEqual(
      outcome.score,
      row.final.map(({ points }) => points),
    )
    assert.equal(outcome.champion, row.advanced[0])
  }
})

test('practice cases preserve the actual cut and remove only the selected cover agreement', async () => {
  const { books, problem } = await import('../public/study-books.js')
  const trials = [
    [2, 7, 10, 11, 5, 'Play-in', 13, 3, 'Through to Day 4'],
    [5, 8, 4, 14, 6, 'Play-off', 12, 7, 'Out'],
  ]
  for (const [ordinal, book] of books.entries()) {
    assert.doesNotMatch(
      JSON.stringify(book),
      /"(?:record|owner|id|events|secret|token|hands|sourceId|guestId|accounts)":/,
    )
    const [index, seed, peer, pieces, rank, decision, without, place, outcome] = trials[ordinal]
    assert.equal(book.seed, seed)
    const record = structuredClone(book)
    const exercise = problem(book, (n) => book.members.find((m) => m.seed === n).name)
    assert.equal(exercise.cut, index)
    assert.doesNotMatch(exercise.prompt, /drew|lost|won/)
    assert.equal(exercise.decide(true).pieces, pieces)
    assert.equal(exercise.decide(false).decision, outcome)
    assert.match(exercise.decide(false).payment, /would have paid/)
    const row = book.rows[index]
    const result = study(row, book.rows[index - 1].balances, seed)
    assert.deepEqual(result.actual, { pieces, rank, decision })
    assert.deepEqual(result.options[0], {
      alone: true,
      seed: peer,
      pieces: without,
      rank: place,
      decision: outcome,
    })
    for (const [i, r] of book.rows.entries()) {
      assert.equal(r.seq, i + 1)
      assert.equal(r.balances.length, 12)
      const comparison = study(r, book.rows[i - 1]?.balances || [], seed)
      if (r.stage === 'heat' && comparison) assert.deepEqual(comparison.actual, actual(r, seed))
    }
    assert.deepEqual(book, record)
  }
})
