// Render educational films directly from the game catalogue. Requires ffmpeg.
import { createCanvas } from '@napi-rs/canvas'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { track, FPS as F } from './track.js'
import { sequence } from './sequence.js'
import { W, H, stage } from './paint.js'
import { timeline } from './timeline.js'
import { catalog } from '../server/games.js'
const output = 'public/lessons/'
const c = createCanvas(W, H),
  g = c.getContext('2d')
const requested = process.argv.slice(2)
const list = catalog().filter((game) => !requested.length || requested.includes(game.id))
if (requested.some((id) => !list.some((g) => g.id === id))) throw Error('Unknown game ID')
for (const game of list) {
  const current = game.id,
    dest = output + current + '.mp4'
  if (fs.existsSync(dest) && !process.env.FORCE) continue
  const meta = track(current)
  const shots = sequence(current)
  const { frames, ticks, holds } = timeline(shots, meta.times)
  // Select on original 12 Hz timestamps, including the terminal tick.
  // Disable B-frame reordering for sparse boards to keep the last duration.
  const sparse = holds
    ? [
        '-vf',
        "select='" + ticks.map((i) => 'eq(n,' + i + ')').join('+') + "'",
        '-fps_mode',
        'vfr',
        '-bf',
        '0',
      ]
    : []
  const child = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-filter_threads',
      '1',
      '-f',
      'rawvideo',
      '-vcodec',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      W + 'x' + H,
      '-r',
      F,
      '-i',
      '-',
      '-i',
      meta.path,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-c:v',
      'libx264',
      '-threads',
      '1',
      '-preset',
      'veryfast',
      ...sparse,
      '-tune',
      'animation',
      '-crf',
      holds ? '21' : '19.5',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      ...(meta.copy ? ['copy'] : ['aac', '-b:a', '72k']),
      '-movflags',
      '+faststart',
      dest + '.tmp.mp4',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const done = once(child, 'exit')
  let previous, bytes, render, chapter
  for (const { chapter: j, step } of frames) {
    if (chapter !== j) {
      render = stage(game, shots[j], meta.parts[j], j)
      chapter = j
    }
    const key = j + '-' + step
    if (key !== previous) {
      render(g, step)
      bytes = Buffer.from(c.data())
      previous = key
    }
    if (!child.stdin.write(bytes)) await once(child.stdin, 'drain')
  }
  child.stdin.end()
  if ((await done)[0] !== 0) throw Error('Encoding failed')
  fs.renameSync(dest + '.tmp.mp4', dest)
  console.log(current, fs.statSync(dest).size)
}
