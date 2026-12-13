// Same rails, names, seat order and independent personal random streams.
// The championship policy runs through bot(). Only the synthetic value of
// a draw is supplied here. See twelve-league.js for actual tournament play.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { start, view, play, bot, shuffle } from '../server/games.js'
import { decide } from '../server/bots.js'
import { numbers } from '../server/bots-common.js'
import { sample } from '../server/bots-mix.js'
import { opal, railKey } from '../server/opal.js'
import { roster } from '../server/survival.js'
import { cpu, keyed, options } from './bot-tools.js'

const args = options()
const seed = Number(args.seed || 1)
const count = Number(args.count || 40)
assert(Number.isSafeInteger(seed) && seed > 0 && Number.isSafeInteger(count) && count > 0)
const digest = createHash('sha256')
const exact = new Map()
const marks = ['☀', '♦', '●']
const zero = [0, 0, 0]
function challenger(v, prior, kind) {
  if (kind === 'old' || kind === 'house') return decide(v, kind === 'old' ? 'expert' : 'house', prior)
  const [a, b] = numbers(v.prompt)
  const lots = v.strip.slice(v.round - 1).map((c) => marks.indexOf(c.text))
  if (kind === 'pace') return String(Math.round(a / lots.length))
  if (kind === 'repeat') return String(Math.min(a, prior.at(-1)?.[1 - v.seat] ?? 3))
  if (kind === 'sets') return String(Math.min(a, 1 + 2 * v.holdings[lots[0]]))
  // Remove the opening variation. From the first sale on, the neutral
  // resident already follows this exact policy with an empty notebook.
  if (kind === 'strict' && a === 18 && b === 18 && lots.length >= 3) {
    const key = railKey(lots, 0)
    if (!exact.has(key)) exact.set(key, opal(lots).policy(a, b, zero, zero).weights)
    return String(sample(exact.get(key)))
  }
  assert(kind === 'strict' || kind === 'resident')
}
function match(first, second, stakes = 0) {
  const begin = cpu()
  let wins = 0,
    draws = 0,
    empty = 0,
    discards = 0
  const bids = {}
  for (let k = seed; k < seed + count; k++)
    for (const focal of [0, 1]) {
      const stream = (...tags) => keyed(['opal-study.1', k, ...tags])
      const deal = stream('deal')
      Math.random = deal
      const names = shuffle(roster).slice(0, 2)
      const s = start('gems', names)
      s.skill = 'expert'
      const actors = names.map((_, i) => stream('seat', i))
      s.prepared = names.map((name, i) => ({
        game: 'gems',
        name,
        facts: [],
        draw: i === focal ? stakes : -stakes,
      }))
      const trace = []
      while (!s.over)
        for (const i of [0, 1]) {
          Math.random = actors[i]
          const kind = i === focal ? first : second
          const move =
            (kind === 'resident' ? undefined : challenger(view(s, i), s.recalled || [], kind)) ??
            bot(s, i)
          if (focal === i && s.round === 1) bids[move] = (bids[move] || 0) + 1
          Math.random = deal
          assert(play(s, i, move))
          trace.push(move)
        }
      wins += Number(s.winner === focal)
      draws += Number(s.winner < 0)
      discards += s.recalled.filter(([a, b]) => a === b).length
      empty += Number(s.money.every((n) => n === 18))
      digest.update(JSON.stringify([first, second, stakes, k, focal, s.lots, trace, s.score]) + '\n')
    }
  return { wins, draws, empty, discards, bids, cpuUs: cpu() - begin }
}
const saved = Math.random
const result = {}
try {
  for (const pair of [
    'old/old',
    'strict/strict',
    'resident/resident',
    'resident/strict',
    'resident/old',
    'resident/house',
    'resident/pace',
    'resident/sets',
    'resident/repeat',
    'resident/old/1',
    'resident/old/-1',
    'resident/resident/1',
  ]) {
    const [a, b, d] = pair.split('/')
    result[pair] = match(a, b, Number(d || 0))
    console.error(pair, result[pair].cpuUs / 1e6)
  }
} finally {
  Math.random = saved
}
console.log(JSON.stringify({ seed, count, result, hash: digest.digest('hex') }))
