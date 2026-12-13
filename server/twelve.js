// A twelve-seat programme. Seat numbers, unlike connection and stand-in
// IDs, survive absences. Only the sheet and the owner's book cross the wire.
import { clinched, editions, opalBuyer, rankSeats, settleHeat } from '../public/programme.js'
import { shuffle } from './games.js'
import { openDesk, closeDesk, deskView, dealFor, witnessReport } from './accords.js'

export const twelveConfig = (edition) => ({
  format: 'twelve',
  edition: [1, 2, 3].includes(edition) ? edition : 1,
  count: 12,
  pieces: 0,
})
const ranking = (t) => t.members.filter((a) => a.alive).sort(rankSeats)
const seat = (t, n) => t.members[n - 1]
const chunks = (seats, n = 2) =>
  Array.from({ length: seats.length / n }, (_, i) => seats.slice(n * i, n * i + n))
const across = (seats) =>
  Array.from({ length: seats.length / 2 }, (_, k) => [seats[k], seats[seats.length - 1 - k]])
// In every quartet, all four guests change sides between the two heats.
// The other uncoupled seat has personally seen the next opponent play.
const exchange = (pairs) =>
  chunks(pairs).flatMap(([[a, b], [c, d]]) => [
    [b, c],
    [d, a],
  ])
const cutIndex = { playin: 0, playoff: 1, semi: 2 }

export function openTwelve(players, roster, edition) {
  if (players.length > 12 || new Set(players.map((p) => p.id)).size !== players.length)
    throw Error('Expected twelve distinct seats or fewer')
  const entrants = players.map(({ id, name }) => ({ id, name, resident: false }))
  for (const n of shuffle(roster.map((_, index) => index))) {
    if (entrants.length === 12) break
    entrants.push({ id: 'bot' + n, name: roster[n], resident: true })
  }
  if (entrants.length !== 12) throw Error('Not enough residents')
  const t = {
    members: shuffle(entrants).map((p, i) => ({ ...p, seed: i + 1, pieces: 0, wins: 0, alive: true })),
    config: twelveConfig(edition),
    day: 1,
    seq: 0,
    phase: 'main',
    ready: [],
    log: [],
    running: false,
    draw: {
      rows: [],
      final: [],
      leg: 0,
      publicFinal: true,
      ...(edition === 3 ? { opalPriority: true } : {}),
    },
  }
  begin(
    t,
    'heat',
    chunks(
      t.members.map((p) => p.seed),
      4,
    ),
  )
  return t
}

export function twelveGame(t) {
  const d = t.draw
  const programme = editions[t.config.edition - 1]
  if (d.stage === 'complete') return null
  if (d.stage === 'heat') return programme.heats[t.day - 1]
  if (d.stage === 'final') return programme.finals[d.leg - 1]
  return programme.cuts[cutIndex[d.stage]]
}

function begin(t, stage, pairs) {
  const d = t.draw
  t.seq++
  t.phase = stage === 'heat' ? 'main' : stage === 'final' ? 'final' : 'duel'
  t.ready = []
  t.running = false
  d.stage = stage
  d.pairs = pairs
  d.teams = []
  if (stage === 'heat' && t.day > 1) openDesk(t)
}

export function hasSeat(t, a) {
  return (
    a.alive &&
    t.phase !== 'complete' &&
    (t.phase === 'main' || t.draw.pairs.some((pair) => pair.includes(a.seed)))
  )
}

// Called at the authoritative readiness barrier. Re-reading an already
// allocated table, including after recovery, never deals a different pair.
export function twelveStage(t) {
  if (t.phase === 'complete') return null
  const d = t.draw
  const desk = d.desk
  if (desk && !desk.closed) {
    closeDesk(t)
    if (desk.kind === 'partner') {
      const chosen = desk.signed.flat()
      const single = ranking(t)
        .map((a) => a.seed)
        .filter((n) => !chosen.includes(n))
      // The private ledger records proposer first. The public fixture must
      // neither encode that direction nor let the proposer choose a side.
      const agreed = desk.signed.map(([a, b]) => shuffle(a < b ? [a, b] : [b, a]))
      d.teams = shuffle([...agreed, ...chunks(shuffle(single))])
      d.pairs = chunks(d.teams).flatMap(([[a, b], [c, d]]) => [
        [a, c],
        [d, b],
      ])
    }
  }
  return { game: twelveGame(t), pairs: d.pairs.map((ids) => ids.map((n) => seat(t, n).id)) }
}

function summarize(t, results) {
  const d = t.draw
  if (!d.pairs.length || results.length !== d.pairs.length)
    throw Error('A result is required from every table')
  // Validate every table and index before touching anyone's balance.
  return results.map(({ ids, winner, score, observed }, k) => {
    const seeds = d.pairs[k]
    if (
      ids.length !== seeds.length ||
      ids.some((id, i) => seat(t, seeds[i]).id !== id) ||
      score.length !== seeds.length ||
      !score.every(Number.isFinite) ||
      !Number.isInteger(winner) ||
      winner < -1 ||
      winner >= seeds.length
    )
      throw Error('Invalid table result')
    const table = { seeds, score: [...score], winner: winner < 0 ? 0 : seeds[winner] }
    // Keep the table draw intact in the chronicle and private records.
    // Only the cut uses the public identity of the first buyer.
    if (winner === -1 && d.stage === 'playoff' && d.opalPriority)
      table.firstBuyer = seeds[opalBuyer(observed)] ?? 0
    return table
  })
}

function split(t, row) {
  const order = ranking(t).map((a) => a.seed)
  if (t.day === 3) {
    row.advanced.push(...order.slice(0, 4))
    return ['playin', across(order.slice(4))]
  }
  row.advanced.push(...order.slice(0, 2))
  row.out.push(...order.slice(6))
  return ['playoff', across(order.slice(2, 6))]
}

function standings(t, row, cover) {
  const earned = settleHeat(row.tables, row.teams, cover)
  for (const a of ranking(t)) a.pieces += earned[a.seed]
  for (const table of row.tables) if (table.winner) seat(t, table.winner).wins++
  if (t.day === 3 || t.day === 5) return split(t, row)
  t.day++
  if (t.day === 5) return ['heat', row.teams.map(([a, b], k) => (k % 2 ? [a, b] : [b, a]))]
  if (t.day === 3) return ['heat', exchange(t.draw.pairs)]
  // Opposite ends of each new quartet see one another's next opponents.
  const groups = row.tables.map((table) => shuffle([...table.seeds]))
  const seats = []
  for (let k = 0; k < 4; k++) for (const group of groups) seats.push(group[k])
  return ['heat', chunks(seats)]
}

function knockouts(t, row) {
  for (const match of row.tables) {
    // The higher qualifier sits first and keeps any unresolved tie.
    const winner = match.winner || match.firstBuyer || match.seeds[0]
    row.advanced.push(winner)
    row.out.push(match.seeds.find((id) => id !== winner))
  }
  const live = ranking(t)
    .map((a) => a.seed)
    .filter((n) => !row.out.includes(n))
  if (row.stage === 'playin') {
    t.day++
    return ['heat', []] // Partners decide the draw at the readiness barrier.
  }
  if (row.stage === 'playoff') return ['semi', across(live)]
  t.draw.final = live.map((seed) => ({ seed, points: 0 }))
  t.draw.leg = 1
  return ['final', [live]]
}

function championship(t, row) {
  const d = t.draw
  const { winner, seeds } = row.tables[0]
  for (const f of d.final) f.points += !winner ? 1 : winner === f.seed ? 2 : 0
  row.final = d.final.map((a) => ({ ...a }))
  const champion = clinched(d.final, d.leg)
  if (!champion) {
    d.leg++
    return ['final', [[...seeds].reverse()]]
  }
  row.advanced.push(champion)
  row.out.push(seeds.find((n) => n !== champion))
  t.winner = seat(t, champion).id
  return null
}

// Each chapter has a single transition. Store the standings at the time,
// not a reference to the current balance or a rival's entire game state.
export function resolveTwelve(t, results) {
  if (t.phase === 'complete' || (t.draw.desk && !t.draw.desk.closed))
    throw Error('This round is not awaiting results')
  const d = t.draw
  const row = {
    seq: t.seq,
    day: t.day,
    stage: d.stage,
    game: twelveGame(t),
    ...(d.leg ? { leg: d.leg } : {}),
    tables: summarize(t, results),
    teams: d.teams,
    advanced: [],
    out: [],
  }
  const accounts = {}
  for (const member of t.members) {
    const entry = dealFor(t, member.seed)
    if (entry) accounts[member.seed] = entry
  }
  const cover = d.desk?.kind === 'cover' ? d.desk.signed : []
  const next =
    t.phase === 'main'
      ? standings(t, row, cover)
      : t.phase === 'duel'
        ? knockouts(t, row)
        : championship(t, row)
  for (const n of row.out) seat(t, n).alive = false
  row.balances = t.members.map(({ seed, pieces, wins, alive }) => ({ seed, pieces, wins, alive }))
  const records = results.map(({ record }) => record || null)
  d.rows.push({ row, records, accounts })
  // A new dossier exists only when there will be another heat of the
  // same game. No unopened choice or private notebook enters it.
  delete d.samples
  if (row.stage === 'heat' && (row.day === 2 || row.day === 4)) {
    d.samples = {}
    row.tables.forEach(({ seeds }, i) => {
      for (let j = 0; j < 2; j++) {
        const seen = witnessReport(row.game, seeds, j, results[i].observed)
        if (seen) d.samples[seeds[j]] = seen
      }
    })
  }
  delete d.desk
  if (next) return begin(t, ...next)
  t.phase = d.stage = 'complete'
  t.running = false
  t.ready = []
  d.pairs = []
  d.teams = []
  t.seq++
}

// Positive lists are deliberate. Draws also hold unpublished observations,
// agreement replies, match IDs and the source material for private reviews.
export function twelveSheet(t, id) {
  const mine = t.members.find((a) => a.id === id)
  const { stage, pairs, teams, final, leg, rows } = t.draw
  return {
    stage,
    pairs,
    teams,
    final,
    ...(leg ? { leg } : {}),
    ...(t.draw.opalPriority ? { opalPriority: true } : {}),
    last: rows.at(-1)?.row ?? null,
    desk: mine ? deskView(t, mine.seed) : null,
  }
}

export function twelveBook(t, id) {
  const mine = t.members.find((a) => a.id === id)
  if (!mine) return null
  return {
    edition: t.config.edition,
    seed: mine.seed,
    members: t.members.map(({ seed, name }) => ({ seed, name })),
    winner: t.members.find((a) => a.id === t.winner)?.seed || 0,
    rows: t.draw.rows.map(({ row, records, accounts, gallery }) => {
      const i = row.tables.findIndex((x) => x.seeds.includes(mine.seed))
      const desk = accounts[mine.seed]
      return {
        ...row,
        ...(gallery ? { gallery } : {}),
        ...(records[i] ? { record: records[i] } : {}),
        ...(desk ? { desk } : {}),
      }
    }),
  }
}
