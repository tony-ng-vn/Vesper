// Matched challenges against a table of historical or revised residents.
// The probe sees only a seat projection and earlier public ranks. No notes.
import assert from 'node:assert/strict'
import { start, play, view, shuffle } from '../server/games.js'
import { decide } from '../server/bots.js'
import { studyChoice } from '../server/rivals.js'
import { roster } from '../server/survival.js'
import { crownPlace } from '../public/programme.js'
import { keyed, cpu, options } from './bot-tools.js'

const args = options()
const seed = Number(args.seed || 1)
const count = Number(args.count || 400)
assert(Number.isSafeInteger(seed) && Number.isSafeInteger(count) && count > 0)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
function probe(v, prior, kind) {
  if (kind === 'expert' || kind === 'house') return decide(v, kind, prior)
  if (v.id === 'crown') {
    if (kind === 'random') return pick(v.hand)
    if (/^[1-7]{7}$/.test(kind)) {
      const lot = v.prize * (v.hint.startsWith('Ash') ? -1 : 1)
      return kind[[-4, -2, 1, 2, 3, 4, 5].indexOf(lot)]
    }
    if (kind === 'rush') return v.hand[v.hint.startsWith('Ash') ? 0 : v.hand.length - 1]
    const pots = v.strip
      .slice(v.round - 1)
      .map((c) => Number(c.text.slice(2)) * (c.text.startsWith('♨') ? -1 : 1))
    return v.hand[pots.filter((x) => x < pots[0]).length]
  }
  // Block the dealer if possible. On a repeat, choose a card on the
  // longer (+) or shorter (-) side, and predict independently.
  const own = v.actions.filter((a) => !(+a.id % 2)).map((a) => +a.id / 2)
  const other = Array.from({ length: 11 }, (_, i) => i).filter(
    (i) => !prior.some((row) => row[1 - v.seat] === i),
  )
  const side = (hand, target) => {
    const more = Math.sign(hand.reduce((n, x) => n + Math.sign(x - v.dealer), 0))
    return more ? (target === '+' ? more : -more) : pick([-1, 1])
  }
  const choose = side(own, kind[0])
  const candidates = own.filter((n) => choose * (n - v.dealer) > 0)
  const rank = own.includes(v.dealer) ? v.dealer : pick(candidates.length ? candidates : own)
  return String(2 * rank + Number(side(other, kind[1]) > 0))
}
function matches(id, kind, current, begin = seed, amount = count) {
  const n = id === 'crown' ? 4 : 2
  let wins = 0,
    draws = 0,
    pieces = 0,
    burn = 0,
    blank = 0,
    decisions = 0
  const startCpu = cpu()
  for (let k = begin; k < begin + amount; k++) {
    const stream = (...tag) => keyed(['championship-probes.1', k, id, ...tag])
    const deal = stream('deal')
    Math.random = deal
    const names = shuffle(roster).slice(0, n)
    const s = start(id, names)
    const target = k % n
    const actors = names.map((_, i) => stream('seat', i))
    while (!s.over)
      for (let i = 0; i < n; i++) {
        const v = view(s, i),
          prior = s.recalled || []
        Math.random = actors[i]
        const action =
          i === target && kind !== 'field'
            ? probe(v, prior, kind)
            : ((current ? studyChoice(v, prior, { game: id, name: names[i], facts: [] }) : undefined) ??
              decide(v, 'expert', prior))
        Math.random = deal
        assert(play(s, i, action))
        decisions++
      }
    wins += s.winner === target
    draws += s.winner === -1
    if (n === 4) {
      pieces += crownPlace(s.score, target)
      burn += Object.values(s.awards).filter((x) => x < 0).length
      blank += s.score.every((x) => x === 0)
    }
  }
  return {
    wins,
    draws,
    ...(n === 4 ? { pieces, burn, blank } : {}),
    decisions,
    cpuUs: cpu() - startCpu,
  }
}
// Search static allocations of ranks to the seven signed prizes. The
// opponents still adapt to each revealed rank. Every candidate in a
// generation faces identical names, deals and personal random streams.
function search(train, current) {
  const rng = keyed(['allocation-search.1', train])
  const population = new Set()
  Math.random = rng
  while (population.size < 20) population.add(shuffle([1, 2, 3, 4, 5, 6, 7]).join(''))
  const history = []
  for (let generation = 0; generation <= 8; generation++) {
    const start = train + generation * 48
    const amount = generation === 8 ? 192 : 48
    const ratings = [...population].map((plan) => {
      const { pieces, wins } = matches('crown', plan, current, start, amount)
      return { plan, pieces, wins }
    })
    ratings.sort((a, b) => b.pieces - a.pieces || b.wins - a.wins)
    history.push(ratings[0])
    const parents = ratings.slice(0, 4).map((r) => r.plan)
    population.clear()
    for (const plan of parents) population.add(plan)
    while (generation < 8 && population.size < 20) {
      const child = [...parents[Math.floor(4 * rng())]]
      const a = Math.floor(7 * rng()),
        b = Math.floor(7 * rng())
      ;[child[a], child[b]] = [child[b], child[a]]
      population.add(child.join(''))
    }
  }
  return history
}
const saved = Math.random
const result = { seed, count, crown: {}, small: {} }
try {
  if (args.search) {
    const train = Number(args.train || 507001)
    assert(Number.isSafeInteger(train) && (train + 576 <= seed || seed + count <= train))
    result.train = train
    result.search = [false, true].map((current) => search(train, current))
    const plans = new Set(['1234567', ...result.search.map((g) => g.at(-1).plan)])
    for (const plan of plans)
      result.crown[plan] = [false, true].map((current) => matches('crown', plan, current))
  } else
    for (const id of ['crown', 'small']) {
      const kinds =
        id === 'crown'
          ? ['field', 'sorted', 'rush', 'random', 'expert', 'house']
          : ['expert', 'house', '+-', '-+', '++', '--']
      for (const k of kinds) result[id][k] = [false, true].map((current) => matches(id, k, current))
    }
} finally {
  Math.random = saved
}
console.log(JSON.stringify(result))
