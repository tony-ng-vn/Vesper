// A cheap render and contract check for new scenes, independent of encoding.
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { readFileSync, existsSync } from 'node:fs'
import { catalog } from '../server/games.js'
import { stage, cue, W, H } from './paint.js'
import { sequence } from './sequence.js'
import { track, FPS } from './track.js'
const base = 'public/lessons/'
const book = JSON.parse(readFileSync(base + 'chapters.json'))
const surface = createCanvas(W, H).getContext('2d')
let chapters = 0
for (const game of catalog()) {
  const id = game.id
  const lesson = book[id]
  const { times, parts } = track(id)
  assert.deepEqual(parts, lesson.parts, id)
  assert.ok(existsSync(base + 'posters/' + id + '.webp'), id)
  const shots = sequence(id)
  assert.equal(shots.length, 3)
  for (const [i, shot] of shots.entries()) {
    assert.equal(lesson.summaries[i], shot.summary, id)
    assert.equal(lesson.framing[i], shot.crop, id)
    assert.equal(lesson.times[i], Math.ceil(times[i] * FPS) / FPS, id)
    assert.ok(shot.crop > 0 && shot.crop <= W, id)
    const draw = stage(game, shot, parts[i], i)
    for (const t of [0, 0.48, 0.93]) draw(surface, cue(shot, i, t))
    chapters++
  }
}
console.log(chapters + ' chapters rendered at opening, mid-shot and settled positions')
