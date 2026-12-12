// Exhaustive opening audit + paired, deterministic matches through the real engine.
// Usage, objectives and the optional baseline are documented in docs/AUCTION.md.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { keyed, options, cpu } from './bot-tools.js'
import { start, view, bot, play } from '../server/games.js'
import { auctionBids } from '../server/bots-sale.js'
import { auction } from '../public/auction.js'
import { withRandom } from '../tests/fixtures.js'
const args = options()
const previous = args.legacy && (await import(pathToFileURL(args.legacy))).duel
function* orders(lots = []) {
  if (lots.length === 6) yield lots
  else for (let i = 1; i <= 6; i++) if (!lots.includes(i)) yield* orders([...lots, i])
}
const decks = [...orders()]

function audit(nerve) {
  let worst = 0,
    mean = 0,
    empty = 0,
    neutral = 0
  const cache = new Map()
  function check(lots) {
    if (!lots.length) return { floor: 0, empty: 1, neutral: 1 }
    const key = lots.join('')
    if (cache.has(key)) return cache.get(key)
    const next = check(lots.slice(1))
    const game = auction(lots)
    const exact = game.policy(15, 15, 0).weights
    const p = auctionBids(lots, 15, 15, 0, 0, nerve)
    assert.ok(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-9 && p.every((x) => x >= 0), key)
    let floor = 1
    for (let j = 0; j <= 15; j++) {
      let v = 0
      for (let i = 0; i <= 15; i++) {
        if (!p[i]) continue
        // Price every possible pure reply. If the lot sells, the ordinary
        // endgame takes over. A tie preserves both budgets for the next lot.
        v +=
          p[i] *
          (i === j
            ? next.floor
            : game.value(1, i > j ? 15 - i : 15, i < j ? 15 - j : 15, Math.sign(i - j) * lots[0]))
      }
      floor = Math.min(floor, v)
    }
    const bound = ((0.17 + 0.03 * nerve) * Math.max(0, lots.length - 2)) / 4
    assert.ok(floor >= -bound - 1e-9, key + ' vs floor ' + floor)
    const tie = (w) => w.reduce((s, x) => s + x * x, 0)
    const result = { floor, empty: next.empty * tie(p), neutral: next.neutral * tie(exact) }
    cache.set(key, result)
    return result
  }
  for (const lots of decks) {
    const a = check(lots)
    mean += a.floor
    worst = Math.min(worst, a.floor)
    empty += a.empty
    neutral += a.neutral
  }
  return {
    nerve,
    orders: decks.length,
    meanFloor: (1 + mean / decks.length) / 2,
    worstFloor: (1 + worst) / 2,
    empty: empty / decks.length,
    exactEmpty: neutral / decks.length,
  }
}

const times = new Map()
function playAs(s, i, style) {
  if (style === 'expert' || style === 'house') return bot(s, i, style)
  const v = view(s, i)
  if (style === 'previous')
    return String(previous(v, { expert: true, prior: s.recalled || [], nerve: 0 }))
  const [a, b] = v.prompt.match(/\d+/g).map(Number)
  const lot = Number(v.strip[v.round - 1].text)
  const cap = Math.min(a, b + 1)
  if (style === 'even') return String(Math.min(cap, Math.ceil(a / (7 - v.round))))
  if (style === 'shade') return String(Math.min(cap, Math.floor(1.5 * lot)))
  if (style === 'save') return String(lot >= 5 || v.round === 6 ? cap : 0)
  throw Error('Unknown style')
}
function tournament(a, b) {
  const styles = [a, b]
  let wins = 0,
    losses = 0,
    empty = 0,
    points = 0,
    sold = 0,
    count = 0
  for (const lots of decks) {
    for (let swap = 0; swap < 1 + Number(a !== b); swap++) {
      // Preserve the same independent random stream for each role across
      // both seat orders. Seat swaps test fairness, not extra random draws.
      const s = withRandom(keyed(lots), () => start('bid'))
      s.lots = [...lots]
      const rng = [0, 1].map((i) => keyed([args.salt || 'silent-holdout-v1', lots, i]))
      while (!s.over) {
        const before = s.score[0] + s.score[1]
        for (let i = 0; i <= 1; i++) {
          const who = i ^ swap
          const style = styles[who]
          const t = performance.now()
          const action = withRandom(rng[who], () => playAs(s, i, style))
          if (!times.has(style)) times.set(style, [])
          times.get(style).push(performance.now() - t)
          assert.ok(play(s, i, action), [style, lots, action].join(' '))
        }
        if (s.score[0] + s.score[1] !== before) sold++
      }
      assert.equal(s.rev, 6)
      count++
      points += s.score[0] + s.score[1]
      if (!s.score[0] && !s.score[1]) empty++
      if (s.winner === swap) wins++
      if (s.winner === 1 - swap) losses++
    }
  }
  return {
    a,
    b,
    count,
    wins,
    losses,
    draws: count - wins - losses,
    empty,
    sold: sold / count,
    points: points / count,
  }
}
for (const side of previous ? ['previous', 'expert'] : ['expert']) {
  const t = cpu()
  console.log(JSON.stringify({ ...tournament(side, side), cpuMs: (cpu() - t) / 1000 }))
}
for (const side of [previous && 'previous', 'house', 'even', 'shade', 'save'].filter(Boolean))
  console.log(JSON.stringify(tournament('expert', side)))
for (const [name, ms] of times) {
  ms.sort((a, b) => a - b)
  const at = (q) => ms[Math.floor(q * (ms.length - 1))]
  console.log(
    JSON.stringify({
      name,
      decisions: ms.length,
      p50: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      maximum: at(1),
      over20: ms.filter((x) => x > 20).length,
    }),
  )
}
for (const nerve of [-0.85, 0, 0.95]) console.log(JSON.stringify(audit(nerve)))
