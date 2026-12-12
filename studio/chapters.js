import { writeFileSync } from 'node:fs'
import { catalog } from '../server/games.js'
import { sequence } from './sequence.js'
import { track, FPS } from './track.js'
const guides = {},
  timings = {}
for (const { id } of catalog()) {
  const { times, parts, digest } = track(id)
  timings[id] = { times, digest }
  const shots = sequence(id)
  guides[id] = {
    times: times.slice(0, 3).map((t) => Math.ceil(t * FPS) / FPS),
    parts,
    summaries: shots.map((s) => s.summary),
    framing: shots.map((s) => s.crop),
    duration: times.at(-1),
  }
}
writeFileSync('public/lessons/chapters.json', JSON.stringify(guides))
writeFileSync('studio/timings.json', JSON.stringify(timings, null, 2) + '\n')
