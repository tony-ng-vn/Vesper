// Synthetic opening only. Four publicly assigned roles play at one
// table. Each of A and B independently selects the new or old policy.
import { prizeOrder } from './crown-reply.js'

export const base = ['2134675', '1263745', '1256347', '2156473']
export const offer = '1263457'
export const join = '2134675'
export const keep = '2137645'

export function signal(v, prior, role, changed, seatA, seatB) {
  let schedule = base[role]
  if (changed && role === 0) schedule = offer
  if (changed && role === 1) {
    // Both continuations open with a six. Switch only after the first
    // exposed card. Every bid remains a function of public information.
    schedule = prior[0]?.[seatA] === 4 ? join : keep
  }
  // D keeps the original opening. Switch only after A and B have
  // publicly shown the two ranks in the joint plan.
  if (changed && role === 3 && prior[0]?.[seatA] === 4 && prior[0][seatB] === 6) schedule = '2176453'
  return schedule[prizeOrder(v.strip)[v.round - 1]]
}
