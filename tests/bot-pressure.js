// Compare visible repetitive opponents on identical deals in both seat orders.
// Each tactic uses only the public table and its own seat view.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { start, active, bot, view, play } from '../server/games.js'
const opt = Object.fromEntries(process.argv.slice(2).map((k) => k.slice(2).split('=')))
const count = +(opt.trials || 64),
  seed = +(opt.seed || 975319)
function stream(k) {
  let state = seed ^ Math.imul(k + 1, 0xdeadbeef)
  return () => ((state = (Math.imul(1664525, state) + 1013904223) | 0) >>> 0) / 4294967296
}
assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(seed))
const roster = ['Mara', 'Silas', 'Rook', 'Juno', 'Iris', 'Mercer', 'Noor', 'Edda']
const tests = {
  bound: {
    pass: () => 0,
    token: () => 1,
    two: () => 2,
    aggressive: () => 4,
    finish: (v) => +!v.holdings['RBY'.indexOf(v.strip[v.round - 1].text[0])],
    backup: (v) => 2 * +!v.holdings['RBY'.indexOf(v.strip[v.round - 1].text[0])],
  },
  pact: {
    cooperate: () => 0,
    betray: () => 1,
    snipe: (v) => +(v.round === 6),
    alternate: (v) => v.round % 2,
  },
  crown: {
    up: (v) => +v.actions[0].id,
    down: (v) => +v.actions.at(-1).id,
    obvious: (v) => +v.actions[v.hint.startsWith('Ash') ? 0 : v.actions.length - 1].id,
    save: (v) => {
      const left = v.strip
        .slice(v.round - 1)
        .map((c) => Number(c.text.trim().split(' ').at(-1)))
      const rank = left.filter((x) => x > left[0]).length
      return +v.actions[v.hint.startsWith('Ash') ? rank : v.actions.length - 1 - rank].id
    },
  },
}
const original = Math.random,
  results = []
try {
  for (const id of (opt.games || 'bound,pact,crown').split(','))
    for (const skill of (opt.skills || 'house,expert').split(',')) {
      for (const [role, policy] of Object.entries(tests[id])) {
        let wins = 0,
          draws = 0,
          points = 0,
          spent = 0
        const openings = new Set(),
          bids = []
        for (let j = 0; j < count; j++)
          for (let focus = 0; focus < 2; focus++) {
            const deal = stream(7 * j),
              own = stream(7 * j + 1)
            Math.random = deal
            const names = [roster[j % 8], 'guest']
            const s = start(id, focus ? names.reverse() : names)
            const trace = []
            while (!s.over) {
              const i = active(s, 0) ? 0 : 1
              assert(active(s, i))
              const v = view(s, i)
              Math.random = own
              const choice =
                i === focus ? bot(s, i, skill) : String(Math.min(+v.actions.at(-1).id, policy(v)))
              if (i === focus) trace.push(choice)
              Math.random = deal
              assert(play(s, i, choice))
            }
            wins += +(s.winner === focus)
            draws += +(s.winner === -1)
            points += s.score[focus]
            spent += s.coins ? 12 - s.coins[focus] : 0
            openings.add(trace.join(''))
            if (j < 2) bids.push(trace.join(''))
          }
        results.push({
          id,
          skill,
          role,
          wins,
          draws,
          score: +((wins + 0.5 * draws) / (2 * count)).toFixed(3),
          points: +(points / (2 * count)).toFixed(2),
          spent: +(spent / (2 * count)).toFixed(2),
          distinct: openings.size,
          bids: bids.join('/'),
        })
      }
    }
} finally {
  Math.random = original
}
if (opt.output) writeFileSync(opt.output, JSON.stringify({ count, seed, results }, null, 2) + '\n')
for (const r of results)
  console.log(r.id, r.skill, r.role, r.score, r.points, r.spent, r.distinct, r.bids)
