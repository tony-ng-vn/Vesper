// False Witness. Values are match points for the current witness (draw = ½).
// A fresh private number is uniform, so a continuation only needs the round
// and the witness's public lead. No pattern of earlier hands is assumed.
const states = new Map()

export function witness(round, lead) {
  if (
    !Number.isInteger(round) ||
    round < 1 ||
    round > 6 ||
    !Number.isInteger(lead) ||
    Math.abs(lead) > 9 * (round - 1)
  )
    return
  const id = round * 128 + lead
  if (states.has(id)) return states.get(id)
  const after = (gain) =>
    round === 6 ? (1 + Math.sign(lead + gain)) / 2 : 1 - witness(round + 1, -lead - gain).value
  const caught = after(-6)
  const pay = [0]
  for (let j = 1; j <= 9; j++) pay[j] = after(j)
  const honest = pay[8]

  // A truthful j supplies one unit of mass. For every higher report j,
  // add enough bluffs to make trusting as good as challenging. Stop at
  // the first k where the remaining lower numbers cannot afford that mix.
  const bluff = Array(10).fill(0)
  let k = 7,
    used = 0
  for (; k > 1; k--) {
    const extra = pay[k] <= caught ? Infinity : (honest - pay[k]) / (pay[k] - caught)
    if (used + extra > k - 1) break
    bluff[k] = extra
    used += extra
  }
  // The threshold type k can itself bluff if the higher reports need
  // more than k−1 units. Where the threshold does no better than being
  // caught, surplus low numbers can tell the truth without any cost.
  if (pay[k] > caught) bluff[k] = Math.max(0, k - 1 - used)
  const total = bluff[k] + used
  const say = [null],
    trust = [0]
  for (let i = 1; i <= 9; i++) {
    const p = i < k ? Math.min(1, total / (k - 1)) : i === k ? Math.max(0, used - (i - 1)) : 0
    const row = bluff.map((mass) => (total ? (mass * p) / total : 0))
    row[i] = 1 - p
    say.push(row)
    // No higher lie should earn more than reporting k. An honest eight
    // pays the same either way and a nine costs less when challenged.
    trust[i] =
      i === 1 ? 1 : i >= 8 || pay[i] >= honest ? 0 : i <= k ? 1 : (pay[k] - caught) / (pay[i] - caught)
  }
  const value = ((9 - k) * honest + used * caught + (k - used) * pay[k]) / 9
  const result = { say, trust, value, pay, caught }
  states.set(id, result)
  return result
}

// Sometimes both an accepted truth and a failed bluff leave exactly
// the same prospects. Try nine against a trusting challenger. A prior
// challenge to a low report can instead make the truth worth offering.
// This tie-break also preserves the match value if the rival adapts.
export function reports(plan, number, challenged) {
  const { say, pay, caught } = plan
  if (
    say[number][number] === 1 &&
    pay[number] === caught &&
    pay[9] > caught &&
    (!challenged || pay[8] === caught)
  )
    return say[9]
  return say[number]
}
