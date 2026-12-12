// A matched intervention on each seat's first non-forced, forward action.
// Local synthetic matches only. Never load a guest, socket or saved record.
// node scripts/opening-study.js --game=oracle --trial=2
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { active, games, play, start, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { hash, keyed, options } from './bot-tools.js'

const controls = new Set(['back', 'undo', 'reset', 'shuffle'])
const seed = 241213
function simulate(id, trial, change) {
  const source = (name) => keyed([seed, id, trial, name])
  const chance = source('deal')
  const policy = [source('a'), source('b')]
  const random = Math.random
  try {
    Math.random = chance
    const s = start(id, ['North', 'South'])
    if (id === 'veil') s.botSeats = [true, true]
    const forks = []
    const actions = []
    let checked = 0
    while (!s.over) {
      const first = trial % 2
      const seat = active(s, first) ? first : 1 - first
      const v = view(s, seat)
      assert(v.play && v.actions.length && actions.length < 750, id + ' stalled on trial ' + trial)
      Math.random = policy[seat]
      const plan = decide(v, 'expert', s.recalled, id === 'pact' ? s.history : undefined)
      assert(
        v.actions.some((a) => a.id === plan),
        id + ' returned an unavailable choice',
      )
      const alternatives = v.actions.filter((a) => a.id !== plan && !controls.has(a.id))
      if (!forks[seat] && alternatives.length && !controls.has(plan)) {
        const sample = source('alternative-' + seat)()
        const different = alternatives[Math.floor(sample * alternatives.length)].id
        forks[seat] = { seat, step: actions.length, plan, different }
      }
      // Even for the changed move, call the policy and consume its draws.
      // Later departures can still change which draws are used, and when.
      let move = plan
      if (change && actions.length === change.step) {
        assert.deepEqual(forks[seat], change)
        move = change.different
      }
      const other = 1 - seat
      const sealed = active(s, other)
      const before = sealed && JSON.stringify(view(s, other))
      Math.random = chance
      assert(play(s, seat, move), id + ' rejected ' + move)
      if (sealed) {
        assert.equal(JSON.stringify(view(s, other)), before, id + ' changed the uncommitted seat')
        checked++
      }
      actions.push([seat, move])
    }
    assert(s.pending.every((x) => x == null))
    assert([-1, 0, 1].includes(s.winner))
    assert(!games[id].solo || !forks[1])
    return { winner: s.winner, score: s.score, actions, forks, checked }
  } finally {
    Math.random = random
  }
}

export function openingTrial(id, trial) {
  assert(Object.hasOwn(games, id))
  assert(Number.isSafeInteger(trial) && trial >= 0)
  const base = simulate(id, trial)
  const shared = games[id].coop || games[id].solo
  const changes = []
  for (const fork of base.forks) {
    if (!fork) continue
    const { seat, step } = fork
    const branch = simulate(id, trial, fork)
    assert.deepEqual(branch.actions.slice(0, step), base.actions.slice(0, step))
    assert.notDeepEqual(branch.actions[step], base.actions[step])
    const utility = (run) => (run.winner === -1 ? 0 : run.winner === (shared ? 0 : seat) ? 1 : -1)
    changes.push({ fork, branch, delta: utility(branch) - utility(base) })
  }
  return { id, trial, base, changes }
}

export function openingStudy(id, count = 64) {
  assert(Number.isSafeInteger(count) && count > 0)
  const outcomes = [0, 0, 0],
    alternatives = [0, 0, 0]
  const traces = []
  let matches = 0,
    decisions = 0,
    checked = 0
  const examples = {}
  for (let trial = 0; trial < count; trial++) {
    const { base, changes } = openingTrial(id, trial)
    outcomes[base.winner === 0 ? 0 : base.winner === 1 ? 2 : 1]++
    for (const run of [base, ...changes.map((c) => c.branch)]) {
      matches++
      decisions += run.actions.length
      checked += run.checked
      traces.push(hash([run.actions, run.winner, run.score]))
    }
    for (const { fork, delta } of changes) {
      alternatives[1 + Math.sign(delta)]++
      if (delta) examples[delta > 0 ? 'better' : 'worse'] ??= [trial, fork.seat]
    }
  }
  const skipped = count * (games[id].solo ? 1 : 2) - (matches - count)
  return {
    outcomes,
    alternatives,
    skipped,
    matches,
    decisions,
    checked,
    examples,
    digest: hash(traces).slice(0, 20),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  const ids = args.game ? [args.game] : Object.keys(games)
  const count = Number(args.count ?? 64)
  if (args.trial != null) {
    assert(args.game, 'Select a game for single-trial replay')
    console.log(JSON.stringify(openingTrial(args.game, Number(args.trial)), null, 2))
  } else {
    for (const id of ids) console.log(JSON.stringify({ seed, id, count, ...openingStudy(id, count) }))
  }
}
