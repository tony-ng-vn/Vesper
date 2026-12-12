// Pull a clean frame from the same custom example used in each film.
// The library doesn't have to preload separate media streams.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
const dir = 'public/lessons/'
mkdirSync(dir + 'posters', { recursive: true })
const guides = JSON.parse(readFileSync(dir + 'chapters.json'))
const selected = process.argv.slice(2)
for (const id of selected)
  if (!Object.hasOwn(guides, id)) throw Error('Unknown lesson ' + id)
for (const [id, guide] of Object.entries(guides)) {
  if (selected.length && !selected.includes(id)) continue
  const time = id === 'crown' ? guide.times[2] + 2 : guide.times[2] - 0.55
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-threads',
    '1',
    '-ss',
    String(time),
    '-i',
    dir + id + '.mp4',
    '-frames:v',
    '1',
    '-vf',
    'crop=1380:460:68:176,scale=840:280:flags=lanczos',
    '-quality',
    '88',
    dir + 'posters/' + id + '.webp',
  ])
}
