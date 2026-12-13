import { reportedProcession } from './procession.js'
import { opalChoice } from './opal-policy.js'
import { overUnder } from './over-under.js'
import { opening } from './opening.js'
import { prospects } from './prospects.js'
import { auction } from '../public/auction.js'
import { margin, numbers } from './bots-common.js'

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

// Compare a contract to staying independent. The forecast is shared
// arithmetic on the public field. Only this seat supplies its own priors
// and its own history. A bidder can estimate whether the offer would
// help the other party, without consulting that party's actual policy.
export function appetite(name, mine, target, kind, standings, together, day, pairs, forecast, asking) {
  const [security, loyalty, curious, share] = profile(name)
  const meetings = together.filter((n) => n === target).length
  const familiar = (loyalty * meetings) / (meetings + 1)
  forecast ??= prospects(standings, day, pairs)
  const estimate = forecast(mine, target, kind)
  if (kind === 'swap') {
    return (
      estimate.own * (0.13 + 0.55 * curious) +
      estimate.external * (1.6 - share) +
      0.13 * (share - 0.44 + familiar)
    )
  }
  if (kind === 'partner') {
    const interest = forecast(target, mine, kind)
    // These differences are fractions of a qualifying place. Half a
    // percentage point of benefit predicts a very receptive partner.
    const odds = asking ? 0.025 + 0.975 / (1 + Math.exp(-510 * interest)) : 1
    return (estimate + 0.03 * familiar + 0.0025 * security) * odds
  }
  const { gain, cost } = estimate
  if (gain <= 1e-9) return -1
  const risk = 0.2 * security + 0.18 * familiar - (asking ? 0.06 : 0)
  const benefit = gain * (1 + risk) - cost * (1 - risk)
  if (!asking || benefit <= 0) return benefit
  const peer = forecast(target, mine, kind)
  const reception = (peer.gain - peer.cost) / (0.001 + peer.gain + peer.cost)
  return benefit * (0.04 + 0.96 / (1 + Math.exp(-10 * reception)))
}

// An exchanged report can be obsolete. Discount it as the guest's actual
// revealed plays diverge. Expert endgame solvers retain the last word.
export function studyChoice(v, prior, plan, read = Math.random) {
  if (!plan || plan.game !== v.id) return
  if (v.id === 'crown') return opening(v, prior, profile(plan.name))
  if (v.names.length !== 2) return
  const { facts = [], name } = plan
  const weight = profile(name)[2]
  if (v.id === 'small') return overUnder(v, prior, facts, weight, read)
  if (v.id === 'gems' && plan.draw != null) return opalChoice(v, prior, plan, weight, read)
  if (!facts.length) return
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
    if (read() < weight && Math.abs(posterior - threshold) >= 0.052)
      return posterior > threshold ? 'check' : 'trust'
    return
  }

  const seen = prior.map((row) => row[rival])
  if (v.id === 'stairs') {
    if (prior.length !== v.round - 1 || v.actions.length !== 8 - prior.length) return
    const advice = reportedProcession(
      prior.map((row) => row[v.seat]),
      seen,
      facts,
      weight,
    )
    if (!advice || advice.mine.some((x, i) => v.actions[i].id !== String(x))) return
    const { chance, mine, policy } = advice
    let u = read() / chance
    if (u >= 1) return
    for (let i = 0; i < policy.length; i++) if ((u -= policy[i]) < 0) return String(mine[i])
    return String(mine.at(-1))
  }
  const repeated = seen.filter((x, i) => x === facts[i]).length
  const evidence = Math.min(0.9, (weight * (1 + repeated)) / (1 + seen.length - repeated))
  const predicted = facts[v.round - 1]
  if (predicted == null || read() >= evidence) return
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
