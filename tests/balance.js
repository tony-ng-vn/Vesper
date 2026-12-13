// Offline only. Every policy gets a legal seat view, never the shuffle, the
// other hand, an answer, or an unresolved opponent commitment.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { catalog, start, view, play, active, leader } from '../server/games.js'
import { decide } from '../server/bots.js'
import { beginRecord, recordMove, completeRecord } from '../server/records.js'
import { residents } from '../public/plan.js'

const args = Object.fromEntries(process.argv.slice(2).map((x) => x.replace(/^--/, '').split('=')))
const seed = Number(args.seed || 594107)
assert(Number.isSafeInteger(seed))
if (args.pairs) assert(Number.isSafeInteger(Number(args.pairs)) && Number(args.pairs) > 0)
const names = residents.map((r) => r.name)
const pairs = [
  ['expert', 'house'],
  ['house', 'relaxed'],
  ['expert', 'uniform'],
  ['expert', 'first'],
  ['expert', 'last'],
  ['expert', 'pressure'],
  ['expert', 'expert'],
  ['house', 'house'],
]
const scenarios = []
for (const g of catalog()) {
  const count = args.pairs ? Number(args.pairs) * 2 : 16
  for (let run = 0; run < count; run++) {
    const sample = g.solo || g.coop ? run : Math.floor(run / 2)
    const seats = g.solo || g.coop ? ['expert', 'expert'] : pairs[sample % pairs.length].slice()
    const focus = g.solo || g.coop ? 0 : run % 2
    if (focus) seats.reverse()
    scenarios.push({ g, sample, focus, seats, run, kind: g.solo ? 'solo' : g.coop ? 'coop' : 'duel' })
  }
  if (!args.pairs && g.id === 'crown')
    for (let n = 3; n <= 8; n++)
      for (let j = 0; j < 4; j++) {
        const list = ['expert', 'house', 'relaxed', 'uniform', 'last', 'first', 'pressure', 'expert']
        const seats = Array.from({ length: n }, (_, i) =>
          j === 0 ? 'house' : j === 1 ? 'expert' : list[(i + j - 2) % list.length],
        )
        scenarios.push({
          g,
          sample: 100 + n * 4 + j,
          focus: 0,
          seats,
          run: 16 + (n - 3) * 4 + j,
          kind: 'group',
        })
      }
}
if (!args.pairs) assert.equal(scenarios.length, 1000)
const digest = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
function stream(key) {
  let a = parseInt(digest([seed, ...key]).slice(0, 8), 16)
  return () => {
    let t = (a = (a + 0x6d2b79f5) | 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const trials = []
const numbers = (x) => String(x).match(/\d+/g)?.map(Number) || []
const legal = (v) =>
  v.actions.map((a) => a.id).filter((k) => !['undo', 'back', 'reset', 'shuffle'].includes(k))
const money = (s) => s.money || s.coins
function pressure(v, actions) {
  // A deliberately transparent opponent. Try a consistent counterplay on
  // each table, even when knowing the real hidden state would do better.
  const now = actions.map(Number)
  const nearest = (n) => actions.reduce((a, b) => (Math.abs(+a - n) < Math.abs(+b - n) ? a : b))
  switch (v.id) {
    case 'pact':
      return '1'
    case 'crown':
      return v.strip[v.round - 1].text.includes('♨') ? actions[0] : actions.at(-1)
    case 'claim':
      return actions.includes('check') ? 'check' : actions[0]
    case 'doubt':
      return actions.includes('check') ? 'check' : '1'
    case 'veil':
      return String(v.declaration ?? 0)
    case 'draw':
    case 'risk':
    case 'race':
    case 'twenty':
      return actions.includes('bank') &&
        v.strip.reduce((t, x) => t + Number(x.text), 0) >= (v.id === 'twenty' ? 16 : 10)
        ? 'bank'
        : 'roll'
    case 'bells':
    case 'bid':
    case 'gems':
    case 'bingo':
    case 'bound':
      return nearest(Math.ceil(numbers(v.prompt)[0] / ((v.of || 6) - v.round + 1)))
    case 'small':
      return nearest(2 * v.dealer + Number(v.dealer < 5))
    case 'oracle':
      return now.filter(Number.isFinite).length <= 3 ? pick(actions.filter((a) => a[0] !== 'q')) : 'q0'
    case 'garden':
    case 'trail':
    case 'walls':
    case 'ledger':
    case 'orbit':
      return actions.reduce((a, b) => (Number(v.cells[a].text) > Number(v.cells[b].text) ? a : b))
    case 'stairs':
      return actions[0]
    case 'weights':
      return nearest(Math.floor(numbers(v.hint)[0] / 2))
    case 'stock': {
      const quotes = v.market?.prices ?? numbers(v.log[2]).slice(-3)
      return quotes.length ? String(quotes.indexOf(9)) : pick(actions)
    }
    default:
      if (v.cols) {
        const d = (k) =>
          Math.hypot((k % v.cols) - (v.cols - 1) * 0.5, Math.floor(k / v.cols) - (v.cols - 1) * 0.5)
        return actions.reduce((a, b) => (d(a) < d(b) ? a : b))
      }
      return pick(actions)
  }
}
function policy(v, method, prior, pact) {
  const actions = legal(v)
  if (method === 'first') return actions[0]
  if (method === 'last') return actions.at(-1)
  if (method === 'uniform') return pick(actions)
  if (method === 'pressure') return pressure(v, actions)
  return decide(v, method, prior, pact)
}
const disabled = new Set(['back', 'reset', 'undo', 'shuffle'])
function run(trial, trace) {
  const { g, run, sample, focus, seats, kind } = trial
  const code = g.id + '-' + run
  const random = (role) => stream([g.id, sample, role])
  const order = random('order')
  const policies = seats.map((_, i) => random('policy-' + (kind === 'duel' ? i ^ focus : i)))
  const roster = seats.map((_, i) => names[(sample + (kind === 'duel' ? i ^ focus : i)) % names.length])
  const create = () => {
    const chance = random('deal')
    Math.random = chance
    const s = start(g.id, roster)
    if (g.id === 'veil') s.botSeats = seats.map(() => true)
    return { s, chance }
  }
  const { s, chance } = create()
  const m = { s, ids: seats.map((_, i) => 'bot' + i) }
  m.record = beginRecord(m, {})
  const seen = new Set(),
    history = [],
    balances = []
  const placement = kind === 'solo' || kind === 'coop'
  let repeats = 0,
    choices = 0,
    branch = 0,
    steps = 0,
    checks = 0,
    pending = 0,
    forced = 0
  const sequence = []
  let opening = '',
    splitTies = 0,
    splitTotal = 0
  if (money(s)) balances.push(money(s).slice())
  while (!m.s.over) {
    assert(++steps <= 750, 'No natural ending within server action limit')
    const s = m.s
    const eligible = seats.flatMap((_, i) => (active(s, i) ? [i] : []))
    assert(eligible.length, 'No acting seat')
    const i = eligible[Math.floor(order() * eligible.length)]
    const v = view(s, i)
    assert(v.play && v.actions.length, 'No move')
    const available = legal(v).length
    if (available > 1) choices++
    else forced++
    branch += available
    if (
      (g.id === 'mill' || g.id === 'goats') &&
      s.from == null &&
      !s.take &&
      !s.reserve.some(Boolean)
    ) {
      const token = i + '/' + s.b.join(',')
      if (seen.has(token)) repeats++
      seen.add(token)
    }
    Math.random = policies[i]
    let method = seats[i]
    // Perturb openings on half of the individual and cooperative puzzles.
    // Afterwards the solver tries its best, even on an unsalvageable tour.
    if (placement && sample % 2 === 1 && steps === (g.id === 'constellation' ? 2 : 1))
      method = g.id === 'seven' ? 'scramble' : 'uniform'
    const action =
      method === 'scramble'
        ? 'shuffle'
        : policy(v, method, s.recalled, s.id === 'pact' ? s.history : undefined)
    assert(
      v.actions.some((a) => a.id === action),
      'Unlisted move from ' + method + ' ' + action,
    )
    if (!opening && i === focus && !disabled.has(action)) opening = action
    trace.push([i, action])
    const remaining = eligible.filter((p) => p !== i)
    const before = remaining.map((p) => JSON.stringify(view(s, p)))
    const rev = s.rev
    Math.random = chance
    assert(recordMove(m, i, action, 'bot'), 'Rejected legal action')
    if (remaining.length) {
      pending++
      assert.equal(s.rev, rev, 'Early settlement')
      assert.equal(view(s, i).sealed, action, 'Missing own sealed move')
      remaining.forEach((p, j) => {
        checks++
        assert(JSON.stringify(view(s, p)) === before[j], 'A sealed choice changed a rival view')
      })
    } else {
      assert.equal(s.rev, rev + 1, 'Missing settlement')
      if (money(s)) {
        const latest = money(s)
        const ids = m.record.events
          .slice(-2)
          .sort((a, b) => a.seat - b.seat)
          .map((e) => +e.id)
        const payAll = ['bells', 'bingo'].includes(g.id)
        for (const j of [0, 1]) {
          const cost = s.splitLots
            ? ids[0] === ids[1]
              ? ids[j]
              : Math.max(0, ids[j] - ids[1 - j])
            : payAll || ids[j] > ids[1 - j]
              ? ids[j]
              : 0
          assert.equal(latest[j], balances.at(-1)[j] - cost, 'Budget mismatch')
          assert(latest[j] >= 0, 'Budget below zero')
        }
        balances.push(latest.slice())
        splitTies += Number(ids[0] === ids[1])
        splitTotal++
      }
      if (g.id === 'crown') {
        splitTies += Number(s.reveal.winner === -1)
        splitTotal++
      }
      // Concurrent commitments form a single play. Varying packet order
      // alone must not inflate the number of distinct match trajectories.
      const batch = m.record.events.slice(-(s.turn === -1 ? seats.length : 1))
      sequence.push(batch.map((e) => [e.seat, e.id]).sort(([i], [j]) => i - j))
      history.push(s.score.slice())
    }
    if (steps === 1) m.s = JSON.parse(JSON.stringify(s))
  }
  const final = m.s
  assert(
    Number.isInteger(final.winner) && final.winner >= -1 && final.winner < seats.length,
    'Invalid outcome',
  )
  assert(final.score.every(Number.isFinite), 'Invalid score')
  assert(!seats.some((_, i) => active(final, i)), 'Move after finish')
  assert(
    final.pending.every((p) => p === null),
    'Pending move at finish',
  )
  const row = completeRecord(code, m, {})
  assert.equal(row.header.moves, steps, 'Missing move')
  // Replay independently on a fresh stream, consuming only the recorded
  // action IDs, and verify each score revision and the complete final state.
  const replay = create()
  for (const [j, e] of row.body.events.entries()) {
    const a = replay.s
    assert.equal(e.seq, j + 1)
    assert.equal(e.rev, a.rev)
    assert(e.before.legal.includes(e.id))
    assert.deepEqual(e.before.score, a.score)
    assert(play(a, e.seat, e.id), 'Replay rejected')
    if (a.rev !== e.rev) assert.deepEqual(a.score, e.after.score, 'Replay score mismatch')
    assert(e.after, 'Unresolved recorded decision')
  }
  const stable = (state) => JSON.stringify(state, (k, v) => (k === 'expiry' ? undefined : v))
  assert(stable(final) === stable(replay.s), 'Replay state mismatch')
  const won = final.winner
  const isDuel = kind === 'duel'
  const result = won === -1 ? 'D' : won === focus ? 'W' : 'L'
  const score = (v) => v[focus] - v[1 - focus]
  const half = history[Math.floor((history.length - 1) / 2)]
  const simultaneous = isDuel && final.turn === -1
  if (simultaneous) assert.equal(leader(final.score), won, 'Incorrect score winner')
  const switchLead = simultaneous && won >= 0 && Math.sign(score(half)) * (result === 'W' ? 1 : -1) < 0
  const resources = balances.length
    ? {
        start: balances[0],
        mid: balances[Math.floor(balances.length / 2)],
        end: balances.at(-1),
        emptyEarly: balances.at(-2).filter((x) => x === 0).length,
      }
    : undefined
  return {
    id: g.id,
    code,
    kind,
    focus,
    seats,
    won,
    result,
    steps,
    choices,
    forced,
    branch,
    pending,
    checks,
    rev: final.rev,
    opening,
    repeats,
    switchLead,
    resources,
    splitTies,
    splitTotal,
    signature: digest([g.id, sequence]),
    simultaneous,
    shared: g.id === 'pact' ? trace.filter(([, action]) => action === '0').length : 0,
    points: g.id === 'pact' ? final.score[0] + final.score[1] : 0,
    limit: final.summary === 'Move limit reached',
    score: final.score,
    margin: isDuel ? Math.abs(score(final.score)) : undefined,
    methods: isDuel ? seats[focus] + '-' + seats[1 - focus] : kind,
  }
}
const sum = (a, f) => a.reduce((t, v) => t + f(v), 0)
const mean = (a, f) => +(sum(a, f) / a.length).toFixed(3)
const total = (a, k) => sum(a, (t) => t[k])
function stats(a) {
  const counts = (k) => a.filter((t) => t.result === k).length
  const sorted = a.map((x) => x.steps).sort((a, b) => a - b)
  const money = a.filter((t) => t.resources)
  const phases = ['start', 'mid', 'end']
  const bySeat = (t, k) => [t.resources[k][t.focus], t.resources[k][1 - t.focus]]
  return {
    matches: a.length,
    decisions: total(a, 'steps'),
    choices: total(a, 'choices'),
    forced: total(a, 'forced'),
    avgLegal: +(total(a, 'branch') / total(a, 'steps')).toFixed(2),
    avgSteps: mean(a, (x) => x.steps),
    medianSteps: sorted[Math.floor((a.length - 1) / 2)],
    p95Steps: sorted[Math.ceil(a.length * 0.95) - 1],
    maxSteps: sorted.at(-1),
    revisions: total(a, 'rev'),
    pending: total(a, 'pending'),
    hiddenChecks: total(a, 'checks'),
    distinctOpenings: new Set(a.map((t) => t.id + '/' + t.opening)).size,
    distinctTraces: new Set(a.map((t) => t.signature)).size,
    repeatedBoards: total(a, 'repeats'),
    limitDraws: sum(a, (t) => +t.limit),
    ...(a.every((t) => t.kind === 'duel')
      ? {
          wins: counts('W'),
          draws: counts('D'),
          losses: counts('L'),
          focusScore: +((counts('W') + counts('D') * 0.5) / a.length).toFixed(4),
          seat0Wins: sum(a, (t) => +(t.won === 0)),
          seat1Wins: sum(a, (t) => +(t.won === 1)),
          ...(a.some((t) => t.simultaneous)
            ? {
                simultaneous: sum(a, (t) => +t.simultaneous),
                midpointReversals: sum(a, (t) => +t.switchLead),
              }
            : {}),
          ...(a.every((t) => t.id === a[0].id) && !['goats', 'mill', 'path', 'ledger'].includes(a[0].id)
            ? { meanScoreGap: mean(a, (t) => t.margin) }
            : {}),
          ...(a.every((t) => t.id === 'pact')
            ? {
                shareRate: +(total(a, 'shared') / total(a, 'steps')).toFixed(4),
                jointPoints: mean(a, (t) => t.points),
              }
            : {}),
        }
      : {}),
    ...(a.every((t) => ['solo', 'coop'].includes(t.kind))
      ? { solved: counts('W'), failed: counts('L') }
      : {}),
    ...(a.every((t) => t.kind === 'group')
      ? { tiedLeads: counts('D'), allZero: sum(a, (t) => +t.score.every((x) => !x)) }
      : {}),
    ...(money.length
      ? {
          budgets: {
            tables: money.length,
            ...Object.fromEntries(
              phases.map((k) => [k, [0, 1].map((i) => mean(money, (t) => bySeat(t, k)[i]))]),
            ),
            emptyBeforeFinal: sum(money, (t) => t.resources.emptyEarly),
          },
        }
      : {}),
    ...(total(a, 'splitTotal')
      ? { ties: total(a, 'splitTies'), contests: total(a, 'splitTotal') }
      : {}),
  }
}
const original = Math.random
const elapsed = []
try {
  for (const trial of scenarios) {
    const code = trial.g.id + '-' + trial.run
    if (args.replay && args.replay !== code) continue
    if (args.games && !args.games.split(',').includes(trial.g.id)) continue
    const trace = []
    try {
      const t0 = performance.now()
      const r = run(trial, trace)
      elapsed.push(performance.now() - t0)
      trials.push(r)
      if (args.replay)
        console.log(
          JSON.stringify({ seed, code, seats: r.seats, score: r.score, winner: r.won, trace }),
        )
    } catch (error) {
      console.error(JSON.stringify({ seed, code, trace }))
      throw error
    }
  }
} finally {
  Math.random = original
}
assert(trials.length, 'No matching cases')
const group = (a, f, fn = stats) =>
  Object.fromEntries(Object.entries(Object.groupBy(a, f)).map(([k, v]) => [k, fn(v)]))
const duels = trials.filter((t) => t.kind === 'duel')
const summary = {
  seed,
  total: stats(trials),
  modes: group(trials, (t) => t.kind),
  pairings: group(duels, (t) => t.methods),
  games: group(
    trials,
    (t) => (t.kind === 'group' ? 'crownGroup' : t.id),
    (a) => ({
      ...stats(a),
      results: a.map((t) => t.result).join(''),
      fingerprint: digest(a.map((t) => [t.signature, t.score, t.won])).slice(0, 20),
    }),
  ),
}
if (args.timing) {
  elapsed.sort((a, b) => a - b)
  console.log(
    'Local milliseconds per match, including audit and replay',
    JSON.stringify({
      p50: elapsed[Math.floor((elapsed.length - 1) / 2)],
      p95: elapsed[Math.ceil(elapsed.length * 0.95) - 1],
      peak: elapsed.at(-1),
      total: sum(elapsed, (x) => x),
    }),
  )
}
if (args.verify)
  assert.deepEqual(
    summary,
    JSON.parse(readFileSync(args.verify, 'utf8')),
    'Seeded balance report changed',
  )
if (args.output) writeFileSync(args.output, JSON.stringify(summary, null, 2) + '\n')
console.log(JSON.stringify({ seed, summary: summary.total, duels: summary.modes.duel }, null, 1))
