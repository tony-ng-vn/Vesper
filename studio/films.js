// Render educational films directly from the game catalogue. Requires ffmpeg.
import { createCanvas } from '@napi-rs/canvas'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { track, FPS as F } from './track.js'
import { sequence } from './sequence.js'
import { W, H, stage, cue } from './paint.js'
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
      '-crf',
      '18',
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
  const shots = sequence(current)
  let previous, bytes, render, chapter
  for (let i = 0; i < Math.ceil(F * meta.times[3]); i++) {
    const j = meta.times.findIndex((t) => t > i / F) - 1,
      t = (i / F - meta.times[j]) / (meta.times[j + 1] - meta.times[j])
    const shot = shots[j]
    if (chapter !== j) {
      render = stage(game, shot, meta.parts[j], j)
      chapter = j
    }
    const step = cue(shot, j, t)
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
