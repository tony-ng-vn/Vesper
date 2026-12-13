// Offline, synthetic seats only. Run each variant in a fresh process.
// Separate per-table deal streams prevent a short final from changing the
// next season's entrants. A failed line is its own one-season reproducer.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { start, playBot, active } from '../server/games.js'
import { roster } from '../server/survival.js'
import { openTwelve, twelveStage, resolveTwelve, twelveBook } from '../server/twelve.js'
import { prepareTable } from '../server/accords.js'
import { keyed, options } from './bot-tools.js'

const args = options()
const count = Number(args.count || 1000)
const first = Number(args.seed || 1)
const policy = args.policy || 'full'
const replay = args.replay === 'yes'
assert.ok(['full', 'silent', 'no-study'].includes(policy))
assert.ok(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(first))
const total = {
  first,
  count,
  policy,
  matches: 0,
  decisions: 0,
  draws: 0,
  pieces: 0,
  cover: 0,
  transfers: 0,
  voluntaryTeams: 0,
  reports: 0,
  twoGames: 0,
  seedWins: Array(12).fill(0),
  people: {},
  tables: {},
}
const increment = (obj, field) => {
  obj[field] = (obj[field] || 0) + 1
}
const transcript = createHash('sha256')
function emit(row) {
  const line = JSON.stringify(row) + '\n'
  if (replay) process.stdout.write(line)
  transcript.update(line)
}
function compete(seed) {
  const edition = Number(args.edition || 1 + ((seed - 1) % 3))
  const stream = (...keys) => keyed(['the-twelve-v1', seed, edition, ...keys])
  Math.random = stream('draw')
  const t = openTwelve([], roster, edition)
  const player = (id) => t.members.find((a) => a.id === id)
  emit({ seed, edition, entrants: t.members.map((a) => a.name) })
  let pool = 0
  while (t.phase !== 'complete') {
    assert.ok(t.seq <= 11)
    const d = t.draw.desk
    if (d) {
      if (policy === 'silent') {
        d.offers = []
        d.swaps = []
        d.signed = []
        d.notes = {}
      }
      if (d.kind === 'cover') total.cover += d.signed.length
      else total.voluntaryTeams += d.signed.length
      total.reports += d.swaps.length * 2
    }
    Math.random = stream('heats', t.seq)
    const { pairs, game } = twelveStage(t)
    const playing = pairs.flat()
    assert.equal(playing.length, new Set(playing).size)
    assert.ok(playing.every((id) => player(id).alive))
    if (t.phase === 'main') pool += playing.length * 3
    const metric = (total.tables[game + '-' + pairs[0].length] ??= {
      matches: 0,
      decisions: 0,
      draws: 0,
      wonAt: Array(pairs[0].length).fill(0),
    })
    const results = pairs.map((ids, i) => {
      const rng = stream('table', t.seq, i)
      Math.random = rng
      const s = start(
        game,
        ids.map((id) => player(id).name),
      )
      prepareTable(t, { s, ids })
      if (policy === 'no-study' && s.prepared)
        s.prepared = s.prepared.map((plan) => (plan ? { ...plan, facts: [] } : null))
      const moves = []
      const seats = ids.map((id) => player(id).seed)
      for (let j = 0; !s.over; j++) {
        assert.ok(j < 750, game + ' ran beyond the limit')
        const before = moves.length
        for (let k = 0; k < ids.length; k++) {
          if (!active(s, k)) continue
          const rev = s.rev
          assert.ok(
            playBot(s, k, (v, a) => {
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
      total.matches++
      metric.matches++
      total.decisions += moves.length
      metric.decisions += moves.length
      if (s.winner < 0) {
        total.draws++
        metric.draws++
      } else {
        metric.wonAt[s.winner]++
      }
      emit({ seed, seq: t.seq, game, seats, moves, winner: s.winner, score: s.score })
      return { ids, winner: s.winner, score: s.score, observed: s.recalled }
    })
    if (d?.kind === 'cover') {
      const outcome = (n) => {
        const id = t.members[n - 1].id
        const a = results.find(({ ids }) => ids.includes(id))
        return a.winner < 0 ? 0 : a.ids[a.winner] === id ? 1 : -1
      }
      for (const [a, b] of d.signed) total.transfers += Number(outcome(a) * outcome(b) === -1)
    }
    Math.random = stream('next', t.seq)
    resolveTwelve(t, results)
    assert.ok(t.members.every((p) => Number.isInteger(p.pieces) && p.pieces >= 0))
    assert.equal(
      t.members.reduce((a, p) => a + p.pieces, 0),
      pool,
    )
    emit({ seq: t.seq - 1, stage: t.draw.rows.at(-1).row, contracts: d?.signed, exchanges: d?.swaps })
  }
  const winner = player(t.winner)
  assert.deepEqual(
    t.members.filter((a) => a.alive),
    [winner],
  )
  assert.equal(twelveBook(t, t.winner).winner, winner.seed)
  assert.equal(pool, 156)
  total.pieces += pool
  total.seedWins[winner.seed - 1]++
  increment(total.people, winner.name)
  if (t.draw.leg === 2) total.twoGames++
  if (args.winners)
    process.stdout.write(
      JSON.stringify({
        seed,
        edition,
        winner: winner.seed,
        pieces: t.members.map((a) => a.pieces),
        final: t.draw.final,
      }) + '\n',
    )
}
const original = Math.random
try {
  for (let seed = first; seed < first + count; seed++) {
    try {
      compete(seed)
    } catch (err) {
      console.error(
        JSON.stringify({
          seed,
          edition: args.edition,
          policy,
          reproduce:
            'node scripts/twelve-swarm.js --seed=' +
            seed +
            ' --count=1 --policy=' +
            policy +
            (args.edition ? ' --edition=' + args.edition : '') +
            ' --replay=yes',
        }),
      )
      throw err
    }
  }
} finally {
  Math.random = original
}
console.log(JSON.stringify({ ...total, sha256: transcript.digest('hex') }))
