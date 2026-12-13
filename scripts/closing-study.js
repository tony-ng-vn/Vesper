// Explore each seat's last choice. Only generates disposable local matches.
// node scripts/closing-study.js --game=crown --trial=3
import assert from 'node:assert/strict'
import { active, games, play, start, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { beginRecord, completeRecord, playerRecord, recordMove } from '../server/records.js'
import { seatResult } from '../public/scoring.js'
import { keyed, options } from './bot-tools.js'

const controls = new Set(['back', 'undo', 'reset', 'shuffle'])
const forward = (v) => v.actions.map((a) => a.id).filter((id) => !controls.has(id))
const chance = Symbol('future random draw')
const seed = 241214
const original = Math.random

// A stronger claim than "the two policies finished the same". Verify every
// forward continuation on this deal, including every opponent response.
// A new draw, a search limit or a single contrary ending voids this proof.
function fixed(root, winner) {
  let remaining = 512
  function all(s, depth) {
    if (s.over) return s.winner === winner
    if (depth >= 32) return false
    const i = active(s, 0) ? 0 : 1
    const moves = forward(view(s, i))
    return (
      moves.length > 0 &&
      moves.every((move) => {
        if (--remaining < 0) return false
        const child = structuredClone(s)
        assert(play(child, i, move))
        return all(child, depth + 1)
      })
    )
  }
  Math.random = () => {
    throw chance
  }
  try {
    return all(root, 0)
  } catch (error) {
    if (error !== chance) throw error
    return false
  } finally {
    Math.random = original
  }
}

function trial(id, n, totals, trace) {
  const stream = (rev, channel) => keyed([seed, id, n, rev, channel])
  Math.random = stream(-1, 'deal')
  const s = start(id, ['North', 'South'])
  if (id === 'veil') s.botSeats = [true, true]
  const users = { A: {}, B: {} }
  const m = { s, human: true, ids: games[id].solo ? ['A'] : ['A', 'B'] }
  m.record = beginRecord(m, users)
  const forks = []
  const order = n % 2 ? [1, 0] : [0, 1]

  function finish(state, replace) {
    const record = !replace
    while (!state.over) {
      const { rev } = state
      const seats = order.filter((i) => active(state, i))
      assert(rev < 750 && seats.length)
      let snapshot
      // Consult both policies on the uncommitted position, even for the
      // overridden action. Dealer and seats have independent revision keys.
      const moves = seats.map((i) => {
        const v = view(state, i)
        Math.random = stream(rev, i)
        const pick = decide(v, 'expert', state.recalled, id === 'pact' ? state.history : undefined)
        assert(v.actions.some((a) => a.id === pick))
        if (record && !controls.has(pick)) {
          const other = forward(v).filter((k) => k !== pick)
          if (other.length) {
            snapshot ??= structuredClone(state)
            forks[i] = { snapshot, pick, other }
          }
        }
        if (replace?.rev === rev && replace.i === i) {
          assert.equal(pick, replace.pick)
          return replace.move
        }
        return pick
      })
      const sealed = record && seats.length === 2 && JSON.stringify(view(state, seats[1]))
      Math.random = stream(rev, 'deal')
      for (const [k, i] of seats.entries()) {
        if (record) {
          const legal = view(state, i).actions.map((a) => a.id)
          const score = [...state.score]
          if (k) assert.equal(JSON.stringify(view(state, i)), sealed)
          assert(recordMove(m, i, moves[k], 'human'))
          const e = m.record.events.at(-1)
          assert.deepEqual(e.before.legal, legal)
          assert.deepEqual(e.before.score, score)
          assert.equal(e.id, moves[k])
        } else assert(play(state, i, moves[k]))
      }
      assert.equal(state.rev, rev + 1)
      if (record) {
        if (sealed) totals.sealed++
        for (const e of m.record.events.slice(-seats.length)) {
          assert.deepEqual(e.after.score, state.score)
          totals.moves++
        }
      }
    }
    return state
  }

  const { winner } = finish(s)
  assert([-1, 0, 1].includes(winner))
  totals.results[winner === -1 ? 1 : 2 * winner]++
  const row = completeRecord('sample', m, users)
  assert.equal(playerRecord(row, 'visitor'), null)
  assert.equal(row.header.winner, winner)
  assert.deepEqual(row.header.score, s.score)
  for (const [i, user] of m.ids.entries()) {
    const own = m.record.events.filter((e) => e.seat === i)
    assert.deepEqual(playerRecord(row, user).events, own)
    if (!forks[i]) continue
    const { snapshot, pick, other } = forks[i]
    const { rev } = snapshot
    const result = (w) => seatResult(w, i, games[id].coop)
    const fork = (move) => finish(structuredClone(snapshot), { rev, i, pick, move })
    const baseline = fork(pick)
    assert.equal(baseline.winner, winner)
    assert.deepEqual(baseline.score, s.score)
    const outcomes = other.map((move) => {
      const end = fork(move)
      return { move, result: result(end.winner), score: end.score }
    })
    const rank = (r) => ['loss', 'draw', 'win'].indexOf(r)
    const changed = outcomes.some((a) => a.result !== result(winner))
    const better = outcomes.some((a) => rank(a.result) > rank(result(winner)))
    const locked = !changed && fixed(snapshot, winner)
    if (better) totals.better++
    if (locked && outcomes.some((a) => a.score.some((x, j) => x !== s.score[j]))) totals.movedScore++
    totals.seats++
    totals.branches += other.length
    if (changed) totals.changed++
    if (locked) totals.fixed++
    if (trace)
      console.log(
        JSON.stringify({
          n,
          i,
          rev,
          round: snapshot.round,
          before: snapshot.score,
          pick,
          result: result(winner),
          score: s.score,
          outcomes,
          locked,
        }),
      )
  }
}

const args = options()
const count = args.trial == null ? Number(args.count ?? 64) : 1
const first = Number(args.trial ?? 0)
assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(first) && first >= 0)
for (const id of args.game ? [args.game] : Object.keys(games)) {
  assert(games[id])
  const totals = {
    id,
    seed,
    count,
    results: [0, 0, 0],
    seats: 0,
    changed: 0,
    better: 0,
    fixed: 0,
    movedScore: 0,
    branches: 0,
    moves: 0,
    sealed: 0,
  }
  for (let n = first; n < first + count; n++) {
    try {
      trial(id, n, totals, args.trial != null)
    } catch (error) {
      console.error('Reproduce with --game=' + id + ' --trial=' + n)
      throw error
    } finally {
      Math.random = original
    }
  }
  console.log(JSON.stringify(totals))
}
