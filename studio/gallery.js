import { rooms } from '../public/plan.js'
import { catalog } from '../server/games.js'
import { readFileSync, writeFileSync } from 'node:fs'
const book = JSON.parse(readFileSync('public/lessons/chapters.json', 'utf8'))
const games = catalog()
const list = rooms
  .flatMap((room) =>
    room.games.map((id) => {
      const game = games.find((g) => g.id === id)
      if (game)
        return {
          ...game,
          ...book[id],
          room: room.name,
          seats: game.solo ? '1 player' : game.coop ? '2 players · Co-op' : '2 players',
        }
    }),
  )
  .filter(Boolean)
if (list.length !== games.length) throw Error('Missing table')
const template = readFileSync('studio/gallery.html', 'utf8')
writeFileSync(
  'public/lessons/index.html',
  template
    .replace('/*INDEX*/[]', JSON.stringify(list).replaceAll('<', '\\u003c'))
    .replace('<!--seal-->', readFileSync('public/crest.svg', 'utf8')),
)
