// Recorded banks come from studio/audio_bank.py. Each MP3 is one
// gapless mono bank of equal-length slices. The score is performed here.
import { room, roomAt, setting } from './plan.js'
import { makeFoley } from './foley.js'
import { openOrgan } from './organ.js'

const banks = {
  objects: [
    1.25,
    'card leaf page click tile die brass bell porcelain tick chain bird drop stone0 stone1 wood0 wood1 steel0 steel1 rug0 rug1 path0 path1',
  ],
  spaces: [6, 'air water wind forge hall'],
  ivory: [4.5, 'bass bow pipe felt ivory glass'],
}
const slices = new Map()
for (const [bank, [width, names]] of Object.entries(banks))
  names.split(' ').forEach((name, slot) => slices.set(name, { bank, start: width * slot, width }))

// Coordinates in metres from the centre of each room. Effects occur in the
// architecture, independently of anyone's hidden decisions at the tables.
function space(floor, depth, air, event, x, z, period, volume) {
  return { floor, depth, air, event, x, z, period, volume }
}
const rooms = {
  arena: space('stone', 0.61, 'hall', 'tick', 0, -10, 1, 0.063),
  library: space('wood', 0.28, 'air', 'page', -7, 4, 9, 0.105),
  home: space('wood', 0.15, 'hall', 'porcelain', -6, 6, 14, 0.055),
  dorm: space('wood', 0.1, 'air', 'page', 5, 7, 22, 0.055),
  kitchen: space('wood', 0.21, 'hall', 'porcelain', -4, -9, 7, 0.097),
  council: space('wood', 0.18, 'hall', 'leaf', 7, 6, 10, 0.078),
  cards: space('stone', 0.19, 'hall', 'card', 4, 5, 6, 0.118),
  bids: space('stone', 0.45, 'hall', 'brass', -9, 6, 8, 0.096),
  garden: space('stone', 0.43, 'air', 'drop', 8, -4, 10, 0.074),
  prison: space('steel', 0.57, 'air', 'chain', -8, -6, 13, 0.088),
  death: space('steel', 0.59, 'forge', 'tick', 0, -9, 2.5, 0.043),
  workshop: space('steel', 0.47, 'forge', 'chain', -7, 3, 4, 0.12),
  tunnel: space('stone', 0.72, 'air', 'drop', 3, -8, 5, 0.109),
  exile: space('stone', 0.55, 'air', 'drop', -8, 0, 12, 0.091),
  vault: space('stone', 0.73, 'air', 'bell', 0, -7, 20, 0.058),
  scribe: space('wood', 0.26, 'air', 'page', -7, 4, 6, 0.109),
  sky: space('stone', 0.61, 'wind', 'tick', 3, -2, 3, 0.049),
  orangery: space('stone', 0.69, 'wind', 'bird', 0, 11, 13, 0.029),
  horology: space('stone', 0.53, 'forge', 'tick', 0, 0, 0.5, 0.083),
  mint: space('stone', 0.49, 'hall', 'brass', 5, 6, 6, 0.097),
  promenade: space('path', 0.065, 'wind', 'bird', -8, 1, 8, 0.054),
}
const chord = (bass, third, fifth, melody) => ({ bass, third, fifth, melody })

// "At the door" in three movements. The melody uses a six-pulse bar.
// Successive passes move between registers, omit notes or leave a bar
// to the room. Only public phase and round can influence the music.
const suite = [
  // The Invitation. A stopped flute carries the upper voice of the chord.
  [
    chord(38, 53, 57, [74, 76, 77]),
    chord(34, 50, 53, [81, 77, 72]),
    chord(41, 57, 60, [76, 72, 69]),
    chord(36, 52, 55, [67, 69, 72]),
    chord(31, 46, 50, [74, 77, 79]),
    chord(34, 50, 53, [81, 79, 77]),
    chord(33, 52, 56, [76, 74, 73]),
    chord(38, 53, 57, [74, 69, 0]),
    chord(38, 53, 57, [69, 74, 76]),
    chord(41, 57, 60, [77, 76, 72]),
    chord(36, 52, 55, [67, 72, 79]),
    chord(34, 50, 53, [77, 74, 0]),
    chord(31, 46, 50, [74, 70, 67]),
    chord(38, 53, 57, [69, 65, 62]),
    chord(33, 52, 56, [64, 69, 73]),
    chord(38, 53, 57, [74, 0, 0]),
  ],
  // The Council. Small intervals against a pulse in the left hand.
  [
    chord(33, 48, 52, [76, 0, 75]),
    chord(33, 48, 52, [76, 72, 71]),
    chord(41, 53, 57, [69, 71, 72]),
    chord(40, 56, 59, [71, 68, 0]),
    chord(33, 48, 52, [69, 72, 76]),
    chord(38, 53, 57, [77, 0, 74]),
    chord(35, 50, 53, [71, 74, 77]),
    chord(40, 56, 59, [76, 0, 0]),
    chord(36, 52, 55, [67, 72, 76]),
    chord(31, 47, 50, [79, 76, 74]),
    chord(33, 48, 52, [72, 71, 69]),
    chord(41, 53, 57, [65, 69, 0]),
    chord(38, 53, 57, [74, 72, 69]),
    chord(35, 50, 53, [71, 72, 74]),
    chord(40, 56, 59, [76, 0, 68]),
    chord(33, 48, 52, [69, 0, 0]),
  ],
  // The Reliquary. Glass and high strings under the light of the Mint.
  [
    chord(41, 57, 60, [77, 72, 69]),
    chord(36, 52, 55, [67, 72, 76]),
    chord(38, 53, 57, [74, 69, 72]),
    chord(34, 50, 53, [70, 0, 0]),
    chord(41, 57, 60, [69, 72, 77]),
    chord(43, 55, 59, [79, 77, 74]),
    chord(36, 52, 55, [76, 74, 72]),
    chord(41, 57, 60, [77, 0, 0]),
    chord(38, 53, 57, [81, 77, 74]),
    chord(41, 57, 60, [72, 0, 69]),
    chord(34, 50, 53, [74, 70, 65]),
    chord(31, 46, 50, [67, 70, 74]),
    chord(36, 52, 55, [72, 76, 79]),
    chord(33, 48, 52, [81, 76, 72]),
    chord(34, 50, 53, [74, 77, 70]),
    chord(41, 57, 60, [69, 72, 0]),
  ],
]
const pitches = { bass: 38, bow: 57, pipe: 50, felt: 50, ivory: 62, glass: 74 }
const speed = (semitones) => 2 ** (semitones / 12)
const limit = (value, min, max) => Math.max(min, Math.min(max, value))
const gainAt = (value) => (limit(value, 0, 100) / 100) ** 1.55
const initial = { effects: 80, ambience: 65, music: 0 }
const channelNames = Object.keys(initial)

// The cue acknowledges a local press, never acceptance or correctness.
// Resolve only from the action already visible to this seat. Neither an
// opponent's commitment nor a quiz solution can select the sound.
const materials = {
  brass: 'weights scale bid stock bingo gems bound',
  card: 'small memory twenty draw claim pairs recall flags',
  bell: 'bells',
  die: 'dice race',
  wooden: 'mill goats tour maze path ledger fence',
  seeds: 'sow',
  relay: 'relay eclipse constellation route',
  dial: 'lock cipher order formula',
  seal: 'veil pact oracle',
  stone: 'five blind stack garden walls trail orbit hunt risk cube seven',
}
const actionSound = new Map()
for (const [material, games] of Object.entries(materials))
  for (const game of games.split(' ')) actionSound.set(game, material)

function chooseSound(id, choice) {
  if (choice.id === 'bank') return 'bank'
  if (choice.id === 'check') return id === 'doubt' ? 'die' : 'reveal'
  if (choice.id === 'shuffle') return 'shuffle'
  if (choice.id === 'reset' || choice.id === 'undo') return 'send'
  return (
    actionSound.get(id) || (choice.kind === 'card' ? 'card' : choice.kind === 'die' ? 'die' : 'tile')
  )
}

// Make a diffuse stereo impulse with six strong early returns. One short
// convolver handles score and effects. The send varies by architecture.
// A small independent noise buffer also supports immediate offline cues when
// an audio bank is unavailable or still in transit.
function resources(c) {
  let seed = 7351
  const random = () => 2 * ((seed = (seed * 16807) % 2147483647) / 2147483647) - 1
  const impulse = c.createBuffer(2, Math.round(c.sampleRate * 0.93), c.sampleRate)
  const noise = c.createBuffer(1, Math.round(c.sampleRate * 1.73), c.sampleRate)
  const values = noise.getChannelData(0)
  for (let i = 0; i < values.length; i++) values[i] = random()
  for (const side of [0, 1]) {
    const ir = impulse.getChannelData(side)
    let previous = 0,
      energy = 0
    for (let i = Math.round(0.022 * c.sampleRate); i < ir.length; i++) {
      const t = (i / c.sampleRate - 0.022) / 0.908
      previous = previous * 0.692 + random() * 0.308
      ir[i] = previous * Math.exp(-6.94 * t) * Math.min(1, t * 24)
      energy += ir[i] ** 2
    }
    const scale = 0.71 / Math.sqrt(energy)
    for (let i = 0; i < ir.length; i++) ir[i] *= scale
    for (const ms of [13, 18, 29, 37, 47, 61])
      ir[Math.round(((ms + side * ((ms % 4) - 1)) * c.sampleRate) / 1000)] += 0.28 * (13 / ms) ** 0.5
  }
  return { noise, impulse, random }
}

function loadBanks(c) {
  const buffers = {}
  const requests = {}
  async function request(bank) {
    if (buffers[bank]) return true
    const now = Date.now()
    if (requests[bank] && now < requests[bank].retry) return requests[bank].promise
    const promise = (async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 9000)
      try {
        const r = await fetch('/materials/audio/' + bank + '.mp3', {
          signal: controller.signal,
          priority: 'low',
        })
        if (!r.ok) return false
        const buffer = await c.decodeAudioData(await r.arrayBuffer())
        const [stride, names] = banks[bank]
        // Fall back to local synthesis on truncated or untrimmed decodes.
        if (Math.abs(buffer.duration - stride * names.split(' ').length) > 0.016) return false
        buffers[bank] = buffer
        return true
      } catch {
        return false
      } finally {
        clearTimeout(timer)
      }
    })()
    requests[bank] = { retry: now + 30000, promise }
    return promise
  }
  return { buffers, request }
}

function slew(param, to, time, length = 0.032) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time)
  else {
    const from = param.value
    param.cancelScheduledValues(time)
    param.setValueAtTime(from, time)
  }
  param.linearRampToValueAtTime(to, time + length)
}

function bus(c, level, destination) {
  const node = c.createGain()
  node.gain.value = level
  if (destination) node.connect(destination)
  return node
}

function routing(c, impulse, levels, depth) {
  // Gentle peak protection above -5 dBFS, transparent below. Input scaled
  // by 1/2 after a +4.8 dB trim to preserve the headroom on coin strikes.
  const limiter = c.createWaveShaper()
  const knee = 0.56
  limiter.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i / 2048 - 1) * 2
    return Math.abs(x) < knee
      ? x
      : Math.sign(x) * (knee + 0.316 * Math.tanh((Math.abs(x) - knee) / 0.316))
  })
  const subsonic = c.createBiquadFilter()
  subsonic.type = 'highpass'
  subsonic.frequency.value = 24
  subsonic.Q.value = -3
  const main = bus(c, 0.87, limiter)
  subsonic.connect(main)
  limiter.connect(c.destination)
  const reverb = c.createConvolver()
  reverb.normalize = false
  reverb.buffer = impulse
  reverb.connect(subsonic)
  const send = bus(c, depth, reverb)
  const channels = {}
  for (const key of channelNames) {
    const group = (channels[key] = bus(c, gainAt(levels[key]), subsonic))
    // Wide open-air noise gets its spatial width from its sources alone.
    if (key !== 'ambience') group.connect(send)
  }
  const air = bus(c, 1, channels.ambience)
  const score = bus(c, 1, channels.music)
  return { main, send, channels, air, score, direct: subsonic }
}

// Position projected into the local right axis of the same YXZ camera that
// drives public/world.js. Elevation is approximated by the distance floor.
function bearing(listener, x, z) {
  const dx = x - listener.x,
    dz = z - listener.z
  const distance = Math.max(1.7, Math.hypot(dx, dz))
  const a = listener.yaw || 0
  const pan = (Math.cos(a) * dx - Math.sin(a) * dz) / distance
  const behind = (Math.sin(a) * dx + Math.cos(a) * dz) / distance
  return {
    pan: pan * 0.91,
    gain: Math.min(1, 6.2 / (distance + 2)) * (1 - 0.17 * Math.max(0, behind)),
    cutoff: 7450 - 4100 * Math.max(0, behind),
  }
}

export function houseAudio(c, settings = {}) {
  const { noise, impulse, random } = resources(c)
  const { buffers, request } = loadBanks(c)
  const levels = { ...initial }
  const active = new Set()
  const beds = new Map()
  const seen = new Map()
  const gesture = makeFoley(c)
  const neighbours = new Set()
  let concert,
    atTable = false,
    visitorShoe = 0,
    guestClock = 0
  let enabled = !settings.muted,
    mixer,
    id,
    space = rooms.arena,
    origin,
    listener,
    last = -Infinity
  let stride = 0,
    shoe = 0,
    lastShoe = -Infinity,
    card = 0,
    focus = 0
  let tick = 0,
    nextEvent = 0,
    season = 0,
    reminderKey,
    reminderEnd,
    reminderAt,
    sampled = false,
    pulse = 0,
    scoreReady = 0,
    nextBeat = 0,
    retry = 0
  const realTime = typeof c.startRendering !== 'function'
  function route() {
    return (mixer ??= routing(c, impulse, levels, space.depth))
  }
  function prepare() {
    const queued = []
    if (!enabled) return Promise.resolve([])
    if (levels.effects || levels.ambience) queued.push(request('objects'))
    if (levels.ambience) queued.push(request('spaces'))
    if (levels.music) queued.push(request('ivory'))
    return Promise.all(queued)
  }
  function setMix(changes = {}) {
    for (const key of channelNames) {
      if (!Number.isFinite(changes[key])) continue
      const previous = levels[key]
      const value = (levels[key] = limit(changes[key], 0, 100))
      if (value === previous) continue
      if (key === 'music' && concert) {
        if (value) concert.mix(gainAt(value))
        else endRecital(0.031)
      }
      if (mixer) slew(mixer.channels[key].gain, gainAt(value), c.currentTime)
      if (!value) {
        for (const voice of active) if (voice.key === key) stopVoice(voice, 0.027)
        if (key === 'ambience') beds.clear()
      }
      if (value && !previous) {
        retry = 0
        if (key === 'music') {
          // Give the optional instrument bank a short chance to arrive
          // before using the synthesized score on a poor connection.
          scoreReady = c.currentTime + (realTime ? 0.48 : 0)
          pulse = Math.ceil(pulse / 6) * 6
          nextBeat = c.currentTime + 0.04
        }
      }
    }
  }
  function setEnabled(on) {
    if (enabled === on) return
    enabled = on
    if (!enabled) {
      endRecital(0.014)
      if (mixer) slew(mixer.main.gain, 0, c.currentTime, 0.012)
      for (const voice of active) stopVoice(voice, 0.014)
      // A new graph on resume prevents a muted cue or its reverb from
      // returning when the user immediately dismisses a lesson.
      mixer = null
      focus = 0
      beds.clear()
      seen.clear()
      neighbours.clear()
      id = origin = null
      listener = null
      last = -Infinity
      stride = 0
      nextBeat = retry = 0
    }
  }
  function stopVoice(v, seconds) {
    if (v.stopping) return
    v.stopping = true
    const now = c.currentTime
    slew(v.level.gain, 0, now, seconds)
    v.source.stop(now + seconds + 0.002)
  }
  function quiet(keepFountains = false) {
    // Water at an open door stays phase-continuous on both sides of it.
    for (const voice of active) {
      if (voice.key !== 'ambience') continue
      if (keepFountains && (voice === beds.get(-1) || voice === beds.get(1))) continue
      stopVoice(voice, 0.26)
    }
    if (keepFountains) {
      beds.delete('left')
      beds.delete('right')
    } else beds.clear()
    origin = null
    stride = 0
  }
  function voice(source, group, level, pan = 0, filter = null) {
    const mix = route()
    const destination =
      group === 'ambience' ? mix.air : group === 'music' ? mix.score : mix.channels.effects
    let output = source
    if (filter) output = source.connect(filter)
    const volume = bus(c, level)
    const panner = c.createStereoPanner?.()
    if (panner) {
      panner.pan.value = limit(pan, -1, 1)
      output = output.connect(panner)
    }
    output.connect(volume).connect(destination)
    const handle = { source, key: group, level: volume, panner, filter }
    active.add(handle)
    source.onended = () => {
      active.delete(handle)
      neighbours.delete(handle)
      source.disconnect()
      filter?.disconnect()
      panner?.disconnect()
      volume.disconnect()
    }
    return handle
  }
  function sample(name, group, time, level, pan = 0, rate = 1) {
    const { bank, start, width } = slices.get(name)
    if (!buffers[bank]) return false
    const source = c.createBufferSource()
    source.buffer = buffers[bank]
    source.playbackRate.value = rate
    const offset = 0.016
    const handle = voice(source, group, level, pan)
    // Stop the silent portion of small impacts early.
    const extent =
      bank === 'ivory'
        ? width - 0.021
        : {
            card: 0.46,
            leaf: 0.44,
            page: 0.74,
            click: 0.22,
            die: 0.61,
            tile: 0.32,
            brass: 0.79,
            tick: 0.36,
            bird: 0.65,
            chain: 1.09,
            drop: 0.48,
            bell: 1.209,
            porcelain: 1.209,
          }[name] || 0.47
    const end = time + extent / rate
    handle.level.gain.setValueAtTime(level, end - 0.027)
    handle.level.gain.linearRampToValueAtTime(0, end)
    source.start(time, start + offset, extent)
    return true
  }

  // Procedural, low-latency onset for first use, unavailable assets and the
  // optional music synthesizer. The object bank adds more detailed attacks.
  function tone(group, t, pitch, amp, length, pan, bend = 1, attack = 0.003) {
    const source = c.createOscillator()
    const level = voice(source, group, 0, pan).level.gain
    source.frequency.setValueAtTime(pitch, t)
    source.frequency.exponentialRampToValueAtTime(pitch * bend, t + length)
    level.setValueAtTime(0, t)
    level.linearRampToValueAtTime(amp, t + attack)
    level.exponentialRampToValueAtTime(0.00001, t + length)
    source.start(t)
    source.stop(t + length + 0.002)
  }
  function scrape(group, t, hz, amp, length, pan) {
    const source = c.createBufferSource(),
      band = c.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.setValueAtTime(hz, t)
    band.frequency.exponentialRampToValueAtTime(hz * 0.37, t + length * 0.7)
    band.Q.value = 0.69
    source.buffer = noise
    const level = voice(source, group, 0, pan, band).level.gain
    level.setValueAtTime(0, t)
    level.linearRampToValueAtTime(amp, t + length * 0.14)
    level.exponentialRampToValueAtTime(0.00001, t + length)
    source.start(t, (random() + 1) * 0.35, length)
  }
  function object(name, group, t, level, pan = 0, rate = 1) {
    if (sample(name, group, t, level, pan, rate)) return
    const pitch =
      {
        tick: 835,
        click: 386,
        brass: 1138,
        die: 315,
        tile: 595,
        drop: 685,
        bell: 293.66,
        porcelain: 616,
        chain: 774,
        stone: 217,
        wood: 138,
        steel: 316,
        path: 167,
        rug: 121,
      }[name.replace(/[01]$/, '')] || 204
    const swish = ['leaf', 'card', 'page'].includes(name),
      ring = ['bell', 'brass', 'porcelain'].includes(name)
    scrape(group, t, swish ? 4140 : 1910, level * 0.53, swish ? 0.19 : 0.074, pan)
    tone(
      group,
      t + (swish ? 0.091 : 0),
      pitch * rate,
      level * 0.31,
      ring ? 0.59 : 0.114,
      pan,
      ring ? 1 : 0.73,
    )
    if (ring) tone(group, t, pitch * rate * 2.017, level * 0.17, 0.5, pan)
    if (name === 'die')
      for (const dt of [0.105, 0.188, 0.246])
        tone(group, t + dt, pitch * (1 + dt), level * 0.18, 0.096, pan, 0.8)
  }
  function chime(t, pitches, volume) {
    pitches.forEach((semitones, i) => {
      const hz = 293.665 * speed(semitones)
      const start = t + i * 0.112
      const pan = (i - (pitches.length - 1) * 0.5) * 0.16
      tone('effects', start, hz, 0.088 * volume, 0.97, pan, 1, 0.009)
      tone('effects', start, hz * 2.004, 0.034 * volume, 0.6, pan, 1, 0.004)
      tone('effects', start, hz * 3.01, 0.012 * volume, 0.32, pan)
    })
  }
  function playAction(match, value) {
    if (!match?.play || match.over || !enabled || !levels.effects) return
    const action = match.actions?.find((a) => a.id === String(value))
    if (!action) return
    const cols = match.cols
    const index = Number(action.id)
    const pan =
      action.kind === 'cell' && cols > 1 && Number.isInteger(index) && index >= 0
        ? 0.55 * ((2 * (index % cols)) / (cols - 1) - 1)
        : undefined
    impact(chooseSound(match.id, action), pan)
  }
  function impact(kind = 'click', column) {
    if (!enabled || !levels.effects) return
    const now = c.currentTime
    if (realTime && !buffers.objects && now >= retry) prepare()
    if (now - (seen.get(kind) ?? -1) < 0.058) return
    seen.set(kind, now)
    const hit = (name, volume, dt = 0, pan = 0, rate = 1) =>
      object(name, 'effects', now + dt, volume, column ?? pan, rate)
    const tuned = 1 + random() * 0.042
    switch (kind) {
      case 'click':
        hit('click', 0.24, 0, 0, tuned)
        break
      case 'open':
        hit('page', 0.23, 0, -0.19, tuned)
        chime(now + 0.04, [0, 7], 0.62)
        break
      case 'turn':
        chime(now, [7, 12], 0.72)
        break
      case 'send':
        hit('leaf', 0.19, 0, 0.26, 1.26)
        break
      case 'win':
        hit('brass', 0.21)
        chime(now + 0.074, [0, 7, 12, 16], 1.24)
        break
      case 'draw':
        chime(now, [0, 7, 0], 0.82)
        break
      case 'loss':
        chime(now, [5, 0, -5], 0.91)
        break
      case 'reveal':
        hit('leaf', 0.31, 0, -0.26, 0.98)
        hit('card', 0.33, 0.084, 0.27, 1.21)
        break
      case 'walk':
        break // Position changes, rather than key repeats, fire steps.
      case 'card':
        hit(card++ % 2 ? 'card' : 'leaf', 0.59, 0, -0.07, tuned)
        break
      case 'brass':
        hit('brass', 0.38, 0, 0.14, tuned)
        break
      case 'wooden':
        hit('click', 0.44, 0, 0, tuned * 0.57)
        hit('tile', 0.19, 0.016, 0, tuned * 0.73)
        break
      case 'seeds':
        for (let i = 0; i < 3; i++)
          hit('tile', 0.29 - i * 0.043, i * 0.058, 0, tuned * (1.25 + i * 0.169))
        break
      case 'relay':
        hit('click', 0.32, 0, 0, tuned * 1.16)
        tone('effects', now + 0.03, 739.989, 0.034, 0.289, column ?? 0)
        break
      case 'dial':
        hit('tick', 0.29, 0, 0, tuned * 0.78)
        break
      case 'seal':
        hit('page', 0.21, 0, -0.11, 1.564)
        hit('click', 0.36, 0.135, 0.12, tuned * 0.59)
        break
      case 'bank':
        hit('brass', 0.28, 0, -0.11, 0.78)
        hit('brass', 0.21, 0.067, 0.11, 0.91)
        break
      case 'shuffle':
        for (let i = 0; i < 4; i++) hit('leaf', 0.194, i * 0.052, i * 0.21 - 0.3, 1.02 + i * 0.063)
        break
      case 'stone':
        hit('tile', 0.5, 0, 0, tuned * 0.83)
        break
      case 'die':
        hit('die', 0.49, 0, 0.12, tuned)
        break
      case 'bell':
        hit('bell', 0.31)
        break
      default:
        hit('tile', 0.54, 0, 0.05, tuned)
    }
  }
  function bed(key, name, rate, volume, pan, cutoff) {
    let v = beds.get(key)
    const now = c.currentTime
    if (!v) {
      const source = c.createBufferSource()
      const { start, width } = slices.get(name)
      source.buffer = buffers.spaces || noise
      source.loop = true
      source.playbackRate.value = rate
      source.loopStart = buffers.spaces ? start : 0
      source.loopEnd = buffers.spaces ? start + width : noise.duration
      const filter = c.createBiquadFilter()
      filter.type = buffers.spaces ? 'lowpass' : 'bandpass'
      filter.Q.value = 0.42
      v = voice(source, 'ambience', 0, pan, filter)
      beds.set(key, v)
      source.start(now, source.loopStart + 0.5 + random() * 0.29)
    }
    if (v.pan === pan && v.gain === volume && v.cutoff === cutoff) return
    v.pan = pan
    v.gain = volume
    v.cutoff = cutoff
    if (v.panner) v.panner.pan.setTargetAtTime(pan, now, 0.071)
    v.filter.frequency.setTargetAtTime(buffers.spaces ? cutoff : cutoff * 0.27, now, 0.11)
    v.level.gain.setTargetAtTime(buffers.spaces ? volume : volume * 0.29, now, 0.12)
  }
  function soundField(now) {
    if (!sampled && buffers.spaces) {
      quiet()
      sampled = true
    }
    if (!beds.has('left')) {
      const gain = { hall: 0.062, air: 0.077, forge: 0.061, wind: 0.088 }[space.air]
      const low = space.air === 'air' ? 1420 : 2880
      bed('left', space.air, 0.932, gain, -0.56, low)
      bed('right', space.air, 1.079, gain, 0.56, low * 1.21)
    }
    if (id === 'promenade' || id === 'orangery') {
      for (const side of [-1, 1]) {
        const source = bearing(listener, 5.85 * side, 71.4)
        const throughDoor = id === 'orangery'
        bed(
          side,
          'water',
          1 + side * 0.059,
          source.gain * (throughDoor ? 0.098 : 0.269),
          source.pan,
          throughDoor ? 740 : source.cutoff,
        )
      }
    }
    if (now + 0.45 >= nextEvent) {
      // Never replay missed ticks on a stalled graphics frame.
      const timed = space.event === 'tick'
      const when = Math.max(nextEvent, now + 0.008)
      const centre = room(id)
      const position = bearing(listener, centre.x + space.x, centre.z + space.z)
      const rate = timed ? (tick++ % 2 ? 1 : 0.781) : 1 + random() * 0.081
      object(space.event, 'ambience', when, space.volume * position.gain, position.pan, rate)
      nextEvent = when + space.period * (timed ? 1 : 1 + 0.26 * random())
    }
  }
  function footing(pos = listener) {
    // Approximate the same textile footprints as the round dais, lounge
    // carpet and four pairs of beds in the 3D model.
    if (id === 'arena' && Math.hypot(pos.x, pos.z) < 3.9) return 'rug'
    if (id === 'home' && Math.abs(pos.x - 18) < 3.885 && Math.abs(pos.z - 5.6) < 3.32) return 'rug'
    if (
      id === 'dorm' &&
      Math.abs(Math.abs(pos.x - 48) - 6.24) < 3.455 &&
      Math.abs(Math.abs(pos.z) - 7.95) < 2.765
    )
      return 'rug'
    return space.floor
  }
  function footsteps(now, walking) {
    if (!walking || !levels.effects) {
      stride = 0
      origin = null
      return
    }
    if (origin) {
      const d = Math.hypot(listener.x - origin.x, listener.z - origin.z)
      if (d < 2.8) stride += d
      else stride = 0
      if (d > 0 && stride >= 0.835 && now - lastShoe > 0.164) {
        const next = shoe++ % 2
        const material = footing()
        const amplitude = material === 'rug' ? 0.123 : material === 'path' ? 0.325 : 0.247
        object(material + next, 'effects', now, amplitude, next ? 0.128 : -0.128, 1 + random() * 0.041)
        lastShoe = now
        stride %= 0.835
      }
    }
    origin = { x: listener.x, z: listener.z }
  }
  function nearby(x, z, range) {
    if (!listener || !Number.isFinite(x) || !Number.isFinite(z) || roomAt(x, z)?.id !== id) return
    const d = Math.hypot(listener.x - x, listener.z - z)
    if (d >= range) return
    const pos = bearing(listener, x, z)
    // Leave some sound in the far ear for a source beside the listener.
    pos.pan *= 0.79
    // The house is quiet. A sleeve and a pair of shoes disappear within
    // the room instead of carrying through its walls.
    pos.gain *= (1 - d / range) ** 1.22
    return pos
  }
  function visitorStep(x, z) {
    if (!enabled || !levels.ambience || atTable) return false
    const now = c.currentTime
    if (now - (seen.get('visitor') ?? -1) < 0.09) return false
    const pos = nearby(x, z, 5)
    if (!pos) return false
    const material = footing({ x, z })
    const amplitude = material === 'rug' ? 0.103 : material === 'path' ? 0.226 : 0.172
    object(
      material + (visitorShoe++ % 2),
      'ambience',
      now,
      pos.gain * amplitude,
      pos.pan,
      0.94 + random() * 0.092,
    )
    seen.set('visitor', now)
    return true
  }
  function social(kind, peer) {
    if (!enabled || !levels.effects || typeof kind !== 'string') return false
    if (peer && (atTable || (peer.room && peer.room !== id))) return false
    const pos = peer ? nearby(peer.x, peer.z, 8) : { pan: 0, gain: 1, cutoff: 9900 }
    if (!pos) return false
    const now = c.currentTime
    const key = peer ? 'guest' : 'self:' + kind
    if (now - (seen.get(key) ?? -1) < (peer ? 0.09 : 0.15)) return false
    const cue = gesture(kind)
    if (!cue) return false
    // Skip the elapsed portion when a delayed guest pose first arrives.
    const at = peer?.motion?.id === kind ? peer.motion.at : null
    const age = Number.isFinite(at) ? Math.max(0, (Date.now() + guestClock - at) / 1000) : 0
    if (age >= cue.sample.duration - 0.04) return false
    seen.set(key, now)
    const source = c.createBufferSource()
    source.buffer = cue.sample
    const rate = 1 + random() * cue.tolerance
    source.playbackRate.value = rate
    const shade = c.createBiquadFilter()
    shade.type = 'lowpass'
    shade.Q.value = -3
    shade.frequency.value = pos.cutoff
    const level = cue.peak * pos.gain * (peer ? 0.76 : 1)
    const hand = voice(source, 'effects', age ? 0 : level, pos.pan, shade)
    if (age) {
      hand.level.gain.setValueAtTime(0, now)
      hand.level.gain.linearRampToValueAtTime(level, now + 0.014)
    }
    const end = now + (cue.sample.duration - age) / rate
    if (peer) {
      // Keep only the physical source coordinates. A listener may turn
      // away or cross a threshold between the first and fourth clap.
      hand.origin = { x: peer.x, z: peer.z, peak: cue.peak * 0.76 }
      hand.position = pos
      neighbours.add(hand)
    } else if (hand.panner) {
      const span = cue.travel
      hand.panner.pan.setValueAtTime(pos.pan, now)
      hand.panner.pan.linearRampToValueAtTime(pos.pan + span, now + (end - now) * 0.32)
      hand.panner.pan.linearRampToValueAtTime(pos.pan - span * 0.43, now + (end - now) * 0.67)
      hand.panner.pan.linearRampToValueAtTime(pos.pan, end)
    }
    source.start(now, age)
    return true
  }
  function moveGuests(now) {
    for (const v of neighbours) {
      const { x, z, peak } = v.origin
      const pos = !atTable && nearby(x, z, 8)
      if (!pos || v.stopping) {
        stopVoice(v, 0.088)
        neighbours.delete(v)
        continue
      }
      const prev = v.position
      if (v.panner && pos.pan !== prev.pan) v.panner.pan.setTargetAtTime(pos.pan, now, 0.045)
      if (pos.cutoff !== prev.cutoff) v.filter.frequency.setTargetAtTime(pos.cutoff, now, 0.056)
      if (pos.gain !== prev.gain) v.level.gain.setTargetAtTime(peak * pos.gain, now, 0.048)
      v.position = pos
    }
  }
  function endRecital(fade = 0.44) {
    if (!concert) return
    if (c.currentTime < concert.finish) concert.stop(fade)
    concert = null
    nextBeat = c.currentTime + fade
    pulse = Math.ceil(pulse / 6) * 6
  }
  function recital(on) {
    if (concert && (on === false || c.currentTime >= concert.finish)) endRecital()
    if (on === true && enabled && !concert && id === 'orangery' && !atTable) {
      // A requested private performance may use a listening level without
      // writing a music preference or enabling the background suite.
      for (const v of active) if (v.key === 'music') stopVoice(v, 0.34)
      concert = openOrgan(c, route().direct, noise, room(id), listener, gainAt(levels.music || 58))
    }
    return Boolean(concert)
  }
  function note(instrument, pitch, t, amp, pan) {
    const rate = speed(pitch - pitches[instrument])
    if (sample(instrument, 'music', t, amp, pan, rate)) return
    const hz = 440 * speed(pitch - 69)
    const sustained = ['bass', 'bow', 'pipe'].includes(instrument)
    tone('music', t, hz, amp * 0.45, sustained ? 3.57 : 2.3, pan, 1, sustained ? 0.37 : 0.006)
    tone('music', t, hz * 2.002, amp * 0.139, sustained ? 2.78 : 1.41, pan, 1, sustained ? 0.46 : 0.003)
  }
  function music(now, match) {
    const quietTurn = match && !match.over
    const final = quietTurn && match.round >= 5
    const movement = suite[season - 1]
    if (nextBeat < now - 0.06) nextBeat = now + 0.041
    while (nextBeat <= now + 1.21) {
      const beat = pulse % 6,
        bar = Math.floor(pulse / 6) % movement.length
      const cycle = Math.floor(pulse / (movement.length * 6))
      const harmony = movement[bar]
      const play = (instrument, pitch, level, pan, offset = 0) =>
        note(instrument, pitch, nextBeat + offset, level, pan)
      if (!beat) {
        play('bass', harmony.bass, 0.102, -0.12)
        play(season === 1 ? 'pipe' : 'bow', harmony.fifth, 0.042, 0.29, 0.043)
        play('felt', harmony.third, 0.15, -0.41, 0.027)
      }
      if (beat === 3) play('ivory', harmony.fifth, 0.106, 0.36)
      if (beat === 1 && season === 2) play('felt', harmony.bass + 12, 0.073, -0.17)
      if (beat === 4 && final) play('felt', harmony.bass + 12, 0.089, -0.02)
      if (!(beat % 2)) {
        const voice = season === 3 ? 'glass' : 'ivory'
        const pitch = harmony.melody[beat / 2]
        const breathe = (cycle % 3 === 1 && bar % 2 === 0) || (quietTurn && beat === 2)
        if (pitch && !breathe) {
          const lower = cycle % 3 === 2 && bar % 4 < 2 && pitch >= 69
          play(
            voice,
            lower ? pitch - 12 : pitch,
            voice === 'glass' ? 0.083 : 0.16,
            0.16,
            0.053 + random() * 0.021,
          )
        }
      }
      nextBeat +=
        (final ? 0.368 : quietTurn ? 0.465 : [0.511, 0.424, 0.475][season - 1]) +
        (beat % 2 ? -0.012 : 0.012)
      pulse++
    }
  }
  function reminder(match, clock) {
    // A clock adjustment can cross the same threshold twice. Deduplicate
    // by the server deadline, not frame, remaining seconds or click count.
    if (
      !match?.play ||
      match.over ||
      match.auto ||
      match.sealed != null ||
      !levels.effects ||
      !Number.isFinite(clock)
    )
      return
    const end = match.deadline || match.expires
    if (!Number.isFinite(end)) return
    const left = end - clock
    if (left > 10000 || left <= 0) return
    const threshold = left <= 5000 ? 5 : 10
    if (reminderKey === match.key && reminderEnd === end && threshold >= reminderAt) return
    reminderKey = match.key
    reminderEnd = end
    reminderAt = threshold
    const t = c.currentTime
    object('tick', 'effects', t, 0.137, 0, threshold === 5 ? 1.05 : 0.87)
    tone('effects', t, threshold === 5 ? 659.25 : 440, 0.058, 0.34, 0, 1, 0.011)
  }
  function update(roomId, position, walking, match, clock) {
    if (!enabled || !Object.hasOwn(rooms, roomId)) return
    const now = c.currentTime
    if (now < last + 0.06 && id === roomId) return
    last = now
    listener = position || room(roomId)
    atTable = !!match
    if (Number.isFinite(clock)) guestClock = clock - Date.now()
    if (concert) {
      if (roomId !== 'orangery' || atTable || now >= concert.finish) endRecital()
      else concert.locate(listener)
    }
    if (realTime && now >= retry) {
      prepare()
      retry = now + 30
    }
    const silent = !levels.effects && !levels.ambience && !levels.music
    if (id !== roomId) {
      quiet(
        (id === 'orangery' && roomId === 'promenade') || (id === 'promenade' && roomId === 'orangery'),
      )
      id = roomId
      space = rooms[id]
      if (mixer || !silent) slew(route().send.gain, space.depth, now, 0.35)
      nextEvent = now + (space.event === 'tick' ? 0.09 : 0.53 + Math.abs(random()) * 1.24)
      const nextSeason = setting(id).season
      if (season && season !== nextSeason) {
        // Fade scheduled notes before changing key, even if the listener
        // has used the journal to jump straight across the house.
        for (const v of active) if (v.key === 'music') stopVoice(v, 0.43)
        nextBeat = now + 0.28
        pulse = 0
      }
      season = nextSeason
    }
    if (neighbours.size) moveGuests(now)
    if (silent) return
    const busy = match?.over ? 2 : match || !walking ? 1 : 0
    if (focus !== busy) {
      focus = busy
      slew(route().air.gain, busy ? 0.39 : 1, now, 0.31)
      slew(route().score.gain, busy === 2 ? 0.38 : busy ? 0.79 : 1, now, 0.28)
    }
    if (levels.ambience) soundField(now)
    reminder(match, clock)
    footsteps(now, walking)
    if (!concert && levels.music && (buffers.ivory || now >= scoreReady)) music(now, match)
  }
  setMix(settings)
  return {
    setEnabled,
    setMix,
    playAction,
    impact,
    social,
    visitorStep,
    recital,
    update,
    quiet,
    prepare,
  }
}
