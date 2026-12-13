// Matched full seasons. The named opening roles replace just
// one table on day one. All twelve use their ordinary resident policies
// from then on, including in two-player Crown & Ash.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { active, bot, play, shuffle, start, view } from '../server/games.js'
import { roster } from '../server/survival.js'
import { openTwelve, resolveTwelve, twelveStage } from '../server/twelve.js'
import { prepareTable } from '../server/accords.js'
import { cpu, keyed, options } from './bot-tools.js'
import { signal } from './crown-signals.js'

const args = options()
const seed = Number(args.seed || 4400001)
const count = Number(args.count || 300)
const edition = Number(args.edition || 1)
for (const n of [seed, count, edition]) assert(Number.isSafeInteger(n) && n > 0)
assert(edition <= 3)
const digest = createHash('sha256')
const note = (...row) => digest.update(JSON.stringify(row) + '\n')
const reply = args.reply === '1'
if (args.reply !== undefined) assert(reply)
const cases = reply ? ['both', 'answer'] : ['neither', 'A', 'B', 'both']
const scores = reply
  ? [
      [4, 6, 1, 1],
      [1, 6, 1, 4],
    ]
  : [
      [1, 4, 6, 1],
      [1, 4, 1, 6],
      [1, 4, 6, 1],
      [4, 6, 1, 1],
    ]
const example = reply && count === 1 ? [] : undefined
let tables = 0
function run(k, mode) {
  // Bits 0 to 3 represent A to D. In the reply comparison A and B
  // have already adopted. Only D changes.
  const changes = reply ? (mode ? 0b1011 : 0b0011) : mode
  const rng = (...parts) => keyed(['crown-coalition.1', edition, k, ...parts])
  Math.random = rng('roster')
  const t = openTwelve([], roster, edition)
  Math.random = rng('roles')
  const quartet = shuffle(shuffle(t.draw.pairs)[0])
  const members = new Map(t.members.map((p) => [p.id, p]))
  const rows = quartet.map(() => ({}))
  const achieve = (label, numbers) => {
    for (const [role, n] of quartet.entries()) rows[role][label] = Number(numbers.includes(n))
  }
  note(
    k,
    mode,
    t.members.map((p) => p.name),
    quartet,
  )
  while (t.phase !== 'complete') {
    assert(t.seq <= 11)
    const desk = t.draw.desk
    Math.random = rng('fixture', t.seq)
    const { pairs, game } = twelveStage(t)
    if (desk) note(t.seq, desk.kind, desk.signed, desk.swaps)
    const results = pairs.map((ids, j) => {
      const players = ids.map((id) => members.get(id))
      const slots = players.map((p) => quartet.indexOf(p.seed))
      const seatA = slots.indexOf(0)
      const override = t.seq === 1 && seatA >= 0
      if (override) assert(game === 'crown' && slots.every((x) => x >= 0))
      const deal = rng('deal', t.seq, j)
      const streams = players.map((p) => rng('move', t.seq, j, p.seed))
      Math.random = deal
      const s = start(
        game,
        players.map((p) => p.name),
      )
      prepareTable(t, { s, ids })
      const moves = []
      for (let tick = 0; !s.over; tick++) {
        assert(tick < 700)
        for (let i = 0; i < ids.length; i++) {
          if (!active(s, i)) continue
          Math.random = streams[i]
          const action = override
            ? signal(
                view(s, i),
                s.recalled || [],
                slots[i],
                Boolean(changes & (1 << slots[i])),
                seatA,
                slots.indexOf(1),
              )
            : bot(s, i)
          const rev = s.rev
          Math.random = deal
          assert(play(s, i, action))
          moves.push([i, action])
          if (s.rev !== rev && s.turn === -1) break
        }
      }
      note(
        t.seq,
        j,
        game,
        players.map((p) => p.seed),
        moves,
        s.score,
        s.winner,
      )
      if (override && example) {
        const byRole = (values) => [0, 1, 2, 3].map((role) => values[slots.indexOf(role)])
        example.push({
          seeds: quartet,
          names: byRole(s.names),
          pots: s.pots,
          reveals: s.recalled.map(byRole),
          points: byRole(s.score),
          laterMatchesForD: [],
        })
      }
      tables++
      return { ids, score: s.score, winner: s.winner, observed: s.recalled }
    })
    const stage = t.draw.stage
    const day = t.day
    Math.random = rng('resolve', t.seq)
    resolveTwelve(t, results)
    const row = t.draw.rows.at(-1).row
    if (example && day > 1) {
      const d = quartet[3]
      const match = row.tables.find((table) => table.seeds.includes(d))
      if (match) {
        const pos = match.seeds.indexOf(d)
        const opponent = match.seeds[1 - pos]
        example[mode].laterMatchesForD.push({
          day,
          stage,
          game,
          opponent: t.members[opponent - 1].name,
          score: [match.score[pos], match.score[1 - pos]],
          pieces: t.members[d - 1].pieces,
          qualifyingPlace:
            stage === 'heat' && row.advanced.length ? row.advanced.indexOf(d) + 1 || null : undefined,
        })
      }
    }
    if (stage === 'heat' && day === 1) {
      const pieces = quartet.map((n) => t.members[n - 1].pieces)
      assert.deepEqual(pieces, scores[mode])
    }
    if (stage === 'heat' && day === 3) achieve('bye', row.advanced)
    if (stage === 'playin' || stage === 'playoff')
      achieve(
        stage === 'playin' ? 'survive' : 'semi',
        t.members.filter((p) => p.alive).map((p) => p.seed),
      )
    if (stage === 'semi') achieve('final', row.advanced)
  }
  assert.equal(
    t.members.reduce((sum, p) => sum + p.pieces, 0),
    156,
  )
  achieve('winner', [members.get(t.winner).seed])
  return rows
}

const metrics = ['bye', 'survive', 'semi', 'final', 'winner']
const sums = cases.map(() => Array.from({ length: 4 }, () => ({})))
const pairs = {}
const started = cpu(),
  saved = Math.random
try {
  for (let k = seed; k < seed + count; k++) {
    const rows = cases.map((_, m) => run(k, m))
    for (let i = 0; i < 4; i++)
      for (const key of metrics)
        for (let m = 0; m < cases.length; m++) {
          const value = rows[m][i][key]
          assert([0, 1].includes(value))
          const row = sums[m][i]
          row[key] = (row[key] || 0) + value
          if (m === 0) continue
          for (const base of m === 3 ? [0, 1, 2] : [0]) {
            const label = cases[m] + ' vs ' + cases[base]
            const delta = (pairs[label] ??= Array.from({ length: 4 }, () => ({})))
            const result = (delta[i][key] ??= { gain: 0, lost: 0 })
            const d = value - rows[base][i][key]
            if (d === 1) result.gain++
            if (d === -1) result.lost++
          }
        }
    if ((k - seed + 1) % 100 === 0)
      console.error('groups', k - seed + 1, 'cpu', (cpu() - started) / 1e6)
  }
} finally {
  Math.random = saved
}
console.log(
  JSON.stringify({
    seed,
    count,
    edition,
    cases,
    scores,
    sums,
    pairs,
    example,
    tables,
    cpuUs: cpu() - started,
    hash: digest.digest('hex'),
  }),
)
