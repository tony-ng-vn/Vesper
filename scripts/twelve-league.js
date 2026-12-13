// Local, synthetic entrants only. A matched pair uses the same seating,
// same deals at each table and separate per-actor streams. Policy choices
// cannot consume the next card or another entrant's random numbers.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import * as before from './twelve-20261212.js'
import { active, bot, play, shuffle, start, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { roster } from '../server/survival.js'
import {
  openTwelve,
  resolveTwelve,
  twelveStage,
  twelveSheet,
  twelveBook,
  twelveGame,
} from '../server/twelve.js'
import { deskView, negotiate, openDesk, prepareTable } from '../server/accords.js'
import { appetite } from '../server/rivals.js'
import { prospects } from '../server/prospects.js'
import { opalBuyer, rankSeats, settleHeat } from '../public/programme.js'
import { cpu, keyed, options } from './bot-tools.js'
import { repeatCuts } from './opal-repeat.js'

const args = options()

const count = Number(args.count || 60)
const seed = Number(args.seed || 1)
const mode = args.mode || 'mixed'
const only = args.only || 'full'
assert(['mixed', 'visitor', 'initiative', 'priority'].includes(mode))
if (mode === 'priority')
  assert(+args.edition === 3 && only === 'full' && !args.noOpal && !args.noPriority)
if (args.repeat) assert(mode === 'priority')
const repeats = args.repeat && repeatCuts(Number(args.repeat))
const cuts = [{}, {}]
const changesBetweenSeasons = {}
const previousLeg = {}
function compareSeason(variant, key, value) {
  if (!variant) previousLeg[key] = JSON.stringify(value)
  else add(changesBetweenSeasons, key, +(previousLeg[key] !== JSON.stringify(value)))
}
assert(['desk', 'opening', 'full', 'opal'].includes(only))
assert(!args.edition || [1, 2, 3].includes(+args.edition))
assert(!args.noOpal || only !== 'opal')
const neutral = args.neutral === '1' ? 'all' : args.neutral
if (neutral) {
  assert(only === 'opal' && mode === 'mixed' && +args.edition === 3 && !args.noOpal)
  assert(['all', 'heats', 'elimination'].includes(neutral))
}

// Change the value of a draw for this one decision. A neutral bidder
// ignores first-purchase priority too. Settlement always uses the real
// rule, and the resident keeps every other element of its own plan.
function control(s, seat, draw) {
  return {
    ...s,
    ...(draw === 0 ? { opalPriority: false } : {}),
    prepared: s.prepared.map((entry, k) => (k === seat ? { ...entry, draw } : entry)),
  }
}
const opal = {}
assert(seed > 0 && Number.isSafeInteger(seed) && Number.isSafeInteger(count) && count > 0)
const digest = createHash('sha256')
const seat = Number(args.book)
const returnLeg = Number(args.variant ?? 1)
if (args.book) {
  assert(!args.trace && count === 1 && [0, 1].includes(returnLeg))
  assert(Number.isInteger(seat) && seat >= 1 && seat <= 12)
}
const log = (...x) => {
  const row = JSON.stringify(x) + '\n'
  if (args.trace) process.stdout.write(row)
  digest.update(row)
}
const add = (row, key, n = 1) => (row[key] = (row[key] ?? 0) + n)
const summary = [{}, {}],
  byName = {},
  byEdition = {},
  partnerships = [{}, {}],
  invitations = [{}, {}],
  examples = {},
  bySeat = {},
  games = {}
const deltas = {}
const keyStats = (a, b) => {
  for (const key of ['pieces', 'bye', 'survive', 'direct', 'semi', 'final', 'winner']) {
    const d = (a[key] || 0) - (b[key] || 0)
    const stats = (deltas[key] ??= { sum: 0, squares: 0 })
    stats.sum += d
    stats.squares += d * d
  }
}

function sorted(v) {
  const order = v.strip
    .slice(v.round - 1)
    .map((c) => Number(c.text.slice(2)) * (c.text.startsWith('♨') ? -1 : 1))
  return v.hand[order.filter((x) => x < order[0]).length]
}
// A guest can use the public draw and their own notebook to look for a
// contract. In this comparison both guests leave their notes private.
// Only invitations in this guest’s inbox can be accepted. An unlisted signature must
// be discovered by making an offer and receiving the usual reply.
function volunteer(t, guest, record) {
  const n = guest.seed
  const { desk, pairs, last, opalPriority } = twelveSheet(t, guest.id)
  const { rows } = twelveBook(t, guest.id)
  const board = last.balances.filter((p) => p.alive).sort(rankSeats)
  const history = rows.map((r) => r.desk?.signed)
  const game = twelveGame(t)
  const forecast = prospects(board, t.day, pairs, game, opalPriority)
  const rate = (to, asking) =>
    appetite('Sol', n, to, desk.kind, board, history, t.day, pairs, forecast, asking)
  const bids = desk.offers
    .filter((o) => o.kind === desk.kind)
    .map((o) => ({ n: o.from, value: rate(o.from, false), op: 'accept', offer: o.id }))
  for (const to of desk.eligible) bids.push({ n: to, value: rate(to, true), op: desk.kind, target: to })
  bids.sort((a, b) => b.value - a.value)
  let offered = false
  for (const bid of bids) {
    if (bid.value <= 0) break
    if (bid.op !== 'accept') {
      if (offered) continue
      offered = true
    }
    const { op, target, offer } = bid
    assert(negotiate(t, n, { op, target, offer }) instanceof Set)
    const agreed = deskView(t, n).signed
    log('initiative', t.day, n, bid.op, bid.n, agreed)
    if (agreed) {
      record(n, bid.op === 'accept' ? 'accepted' : 'initiated')
      break
    }
    record(n, 'unavailable')
  }
}
function season(k, variant) {
  const edition = +args.edition || 1 + ((k - 1) % 3)
  const random = (...keys) => keyed(['twelve-league.2', k, edition, ...keys])
  Math.random = random('roster')
  const visitor = mode !== 'mixed'
  const t = openTwelve(visitor ? [{ id: 'guest', name: 'Guest' }] : [], roster, edition)
  if (args.noPriority === '1' || args.noOpal || (mode === 'priority' && !variant))
    delete t.draw.opalPriority
  const members = t.members
  const guest = members.find((p) => !p.resident)
  const entrants = Object.fromEntries(members.map((p) => [p.id, p]))
  Math.random = random('cohorts')
  const slots = t.draw.pairs.flatMap((group) => shuffle(group).slice(0, 2))
  const modern = members.map((p) =>
    visitor
      ? p.resident && (variant || mode === 'initiative' || mode === 'priority')
      : Number(slots.includes(p.seed)) !== variant,
  )
  const actor = (n) => +modern[n - 1]
  const cohort = (n) => (visitor ? variant : actor(n))
  const tracked = (n) => !visitor || n === guest.seed
  const rows = [{}, {}]
  const record = (n, key, x = 1) => {
    if (!tracked(n)) return
    const a = cohort(n)
    add(rows[a], key, x)
    add(summary[a], key, x)
    add((byName[members[n - 1].name] ??= [{}, {}])[a], key, x)
    add((bySeat[n] ??= [{}, {}])[a], key, x)
    add((byEdition[edition] ??= [{}, {}])[a], key, x)
  }
  const previous = new Set(),
    changes = []
  for (const p of members) record(p.seed, 'entered')
  log(
    'draw',
    k,
    variant,
    members.map((p) => p.name),
    slots,
  )
  while (t.phase !== 'complete') {
    assert(t.seq <= 11)
    if (t.draw.desk) {
      Math.random = random('desk', t.seq)
      const proposals = new Map()
      const evaluate = (name, n, ...rest) => {
        const value = (
          only === 'opal' || (only !== 'opening' && actor(n)) ? appetite : before.appetite
        )(name, n, ...rest)
        // A resident independently asks for the first highest positive
        // offer. Keep aggregate ranks even when the proposal fails.
        const [to, kind, board, history, , , , asking] = rest
        if (kind === 'partner' && asking && value > (proposals.get(n)?.value ?? 0))
          proposals.set(n, { value, to, first: board[0].seed === to, repeat: history.includes(to) })
        return value
      }
      openDesk(t, evaluate)
      if (guest?.alive) {
        const n = guest.seed
        const d = deskView(t, n)
        record(n, 'eligible' + t.day)
        const invites = d.offers.filter((o) => o.kind === d.kind)
        record(n, 'invited' + t.day, Number(invites.length > 0))
        if (invites.length > 1) record(n, 'choice' + t.day)
        // The probe takes the first real proposal of each type. It cannot
        // consult the other inboxes, even to see a competing invitation.
        if (mode === 'initiative') {
          if (variant) volunteer(t, guest, record)
        } else
          for (const offer of [d.offers.find((o) => o.kind === 'swap'), invites[0]])
            if (offer) assert(negotiate(t, n, { op: 'accept', offer: offer.id }) instanceof Set)
      }
      for (const [n, bid] of proposals) {
        const row = invitations[cohort(n)]
        add(row, 'asked')
        add(row, 'leader', +bid.first)
        add(row, 'previous', +bid.repeat)
        add(row, 'signed', Number(t.draw.desk.signed.some(([a, b]) => a === n && b === bid.to)))
      }
    }
    const d = t.draw.desk
    if (d && mode === 'priority' && t.day >= 4)
      compareSeason(variant, d.kind, d.signed.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort())
    if (d) {
      for (const [a, b] of d.signed) {
        const pair = [a, b].sort((x, y) => x - y).join(',')
        const from = cohort(a)
        add(partnerships[from], d.kind)
        if (previous.has(pair)) add(partnerships[from], 'repeated')
        if (actor(a) !== actor(b)) add(partnerships[from], 'across')
        previous.add(pair)
      }
      for (const n of d.signed.flat()) record(n, d.kind)
      for (const n of d.swaps.flat()) record(n, 'reports')
      log('terms', t.seq, d.kind, d.signed, d.swaps)
    }
    Math.random = random('fixture', t.seq)
    const { pairs, game } = twelveStage(t)
    const results = pairs.map((ids, j) => {
      const clock = cpu()
      const deal = random('deal', t.seq, j)
      const players = ids.map((id) => entrants[id])
      const streams = players.map((p) => random('move', t.seq, j, p.seed))
      Math.random = deal
      const s = start(
        game,
        players.map((p) => p.name),
      )
      prepareTable(t, { s, ids })
      if (args.noOpal && game === 'gems')
        for (const plan of s.prepared || []) if (plan) delete plan.draw
      const initial = repeats && variant && t.draw.stage === 'playoff' && structuredClone(s)
      const moves = []
      for (let tick = 0; !s.over; tick++) {
        assert(tick < 700)
        for (let i = 0; i < ids.length; i++) {
          if (!active(s, i)) continue
          const p = players[i]
          Math.random = streams[i]
          let move
          if (p === guest && mode === 'visitor' && t.seq === 1 && args.probe !== 'expert')
            move = sorted(view(s, i))
          else if (only === 'opal' && game === 'gems' && p.resident && !actor(p.seed)) {
            const phase = t.phase === 'main' ? 'heats' : 'elimination'
            if (!neutral) move = bot(control(s, i, undefined), i)
            else if (neutral === 'all' || neutral === phase) move = bot(control(s, i, 0), i)
            else move = bot(s, i)
          } else if (
            only === 'opal' ||
            (actor(p.seed) && only !== 'desk' && (t.seq === 1 || only !== 'opening'))
          )
            move = bot(s, i)
          else {
            const v = view(s, i)
            const report = s.prepared?.[i]
            move =
              (report && before.studyChoice(v, s.recalled || [], report)) ??
              decide(v, 'expert', s.recalled)
          }
          if (only === 'opal' && game === 'gems' && s.round === 1 && actor(p.seed)) {
            const plan = s.prepared[i]
            const counter = control(s, i, 0)
            Math.random = random('move', t.seq, j, p.seed)
            const alternative = bot(counter, i)
            const phase = t.phase === 'main' ? 'day' + t.day : t.phase
            const info = (opal[phase + ':' + plan.draw] ??= {})
            add(info, 'openings')
            add(info, 'different', Number(move !== alternative))
            add(info, 'bidTotal', +move)
            log('forecast', t.seq, p.seed, plan.draw, move, alternative)
          }
          const rev = s.rev
          Math.random = deal
          assert(play(s, i, move), game + ' rejected ' + move)
          moves.push([i, move])
          if (s.rev !== rev && s.turn === -1) break
        }
      }
      if (initial) repeats.replay(initial, s, players, random, t.seq, j)
      if (only === 'opal' && game === 'gems') {
        const picks = players.map((p) => actor(p.seed))
        const group = visitor
          ? players.includes(guest)
            ? 'guest-' + variant
            : 'eleven-' + variant
          : picks[0] !== picks[1]
            ? 'cross'
            : picks[0]
              ? 'new'
              : neutral
                ? 'control'
                : 'historical'
        const key = group + ':' + t.phase
        const metric = (opal[key] ??= {})
        add(metric, 'tables')
        add(metric, 'draws', +(s.winner === -1))
        add(metric, 'empty', +s.money.every((a) => a === 18))
        const focal = visitor ? players.indexOf(guest) : picks.indexOf(1)
        if (focal >= 0 && (group === 'cross' || players.includes(guest))) {
          add(metric, 'wins', +(s.winner === focal))
          if (t.phase !== 'main') {
            const beneficiary = s.opalPriority
              ? Math.max(0, opalBuyer(s.recalled)) === focal
              : s.prepared[focal]?.draw === 1 || (visitor && s.prepared[1 - focal]?.draw === -1)
            add(metric, beneficiary ? 'protected' : 'needed')
            add(
              metric,
              beneficiary ? 'protectedWin' : 'neededWin',
              Number(s.winner === focal || (beneficiary && s.winner === -1)),
            )
          }
        }
      }
      if (t.seq === 1)
        for (let i = 0; i < ids.length; i++) {
          const a = summary[cohort(players[i].seed)]
          if (tracked(players[i].seed)) {
            record(players[i].seed, 'rank' + s.recalled[0][i])
            add(a, 'sole', Number(i === s.winner))
            add(a, 'burn', Object.values(s.awards).filter((x) => x < 0).length)
            add(a, 'blank', Number(s.score.every((x) => x === 0)))
          }
        }
      log(
        'match',
        t.seq,
        j,
        game,
        players.map((p) => p.seed),
        moves,
        s.winner,
        s.score,
      )
      const m = (games[game] ??= {})
      add(m, 'tables')
      add(m, 'moves', moves.length)
      add(m, 'cpuUs', cpu() - clock)
      return { ids, score: s.score, winner: s.winner, observed: s.recalled }
    })
    Math.random = random('resolve', t.seq)
    resolveTwelve(t, results)
    const { row } = t.draw.rows.at(-1)
    log('results', row)
    if (mode === 'priority' && row.stage === 'playoff') {
      const r = cuts[variant]
      for (const [j, table] of row.tables.entries()) {
        const side = table.seeds.indexOf(guest.seed)
        const field = side < 0 ? 'residents' : side === 0 ? 'guestHigher' : 'guestLower'
        for (const line of [r, (r[field] ??= {})]) {
          add(line, 'played')
          add(line, 'high', +(row.advanced[j] === table.seeds[0]))
          add(line, 'tied', +!table.winner)
          add(line, 'empty', +(opalBuyer(results[j].observed) < 0))
          add(line, 'redirected', +(!table.winner && table.firstBuyer === table.seeds[1]))
        }
      }
      compareSeason(
        variant,
        'semifinalists',
        members.filter((p) => p.alive).map((p) => p.seed),
      )
    }
    if (row.seq === 1) for (const p of members) record(p.seed, 'pieces', p.pieces)
    if (row.stage === 'heat') {
      if (row.day === 3 || row.day === 5)
        for (const n of row.advanced) record(n, row.day === 3 ? 'bye' : 'direct')
      if (d?.kind === 'cover') {
        const earned = settleHeat(row.tables)
        for (const [a, b] of d.signed) {
          if (Math.abs(earned[a] - earned[b]) !== 6) continue
          const won = earned[a] > earned[b] ? a : b
          const paid = won === a ? b : a
          record(won, 'sent')
          record(paid, 'received')
          if (row.day === 2) continue
          // Replay this one contract against the same realized results.
          const order = (active) => active.sort(rankSeats).map((x) => x.seed)
          const seats = row.balances
            .filter((p) => p.alive || row.out.includes(p.seed))
            .map((p) => ({ ...p, alive: true }))
          const signed = order(seats)
          const independent = order(
            seats.map((p) => ({
              ...p,
              pieces: p.pieces + (p.seed === paid ? -2 : p.seed === won ? 2 : 0),
            })),
          )
          for (const n of [a, b]) {
            for (const rank of row.day === 3 ? [4] : [2, 6]) {
              const change = Number(signed.indexOf(n) < rank) - Number(independent.indexOf(n) < rank)
              if (change) {
                const what = (change > 0 ? 'saved' : 'lost') + rank
                record(n, what)
                changes.push({ what, n })
              }
            }
          }
        }
      }
    }
    if (row.stage === 'playin') for (const p of members) if (p.alive) record(p.seed, 'survive')
    if (row.stage === 'playoff') for (const p of members) if (p.alive) record(p.seed, 'semi')
    if (row.stage === 'semi') for (const n of row.advanced) record(n, 'final')
  }
  const winner = entrants[t.winner].seed
  record(winner, 'winner')
  if (mode === 'priority') compareSeason(variant, 'winner', winner)
  for (const { what, n } of changes) {
    const sample = { k, variant, n, winner }
    examples[what] ??= sample
    if (n === winner) examples[what + 'Champion'] ??= sample
  }
  assert.equal(
    members.reduce((s, p) => s + p.pieces, 0),
    156,
  )
  if (args.book && variant === returnLeg) {
    const journal = twelveBook(t, members[seat - 1].id)
    assert.equal(journal.seed, seat)
    assert(journal.rows.every((row) => !row.record))
    console.log(JSON.stringify(journal, null, 2))
  }
  return rows
}
const startTime = cpu()
const orig = Math.random
try {
  for (let k = seed; k < seed + count; k++) {
    const one = season(k, 0),
      two = season(k, 1)
    const group = (i) =>
      Object.fromEntries(
        Object.keys({ ...one[i], ...two[i] }).map((key) => [
          key,
          (one[i][key] || 0) + (two[i][key] || 0),
        ]),
      )
    keyStats(group(1), group(0))
    if (mode === 'initiative') {
      const [solo, active] = [one[0], two[1]]
      if (active.winner && !solo.winner && active.initiated) examples.guestWin ??= k
      if (solo.winner && !active.winner && active.initiated) examples.guestLoss ??= k
      if (active.saved6 && active.winner) examples.guestRescue ??= k
      if (active.partner && active.cover && active.winner && !solo.winner) examples.guestTeam ??= k
      if (active.saved4 && active.winner && !solo.winner) examples.guestBye ??= k
    }
    if ((k - seed + 1) % 100 === 0)
      console.error('pairs', k - seed + 1, 'cpu', Math.round((cpu() - startTime) / 1e6))
  }
} finally {
  Math.random = orig
}
for (const key of Object.keys(deltas)) {
  const { sum, squares } = deltas[key]
  const scale = mode !== 'mixed' ? 1 : 12
  const mean = sum / (count * scale)
  const se =
    Math.sqrt(Math.max(0, (squares - (sum * sum) / count) / Math.max(1, count - 1) / count)) / scale
  deltas[key] = { mean, low: mean - 1.96 * se, high: mean + 1.96 * se }
}
if (neutral) {
  assert.equal(summary[0].pieces, summary[1].pieces)
  // When the policies diverge only after the fifth heat, both cohorts
  // must have had identical routes to the play-off across the pair.
  if (neutral === 'elimination')
    for (const key of ['bye', 'survive', 'direct', 'cover', 'partner', 'reports'])
      assert.equal(summary[0][key], summary[1][key])
}
if (!args.book)
  console.log(
    JSON.stringify({
      seed,
      count,
      mode,
      only,
      summary,
      ...(only === 'opal' ? { opal } : {}),
      ...(neutral ? { neutral, priority: args.noPriority !== '1' } : {}),
      ...(mode === 'priority' ? { cuts, changesBetweenSeasons } : {}),
      ...(repeats ? { repeats: repeats.results() } : {}),
      deltas,
      examples,
      partnerships,
      invitations,
      byEdition,
      byName,
      bySeat,
      games,
      cpuUs: cpu() - startTime,
      hash: digest.digest('hex'),
    }),
  )
