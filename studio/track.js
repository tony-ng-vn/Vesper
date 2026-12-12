import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

export const FPS = 12
const scripts = new Map(
  readFileSync('studio/lessons.txt', 'utf8')
    .trim()
    .split('\n')
    .map((line) => {
      const [id, ...parts] = line.split('|')
      return [id, { parts, digest: createHash('sha256').update(line).digest('hex') }]
    }),
)
const cache = 'studio/timings.json'
const timings = existsSync(cache) ? JSON.parse(readFileSync(cache)) : {}

// A visual-only edit uses the released AAC stream with no generational loss.
// Changed narration must opt into new WAVs and their matching timing file.
export function track(id) {
  const source = process.env.STUDIO && process.env.STUDIO + '/audio/' + id
  const script = scripts.get(id)
  const meta =
    source && existsSync(source + '.json') ? JSON.parse(readFileSync(source + '.json')) : timings[id]
  if (
    !script ||
    script.parts.length !== 3 ||
    !meta ||
    meta.digest !== script.digest ||
    meta.times?.length !== 4 ||
    meta.times[0] !== 0 ||
    meta.times.some((t, i) => !Number.isFinite(t) || (i && t <= meta.times[i - 1]))
  )
    throw Error('Missing or stale narration for ' + id + '. Run studio/narrate.py with STUDIO set.')
  const fresh = source && existsSync(source + '.json') && existsSync(source + '.wav')
  const path = fresh ? source + '.wav' : 'public/lessons/' + id + '.mp4'
  if (!existsSync(path) || (!fresh && timings[id]?.digest !== script.digest))
    throw Error('Missing matching audio for ' + id)
  return { ...script, times: meta.times, path, copy: !fresh }
}
