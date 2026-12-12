// Short, original mono gestures. Synthesize once on first use, then share the
// sample across guests. Contact times match the poses in cast.js.
const gestures = {
  // Duration, dry peak, horizontal travel, rate tolerance
  sit: [1.2, 0.136, -0.064, 0.023],
  rise: [0.91, 0.103, 0.078, 0.033],
  wave: [1.77, 0.082, 0.19, 0.035],
  nod: [0.81, 0.05, 0.013, 0.039],
  bow: [1.88, 0.081, 0.052, 0.023],
  clap: [1.94, 0.186, 0.032, 0.007],
  toast: [2.09, 0.093, 0.13, 0.013],
  serve: [1.13, 0.116, 0.15, 0.039],
  sip: [2.1, 0.064, 0.069, 0.015],
  eat: [1.89, 0.103, 0.065, 0.017],
  returnCup: [1.35, 0.143, 0.161, 0.038],
}

export function makeFoley(c) {
  const cache = new Map()
  return (name, soft = false) => {
    if (!Object.hasOwn(gestures, name)) return
    const key = soft ? name + ':soft' : name
    if (!cache.has(key)) {
      const [length, peak, travel, tolerance] = gestures[name]
      const sr = 24000
      const sample = c.createBuffer(1, Math.ceil(length * sr), sr)
      synth(key, sample.getChannelData(0), sr)
      cache.set(key, { sample, peak, travel, tolerance })
    }
    return cache.get(key)
  }
}

function synth(name, data, sr) {
  let seed = 14093
  const random = () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return seed / 2147483648
  }
  const tau = (2 * Math.PI) / sr
  // A damped mode of wood, ceramic, glass or a small bubble of air.
  function mode(at, hz, volume, seconds, glide = 1, attack = 0.0011) {
    const from = Math.round(at * sr),
      n = Math.min(data.length - from, Math.floor(seconds * sr))
    const loss = Math.exp(-6.9 / n),
      step = hz * tau
    let phase = 0
    for (let i = 0; i < n; i++) {
      data[from + i] += Math.sin(phase) * volume * Math.min(1, i / (attack * sr))
      volume *= loss
      phase += step * (1 + ((glide - 1) * i) / n)
    }
  }
  // Resonant band of friction, with a soft cloth envelope or impact onset.
  function grain(at, hz, volume, seconds, q = 0.77, rise = 0.21) {
    const from = Math.round(at * sr),
      n = Math.min(data.length - from, Math.floor(seconds * sr))
    const alpha = Math.sin(tau * hz) / (2 * q),
      k = 1 / (1 + alpha)
    const b = alpha * k,
      a1 = 2 * Math.cos(tau * hz) * k,
      a2 = (alpha - 1) * k
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0
    for (let i = 0; i < n; i++) {
      const x = random()
      const y = b * (x - x2) + a1 * y1 + a2 * y2
      const t = i / n
      const e = t < rise ? t / rise : (1 - t) / (1 - rise)
      data[from + i] += volume * y * e * e
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
    }
  }
  function silk(t, length, amp, hz = 1900) {
    grain(t, hz, amp, length, 1.07, 0.42)
    grain(t + 0.023, hz * 2.4, amp * 0.39, length * 0.8, 0.69, 0.36)
    grain(t + 0.037, hz * 0.35, amp * 1.26, length * 0.91, 0.89, 0.51)
  }
  function oak(t, gain, pitch = 1) {
    grain(t, 1250, gain * 0.47, 0.063, 0.61, 0.028)
    mode(t, 112 * pitch, 0.72 * gain, 0.181, 0.83)
    mode(t, 202 * pitch, 0.49 * gain, 0.117)
    mode(t, 379 * pitch, 0.23 * gain, 0.091)
  }
  function china(t, gain, pitch = 1) {
    grain(t, 3400, gain * 0.39, 0.028, 0.67, 0.051)
    mode(t, 884 * pitch, 0.66 * gain, 0.54)
    mode(t, 896 * pitch, 0.23 * gain, 0.38)
    mode(t, 2271 * pitch, 0.36 * gain, 0.29)
    mode(t, 4197 * pitch, 0.11 * gain, 0.22)
  }
  function water(t, length, gain) {
    grain(t, 970, gain * 0.5, length, 1.1, 0.33)
    for (let at = t; at < t + length; at += 0.022 + 0.013 * random()) {
      const x = (at - t) / length
      mode(
        at,
        515 + 191 * random() + 550 * x,
        gain * (0.24 + 0.13 * random()) * Math.sin(x * Math.PI),
        0.068,
        1.63,
      )
    }
  }
  switch (name) {
    case 'sit:soft':
      // Upholstery gives under the guest at the same instant as the
      // chair frame in the standard animation, with no hard scrape.
      silk(0.017, 0.59, 0.52, 1460)
      grain(0.43, 251, 0.52, 0.39, 1.32, 0.45)
      mode(0.612, 103, 0.38, 0.24, 0.64, 0.024)
      grain(0.618, 441, 0.49, 0.33, 0.8, 0.18)
      silk(0.699, 0.43, 0.34, 1120)
      break
    case 'rise:soft':
      silk(0.02, 0.5, 0.63, 1110)
      grain(0.076, 232, 0.5, 0.43, 0.95, 0.22)
      mode(0.09, 117, 0.15, 0.24, 1.5, 0.038)
      silk(0.354, 0.54, 0.42, 1640)
      break
    case 'sit':
      silk(0.017, 0.59, 0.52, 1460)
      grain(0.26, 376, 0.53, 0.36, 2.7, 0.61)
      oak(0.612, 0.95, 0.84)
      oak(0.651, 0.37, 0.92)
      grain(0.618, 485, 0.39, 0.26, 1.6, 0.19)
      mode(0.674, 222, 0.14, 0.32, 0.61, 0.037)
      silk(0.699, 0.43, 0.34, 1190)
      break
    case 'rise':
      oak(0.055, 0.62, 0.82)
      mode(0.098, 175, 0.19, 0.35, 1.64, 0.038)
      silk(0.055, 0.6, 0.55, 1640)
      grain(0.214, 471, 0.54, 0.32, 1.7, 0.35)
      grain(0.43, 1289, 0.49, 0.28, 0.91, 0.39)
      oak(0.52, 0.37, 1.03)
      break
    case 'wave':
      silk(0.017, 0.44, 0.83, 1709)
      for (let i = 0; i < 4; i++)
        silk(0.36 + i * 0.242, 0.31, i % 2 ? 0.66 : 0.84, 2010 + random() * 470)
      silk(1.272, 0.45, 0.56, 1557)
      break
    case 'nod':
      silk(0.028, 0.293, 0.88, 2150)
      grain(0.199, 2963, 0.33, 0.054, 0.84, 0.06)
      mode(0.201, 918, 0.14, 0.085)
      silk(0.319, 0.409, 0.63, 1460)
      break
    case 'bow':
      silk(0.014, 0.71, 0.97, 1380)
      silk(0.164, 0.51, 0.49, 2430)
      grain(0.461, 2062, 0.29, 0.077, 1.9, 0.09)
      mode(0.47, 751, 0.13, 0.12)
      silk(0.945, 0.692, 0.93, 1270)
      silk(1.228, 0.56, 0.41, 1986)
      break
    case 'clap':
      silk(0.05, 0.4, 0.17)
      for (const [i, t] of [0.54, 0.92, 1.3, 1.68].entries()) {
        const strength = [0.85, 1, 0.88, 0.71][i]
        const hz = 819 + 119 * random()
        grain(t, hz, strength, 0.068, 0.78, 0.017)
        grain(t + 0.001, 2330 + 290 * random(), strength * 0.66, 0.049, 0.58, 0.026)
        grain(t + 0.004, 3820, strength * 0.63, 0.027, 0.72, 0.036)
        grain(t + 0.009, 1255, strength * 0.51, 0.077, 0.81, 0.021)
        mode(t, hz * 0.57, strength * 0.29, 0.061, 0.7, 0.0006)
        grain(t + 0.026, 1680, strength * 0.13, 0.12, 1.37, 0.056)
      }
      break
    case 'toast':
      silk(0.029, 0.47, 0.25)
      grain(0.712, 2600, 0.36, 0.051, 1.35, 0.022)
      mode(0.712, 1078, 0.57, 1.275)
      mode(0.713, 1084, 0.28, 1.064)
      mode(0.717, 2911, 0.179, 0.54)
      mode(0.741, 1354, 0.48, 0.946)
      mode(0.742, 3406, 0.08, 0.46)
      silk(1.528, 0.51, 0.19)
      break
    case 'serve:soft':
      // A paper liner and a small plate for the cake.
      silk(0.015, 0.36, 0.43)
      grain(0.097, 1720, 0.41, 0.22, 0.8, 0.16)
      china(0.14, 0.32, 0.75)
      grain(0.19, 3910, 0.26, 0.092, 0.81)
      silk(0.53, 0.42, 0.26, 1607)
      break
    case 'returnCup:soft':
      silk(0.017, 0.31, 0.43)
      grain(0.28, 1370, 0.51, 0.173, 0.6, 0.25)
      oak(0.326, 0.41, 1.28)
      china(0.331, 0.3, 0.76)
      grain(0.384, 3800, 0.21, 0.118, 0.9)
      break
    case 'serve':
      silk(0.015, 0.36, 0.43)
      grain(0.103, 1200, 0.38, 0.156, 0.86, 0.18)
      china(0.14, 0.52)
      china(0.192, 0.29, 1.14)
      water(0.255, 0.376, 0.61)
      silk(0.53, 0.45, 0.31, 1607)
      break
    case 'sip':
      silk(0.083, 0.56, 0.51, 1561)
      china(0.711, 0.148, 0.93)
      water(0.79, 0.449, 0.57)
      grain(1.284, 661, 0.21, 0.232, 1.37)
      mode(1.526, 181, 0.21, 0.183, 0.73, 0.03)
      silk(1.559, 0.48, 0.38, 1722)
      break
    case 'eat':
      silk(0.14, 0.58, 0.28)
      for (const [t, gain] of [
        [1.04, 1],
        [1.091, 0.64],
        [1.232, 0.39],
      ]) {
        grain(t, 1348, gain, 0.041, 0.94, 0.03)
        for (let j = 0; j < 7; j++) {
          const at = t + 0.009 * j + 0.004 * random()
          grain(
            at,
            3110 + 1390 * random(),
            gain * (0.52 + 0.21 * random()),
            0.018 + 0.009 * random(),
            1.7,
            0.082,
          )
          mode(at, 380 + 220 * random(), gain * 0.088, 0.038, 0.82)
        }
      }
      silk(1.399, 0.45, 0.23)
      break
    case 'returnCup':
      silk(0.011, 0.32, 0.44)
      oak(0.326, 0.65, 1.21)
      china(0.328, 0.64, 0.87)
      china(0.381, 0.43, 1.09)
      china(0.406, 0.11, 1.09)
      grain(0.473, 1581, 0.21, 0.33, 0.63)
      break
  }
  let max = 0.001
  for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i]))
  for (let i = 0; i < data.length; i++) data[i] /= max
}
