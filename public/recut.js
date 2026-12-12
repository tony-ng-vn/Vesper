// A local exercise for an already projected season book. No raw match,
// other desk, live state or future chapter is an input.
import { clinched, rankSeats, settleHeat } from './programme.js'

const at = (row, seed) => row.tables.find((t) => t.seeds.includes(seed))
const opponent = (pair, player) => pair.find((n) => n !== player)

// Re-open today's cut before sorting. Yesterday's eliminated seats did
// not sit down today, so they remain outside the calculation.
function finish(row, focus, adjustments = {}, wins = {}) {
  const eligible = row.balances
    .filter((m) => at(row, m.seed))
    .map((m) => ({
      ...m,
      alive: true,
      pieces: m.pieces + (adjustments[m.seed] || 0),
      wins: m.wins + (wins[m.seed] || 0),
    }))
    .sort(rankSeats)
  const rank = eligible.findIndex((m) => m.seed === focus) + 1
  let decision = ''
  if (row.day === 3) decision = rank <= 4 ? 'Through to Day 4' : 'Play-in'
  if (row.day === 5) decision = rank <= 2 ? 'Semi-final' : rank <= 6 ? 'Play-off' : 'Out'
  return { pieces: eligible[rank - 1].pieces, rank, decision }
}

function final(row) {
  const actual = row.tables[0].winner
  const award = (seed, winner) => (winner ? 2 * Number(seed === winner) : 1)
  const score = (winner) => {
    const tally = row.final.map(({ seed, points }) => ({
      seed,
      points: points - award(seed, actual) + award(seed, winner),
    }))
    return { score: tally.map((t) => t.points), champion: clinched(tally, row.leg) }
  }
  return {
    type: 'final',
    actual: score(actual),
    options: row.final
      .filter((t) => t.seed !== actual)
      .map((t) => ({ seed: t.seed, ...score(t.seed) })),
  }
}

// Change one published condition. In particular, a private cover
// agreement is disjoint from every other one in the same heat. Removing
// your own agreement leaves the rest of the recorded balances intact.
export function study(row, before, seed) {
  if (row.stage === 'final' && row.final?.length === 2) return final(row)
  const mine = at(row, seed)
  if (row.stage !== 'heat' || !mine) return null
  const actual = finish(row, seed)
  const base = settleHeat(row.tables, row.teams)
  if (row.day === 1) {
    const i = mine.seeds.indexOf(seed)
    const options = mine.seeds
      .filter((p, j) => mine.score[j] !== mine.score[i])
      .map((p) => {
        const swing = base[p] - base[seed]
        const win = Number(mine.winner === p) - Number(mine.winner === seed)
        return {
          seed: p,
          ...finish(row, seed, { [seed]: swing, [p]: -swing }, { [seed]: win, [p]: -win }),
        }
      })
    return options.length ? { type: 'swap', actual, options } : null
  }
  if (row.day === 4) {
    const team = row.teams.find((t) => t.includes(seed))
    if (!team) return null
    const partner = opponent(team, seed)
    const next = opponent(at(row, partner).seeds, partner)
    // Keep the two duels and their results. Across these tables there
    // is exactly one other way to pick teams of one from each duel.
    const teams = row.teams.map((t) => t.map((n) => (n === partner ? next : n === next ? partner : n)))
    const paid = settleHeat(row.tables, teams)
    const delta = {}
    for (const n of teams.flat()) delta[n] = paid[n] - base[n]
    return { type: 'partner', actual, partner, options: [{ seed: next, ...finish(row, seed, delta) }] }
  }
  // Always offer the public no-cover baseline. To try another pact,
  // clear *all* contracts first. Otherwise a rival might be paid twice
  // or the exercise might imply knowledge of an unreported agreement.
  const peer = row.desk?.kind === 'cover' && row.desk.signed
  const options = []
  if (peer) {
    const withIt = settleHeat(row.tables, [], [[seed, peer]])
    const gain = withIt[seed] - base[seed]
    options.push({ alone: true, seed: peer, ...finish(row, seed, { [seed]: -gain, [peer]: gain }) })
  }
  const starts = new Map(before.map((m) => [m.seed, m.pieces]))
  const delta = {}
  for (const m of row.balances) {
    if (!Object.hasOwn(base, m.seed)) continue
    if (!starts.has(m.seed)) return null
    delta[m.seed] = starts.get(m.seed) + base[m.seed] - m.pieces
  }
  options.push({ seed: 0, ...finish(row, seed, delta) })
  for (const m of row.balances) {
    const n = m.seed
    if (mine.seeds.includes(n) || !Object.hasOwn(base, n)) continue
    const paid = settleHeat(row.tables, [], [[seed, n]])
    const adjust = paid[seed] - base[seed]
    options.push({
      seed: n,
      ...finish(row, seed, { ...delta, [seed]: delta[seed] + adjust, [n]: delta[n] - adjust }),
    })
  }
  return { type: 'cover', actual, options }
}

export function display(element, row, before, book) {
  const position = study(row, before, book.seed)
  if (!position) {
    element.textContent = 'There’s no scoring change to compare in this round.'
    return
  }
  const person = (seed) => {
    const m = book.members.find((p) => p.seed === seed)
    if (seed === book.seed) return 'You'
    if (!m) return 'Seed ' + seed
    return book.members.some((p) => p !== m && p.name === m.name) ? m.name + ' · #' + seed : m.name
  }
  const { actual, options, type, partner } = position
  const make = (tag, caption) => {
    const node = document.createElement(tag)
    node.textContent = caption
    return node
  }
  const format = (s) => {
    if (type === 'final')
      return (
        s.score.join('–') +
        ' · ' +
        (s.champion
          ? s.champion === book.seed
            ? 'You win'
            : person(s.champion) + ' wins'
          : 'Another game')
      )
    return (
      s.pieces +
      (s.pieces === 1 ? ' piece' : ' pieces') +
      ' · Rank ' +
      s.rank +
      (s.decision ? ' · ' + s.decision : '')
    )
  }
  const explanation = {
    swap: 'Exchange your total with another seat at this table. All other scores stay the same.',
    cover:
      'Keep the duel scores. Undoing your pact leaves other deals in place. A new pairing assumes nobody else took cover.',
    partner:
      'Keep both duel scores. Switch partners with the other team. Your new partner would face you tomorrow.',
    final: 'Change only the winner of this game. The series score lists the higher qualifier first.',
  }
  const label = (o) => {
    if (type === 'cover')
      return o.alone
        ? 'Undo your pact with ' + person(o.seed)
        : o.seed
          ? 'Only you and ' + person(o.seed)
          : 'No cover for anyone'
    if (type === 'swap') return 'Swap with ' + person(o.seed)
    if (type === 'partner') return person(o.seed) + ' instead of ' + person(partner)
    return o.seed === book.seed ? 'You win this game' : person(o.seed) + ' wins this game'
  }
  const note = make(
    'p',
    type === 'cover' && !options[0].alone
      ? 'Keep the duel scores. Test one pact at a time, with no other cover in place.'
      : explanation[type],
  )
  const select = make('select', '')
  select.setAttribute('aria-label', 'Change one condition')
  for (const o of options) select.append(make('option', label(o)))
  const answer = make('output', '')
  answer.setAttribute('aria-live', 'polite')
  function show() {
    const choice = options[select.selectedIndex]
    const result = format(choice)
    answer.replaceChildren(
      make('span', 'Recorded · ' + format(actual)),
      make('strong', result === format(actual) ? 'Same outcome for you' : 'Recalculated · ' + result),
    )
  }
  element.replaceChildren(note, select, answer)
  select.addEventListener('change', show)
  show()
}
