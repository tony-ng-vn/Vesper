import { harvestAgain, sowSeeds } from '../public/granary.js'
import { films } from './scenes.js'

// Both the renderer and the player take their framing cues from this shot list.
// Coordinates use the 1516 x 930 film master. The mobile crop keeps the whole
// diagram visible and leaves the surrounding text to the browser.
// The recipe is the only link between a catalogue ID and rendering behavior.
const recipes = {
  flags: { type: 'flag' },
  crown: { prizeStage: 2 },
  ...Object.fromEntries(['stack', 'five', 'mill'].map((id) => [id, { stones: true }])),
  ...Object.fromEntries(['tour', 'maze', 'path', 'route', 'trail'].map((id) => [id, { path: true }])),
}
export function sequence(id) {
  const recipe = recipes[id] || {}

  const scene = films[id]
  if (!scene) throw Error('Missing film for ' + id)
  const [first, setup, move, result] = scene
  if (setup.dice)
    return [first, move, result].map((summary) => ({ type: 'roll', board: setup, summary, crop: 1050 }))
  if (setup.pits)
    return [first, move, result].map((summary) => ({
      type: 'harvest',
      board: setup,
      summary,
      crop: 892,
    }))
  if (setup.n)
    return [first, move, result].map((summary) => ({
      type: 'board',
      board: { ...setup, ...recipe },
      summary,
      crop: setup.fence ? 870 : 660,
    }))
  return [0, 1, 2].map((chapter) => {
    const items = scene[chapter ? 2 * chapter : 1].split(' ').map((piece) => {
      const [mark, label] = piece.split(':')
      const colored = mark.length > 1 && 'TRGWKB'.includes(mark[0])
      return {
        suit: colored ? mark[0] : 'T',
        value: colored ? mark.slice(1) : mark,
        label: label?.replaceAll('_', ' '),
      }
    })
    const spacing = Math.min(325, 1340 / items.length)
    const type = recipe.type || 'cards'
    return {
      type,
      items,
      spacing,
      summary: scene[chapter ? 2 * chapter + 1 : 0],
      crop: type === 'flag' ? 820 : Math.max(720, Math.round(spacing * items.length)),
      prize: recipe.prizeStage === chapter,
    }
  })
}

// A two-turn lesson from a legal deal. A seed in flight is never in two pits.
export function harvestFrames({ pits: deal, moves }) {
  const board = deal.slice(),
    score = [0, 0]
  const beats = []
  let reply
  for (const [seat, from] of moves.entries()) {
    const before = board.slice(),
      drops = []
    if (seat) reply = { board: before, score: score.slice(), seat, from }
    const gain = sowSeeds(board, from, (to) => drops.push(to))
    const step = before.slice()
    for (const to of drops) {
      step[from]--
      beats.push({ board: step.slice(), score: score.slice(), seat, from, to, count: 1 })
      step[to]++
    }
    const last = drops.at(-1)
    beats.push({ board: step, score: score.slice(), seat, from: last, count: gain })
    score[seat] += gain
  }
  const first = { board: deal, score: [0, 0], seat: 0, from: moves[0] }
  const second = harvestAgain(1, 2, score[1] - score[0])
  const last = { board, score, seat: second ? 1 : 0 }
  return { first, reply, beats, last }
}
