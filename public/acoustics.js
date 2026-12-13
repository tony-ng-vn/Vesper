// Recorded banks come from studio/audio_bank.py. Each MP3 is one
// gapless mono bank of guarded slices. The score is performed here.
import { room, roomAt, setting, sight, level as floorHeight } from './plan.js'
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
const durations = {}
// The packer removes whole 1152-sample MP3 frames beyond each sound's
// playback envelope. Spaces and instruments still have fixed-width slices.
const extent = {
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
}
for (const [bank, [stride, names]] of Object.entries(banks)) {
  let start = 0
  names.split(' ').forEach((name, slot) => {
    const length = extent[name] || 0.47
    const frames = bank !== 'objects' || length >= 1 ? 0 : length > 0.5 ? 15 : 27
    const width = stride - (frames * 1152) / 44100
    slices.set(name, { bank, start, width, slot })
    start += width
  })
  durations[bank] = start
}

// Encode the two loop boundaries with 80 ms of real audio from the
// opposite side. The decoded loop is six seconds, inside both guards.
const guard = 0.08
const scenes = banks.spaces[1].split(' ')
for (const name of scenes) durations['spaces-' + name] = banks.spaces[0] + 2 * guard

// Centre frequency and level of the temporary noise source while each
// loop is arriving. Keep the stand-in in the same band as the recorded
// sound. White noise has less energy in a fixed band at higher sample rates.
const airTone = {
  hall: [172, 2.15],
  air: [154, 2.5],
  forge: [134, 2.58],
  wind: [297, 1.72],
  water: [495, 1.18],
}

// Surface underfoot, reverb send, background recording and low-pass cutoff.
// Soft furnishings absorb more of the top end than the open galleries.
function space(floor, depth, air, cutoff) {
  return { floor, depth, air, cutoff }
}
const rooms = {
  arena: space('stone', 0.61, 'hall', 2880),
  library: space('wood', 0.28, 'air', 1170),
  home: space('wood', 0.15, 'hall', 1630),
  dorm: space('wood', 0.1, 'air', 940),
  kitchen: space('wood', 0.21, 'hall', 2320),
  council: space('stone', 0.18, 'hall', 1790),
  cards: space('stone', 0.19, 'hall', 1960),
  bids: space('stone', 0.45, 'hall', 2430),
  garden: space('stone', 0.43, 'air', 1930),
  prison: space('stone', 0.57, 'air', 1580),
  death: space('stone', 0.59, 'air', 1160),
  workshop: space('stone', 0.47, 'forge', 2610),
  tunnel: space('stone', 0.72, 'air', 1230),
  exile: space('stone', 0.55, 'air', 1320),
  vault: space('stone', 0.73, 'air', 1750),
  scribe: space('stone', 0.26, 'air', 1290),
  sky: space('stone', 0.61, 'wind', 2260),
  orangery: space('stone', 0.69, 'wind', 2070),
  horology: space('stone', 0.53, 'forge', 2810),
  mint: space('stone', 0.49, 'hall', 2610),
  promenade: space('path', 0.065, 'wind', 3490),
}
// The clock faces, drive wheels, orrery and palms are placed by world.js
// and palace.js in metres relative to each room. A single beat comes from
// the closest case, keeping the court quiet even beside four mechanisms.
const sources = {
  arena: [
    'tick',
    1,
    0.079,
    [
      [0, -9.64, 9.38],
      [0, 9.64, 9.38],
    ],
  ],
  scribe: [
    'tick',
    1,
    0.048,
    [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((z) => [
        [6.21 * x, 10.64 * z, 4.27],
        [10.64 * x, 6.21 * z, 4.27],
      ]),
    ),
  ],
  sky: ['tick', 3, 0.049, [[0, 0, 6.51]]],
  horology: [
    'tick',
    0.5,
    0.083,
    [-1, 1].flatMap((x) => [-1, 1].map((z) => [x * 10.109, z * 7.17, 1.27])),
  ],
  workshop: [
    'chain',
    4,
    0.087,
    [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((z) => [
        [x * 6.522, z * 9.298, 4.8],
        [x * 9.298, z * 6.522, 4.8],
      ]),
    ),
  ],
  orangery: [
    'bird',
    13,
    0.032,
    [
      [-9.62, -8.7, 4.2],
      [9.62, -8.7, 4.2],
    ],
  ],
  promenade: [
    'drop',
    6,
    0.059,
    [
      [-5.85, -0.6, 0.58],
      [5.85, -0.6, 0.58],
    ],
  ],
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
  brass: 'weights scale bid stock bingo gems bound cubes',
  card: 'small memory twenty draw claim pairs recall flags stairs river',
  bell: 'bells',
  die: 'dice race',
  wooden: 'mill goats tour maze path ledger fence tower sum difference',
  seeds: 'sow',
  relay: 'relay eclipse constellation route',
  dial: 'lock cipher order formula',
  seal: 'veil pact oracle',
  stone: 'five blind stack garden walls trail orbit hunt risk cube seven pyramid',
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
  const rate = c.sampleRate
  let seed = 7351
  const random = () => 2 * ((seed = (seed * 16807) % 2147483647) / 2147483647) - 1
  const noise = c.createBuffer(1, Math.round(rate * 1.73), rate)
  const values = noise.getChannelData(0)
  for (let i = 0; i < values.length; i++) values[i] = random()
  const start = Math.round(0.022 * rate)
  const length = Math.round(rate * 0.93)
  // The live voices must see the same random sequence whether or not
  // the room response is ready. Skip its samples by modular exponentiation.
  const startSeed = seed
  let value = BigInt(seed)
  let factor = 16807n
  for (let n = 2 * (length - start); n > 0; n >>>= 1) {
    if (n & 1) value = (value * factor) % 2147483647n
    factor = (factor * factor) % 2147483647n
  }
  seed = Number(value)
  let response
  const impulse = () => (response ??= roomImpulse(c, rate, length, start, startSeed))
  return { noise, impulse, random }
}
function roomImpulse(c, rate, length, start, seed) {
  const impulse = c.createBuffer(2, length, rate)
  const random = () => 2 * ((seed = (seed * 16807) % 2147483647) / 2147483647) - 1
  // One decay multiplier per sample. Re-anchor every 128 frames so
  // rounding cannot accumulate over the length of the impulse.
  const scaleTime = 24 / (rate * 0.908)
  const lead = 0.022 * rate
  const decay = Math.exp(-6.94 / (rate * 0.908))
  for (let side = 0; side < 2; side++) {
    const ir = impulse.getChannelData(side)
    let previous = 0,
      energy = 0,
      tail = Math.exp((-6.94 * (start / rate - 0.022)) / 0.908)
    for (let i = start; i < ir.length; i++) {
      previous = previous * 0.692 + random() * 0.308
      if ((i & 127) === 0) tail = Math.exp((-6.94 * (i / rate - 0.022)) / 0.908)
      const onset = (i - lead) * scaleTime
      ir[i] = previous * tail * (onset < 1 ? onset : 1)
      tail *= decay
      energy += ir[i] * ir[i]
    }
    const scale = 0.71 / Math.sqrt(energy)
    for (let i = start; i < ir.length; i++) ir[i] *= scale
    for (const ms of [13, 18, 29, 37, 47, 61])
      ir[Math.round(((ms + side * ((ms % 4) - 1)) * rate) / 1000)] += 0.28 * (13 / ms) ** 0.5
  }
  return impulse
}

function loadBanks(c) {
  const buffers = {}
  const requests = {}
  async function request(bank) {
    const scene = bank.startsWith('spaces-')
    if (buffers[bank] || (scene && buffers.spaces)) return true
    const now = Date.now()
    if (requests[bank] && now < requests[bank].retry) return requests[bank].promise
    const promise = (async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 9000)
      try {
        const get = (name) =>
          fetch('/materials/audio/' + name + '.mp3', {
            signal: controller.signal,
            priority: bank === 'objects' ? 'auto' : 'low',
          })
        let r = await get(bank === 'objects' ? 'objects-short' : bank)
        // A mixed deployment may still serve only the five-room pack.
        // Don't turn a connection failure into another, larger download.
        if (r.status === 404 || r.status === 410) {
          if (scene) return request('spaces')
          if (bank === 'objects') r = await get('objects')
        }
        if (!r.ok) return false
        const buffer = await c.decodeAudioData(await r.arrayBuffer())
        // Accept a cached full-length bank during a rolling deployment.
        const legacy = bank === 'objects' && Math.abs(buffer.duration - 28.75) <= 0.016
        if (!legacy && Math.abs(buffer.duration - durations[bank]) > 0.016) return false
        if (legacy) buffers.fullLength = true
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
  const curve = new Float32Array(4097)
  for (let i = 1; i <= 2048; i++) {
    const x = i / 1024
    const y = x < knee ? x : knee + 0.316 * Math.tanh((x - knee) / 0.316)
    curve[2048 + i] = y
    curve[2048 - i] = -y
  }
  limiter.curve = curve
  const subsonic = c.createBiquadFilter()
  subsonic.type = 'highpass'
  subsonic.frequency.value = 24
  subsonic.Q.value = -3
  const main = bus(c, 0.87, limiter)
  subsonic.connect(main)
  limiter.connect(c.destination)
  const reverb = c.createConvolver()
  reverb.normalize = false
  // Installing the impulse makes the browser build a convolution engine.
  // The direct signal is audible immediately. Let the reflections fade
  // in between frames instead of blocking the first gesture on that work.
  const live = typeof c.startRendering !== 'function'
  const wet = bus(c, live ? 0 : 1, subsonic)
  reverb.connect(wet)
  let pending,
    loaded = false,
    retired = false
  function prime() {
    if (loaded || pending || retired) return
    const install = () => {
      pending = null
      if (retired || c.state === 'closed') return
      reverb.buffer = impulse()
      loaded = true
      if (live) slew(wet.gain, 1, c.currentTime, 0.12)
    }
    if (!live) install()
    else if (globalThis.requestIdleCallback) {
      const task = globalThis.requestIdleCallback(install, { timeout: 450 })
      pending = () => globalThis.cancelIdleCallback?.(task)
    } else {
      const timer = setTimeout(install, 64)
      pending = () => clearTimeout(timer)
    }
  }
  const retire = () => {
    retired = true
    pending?.()
    pending = null
  }
  const send = bus(c, depth, reverb)
  const channels = {}
  for (const key of channelNames) {
    const group = (channels[key] = bus(c, gainAt(levels[key]), subsonic))
    // Wide open-air noise gets its spatial width from its sources alone.
    if (key !== 'ambience') group.connect(send)
  }
  const air = bus(c, 1, channels.ambience)
  const score = bus(c, 1, channels.music)
  // Only nearby movement and gestures get this extra trim. It never
  // attenuates a player's own decisions or warning tones.
  const company = bus(c, 1, channels.effects)
  const shoes = bus(c, 1, air)
  const release = () => {
    for (const node of [
      air,
      score,
      company,
      shoes,
      ...Object.values(channels),
      send,
      reverb,
      wet,
      subsonic,
      main,
      limiter,
    ])
      node.disconnect()
  }
  return { main, send, channels, air, score, company, shoes, direct: subsonic, prime, retire, release }
}

// Position projected into the local right axis of the same YXZ camera that
// drives public/world.js. Height matters under a high clock or the orrery.
function bearing(listener, x, z, height = 1.6) {
  const dx = x - listener.x,
    dz = z - listener.z
  const distance = Math.max(1.7, Math.hypot(dx, dz, height - 1.6))
  const a = listener.yaw || 0
  const pan = (Math.cos(a) * dx - Math.sin(a) * dz) / distance
  const behind = (Math.sin(a) * dx + Math.cos(a) * dz) / distance
  return {
    distance,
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
  let companyLevel = 1,
    companyGain = 1,
    swaps = 0,
    swappedAt = -Infinity,
    speaking = false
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
    previousClock,
    highestHour = -Infinity,
    pulse = 0,
    scoreReady = 0,
    nextBeat = 0,
    retry = 0
  const realTime = typeof c.startRendering !== 'function'
  function route() {
    if (!mixer) {
      mixer = routing(c, impulse, levels, space.depth)
      mixer.company.gain.value = mixer.shoes.gain.value = companyGain = companyLevel
      if (speaking) mixer.main.gain.value = 0.24
    }
    return mixer
  }
  function prepare(roomId = id) {
    const queued = []
    if (!enabled) return Promise.resolve([])
    if (levels.effects || levels.ambience) queued.push(request('objects'))
    if (levels.ambience) {
      // Explicit preparation before entry is used for offline mixing.
      // A live visit loads just the room, and water when it's in earshot.
      if (!roomId && !realTime) {
        for (const name of scenes) queued.push(request('spaces-' + name))
      } else if (Object.hasOwn(rooms, roomId)) {
        queued.push(request('spaces-' + rooms[roomId].air))
        if (roomId === 'promenade' || roomId === 'orangery') queued.push(request('spaces-water'))
      }
    }
    if (levels.music) queued.push(request('ivory'))
    return Promise.all(queued)
  }
  function speech(on) {
    if (!enabled || speaking === on) return
    speaking = on
    if (mixer) slew(mixer.main.gain, speaking ? 0.24 : 0.87, c.currentTime, speaking ? 0.07 : 0.32)
  }
  // Several hands can strike on one beat. Compensate for the energy of
  // *audible* guests only. Restore more slowly so applause doesn't pump.
  function balance() {
    if (!mixer) return
    let weight = 0
    // Full-strength nearby applause peaks around 0.14 dry. Seven
    // distant, quiet nods should not bury one such clap.
    for (const hand of neighbours) weight += ((hand.position.gain * hand.origin.peak) / 0.14) ** 1.5
    const target = companyLevel / Math.max(1, weight ** 0.45)
    if (Math.abs(target - companyGain) <= 0.003 * Math.min(target, companyGain)) return
    mixer.company.gain.setTargetAtTime(target, c.currentTime, target < companyGain ? 0.009 : 0.17)
    companyGain = target
  }
  function setMix(changes = {}) {
    if (Number.isFinite(changes.guests) && companyLevel !== gainAt(changes.guests)) {
      companyLevel = gainAt(changes.guests)
      if (mixer) slew(mixer.shoes.gain, companyLevel, c.currentTime)
      if (!companyLevel) {
        for (const v of active) if (v.guest) stopVoice(v, 0.027)
        neighbours.clear()
      }
      balance()
    }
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
        if (key === 'effects') {
          neighbours.clear()
          balance()
        }
        if (key === 'ambience') {
          beds.clear()
          previousClock = undefined
        }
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
      if (mixer) {
        mixer.retire()
        slew(mixer.main.gain, 0, c.currentTime, 0.012)
        // Retire this exact graph after its fade. A rapid unmute may
        // already have built another one by the time the timer runs.
        if (realTime) setTimeout(mixer.release, 48)
      }
      for (const voice of active) stopVoice(voice, 0.014)
      // A new graph on resume prevents a muted cue or its reverb from
      // returning when the user immediately dismisses a lesson.
      mixer = null
      focus = 0
      beds.clear()
      seen.clear()
      neighbours.clear()
      speaking = false
      swappedAt = -Infinity
      id = origin = null
      listener = null
      previousClock = undefined
      last = -Infinity
      stride = 0
      nextBeat = retry = 0
    }
  }
  function stopVoice(v, seconds) {
    if (v.stopping) return
    v.stopping = true
    const now = c.currentTime
    if (v.source.loop || v.position) {
      // A moving guest or loop may still be approaching a target.
      // Anchor the ramp before releasing the source or a previous
      // target can briefly reappear as the listener leaves the room.
      const level = v.level.gain
      const value = level.value
      level.cancelScheduledValues(now)
      level.setValueAtTime(value, now)
      level.linearRampToValueAtTime(0, now + seconds)
    } else slew(v.level.gain, 0, now, seconds)
    v.source.stop(now + seconds + 0.002)
  }
  // Approaching an open threshold already plays both rooms. Carry
  // that actual audio through the opening. The small, filtered doorway
  // becomes one side of the new room and the room behind us recedes.
  function exchange(next) {
    const arrival = beds.get('door')
    if (!next || arrival?.room !== next || atTable || concert) return
    const centre = room(id)
    const dx = Math.abs(centre.x - listener.x),
      dz = Math.abs(centre.z - listener.z)
    if (Math.max(dx, dz) >= 16 || Math.min(dx, dz) >= 3) return
    const side = arrival.pan < 0 ? 'left' : 'right'
    const departure = beds.get(side === 'left' ? 'right' : 'left')
    if (departure) return { arrival, departure, side }
  }
  function quiet(keepFountains = false, keepAir = false, crossing = false) {
    const pair = exchange(crossing)
    // Preserve continuous sources across thresholds. The new room changes
    // their gain and filtering without resetting the playback cursor.
    previousClock = undefined
    for (const voice of active) {
      if (voice.key !== 'ambience') continue
      if (pair && (voice === pair.arrival || voice === pair.departure)) continue
      if (keepFountains && (voice === beds.get(-1) || voice === beds.get(1))) continue
      if (keepAir && (voice === beds.get('left') || voice === beds.get('right'))) continue
      stopVoice(voice, 0.26)
    }
    if (!keepAir) {
      beds.delete('left')
      beds.delete('right')
    }
    if (!keepFountains) {
      beds.delete(-1)
      beds.delete(1)
    }
    beds.delete('door')
    if (pair) {
      pair.departure.room = id
      beds.set('door', pair.departure)
      beds.set(pair.side, pair.arrival)
    }
    // The listener's stride continues across a doorway. A stationary
    // menu, explicit reset or teleport still clears the walking phase.
    if (!crossing) {
      origin = null
      stride = 0
    }
  }
  function voice(source, group, level, pan = 0, filter = null) {
    const mix = route()
    const guest = group === 'company' || group === 'shoes'
    const key = group === 'company' ? 'effects' : group === 'shoes' ? 'ambience' : group
    if (key !== 'ambience') mix.prime()
    let destination =
      group === 'music' ? mix.score : group === 'ambience' ? mix.air : mix.channels.effects
    if (guest) destination = mix[group]
    let output = source
    if (filter) output = source.connect(filter)
    const volume = bus(c, level)
    const panner = c.createStereoPanner?.()
    if (panner) {
      panner.pan.value = limit(pan, -1, 1)
      output = output.connect(panner)
    }
    output.connect(volume).connect(destination)
    const handle = { source, key, guest, level: volume, panner, filter }
    active.add(handle)
    source.onended = () => {
      active.delete(handle)
      if (neighbours.delete(handle)) balance()
      source.disconnect()
      filter?.disconnect()
      panner?.disconnect()
      volume.disconnect()
    }
    return handle
  }
  function sample(name, group, time, level, pan = 0, rate = 1, cutoff) {
    const { bank, start, width, slot } = slices.get(name)
    if (!buffers[bank]) return false
    const source = c.createBufferSource()
    source.buffer = buffers[bank]
    source.playbackRate.value = rate
    const offset = 0.016
    let filter
    if (cutoff) {
      filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = Math.min(c.sampleRate * 0.45, cutoff)
      filter.Q.value = -3
    }
    const handle = voice(source, group, level, pan, filter)
    // Stop the silent portion of small impacts early.
    const length = bank === 'ivory' ? width - 0.021 : extent[name] || 0.47
    const at = bank === 'objects' && buffers.fullLength ? slot * banks.objects[0] : start
    const end = time + length / rate
    handle.level.gain.setValueAtTime(level, end - 0.027)
    handle.level.gain.linearRampToValueAtTime(0, end)
    source.start(time, at + offset, length)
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
  function object(name, group, t, level, pan = 0, rate = 1, cutoff) {
    if (sample(name, group, t, level, pan, rate, cutoff)) return
    if (name === 'click') {
      // A short oak contact, then the stop catching 21 ms later.
      scrape(group, t, 2180, level * 0.37, 0.037, pan)
      tone(group, t, 255 * rate, level * 0.42, 0.18, pan, 1, 0.0012)
      tone(group, t, 446 * rate, level * 0.39, 0.096, pan, 1, 0.001)
      tone(group, t + 0.021, 684 * rate, level * 0.24, 0.154, pan, 1, 0.0009)
      return
    }
    const pitch =
      {
        tick: 835,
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
  function playAction(match, value, slot) {
    if (!match?.play || match.over || !enabled || !levels.effects) return
    const action = match.actions?.find((a) => a.id === String(value))
    if (!action) return
    // A privately rearranged hand can put the sound on the opposite side.
    if (match.id === 'crown') {
      const offset = (slot >= 0 ? slot : match.actions.indexOf(action)) - (match.actions.length - 1) / 2
      impact('card', limit(offset * 0.157, -0.55, 0.55))
      return
    }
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
    // The first key or touch can arrive before the listener has a room.
    // Start the effect now. The first position update selects the room.
    if (realTime && !buffers.objects && now >= retry) request('objects')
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
      case 'lift':
        hit('leaf', 0.26, 0, 0, 1.38 * tuned)
        break
      case 'riffle':
        hit('click', 0.075, 0, 0, 1.45 * tuned)
        break
      case 'settle':
        hit('card', 0.23, 0, 0, 1.14 * tuned)
        hit('click', 0.12, 0.095, 0, 0.71 * tuned)
        break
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
    const title = 'spaces-' + name
    const recording = buffers[title] || buffers.spaces
    if (v && v.source.buffer !== (recording || noise)) {
      // An arriving loop replaces only its synthesized stand-in. A
      // nearby clock, a fountain or the other room can keep playing.
      stopVoice(v, 0.21)
      v = null
    }
    if (!v) {
      const source = c.createBufferSource()
      const { start, width } = slices.get(name)
      source.buffer = recording || noise
      source.loop = true
      source.playbackRate.value = rate
      source.loopStart = buffers[title] ? guard : recording ? start : 0
      source.loopEnd = recording ? source.loopStart + width : noise.duration
      const filter = c.createBiquadFilter()
      filter.type = recording ? 'lowpass' : 'bandpass'
      filter.Q.value = recording ? 0.42 : 0.92
      if (!recording) filter.frequency.value = airTone[name][0]
      v = voice(source, 'ambience', 0, pan, filter)
      v.rate = rate
      beds.set(key, v)
      source.start(now, source.loopStart + 0.5 + random() * 0.29)
    }
    if (v.rate !== rate) {
      v.rate = rate
      v.source.playbackRate.setTargetAtTime(rate, now, 0.32)
    }
    if (!recording && realTime && key === 'door' && volume > 0 && now >= (v.retry || 0)) {
      request(title)
      v.retry = now + 30
    }
    if (v.pan === pan && v.gain === volume && v.cutoff === cutoff) return
    v.pan = pan
    v.gain = volume
    v.cutoff = cutoff
    if (v.panner) v.panner.pan.setTargetAtTime(pan, now, 0.071)
    if (recording) v.filter.frequency.setTargetAtTime(cutoff, now, 0.11)
    const level = recording ? volume : volume * airTone[name][1] * Math.sqrt(c.sampleRate / 44100)
    v.level.gain.setTargetAtTime(level, now, 0.12)
  }
  // Sound at an open threshold comes from the adjacent recording through
  // the central doorway. No information crosses the locked vault or a wall.
  function doorway() {
    const centre = room(id)
    const dx = listener.x - centre.x,
      dz = listener.z - centre.z
    const sx = Math.abs(dx) > 8 && Math.abs(dz) < 3 ? Math.sign(dx) : 0
    const sz = Math.abs(dz) > 8 && Math.abs(dx) < 3 ? Math.sign(dz) : 0
    let next
    if ((sx || sz) && !atTable && !concert && id !== 'vault')
      next = roomAt(centre.x + sx * 24, centre.z + sz * 24)
    if (next && (next.id === 'vault' || rooms[next.id].air === space.air)) next = null
    const old = beds.get('door')
    if (old && old.room !== next?.id) {
      stopVoice(old, 0.14)
      beds.delete('door')
    }
    if (!next) return
    const pos = bearing(listener, centre.x + sx * 13.5, centre.z + sz * 13.5)
    const opening = limit(3 - Math.abs(sx ? dz : dx), 0, 1)
    const near = limit((Math.abs(sx ? dx : dz) - 8) / 4, 0, 1)
    const other = rooms[next.id]
    const cutoff = Math.min(other.cutoff, 740 + near * 1050, pos.cutoff)
    bed('door', other.air, 1.024, 0.038 * opening * near * pos.gain, pos.pan, cutoff)
    beds.get('door').room = next.id
  }
  function soundField(now) {
    const gain = { hall: 0.062, air: 0.077, forge: 0.061, wind: 0.088 }[space.air]
    const low = space.cutoff
    bed('left', space.air, 0.932, gain, -0.56, low)
    bed('right', space.air, 1.079, gain, 0.56, low * 1.21)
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
    doorway()
    const cue = sources[id]
    // Card, page, cup and coin sounds require an actor. Keep clockwork
    // out of matches so it cannot be confused with a decision warning.
    if (!cue || atTable || concert || now + 0.12 < nextEvent) return
    const [name, period, volume, points] = cue
    const position = nearest(points)
    const timed = name === 'tick'
    const when = Math.max(nextEvent, now + 0.008)
    const rate = timed ? (tick++ % 2 ? 1 : 0.781) : 1 + random() * 0.081
    object(name, 'ambience', when, volume * position.gain, position.pan, rate, position.cutoff)
    nextEvent = when + period * (timed ? 1 : 1 + 0.26 * random())
  }
  function nearest(points) {
    const centre = room(id)
    let distance = Infinity,
      closest
    for (const point of points) {
      const d = Math.hypot(centre.x + point[0] - listener.x, centre.z + point[1] - listener.z)
      if (d < distance) {
        distance = d
        closest = point
      }
    }
    return bearing(listener, centre.x + closest[0], centre.z + closest[1], closest[2])
  }
  function strikeHour(now, walking, clock) {
    // Chicago stays an integer number of hours from UTC, including the
    // two distinct local 1 ams on the autumn daylight-saving transition.
    const previous = previousClock
    const audible = walking && !atTable && (id === 'arena' || id === 'scribe')
    previousClock = audible && Number.isFinite(clock) ? clock : undefined
    if (!Number.isFinite(clock)) return
    const hour = Math.floor(clock / 3600000)
    if (hour <= highestHour) return
    highestHour = hour
    // Never replay the hour after joining, a tab suspension or an offset
    // correction. Both samples must come from free walk in this room.
    if (!audible || previous === undefined || clock - previous > 1500) return
    const source = nearest(sources[id][3])
    if (source.distance >= 17) return
    const arena = id === 'arena'
    const edge = limit((17 - source.distance) / 3, 0, 1)
    const gain = (arena ? 0.27 : 0.19) * source.gain * edge
    object('bell', 'ambience', now + 0.008, gain, source.pan, arena ? 0.5 : 0.75, source.cutoff)
  }
  function footing(pos = listener) {
    // The four descents meet the lower galleries on iron steps. Use the
    // same elevation as the walking camera, including the flat landings.
    const y = floorHeight(pos.x, pos.z)
    if (y < 0 && y > -3.6) return 'steel'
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
      // One landing per 20 cm riser at walking speed. At a run we
      // skip treads. Walking sideways still uses the ordinary cadence.
      const rise = floorHeight(listener.x, listener.z) - floorHeight(origin.x, origin.z)
      const stair = Math.abs(rise) > 0.001
      if (d < 2.8 && Math.abs(rise) < 1.15) {
        const travel = Math.max(d / 0.835, Math.min(Math.abs(rise) / 0.2, d / 0.5))
        // First contact responds immediately. Sustained motion shares
        // world.js's head-bob ceiling, even at sprint speed.
        const beats = (now - origin.at) * 3.53
        if (travel > beats && now - lastShoe > 0.6) stride = Math.min(1, stride + travel)
        else stride += Math.min(travel, beats)
      } else stride = 0
      if (d > 0 && stride >= 1 - 1e-6 && now - lastShoe > 0.164) {
        const next = shoe++ % 2
        const material = footing()
        const amplitude = material === 'rug' ? 0.123 : material === 'path' ? 0.325 : 0.247
        const weight = stair ? (rise < 0 ? 1.06 : 0.91) : 1
        object(
          material + next,
          'effects',
          now,
          weight * amplitude,
          next ? 0.128 : -0.128,
          1 + random() * 0.041,
        )
        lastShoe = now
        stride = (stride + 1e-6) % 1
      }
    }
    origin = { x: listener.x, z: listener.z, at: now }
  }
  function nearby(x, z, range) {
    if (!listener || !Number.isFinite(x) || !Number.isFinite(z)) return
    const sourceRoom = roomAt(x, z)
    if (sourceRoom?.id !== id) return
    const height = floorHeight(x, z) - floorHeight(listener.x, listener.z)
    const d = Math.hypot(listener.x - x, listener.z - z, height)
    if (d >= range) return
    const pos = bearing(listener, x, z, 1.6 + height)
    // The privacy screens in Private Council block the direct path.
    // Leave a soft, dark reflection rather than cutting off mid-gesture.
    if (!sight(listener, { x, z }, sourceRoom)) {
      pos.gain *= 0.22
      pos.cutoff = 920
      pos.pan *= 0.54
    }
    // Leave some sound in the far ear for a source beside the listener.
    pos.pan *= 0.79
    // The house is quiet. A sleeve and a pair of shoes disappear within
    // the room instead of carrying through its walls.
    pos.gain *= (1 - d / range) ** 1.22
    return pos
  }
  function visitorStep(x, z) {
    if (!enabled || !levels.ambience || !companyLevel || atTable) return false
    const now = c.currentTime
    // Leave air between even a hundred overlapping pairs of shoes.
    if (now - (seen.get('visitor') ?? -1) < 0.156) return false
    const pos = nearby(x, z, 5)
    if (!pos) return false
    const material = footing({ x, z })
    const amplitude = material === 'rug' ? 0.103 : material === 'path' ? 0.226 : 0.172
    object(
      material + (visitorShoe++ % 2),
      'shoes',
      now,
      pos.gain * amplitude,
      pos.pan,
      0.94 + random() * 0.092,
      pos.cutoff,
    )
    seen.set('visitor', now)
    return true
  }
  function social(kind, peer, { seat, holding } = {}) {
    if (!enabled || !levels.effects || typeof kind !== 'string') return false
    if (peer && (!companyLevel || atTable || (peer.room && peer.room !== id))) return false
    const pos = peer ? nearby(peer.x, peer.z, 8) : { pan: 0, gain: 1, cutoff: 9900 }
    if (!pos) return false
    const now = c.currentTime
    const key = peer ? 'guest' : 'self:' + kind
    // Two different guests may clap together. Retain a guest key only
    // for the brief debounce window on that person's current voice.
    if (peer?.id != null) {
      for (const voice of neighbours)
        if (peer.id === voice.actor && now - voice.began < 0.09) return false
    } else if (now - (seen.get(key) ?? -1) < (peer ? 0.09 : 0.15)) return false
    // The usual network batch arrives nearest first. Bound even unordered
    // bursts here, before constructing the first sample of a new gesture.
    let quietest
    if (peer && neighbours.size >= 8) {
      if (now - swappedAt > 0.05) {
        swaps = 0
        swappedAt = now
      }
      // Reserve the last slot for a near voice if arrivals are unordered.
      if (swaps >= 2 || (swaps === 1 && pos.gain < 0.58)) return false
      for (const v of neighbours)
        if (!quietest || v.position.gain < quietest.position.gain) quietest = v
      if (pos.gain < quietest.position.gain * 1.25) return false
    }
    const cushion = (kind === 'sit' || kind === 'rise') && (seat === 'sofa' || seat === 'bed')
    const service = kind === 'serve' || kind === 'returnCup'
    const cake = service && holding === 'cake'
    const cue = gesture(kind, cushion || cake)
    if (!cue) return false
    // Skip the elapsed portion when a delayed guest pose first arrives.
    const at = peer?.motion?.id === kind ? peer.motion.at : null
    const age = Number.isFinite(at) ? Math.max(0, (Date.now() + guestClock - at) / 1000) : 0
    if (age >= cue.sample.duration - 0.04) return false
    if (quietest) {
      swaps++
      stopVoice(quietest, 0.045)
      neighbours.delete(quietest)
    }
    if (peer?.id == null) seen.set(key, now)
    const source = c.createBufferSource()
    source.buffer = cue.sample
    const vessel = service && holding === 'coffee' ? 0.95 : service && holding === 'water' ? 1.05 : 1
    const rate = vessel * (1 + random() * cue.tolerance)
    source.playbackRate.value = rate
    const shade = c.createBiquadFilter()
    shade.type = 'lowpass'
    shade.Q.value = -3
    shade.frequency.value = pos.cutoff
    const peak = cue.peak * (cushion ? 0.74 : cake ? 0.8 : 1) * (peer ? 0.76 : 1)
    const level = peak * pos.gain
    const hand = voice(source, peer ? 'company' : 'effects', age ? 0 : level, pos.pan, shade)
    if (age) {
      hand.level.gain.setValueAtTime(0, now)
      hand.level.gain.linearRampToValueAtTime(level, now + 0.014)
    }
    const end = now + (cue.sample.duration - age) / rate
    if (peer) {
      // Keep only the physical source coordinates. A listener may turn
      // away or cross a threshold between the first and fourth clap.
      hand.origin = { x: peer.x, z: peer.z, peak }
      hand.actor = peer.id
      hand.began = now
      hand.position = pos
      neighbours.add(hand)
      balance()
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
      if (v.actor != null && now - v.began >= 0.09) v.actor = null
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
    balance()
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
    if (now < last + 0.06 && id === roomId && atTable === !!match) return
    last = now
    listener = position || room(roomId)
    atTable = !!match
    if (Number.isFinite(clock)) guestClock = clock - Date.now()
    if (concert) {
      if (roomId !== 'orangery' || atTable || now >= concert.finish) endRecital()
      else concert.locate(listener)
    }
    if (realTime && (now >= retry || roomId !== id)) {
      prepare(roomId)
      retry = now + 30
    }
    const silent = !levels.effects && !levels.ambience && !levels.music
    if (id !== roomId) {
      quiet(
        (id === 'orangery' && roomId === 'promenade') || (id === 'promenade' && roomId === 'orangery'),
        space.air === rooms[roomId].air,
        walking && roomId,
      )
      id = roomId
      space = rooms[id]
      if (mixer || !silent) slew(route().send.gain, space.depth, now, 0.35)
      nextEvent = now + (sources[id]?.[0] === 'tick' ? 0.09 : 0.53 + Math.abs(random()) * 1.24)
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
    if (levels.ambience) {
      soundField(now)
      strikeHour(now, walking, clock)
    }
    reminder(match, clock)
    footsteps(now, walking && !atTable)
    if (!concert && levels.music && (buffers.ivory || now >= scoreReady)) music(now, match)
  }
  setMix(settings)
  return {
    setEnabled,
    setMix,
    speech,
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
