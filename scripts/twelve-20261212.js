// Frozen 2026-12-12 desk and report policies from 6f91f26 for offline competition.
import { auction } from '../public/auction.js'
import { margin, numbers } from '../server/bots-common.js'

// Each row changes a decision: downside protection, preference for a
// previous partner, how much to weight a short sample, willingness to share.
// These are priors, never privileged access to a deal or another seat.
const styles = {
  Mara: [0.7, 0.38, 0.3, 0.55],
  Silas: [-0.22, 0.08, 0.52, 0.36],
  Rook: [-0.55, 0.16, 0.42, 0.13],
  Iris: [0.38, 0.12, 0.11, 0.24],
  Juno: [0.12, 0.42, 0.38, 0.82],
  Sable: [-0.4, -0.22, 0.61, -0.05],
  Noor: [0.24, 0.15, 0.72, 0.24],
  Sol: [0.06, 0.18, 0.22, 0.62],
  Perrin: [-0.34, -0.11, 0.39, 0.52],
  Edda: [0.82, 0.45, 0.3, 0.47],
  Mercer: [0.46, 0.06, 0.14, 0.15],
  Iona: [0.02, 0.29, 0.59, 0.38],
}
const profile = (name) => (Object.hasOwn(styles, name) ? styles[name] : styles.Sol)

// Compare signing and staying independent against the *same* two
// possible results. Only the split outcomes transfer anything. Prefer
// crossing a cut to simply having more wealth once safely above it.
export function appetite(name, mine, target, kind, standings, together, day, pairs) {
  const [security, loyalty, curious, share] = profile(name)
  const at = (n) => standings.findIndex((a) => a.seed === n)
  const me = standings[at(mine)],
    them = standings[at(target)]
  const meetings = together.filter((n) => n === target).length
  const strength = (n) => {
    const p = standings[at(n)]
    return (p.wins + p.pieces / 6 + 2) / (2 * (day - 1) + 4)
  }
  const tie = (loyalty * meetings) / (meetings + 1)
  const close = 1 / (1 + Math.abs(me.pieces - them.pieces))
  if (kind === 'partner') {
    // Today's teammate is tomorrow's rival. Some value the immediate
    // joint result more than avoiding the strongest next opponent.
    return (strength(target) - 0.5) * (1.34 + security) + 0.15 + tie - close * 0.09
  }
  if (kind === 'swap') return share + curious * 0.65 + tie - 0.52 * close
  const opponent = (n) => pairs.find((p) => p.includes(n)).find((k) => k !== n)
  const chances = (n) => 0.5 + 0.68 * (strength(n) - strength(opponent(n)))
  const p = chances(mine),
    b = chances(target)
  const threshold = standings[day < 4 ? 3 : 1].pieces + (day === 2 ? 5 : 3)
  const survival = day === 5 ? standings[5].pieces + 3 : null
  function value(points, other) {
    const odds = (cut) => 1 / (1 + Math.exp((cut - points) * (day === 2 ? 0.46 : 1.1)))
    const place = odds(threshold) + (survival == null ? 0 : 2 * odds(survival))
    return place + 0.044 * points + 0.14 * odds(other)
  }
  const better = (x, y, shift) =>
    value(me.pieces + x + shift, them.pieces + y - shift) - value(me.pieces + x, them.pieces + y)
  return (
    p * (1 - b) * better(6, 0, -2) +
    (1 - p) * b * better(0, 6, 2) +
    0.092 * security +
    0.14 * tie -
    0.016
  )
}

// An exchanged report can be obsolete. Discount it as the guest's actual
// revealed plays diverge. Expert endgame solvers retain the last word.
export function studyChoice(v, prior, plan) {
  if (!plan || plan.game !== v.id || !plan.facts.length || v.names.length !== 2) return
  const { facts, name } = plan
  const weight = profile(name)[2]
  const rival = 1 - v.seat
  const legal = (n) => v.actions.some((a) => a.id === String(n))
  if (v.id === 'claim') {
    if (!legal('trust')) return
    const bid = Number(v.hint.match(/\d+/)?.[0])
    if (bid === 1 || bid >= 8 || v.round === 6) return
    const heard = facts.filter(([said]) => said === bid)
    if (!heard.length) return
    const now = prior.filter(([seat, said]) => seat === rival && said === bid)
    const weightNow = 2
    const threshold = (8 - bid) / 14
    const bluffs =
      heard.filter(([said, actual]) => said > actual).length * weight +
      now.filter(([, said, actual]) => said > actual).length * weightNow
    const total = heard.length * weight + now.length * weightNow
    const posterior = (1.3 * threshold + bluffs) / (1.3 + total)
    if (Math.random() < weight && Math.abs(posterior - threshold) >= 0.052)
      return posterior > threshold ? 'check' : 'trust'
    return
  }

  const seen = prior.map((row) => row[rival])
  const repeated = seen.filter((x, i) => x === facts[i]).length
  const evidence = Math.min(0.9, (weight * (1 + repeated)) / (1 + seen.length - repeated))
  const predicted = facts[v.round - 1]
  if (predicted == null || Math.random() >= evidence) return
  if (v.id === 'stairs' && v.round < 5 && !seen.includes(predicted) && legal(predicted - 1))
    return String(predicted - 1)
  if (v.id === 'small' && !seen.includes(predicted) && predicted !== v.dealer) {
    // Lock the dealer when possible, adjusting the direction of the guess.
    const id = 2 * v.dealer + Number(predicted > v.dealer)
    if (legal(id)) return String(id)
  }
  if (v.id === 'bid' && v.round < 5 && repeated >= 1) {
    const price = predicted + 1
    const [a, b] = numbers(v.prompt)
    const lots = v.strip.slice(v.round - 1).map((c) => Number(c.text))
    if (predicted >= lots[0] || predicted > b || !legal(price)) return
    // Even an accurate report can suggest a costly win. Use the extra
    // coin only if it preserves the match value against every reply.
    // A higher counterbid hurts us most at its cheapest winning price.
    const { value } = auction(lots, v.stakes)
    const d = margin(v)
    const floor = value(0, a, b, d) - 1e-9
    if (value(1, a - price, b, d + lots[0]) < floor) return
    if (price <= b && value(1, a, b, d) < floor) return
    if (price < b && value(1, a, b - price - 1, d - lots[0]) < floor) return
    return String(price)
  }
  if ((v.id === 'bingo' || v.id === 'gems') && repeated >= 2 && v.round <= 5) {
    // A repeated zero-spend opening can be tested with one coin.
    if (predicted === 0 && legal(1)) return '1'
  }
}
