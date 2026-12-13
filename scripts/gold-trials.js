// The same physical seats, random streams and actor profiles can replay
// before a rule change. No network, wall-clock turn limits or human data.
// Copy into scripts/ on the previous build to measure the previous dealer.
import assert from 'node:assert/strict'
import { start, view, bot, play } from '../server/games.js'
import { keyed, options, cpu } from './bot-tools.js'

const opt = options()
const n = Number(opt.count || 256),
  seed = Number(opt.seed || 179713)
assert(Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(seed))
const scenarios = {
  pass: () => 0,
  token: () => 1,
  two: () => 2,
  three: () => 3,
  ceiling: () => 4,
  save: (v) => (v.round < 4 ? 0 : 4),
  spread: (v) => Math.ceil(Number(v.prompt.match(/\d+/)[0]) / (7 - v.round)),
  finish: (v, color) => (v.holdings[color] === 0 ? 4 : 0),
  defend: (v, color) => (v.holdings[color] === Math.min(...v.holdings) ? 4 : 0),
  mirror: (v, color, last) => last,
  random: () => Math.floor(Math.random() * 5),
}
const profiles = (opt.profiles || 'expert,house').split(',')
const rivals = (
  opt.against || 'expert,house,pass,token,two,three,ceiling,save,spread,finish,defend,mirror,random'
).split(',')
const names = [
  'Silas',
  'Edda',
  'Sable',
  'Perrin',
  'Juno',
  'Mercer',
  'Rook',
  'Iris',
  'Sol',
  'Noor',
  'Mara',
  'Iona',
]

function run(profile, opponent, cut) {
  const paths = new Set(),
    samples = [[], []],
    calls = [0, 0, 0, 0, 0],
    first = [0, 0, 0, 0, 0],
    full = [0, 0, 0],
    balances = [0, 0]
  let wins = 0,
    losses = 0,
    draws = 0,
    empty = 0,
    bothEmpty = 0,
    equal = 0,
    tiedBids = 0,
    reversal = 0,
    assistance = 0,
    points = 0,
    pointsAgainst = 0,
    spent = 0,
    earned = 0
  const startTime = cpu()
  for (let i = 0; i < n; i++) {
    const runSeed = seed + i
    Math.random = keyed([runSeed, 'deal'])
    const focus = i % 2
    const occupants = [names[i % names.length], names[(i + 5) % names.length]]
    const s = start('bound', focus ? occupants.reverse() : occupants)
    if (cut && s.splitLots) s.drawSeat = 0
    const purse = s.coins[focus]
    const random = [keyed([runSeed, 'resident']), keyed([runSeed, 'guest'])]
    let last = 0,
      lead = 0
    while (!s.over) {
      if (s.round === 6) {
        empty += Number(!Math.min(...s.coins))
        bothEmpty += Number(!Math.max(...s.coins))
        lead = Math.sign(s.score[0] - s.score[1])
      }
      const bids = []
      for (let j = 0; j < 2; j++) {
        const seat = (i + j + s.round) % 2,
          own = seat === focus
        const role = own ? profile : opponent
        Math.random = random[own ? 0 : 1]
        let choice
        if (scenarios[role]) {
          const v = view(s, seat)
          const color = 'RBY'.indexOf(v.strip[v.round - 1].text[0])
          choice = String(Math.min(+v.actions.at(-1).id, scenarios[role](v, color, last)))
        } else {
          const initial = s.round === 1
          const t = performance.now()
          choice = bot(s, seat, role)
          if (own) samples[initial ? 0 : 1].push((performance.now() - t) * 1000)
        }
        bids[seat] = +choice
        assert(play(s, seat, choice), 'Invalid bid at seed ' + runSeed)
      }
      last = bids[focus]
      calls[last]++
      if (s.rev === 1) first[last]++
    }
    assert.equal(s.rev, 6)
    const transcript = s.recalled.map((row) => row.join('')).join(' ')
    paths.add(transcript)
    equal += +s.recalled.every(([a, b]) => a === b)
    tiedBids += s.recalled.filter(([a, b]) => a === b).length
    full[s.cache.filter((held) => Math.min(...held) > 0).length]++
    if (s.winner === focus) wins++
    else if (s.winner === -1) draws++
    else losses++
    if (lead * Math.sign(s.score[0] - s.score[1]) < 0) reversal++
    const guest = 1 - focus
    points += s.score[focus]
    pointsAgainst += s.score[guest]
    spent += purse - s.coins[focus]
    balances[0] += s.coins[0]
    balances[1] += s.coins[1]
    const winner = s.winner < 0 ? 0 : s.winner
    if (winner === 0) assistance++
    if (winner === focus) earned++
  }
  const time = cpu() - startTime
  function summarize(rows) {
    rows.sort((a, b) => a - b)
    return [0.5, 0.95, 0.99, 1].map((p) => Math.round(rows[Math.ceil(rows.length * p) - 1] * 10) / 10)
  }
  const result = {
    profile,
    opponent,
    cut,
    wins,
    draws,
    losses,
    share: (wins + 0.5 * draws) / n,
    highAdvances: cut ? assistance : undefined,
    earned: cut ? earned : undefined,
    scored: points / n,
    allowed: pointsAgainst / n,
    spent: spent / n,
    balances: balances.map((x) => x / n),
    full,
    tiedBids,
    equal,
    empty,
    bothEmpty,
    reversal,
    unique: paths.size,
    first,
    calls,
    openingUs: summarize(samples[0]),
    laterUs: summarize(samples[1]),
    cpuMs: time / 1000,
  }
  return result
}

const before = Math.random
try {
  for (const profile of profiles)
    for (const opponent of rivals)
      for (const cut of opt.cut === 'both' ? [false, true] : [opt.cut === '1']) {
        console.log(JSON.stringify({ seed, n, ...run(profile, opponent, cut) }))
      }
} finally {
  Math.random = before
}
