// Opening families on the two traditional boards. Offline only.
// node scripts/board-openings.js --mode=screen
// node scripts/board-openings.js --mode=challenge --game=goats --count=32
// node scripts/board-openings.js --mode=holdout --game=mill
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, view, play } from '../server/games.js'
import { decide } from '../server/bots.js'
import { keyed, options } from './bot-tools.js'

const families = { goats: [1, 2, 6, 7, 12], mill: [0, 3, 8, 10, 16, 17] }

// Apply the *same* symmetry to the opening and the reply. Cycling all
// eight transforms also tests coordinate-order effects in the policies.
export function transform(id, prefix, t) {
  const n = id === 'goats' ? 5 : id === 'blind' ? 9 : 7
  return prefix.map((k) => {
    let x = k % n,
      y = Math.floor(k / n)
    if (t & 1) x = n - 1 - x
    if (t & 2) y = n - 1 - y
    return t & 4 ? y + n * x : x + n * y
  })
}

export function responses(id, open) {
  const s = start(id)
  assert(play(s, 0, String(open)))
  const prefixes = []
  for (const a of view(s, 1).actions) {
    if (id === 'mill') prefixes.push([open, +a.id])
    else {
      const next = structuredClone(s)
      assert(play(next, 1, a.id))
      for (const b of view(next, 1).actions) if (b.id !== 'back') prefixes.push([open, +a.id, +b.id])
    }
  }
  return prefixes
}

export function continueBoard(id, prefix, skill, seed, trial, first = 'expert', policy = decide) {
  const saved = Math.random
  const random = (role) => keyed([seed, id, trial, role])
  // Keep the native choice of opening off both continuation streams.
  // A forced prefix is played through the ordinary legal-move validator.
  const streams = [random(0), random(1)]
  try {
    Math.random = random('deal')
    const s = start(id, ['North', 'South'])
    let moves = 0
    const sequence = transform(id, prefix, trial % 8)
    while (!s.over) {
      Math.random = moves ? streams[s.turn] : random('opening')
      const action =
        moves < sequence.length
          ? String(sequence[moves])
          : policy(view(s, s.turn), s.turn === 0 ? first : skill, s.recalled)
      assert(moves++ < 750 && play(s, s.turn, action), id + ' failed on ' + [trial, action])
    }
    return s.winner === 0 ? 2 : s.winner === 1 ? 0 : 1
  } finally {
    Math.random = saved
  }
}

function batch(id, prefix, skill, seed, n) {
  const outcomes = [0, 0, 0]
  for (let j = 0; j < n; j++) outcomes[2 - continueBoard(id, prefix, skill, seed, j)]++
  return { prefix, outcomes, score: (2 * outcomes[0] + outcomes[1]) / (2 * n) }
}

export function openingFamilies(id, mode, count, seed) {
  assert(Object.hasOwn(families, id))
  assert(Number.isSafeInteger(count) && count > 0 && count % 8 === 0)
  assert(Number.isSafeInteger(seed))
  const rows = []
  if (mode === 'challenge') {
    for (const open of families[id]) {
      const cases = responses(id, open).map((prefix) => batch(id, prefix, 'expert', seed, count))
      cases.sort((a, b) => a.score - b.score)
      rows.push({
        open,
        replies: cases.length,
        mean: cases.reduce((s, c) => s + c.score, 0) / cases.length,
        minimum: cases[0],
        maximum: cases.at(-1),
      })
    }
  } else {
    const selects =
      mode === 'screen'
        ? [[], ...families[id].map((k) => [k])]
        : id === 'goats'
          ? [[], [12], [2], [1]]
          : [[], [0], [16]]
    for (const skill of mode === 'screen' ? ['expert'] : ['expert', 'house', 'relaxed'])
      for (const prefix of selects) rows.push({ skill, ...batch(id, prefix, skill, seed, count) })
  }
  return { id, mode, count, seed, rows }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  const mode = args.mode ?? 'screen'
  const seeds = { screen: 630, challenge: 25173, holdout: 909671 }
  assert(Object.hasOwn(seeds, mode))
  const count = Number(args.count ?? (mode === 'challenge' ? 32 : mode === 'screen' ? 64 : 128))
  const seed = Number(args.seed ?? seeds[mode])
  for (const id of args.game ? [args.game] : Object.keys(families))
    console.log(JSON.stringify(openingFamilies(id, mode, count, seed), null, 2))
}
