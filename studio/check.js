import { catalog } from '../server/games.js'
import { execFileSync as run } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { films } from './scenes.js'
const ids = catalog().map((g) => g.id)
const lessons = readFileSync('studio/lessons.txt', 'utf8')
  .trim()
  .split('\n')
  .map((line) => line.split('|')[0])
assert.deepEqual(ids.toSorted(), lessons.toSorted())
assert.deepEqual(ids.toSorted(), Object.keys(films).sort())
let sum = 0
for (let id of ids) {
  const file = 'public/lessons/' + id + '.mp4'
  const streams = JSON.parse(
    run('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_name,width,height,duration',
      '-of',
      'json',
      file,
    ]),
  ).streams
  const [v, a] = streams
  assert.ok(
    v.width === 1516 &&
      v.height === 930 &&
      v.codec_name === 'h264' &&
      a.codec_name === 'aac' &&
      v.duration > 10 &&
      Math.abs(v.duration - a.duration) < 0.15,
    id,
  )
  run('ffmpeg', ['-v', 'error', '-xerror', '-threads', '1', '-i', file, '-f', 'null', '-'])
  if (process.env.SHOTS)
    run('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-ss',
      String(v.duration / 2),
      '-i',
      file,
      '-frames:v',
      '1',
      '-vf',
      'scale=455:279',
      process.env.SHOTS + '/' + id + '.jpg',
    ])
  sum += +v.duration
}
console.log(ids.length + ' clips decoded, ' + sum.toFixed(1) + ' seconds')
