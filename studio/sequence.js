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
