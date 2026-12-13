// Offline, synchronous fixtures only. Keep the same policy and the
// ordinary dealer on both arms of every intervention.
import assert from 'node:assert/strict'
import { start, playBot, active, view, play } from '../server/games.js'
import { studyChoice } from './twelve-20261212.js'
import { ids, margin } from '../server/bots-common.js'
import { rankPayoffs } from '../server/bots-duels.js'
import { mixture, sample } from '../server/bots-mix.js'
import { prepareTable } from '../server/accords.js'

// The two published day-three report exercises use the earlier
// Procession Expert and its contemporary report consultation. No live
// guest, season, save or replay carries this flag.
function previousRanks(s, i, capture, read) {
  if (s.id !== 'stairs') return playBot(s, i, capture, read)
  assert.equal(s.skill, 'expert')
  const v = view(s, i),
    prior = s.recalled || []
  // The frozen policy uses Math.random. Temporarily supply a separate
  // report stream for matched trials, keeping legacy draws in sequence.
  const ordinary = Math.random
  let tip
  try {
    if (read) Math.random = read
    tip = studyChoice(v, prior, s.prepared?.[i])
  } finally {
    Math.random = ordinary
  }
  if (tip != null) return play(s, i, tip, capture)
  if (v.actions.length === 1) return play(s, i, v.actions[0].id, capture)
  const mine = ids(v),
    history = prior.map((row) => row[1 - i])
  const other = [1, 2, 3, 4, 5, 6, 7, 8].filter((rank) => !history.includes(rank))
  const table = rankPayoffs(mine, other, margin(v), 0, true, true, history)
  return play(s, i, String(mine[sample(mixture(table).policy)]), capture)
}

export function fixtureStreams(stream, seq, index, mode, earlierRanks = false) {
  const source = stream('table', seq, index)
  const act = earlierRanks ? previousRanks : playBot
  if (mode === 'legacy') return { deal: source, turn: act }
  assert.equal(mode, 'matched')
  const draws = []
  const counts = new Map()
  function deal() {
    const value = source()
    draws.push(value)
    return value
  }
  function turn(s, i, capture) {
    // Multiple raises can belong to the same seat and round. A shorter
    // bidding war must not shift anyone's first choice in the next round.
    const id = s.round + '-' + i
    const n = counts.get(id) || 0
    const key = [seq, index, s.round, i, n]
    const saved = Math.random
    let report
    const read = () => (report ??= stream('report', ...key))()
    try {
      Math.random = stream('turn', ...key)
      return act(
        s,
        i,
        (v, a) => {
          capture?.(v, a)
          counts.set(id, n + 1)
          // The capture is after the policy and before move/resolve, where
          // the game may deal the next card or roll a fresh hand of dice.
          Math.random = deal
        },
        read,
      )
    } finally {
      Math.random = saved
    }
  }
  return { deal, turn, draws }
}

export function playFixture(
  { t, stream, streams, index, game, ids, names, earlierRanks },
  muted = null,
) {
  const saved = Math.random
  const { deal, turn, draws } = fixtureStreams(stream, t.seq, index, streams, earlierRanks)
  try {
    Math.random = deal
    const s = start(game, names)
    prepareTable(t, { s, ids })
    if (muted != null && s.prepared)
      s.prepared = s.prepared.map((plan, i) =>
        plan && (muted === 'all' || muted === i) ? { ...plan, facts: [] } : plan,
      )
    const moves = []
    for (let j = 0; !s.over; j++) {
      assert.ok(j < 750, game + ' ran beyond the limit')
      const before = moves.length
      for (let k = 0; k < ids.length; k++) {
        if (!active(s, k)) continue
        const rev = s.rev
        assert.ok(
          turn(s, k, (v, a) => {
            assert.ok(v.actions.some((action) => action.id === a.id))
            moves.push([k, a.id])
          }),
        )
        if (s.rev !== rev && s.turn === -1) break
      }
      assert.ok(moves.length > before, game + ' stalled')
    }
    assert.ok(s.score.every(Number.isFinite))
    assert.ok(s.winner >= -1 && s.winner < ids.length)
    return { s, moves, draws }
  } finally {
    Math.random = saved
  }
}

const points = (s, i) => (s.winner < 0 ? 0.5 : Number(s.winner === i))
// Hold the entire draw and all agreements fixed. Mute just one seat's
// report, retaining their ordinary profile and personal value of a draw.
// Only the unmodified match counts toward the actual season.
export function compareReports(summary, fixture, played, seed) {
  const { game, streams, t, index } = fixture
  assert.equal(streams, 'matched')
  for (const [i, plan] of (played.s.prepared || []).entries()) {
    if (!plan?.facts?.length) continue
    const other = playFixture(fixture, i)
    assert.deepEqual(other.draws, played.draws)
    assert.equal(other.moves.length, played.moves.length)
    const j = played.moves.findIndex(([k, a], j) => k !== other.moves[j][0] || a !== other.moves[j][1])
    const delta = points(played.s, i) - points(other.s, i)
    const row = (summary[game] ??= {
      reports: 0,
      changed: 0,
      better: 0,
      same: 0,
      worse: 0,
      with: 0,
      without: 0,
    })
    row.reports++
    row.with += points(played.s, i)
    row.without += points(other.s, i)
    row[delta > 0 ? 'better' : delta < 0 ? 'worse' : 'same']++
    if (j === -1) {
      assert.deepEqual(other.s.score, played.s.score)
      assert.equal(other.s.winner, played.s.winner)
      continue
    }
    assert.equal(played.moves[j][0], i)
    assert.equal(other.moves[j][0], i)
    row.changed++
    const label = delta > 0 ? 'helped' : delta < 0 ? 'hurt' : 'neutral'
    row[label] ??= {
      seed,
      edition: t.config.edition,
      seq: t.seq,
      table: index,
      seat: i,
      action: j + 1,
      chosen: played.moves[j][1],
      alternate: other.moves[j][1],
      score: played.s.score,
      otherwise: other.s.score,
    }
  }
}
