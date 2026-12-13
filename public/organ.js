// First Light · Vesper, Op. 2
// An aubade for the three divisions over the Orangery's north door.
// Time in seconds, swell, pedal, left hand, melody. Six pulses to a bar.
// Zero continues a held key. A negative value lifts the hand for a breath.
export const score = [
  [2.96, 0.63, 38, [50, 53], [0, 0, 69, 0, 74, 76]],
  [2.84, 0.72, 34, [50, 57], [77, 0, 76, 74, 72, 0]],
  [2.82, 0.73, 31, [55, 58], [70, 0, 69, 67, 74, 0]],
  [3.12, 0.67, 33, [55, 64], [74, 0, 0, 73, 69, -1]],

  [2.76, 0.76, 38, [50, 57, 53, 57], [65, 0, 69, 0, 74, 0]],
  [2.71, 0.82, 41, [53, 60, 57, 60], [72, 0, 69, 72, 77, 0]],
  [2.8, 0.79, 40, [55, 60, 52, 55], [76, 0, 74, 72, 67, 0]],
  [3.22, 0.63, 41, [53, 60], [69, 0, 0, 0, 0, -1]],

  [2.74, 0.84, 43, [50, 58, 55, 62], [70, 0, 74, 0, 79, 81]],
  [2.62, 0.9, 41, [57, 62, 53, 57], [81, 0, 79, 77, 76, 74]],
  [2.65, 0.89, 34, [50, 58, 53, 62], [77, 0, 70, 74, 77, 0]],
  [2.94, 0.8, 33, [55, 64], [76, 0, 74, 73, 69, 0]],

  [2.71, 0.96, 38, [53, 57, 57, 62], [74, 0, 76, 77, 81, 0]],
  [2.82, 1, 31, [51, 58, 55, 63], [79, 0, 77, 75, 70, 0]],
  [2.68, 1.07, 36, [52, 55, 55, 60], [72, 0, 76, 79, 82, 0]],
  [3.05, 0.95, 41, [53, 60, 57, 60], [81, 0, 0, 79, 77, 0]],

  [2.96, 0.89, 31, [55, 62, 50, 58], [79, 0, 74, 70, 67, 0]],
  [3.09, 0.75, 33, [53, 62], [69, 0, 74, 0, 77, 0]],
  [3.53, 0.67, 33, [55, 64, 52, 61], [76, 0, 74, 0, 73, 0]],
  [4.16, 0.63, 38, [54, 57], [74, 0, 0, 0, 0, 0]],
]

// The porcelain faces read from the bottom up on each jamb. Manual II
// accompanies the solo on I. Foot length sets the octave at the same key.
export const drawknobs = {
  pedalBourdon: { division: 'PED', rank: 'bourdon', feet: 8, tower: 1 },
  pedalFlute: { division: 'PED', rank: 'flute', feet: 16, tower: 1 },
  leftFlute: { division: 'II', rank: 'flute', feet: 8, tower: 0 },
  leftPrincipal: { division: 'II', rank: 'principal', feet: 8, tower: 2 },
  soloFlute: { division: 'I', rank: 'flute', feet: 8, tower: 1 },
  soloPrincipal: { division: 'I', rank: 'principal', feet: 8, tower: 1 },
  soloViol: { division: 'I', rank: 'viol', feet: 8, tower: 0 },
  octaveFlute: { division: 'I', rank: 'flute', feet: 4, tower: 2 },
}

const stops = {
  // Coefficients of the harmonics at a speaking pipe's steady pressure.
  bourdon: [1, 0.079, 0.316, 0.037, 0.086, 0.021, 0.043],
  flute: [1, 0.087, 0.193, 0.047, 0.035, 0.012, 0.021],
  principal: [1, 0.45, 0.276, 0.19, 0.112, 0.083, 0.048, 0.043, 0.021, 0.019, 0.013, 0.01],
  viol: [1, 0.64, 0.45, 0.23, 0.24, 0.14, 0.15, 0.12, 0.061, 0.043, 0.051, 0.026, 0.023, 0.01],
}
const duration = score.reduce((sum, row) => sum + row[0], 0)
const registrations = new WeakMap()

function registration(c) {
  if (registrations.has(c)) return registrations.get(c)
  const waves = {}
  for (const [name, harmonics] of Object.entries(stops)) {
    const sine = new Float32Array(harmonics.length + 1)
    sine.set(harmonics, 1)
    waves[name] = c.createPeriodicWave(new Float32Array(sine.length), sine, {
      disableNormalization: true,
    })
  }
  registrations.set(c, waves)
  return waves
}

export function openOrgan(c, destination, noise, room, listener, level) {
  const waves = registration(c)
  const held = new Set(),
    nodes = []
  function connect(node, out) {
    nodes.push(node)
    if (out) node.connect(out)
    return node
  }
  function gain(amount, out) {
    const node = connect(c.createGain(), out)
    node.gain.value = amount
    return node
  }
  const volume = gain(level, destination)
  // Two finite reflection paths. Each stage combines the direct signal
  // with a quieter, delayed copy. Ten stages give 1024 arrivals per side
  // with no feedback loops or long impulse setup at the moment of a tap.
  const roomSend = gain(0.215)
  roomSend.channelCount = 1
  roomSend.channelCountMode = 'explicit'
  const paths = [0.0093, 0.0147, 0.0233, 0.0357, 0.0575, 0.0929, 0.1493, 0.2407, 0.389, 0.629]
  for (const side of [-1, 1]) {
    const pan = c.createStereoPanner ? connect(c.createStereoPanner(), volume) : null
    if (pan) pan.pan.value = side * 0.77
    const damp = connect(c.createBiquadFilter(), pan || volume)
    damp.frequency.value = 3570
    damp.Q.value = -5
    let source = connect(c.createDelay(0.065))
    source.delayTime.value = 0.042 + side * 0.0053
    roomSend.connect(source)
    for (const [i, time] of paths.entries()) {
      const delay = time * (1 + 0.046 * side * Math.sin(3.66 * i + 0.57))
      const loss = 0.89 * Math.exp(-3.6 * delay)
      const sign = (i + (side < 0 ? 1 : 0)) % 3 === 1 ? -1 : 1
      const next = gain(1 / Math.hypot(1, loss))
      const tap = connect(c.createDelay(delay + 0.002), gain(sign * loss, next))
      tap.delayTime.value = delay
      source.connect(tap)
      source.connect(next)
      source = next
    }
    source.connect(damp)
  }
  const towers = [-2, 0, 2].map((k) => {
    const out = gain(1, volume)
    out.connect(roomSend)
    const pan = c.createStereoPanner ? connect(c.createStereoPanner(), out) : null
    const filter = connect(c.createBiquadFilter(), pan || out)
    filter.type = 'lowpass'
    filter.Q.value = -4.5
    // Match the outside towers and pitch of the pipe bays in palace.js.
    return { x: room.x + k * 2.47, z: room.z - 9.48, input: filter, pan, out }
  })
  let first = true
  function locate(position) {
    const yaw = position.yaw || 0
    for (const tower of towers) {
      const dx = tower.x - position.x,
        dz = tower.z - position.z
      const radius = Math.hypot(dx, dz, 5.4)
      const behind = Math.max(0, (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / radius)
      const pan = ((Math.cos(yaw) * dx - Math.sin(yaw) * dz) * 0.93) / radius
      const intensity = Math.min(1, 10.6 / (radius + 2)) * (1 - 0.185 * behind)
      const cutoff = 7900 - 4400 * behind
      if (tower.position === pan && tower.cutoff === cutoff && tower.intensity === intensity) continue
      tower.position = pan
      tower.cutoff = cutoff
      tower.intensity = intensity
      const move = (param, x) => {
        if (first) param.value = x
        else param.setTargetAtTime(x, c.currentTime, 0.079)
      }
      if (tower.pan) move(tower.pan.pan, pan)
      move(tower.out.gain, intensity)
      move(tower.input.frequency, cutoff)
    }
    first = false
  }
  locate(listener)
  const began = c.currentTime
  let seq = 45217
  const random = () => 2 * ((seq = (seq * 16807) % 2147483647) / 2147483647) - 1
  function wind(source, tower) {
    const env = c.createGain()
    source.connect(env).connect(towers[tower].input)
    held.add(source)
    source.onended = () => {
      held.delete(source)
      source.disconnect()
      env.disconnect()
    }
    env.gain.value = 0
    return env.gain
  }
  function pipe({ rank, tower, feet }, key, t, end, weight, cents = 0) {
    const oscillator = c.createOscillator()
    const env = wind(oscillator, tower)
    oscillator.setPeriodicWave(waves[rank])
    const note = key + 12 * Math.log2(8 / feet)
    const freq = 440 * 2 ** ((note - 69) / 12)
    const attack = (note < 44 ? 0.124 : 0.059) + random() * 0.009
    const level = weight * (1 + random() * 0.025)
    const tuning = cents + Math.sin(note * 3.211 + tower) * 1.79
    oscillator.frequency.value = freq
    // Small, non-oscillating deviations as pressure recovers after attack.
    oscillator.detune.setValueAtTime(tuning - 9 + 3 * random(), t)
    oscillator.detune.linearRampToValueAtTime(tuning + 1.7, t + attack)
    oscillator.detune.linearRampToValueAtTime(tuning, end)
    env.setValueAtTime(0, t)
    env.linearRampToValueAtTime(level * 0.082, t + attack * 0.27)
    env.linearRampToValueAtTime(level, t + attack)
    env.linearRampToValueAtTime(level * 0.938, t + attack + 0.089)
    env.linearRampToValueAtTime(level * 0.912, end)
    env.exponentialRampToValueAtTime(0.00001, end + 0.19)
    oscillator.start(t)
    oscillator.stop(end + 0.2)
  }

  // Performers book their entrances on the audio clock. Keep several bars
  // ahead so drawing a new room or a busy game cannot disrupt the tempo.
  let start = began + 0.093
  let bar = 0,
    timer
  function book() {
    const [length, swell, bass, left, line] = score[bar]

    const half = (length * 58.12) / duration / 6
    const end = start + 6 * half
    const lift = bar === 19 ? 0.13 : bar % 4 === 3 ? 0.085 : 0.026
    pipe(drawknobs.pedalBourdon, bass, start, end - lift, 0.106 * swell)
    if (bar >= 8 && bar <= 16)
      pipe(drawknobs.pedalFlute, bass, start + 0.024, end - lift, 0.058 * swell, -1)
    const voices = left.length / 2
    for (let j = 0; j < voices; j++) {
      const t = start + (6 * half * j) / voices
      const release = t + (6 * half) / voices - lift
      pipe(drawknobs.leftFlute, left[j * 2], t + 0.031, release, 0.061 * swell)
      pipe(drawknobs.leftPrincipal, left[j * 2 + 1], t + 0.043, release, 0.045 * swell)
    }
    for (let k = 0; k < 6; k++) {
      const note = line[k]
      if (note <= 0) continue
      let next = k + 1
      while (next < 6 && line[next] === 0) next++
      const t = start + half * k + 0.049 + random() * 0.009
      const release = start + half * next - (next === 6 ? lift : 0.012)
      const voice = swell * (k === 0 ? 1.03 : k % 2 ? 0.94 : 1)
      pipe(bar < 4 ? drawknobs.soloFlute : drawknobs.soloPrincipal, note, t, release, 0.102 * voice)
      if (bar >= 4) pipe(drawknobs.soloViol, note, t + 0.026, release, 0.028 * voice, -4.1)
      if (bar >= 8 && bar <= 16)
        pipe(drawknobs.octaveFlute, note, t + 0.021, release, 0.029 * voice, 1.7)
      // Wind escaping the pipe mouth as the key opens.
      const chiff = c.createBufferSource()
      chiff.buffer = noise
      const air = wind(chiff, 1)
      air.setValueAtTime(0, t)
      air.linearRampToValueAtTime(0.0047 * voice, t + 0.025)
      air.exponentialRampToValueAtTime(0.00001, t + 0.124)
      chiff.start(t, 0.52 + 0.46 * random(), 0.138)
    }
    start = end
    bar++
  }
  let closed = false
  function prepare() {
    if (closed) return
    const until = typeof c.startRendering === 'function' ? Infinity : c.currentTime + 5.91
    while (bar < score.length && start < until) book()
    if (bar < score.length) timer = setTimeout(prepare, 1470)
  }
  prepare()
  const finish = began + 60
  const done = c.createConstantSource()
  done.offset.value = 0
  done.connect(volume)
  done.start(began)
  done.stop(finish)
  done.onended = () => {
    closed = true
    clearTimeout(timer)
    done.disconnect()
    for (const node of nodes) node.disconnect()
  }
  function stop(fade = 0.46) {
    if (closed) return
    closed = true
    clearTimeout(timer)
    const now = c.currentTime
    volume.gain.cancelScheduledValues(now)
    volume.gain.setTargetAtTime(0, now, fade / 7)
    const end = now + fade
    for (const node of held) node.stop(end)
    done.stop(end + 0.01)
  }
  function mix(value) {
    volume.gain.setTargetAtTime(value, c.currentTime, 0.027)
  }
  return { locate, stop, mix, finish }
}
