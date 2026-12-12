import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { residents } from '../public/plan.js'
import { residentVoice } from '../public/resident-voice.js'

function fixture(speaking) {
  const clips = []
  const label = {},
    status = {}
  const button = { querySelector: () => label, nextElementSibling: status }
  const panel = { querySelector: () => button }
  const state = { level: 0.63 }
  const voice = residentVoice(
    () => state.level,
    () => {
      const pending = Promise.withResolvers()
      const clip = {
        play: () => pending.promise,
        fail: () => pending.reject(new Error('interrupted')),
        pause() {
          this.paused = true
        },
        removeAttribute(k) {
          delete this[k]
        },
        load() {
          this.reset = true
        },
      }
      clips.push(clip)
      return clip
    },
    speaking,
  )
  return { state, clips, voice, button, label, status, panel }
}

test('the voice pack matches each live caption', () => {
  for (const { id, name, hint } of residents) {
    const data = readFileSync(new URL('../public/materials/voices/' + id + '.mp3', import.meta.url))
    assert.equal(data.toString('ascii', 0, 3), 'ID3')
    assert.ok(data.includes(hint) && data.includes('Vesper · ' + name), name)
  }
})

test('reading, muting and zero game volume do not request a clip', () => {
  const { voice, panel, clips, state, button } = fixture()
  voice.attach(residents[0], panel)
  assert.equal(clips.length, 0)
  state.level = 0
  button.onclick()
  assert.equal(clips.length, 0)
  assert.ok(button.disabled)
})

test('leaving mid-load cannot start or overwrite the next speaker', async () => {
  const { voice, button, label, status, panel, clips } = fixture()
  const [one, two] = residents
  voice.attach(one, panel)
  button.onclick()
  assert.equal(label.textContent, 'Cancel')
  const old = clips[0].onplaying
  voice.attach(two, panel)
  assert.ok(clips[0].paused && clips[0].reset && !clips[0].src)
  button.onclick()
  clips[1].onplaying()
  clips[0].fail()
  old()
  await Promise.resolve()
  assert.equal(status.textContent, two.name + ' is speaking.')
  assert.equal(clips[1].volume, 0.63)
  assert.equal(clips[1].src, '/materials/voices/' + two.id + '.mp3')
  button.onclick()
  assert.equal(status.textContent, 'Voice stopped.')
  assert.ok(clips[1].paused)
})

test('missing sound can be retried, replayed and stopped by the panel', async () => {
  const { voice, button, panel, clips, label, state } = fixture()
  voice.attach(residents[2], panel)
  button.onclick()
  clips[0].fail()
  await Promise.resolve()
  assert.equal(label.textContent, 'Retry audio')
  button.onclick()
  clips[1].onended()
  assert.equal(label.textContent, 'Replay')
  button.onclick()
  clips[2].onplaying()
  state.level = 0
  voice.stop()
  assert.ok(clips[2].paused && button.disabled)
})

test('spoken hints request focus only during playback and release it on stalls or interruption', () => {
  const levels = []
  const { clips, button, panel, voice } = fixture((active) => levels.push(active))
  voice.attach(residents[0], panel)
  button.onclick()
  const first = clips[0]
  assert.deepEqual(levels, [])
  const late = first.onplaying
  first.onplaying()
  first.onplaying()
  first.onwaiting()
  first.onplaying()
  voice.attach(residents[1], panel)
  button.onclick()
  late()
  assert.deepEqual(levels, [true, false, true, false])
  clips[1].onplaying()
  clips[1].onerror()
  voice.stop()
  assert.deepEqual(levels, [true, false, true, false, true, false])
})
