// Synthetic tournament with matched seed layouts and seat-specific draws.
// Every candidate action goes through the same legal move handler as a guest.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, view, bot, play } from '../server/games.js'
import { keyed, options } from './bot-tools.js'

const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const levels = { H: 'house', E: 'expert' }
function run(legacy, trial, seed, order, lowSeat = -1) {
  const stream = (k) => keyed([seed, 'sow', trial, k])
  Math.random = stream('deal')
  const s = start('sow', ['North', 'South'])
  if (legacy) delete s.harvestPick
  const total = sum(s.b)
  const rolls = [stream('A'), stream('B')]
  const bySeat = [0, 0]
  const repeats = [0, 0]
  let turns = 0,
    prior,
    streak = 0,
    max = 0,
    halfLead
  while (!s.over) {
    const seat = s.turn
    const v = view(s, seat)
    if (!legacy) {
      assert.equal(v.round, 1 + Math.floor(turns / 2))
      assert.equal(v.harvestPick, 1 + (turns % 2))
      if (seat === prior) {
        assert.equal(v.harvestPick, 1)
        assert(s.score[seat] <= s.score[1 - seat])
        assert.match(v.hint, /You go again/)
        repeats[Number(s.score[seat] === s.score[1 - seat])]++
      }
    }
    Math.random = rolls[seat]
    let id = bot(s, seat, levels[order[seat]])
    if (seat === lowSeat && !bySeat[seat]) {
      // The bot still consumes the original tie-break draws. Give the
      // intervention its own stream and change only this one first pick.
      let low = Infinity,
        options = []
      for (const a of v.actions) {
        const next = structuredClone(s)
        assert(play(next, seat, a.id))
        const gain = next.score[seat] - s.score[seat]
        if (gain < low) {
          low = gain
          options = []
        }
        if (gain === low) options.push(a.id)
      }
      id = options[Math.floor(stream('low' + seat)() * options.length)]
    }
    assert(play(s, seat, id))
    max = Math.max(max, (streak = seat === prior ? streak + 1 : 1))
    bySeat[seat]++
    turns++
    if (turns === 6) halfLead = s.score[0] - s.score[1]
    prior = seat
    assert(turns <= 12 && max <= 2 && Math.abs(bySeat[0] - bySeat[1]) <= 1)
    assert.equal(sum(s.score) + sum(s.b), total)
    if (!s.over) {
      if (legacy || turns % 2) assert.equal(s.turn, 1 - seat)
      else assert.equal(s.turn, s.score[seat] <= s.score[1 - seat] ? seat : 1 - seat)
    }
  }
  assert(turns === 12 || sum(s.b) === 0)
  const winner = s.score[0] === s.score[1] ? -1 : Number(s.score[1] > s.score[0])
  assert.equal(s.winner, winner)
  return { points: winner === -1 ? 0.5 : 1 - winner, repeats, turns, max, halfLead }
}

export function granaryPlay(count, seed, legacy, probe = false) {
  assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(seed))
  const original = Math.random
  const rows = { EE: [0, 0, 0], HH: [0, 0, 0], EH: [0, 0, 0], HE: [0, 0, 0] }
  const low = [
    [0, 0, 0],
    [0, 0, 0],
  ]
  let trailed = 0,
    recovered = 0
  let maxStreak = 0,
    behind = 0,
    ties = 0,
    early = 0,
    points = 0,
    squares = 0
  try {
    for (let trial = 0; trial < count; trial++) {
      let expert = 0
      for (const [order, counts] of Object.entries(rows)) {
        const match = run(legacy, trial, seed, order)
        counts[2 - 2 * match.points]++
        if (order === 'EE') {
          if (match.halfLead) {
            trailed++
            if ((match.points - 0.5) * match.halfLead < 0) recovered++
          }
          if (probe)
            for (const i of [0, 1]) {
              const test = run(legacy, trial, seed, order, i)
              const change = (test.points - match.points) * (1 - 2 * i)
              low[i][1 + Math.sign(change)]++
            }
        }
        maxStreak = Math.max(maxStreak, match.max)
        behind += match.repeats[0]
        ties += match.repeats[1]
        early += Number(match.turns < 12)
        if (order === 'EH') expert += match.points / 2
        if (order === 'HE') expert += (1 - match.points) / 2
      }
      points += expert
      squares += expert * expert
    }
  } finally {
    Math.random = original
  }
  const mean = points / count
  const se = count > 1 ? Math.sqrt((squares - count * mean * mean) / (count * (count - 1))) : null
  return {
    count,
    seed,
    legacy,
    rows,
    mean,
    se,
    early,
    maxStreak,
    behind,
    ties,
    trailed,
    recovered,
    ...(probe ? { low } : {}),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  for (const legacy of [true, false])
    console.log(
      JSON.stringify(
        granaryPlay(Number(args.count ?? 128), Number(args.seed ?? 405921), legacy, args.probe === '1'),
      ),
    )
}
