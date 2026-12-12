import { catalog } from '../server/games.js'
import { execFileSync as run } from 'node:child_process'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { films } from './scenes.js'
import { join } from 'node:path'
import { FPS, track } from './track.js'
import { sequence } from './sequence.js'
import { timeline } from './timeline.js'
const ids = catalog().map((g) => g.id)
const lessons = readFileSync('studio/lessons.txt', 'utf8')
  .trim()
  .split('\n')
  .map((line) => line.split('|')[0])
assert.deepEqual(ids.toSorted(), lessons.toSorted())
assert.deepEqual(ids.toSorted(), Object.keys(films).sort())
function probe(file) {
  return JSON.parse(
    run(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_data_hash',
        'sha256',
        '-show_entries',
        'stream=codec_name,width,height,duration,duration_ts,pix_fmt,time_base,sample_rate,channels:packet=stream_index,pts,duration,flags,data_hash',
        '-of',
        'json',
        file,
      ],
      { maxBuffer: 4 * 1024 * 1024 },
    ),
  )
}

function audio(probe) {
  return probe.packets.filter((packet) => packet.stream_index === 1)
}

let sum = 0
let rendered = 0
let encoded = 0
for (const id of ids) {
  const file = 'public/lessons/' + id + '.mp4'
  const media = probe(file)
  const [v, a] = media.streams
  const { frames, ticks } = timeline(sequence(id), track(id).times)
  const video = media.packets.filter((packet) => packet.stream_index === 0)
  assert.equal(media.streams.length, 2, id)
  assert.equal(v.pix_fmt, 'yuv420p', id)
  assert.equal(video.length, ticks.length, id)
  assert.ok(video[0].flags.includes('K') && video[0].pts === 0, id)
  const bytes = readFileSync(file)
  const moov = bytes.indexOf('moov')
  assert.ok(moov >= 4 && moov < bytes.indexOf('mdat'), id + ' fast start')
  const [num, den] = v.time_base.split('/').map(Number)
  const unit = den / (num * FPS)
  assert.equal(v.duration_ts, frames.length * unit, id + ' duration')
  // Decode order can differ from presentation order. Every held cue must
  // cover exactly its source ticks, including the final frame.
  video.sort((x, y) => x.pts - y.pts)
  for (const [i, frame] of video.entries()) {
    assert.equal(frame.pts, ticks[i] * unit, id + ' presentation ' + i)
    assert.equal(
      frame.pts + frame.duration,
      (ticks[i + 1] ?? frames.length) * unit,
      id + ' hold ' + i,
    )
  }
  if (process.env.REFERENCE_LESSONS) {
    const before = probe(join(process.env.REFERENCE_LESSONS, id + '.mp4'))
    assert.deepEqual(a, before.streams[1], id + ' audio format')
    const expected = audio(before)
    const actual = audio(media)
    assert.equal(actual.length, expected.length, id + ' audio samples')
    for (const [i, packet] of actual.entries())
      assert.deepEqual(packet, expected[i], id + ' audio packet ' + i)
  }
  rendered += frames.length
  encoded += video.length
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
console.log(encoded + ' video samples cover ' + rendered + ' source ticks at ' + FPS + ' Hz')
