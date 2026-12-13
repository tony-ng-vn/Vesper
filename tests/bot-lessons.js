// Inspect decisions, replay lessons and opt-in exports using synthetic matches only.
// Inputs are real rule projections, including the acting seat’s own clues.
import { hash, keyed, options } from '../scripts/bot-tools.js'
import assert from 'node:assert/strict'
import { openSync, closeSync, writeFileSync } from 'node:fs'
import { start, games, active, view, bot } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, decisions, playerRecord } from '../server/records.js'
import { twinRisk } from '../public/twins.js'
import { coach } from '../public/coach.js'
import { lesson } from '../public/patterns.js'
const opt = options()
const seed = Number(opt.seed || 345029),
  trials = Number(opt.trials || 12)
const ids = Object.keys(games).filter((k) => !opt.games || opt.games.split(',').includes(k))
const skills = (opt.skills || 'relaxed,house,expert').split(',')
assert(Number.isSafeInteger(seed) && Number.isSafeInteger(trials) && trials > 0 && ids.length)
assert(skills.every((s) => ['relaxed', 'house', 'expert'].includes(s)))
// Create a fresh synthetic-only corpus. Never read a save, account or archive.
const sampleFile = opt.samples ? openSync(opt.samples, 'wx', 0o600) : null
const stream = (...args) => keyed([seed, ...args])
const names = ['Mara', 'Silas', 'Rook', 'Juno', 'Iris', 'Mercer', 'Noor', 'Edda']
function audit(v, choice, row, seen, visited) {
  const k = +choice
  const legal = v.actions.map((a) => +a.id).filter(Number.isInteger)
  if (v.actions.length < 2) row.forced++
  if (['back', 'undo', 'reset', 'shuffle'].includes(choice)) row.retract++
  if (v.id === 'pairs') {
    for (const line of v.log) {
      for (const [, x, y, glyph] of line.matchAll(/([A-D])([1-4]) (\S+)/gu))
        seen.set(x.charCodeAt(0) - 65 + 4 * (y - 1), glyph)
    }
    const tile = v.cells.find((c) => c.lit)
    const same = (j) =>
      seen.has(j) &&
      (tile ? tile.text === seen.get(j) : legal.some((t) => t !== j && seen.get(t) === seen.get(j)))
    if (legal.some(same)) {
      row.known++
      if (!same(k)) row.missed++
    }
    if (tile && !same(k) && seen.has(k) && legal.some((j) => !seen.has(j))) {
      if (
        row.skill === 'expert' &&
        twinRisk(legal, seen, v.cells.indexOf(tile), tile.text, v.score, v.seat, v.round)
      )
        row.withheld++
      else row.stale++
    }
  }
  if (v.id === 'hunt') {
    const distance = (a, b) =>
      Math.abs((a % 6) - (b % 6)) + Math.abs(Math.floor(a / 6) - Math.floor(b / 6))
    if (v.cells.some((c, j) => c.text !== '' && +c.text !== distance(k, j))) row.impossible++
  }
  if (v.id === 'oracle' && choice.startsWith('q')) {
    const fits = [
      (x) => x <= legal[Math.floor((legal.length - 1) / 2)],
      (x) => x % 2 === 0,
      (x) => x % 3 === 0,
      (x) => [2, 3, 5, 7, 11, 13, 17, 19, 23].includes(x),
    ]
    const group = legal.filter(fits[+choice[1]])
    if (!group.length || group.length === legal.length) row.stale++
  }
  if (v.id === 'mill' || v.id === 'goats') {
    const signature = JSON.stringify([v.seat, v.score, v.hint, v.cells.map((c) => [c.text, !!c.lit])])
    if (visited.has(signature)) row.revisits++
    visited.add(signature)
  }
  if (v.id === 'stock' && !v.market && v.round > 3) {
    const quote = v.log[2].match(/Tea\s+(\d+) · (\d+) · (\d+)/)
    if (quote[k + 1] !== '9') row.missed++
    row.known++
  }
}
function inspect(id, skill) {
  const row = {
    id,
    skill,
    games: trials,
    actions: 0,
    firstWins: 0,
    draws: 0,
    firsts: 0,
    traces: 0,
    forced: 0,
    known: 0,
    missed: 0,
    impossible: 0,
    stale: 0,
    withheld: 0,
    retract: 0,
    revisits: 0,
    privateLocks: 0,
    training: 0,
    lessons: 0,
    uniqueLessons: 0,
  }
  const firsts = new Set(),
    traces = new Set(),
    tips = new Set()
  for (let j = 0; j < trials; j++) {
    const deal = stream(id, j, 'deal'),
      policies = [stream(id, j, 0), stream(id, j, 1)]
    Math.random = deal
    const s = start(id, [names[j % 8], names[(j + 3) % 8]])
    if (id === 'veil') s.botSeats = [true, true]
    s.skill = skill
    const m = { s, ids: ['owner-left', 'owner-right'], human: true }
    const owner = j % 2
    const users = Object.fromEntries(m.ids.map((k, i) => [k, { training: i === owner }]))
    m.record = beginRecord(m, users)
    const seen = new Map(),
      visited = new Set()
    while (!s.over) {
      const i = active(s, 0) ? 0 : 1
      const v = view(s, i)
      const sealed = s.turn === -1 && i === 0 ? JSON.stringify(view(s, 1)) : null
      assert(v.play && m.record.events.length < 750, id)
      Math.random = policies[i]
      const choice = bot(s, i)
      Math.random = deal
      if (!m.record.events.length) firsts.add(choice)
      audit(v, choice, row, seen, visited)
      assert(recordMove(m, i, choice, 'bot'), id)
      if (sealed) {
        assert.equal(JSON.stringify(view(s, 1)), sealed, id)
        row.privateLocks++
      }
    }
    row.firstWins += +(s.winner === 0)
    row.draws += +(s.winner === -1)
    traces.add(hash(m.record.events.map((e) => [e.seat, e.id])))
    row.actions += m.record.events.length
    const replay = completeRecord(['sim', seed, id, j, skill].join('-'), m, users)
    const training = [...decisions(replay)]
    const opted = playerRecord(replay, m.ids[owner]).events
    assert.equal(training.length, opted.length, id)
    for (const [i, a] of training.entries()) {
      assert.equal(a.seat, owner)
      assert.equal(a.action, opted[i].id)
      assert(a.observation.legal.includes(a.action))
      assert(
        !('pending' in a.observation) && !('answer' in a.observation) && !('names' in a.observation),
      )
      assert.equal(a.finalScore[owner], s.score[owner])
      // Assign whole deals, across all difficulties, to the same partition.
      // Never let a future outcome or another seat's choice enter the input.
      if (sampleFile !== null)
        writeFileSync(
          sampleFile,
          JSON.stringify({
            schema: 1,
            synthetic: true,
            split: j % 5 === 0 ? 'holdout' : 'train',
            seed,
            trial: j,
            match: a.match,
            seq: a.seq,
            input: { game: id, skill, seat: a.seat, observation: a.observation },
            target: { action: a.action, delta: a.delta, result: a.result, finalScore: a.finalScore },
          }) + '\n',
        )
    }
    row.training += training.length
    // Crown has a separate interactive rank exchange in the review screen.
    if (id !== 'crown')
      for (const owner of m.ids) {
        const r = playerRecord(replay, owner)
        for (const [i, e] of r.events.entries()) {
          const tip = lesson(id, e) || coach(r, e, i)
          if (!tip) continue
          assert.equal(tip, lesson(id, e) || coach({ ...r, events: r.events.slice(0, i + 1) }, e, i))
          assert(!/\b(undefined|Infinity|NaN)\b|[<>]|\[object/.test(tip), id)
          tips.add(tip)
          row.lessons++
        }
      }
  }
  row.firsts = firsts.size
  row.traces = traces.size
  row.uniqueLessons = tips.size
  return row
}
const original = Math.random
const rows = []
try {
  for (const id of ids) for (const skill of skills) rows.push(inspect(id, skill))
} finally {
  Math.random = original
  if (sampleFile !== null) closeSync(sampleFile)
}
const totals = Object.fromEntries(
  [
    'games',
    'actions',
    'forced',
    'known',
    'missed',
    'impossible',
    'stale',
    'withheld',
    'retract',
    'revisits',
    'privateLocks',
    'training',
    'lessons',
  ].map((k) => [k, rows.reduce((t, r) => t + r[k], 0)]),
)
if (opt.output)
  writeFileSync(opt.output, JSON.stringify({ seed, trials, totals, rows }, null, 2) + '\n')
console.log(totals)
