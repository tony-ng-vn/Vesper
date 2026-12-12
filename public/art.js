import * as T from '/lib/three.module.min.js'
let seed = 27
export function rand() {
  // Park–Miller modulo 2³¹−1. Fold the high bits into the low 31 bits.
  // The product fits exactly into a JS number. This preserves every sample.
  const product = seed * 16807
  seed = (product & 0x7fffffff) + ((product / 2147483648) | 0)
  if (seed >= 2147483647) seed -= 2147483647
  return seed / 2147483647
}
const tau = Math.PI * 2
function canvas(w, h, paint) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const c = el.getContext('2d', { willReadFrequently: true })
  paint(c, w, h)
  let t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 1
  return t
}
function line(c, x, y, a, b) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a, b)
  c.stroke()
}
function circle(c, r) {
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.stroke()
}
function poly(c, r, n, off = 0) {
  c.beginPath()
  for (let i = 0; i < n; i++)
    c.lineTo(r * Math.sin(off + (i * tau) / n), r * Math.cos(off + (i * tau) / n))
  c.closePath()
  c.stroke()
}
function fleck(c, w, h, count, intensity) {
  let previous
  for (let i = 0; i < count; i++) {
    const white = rand() > 0.55
    if (previous !== white) {
      c.fillStyle = white ? '#fff' : '#000'
      previous = white
    }
    c.globalAlpha = rand() * intensity
    c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, rand() * 2)
  }
  c.globalAlpha = 1
}
export function sun(c, r, n) {
  c.save()
  for (let i = 0; i < n; i++) {
    c.beginPath()
    c.moveTo(0, -r * (i % 2 ? 0.67 : 1))
    c.lineTo(r * 0.105, -r * 0.19)
    c.lineTo(0, 0)
    c.fill()
    c.lineTo(-r * 0.105, -r * 0.19)
    c.closePath()
    c.stroke()
    c.rotate(tau / n)
  }
  c.fillStyle = '#382116'
  c.beginPath()
  c.arc(0, 0, r * 0.132, 0, tau)
  c.fill()
  c.stroke()
  c.restore()
}
// Radial opal and amber glazing. This single surface sits inside actual
// rolled ribs. Each pane has an independent gradient biased to the west.
function roofGlass() {
  return canvas(1024, 1024, (c, w) => {
    const centre = w / 2
    c.translate(centre, centre)
    const px = w / 10.88
    c.scale(px, px)
    c.fillStyle = '#40271f'
    c.beginPath()
    c.arc(0, 0, 5.28, 0, tau)
    c.fill()
    const step = tau / 24
    for (let i = 0; i < 24; i++) {
      c.rotate(step)
      const sunlight = 0.46 + 0.4 * Math.sin((i + 1.5) * step) + 0.09 * Math.cos(19 * i)
      // Lead muntins divide each section into cuttable strips of glass.
      for (const [r, R, mid] of [
        [0.15, 1.08, 0],
        [1.08, 2.47, 1],
        [2.47, 3.31, 2],
        [3.31, 4.05, 2],
        [4.05, 4.72, 2],
        [4.72, 5.235, 3],
      ]) {
        const count = mid < 2 ? 1 : 2
        for (let j = 0; j < count; j++) {
          const a = (j * step) / count,
            b = a + step / count
          const g = c.createRadialGradient(0, 0, r, 0, 0, R)
          const l = 56 + sunlight * 26 + Math.cos(i * 31 + R * 4 + j) * 3
          const glass = (shift) =>
            mid === 0 || mid === 3
              ? 'hsl(35 63% ' + (l - 18 + shift) + '%)'
              : 'hsl(' + (197 - sunlight * 19) + ' ' + (24 + sunlight * 16) + '% ' + (l + shift) + '%)'
          g.addColorStop(0, glass(-21))
          g.addColorStop(0.12, glass(-2))
          g.addColorStop(0.67, glass(0))
          g.addColorStop(1, glass(-17))
          c.fillStyle = g
          c.beginPath()
          c.arc(0, 0, R, a, b)
          c.arc(0, 0, r, b, a, true)
          c.closePath()
          c.fill()
          c.strokeStyle = '#392e2a'
          c.lineWidth = 0.018
          c.stroke()
        }
      }
      c.save()
      c.rotate(step / 2)
      c.strokeStyle = '#785533'
      c.lineWidth = 0.022
      c.beginPath()
      c.moveTo(1.1, 0)
      c.bezierCurveTo(1.75, -0.19, 2.03, -0.42, 2.35, 0)
      c.bezierCurveTo(2.03, 0.42, 1.75, 0.19, 1.1, 0)
      c.stroke()
      c.beginPath()
      c.ellipse(4.967, 0, 0.152, 0.326, 0, 0, tau)
      c.fillStyle = i % 3 ? '#744d30' : '#12413b'
      c.fill()
      c.stroke()
      c.restore()
    }
  })
}

export function textures(catalog = {}) {
  let lantern, transom, tooling
  const noise = canvas(512, 512, (c, w, h) => {
    c.fillStyle = '#808080'
    c.fillRect(0, 0, w, h)
    for (let n = 4; n <= 512; n *= 2) {
      let a = document.createElement('canvas')
      a.width = a.height = n
      let b = a.getContext('2d', { willReadFrequently: true })
      let im = b.createImageData(n, n)
      const pixels = im.data
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = pixels[i + 1] = pixels[i + 2] = rand() * 256
        pixels[i + 3] = 255
      }
      b.putImageData(im, 0, 0)
      c.globalAlpha = n === 512 ? 0.38 : 0.26
      c.drawImage(a, 0, 0, w, h)
    }
    fleck(c, w, h, 25000, 0.38)
  })
  noise.colorSpace = T.NoColorSpace
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  const floor = canvas(2048, 2048, (c, w, h) => {
    c.fillStyle = '#211e20'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        let v = Math.floor(43 + rand() * 13)
        c.fillStyle = 'rgb(' + v + ',' + (v - 1) + ',' + (v + 1) + ')'
        c.fillRect(i * 128 + 1, j * 128 + 1, 126, 126)
        c.fillStyle = '#ffffff1a'
        c.fillRect(i * 128 + 2, j * 128 + 1, 124, 1)
      }
    c.translate(1024, 1024)
    c.strokeStyle = '#ad8654'
    for (let i = 0; i < 4; i++) {
      for (let r of [177, 191, 208]) {
        c.lineWidth = r == 191 ? 5 : 2
        line(c, -r, -1024, -r, -730)
        line(c, r, -1024, r, -730)
      }
      c.rotate(tau / 4)
    }
    c.fillStyle = '#262529'
    c.beginPath()
    c.arc(0, 0, 762, 0, tau)
    c.fill()
    for (let i = 0; i < 64; i++) {
      c.lineWidth = 1.5
      c.strokeStyle = '#9f8056'
      line(c, 0, -725, 0, -611)
      c.save()
      c.translate(0, -676)
      c.scale(1, 1.7)
      poly(c, 24, 4)
      poly(c, 18, 4)
      c.restore()
      c.rotate(tau / 64)
    }
    for (let r of [770, 761, 745, 728, 719, 626, 614, 605, 551, 535, 405, 380, 368, 340]) {
      c.lineWidth = [761, 626, 535, 380].includes(r) ? 8 : 2
      circle(c, r)
    }
    c.lineWidth = 2
    for (let i = 0; i < 8; i++) {
      poly(c, 594, 4, (tau * i) / 32)
      poly(c, 585, 4, (tau * i) / 32)
    }
    for (let i = 0; i < 192; i++) {
      line(c, 0, -340, 0, i % 4 === 0 ? -366 : -349)
      c.rotate(tau / 192)
    }
    c.resetTransform()
    fleck(c, w, h, 32000, 0.2)
  })
  function banner(rgb) {
    return canvas(384, 1024, (c, w, h) => {
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(w, 0)
      c.lineTo(w, h - 138)
      c.lineTo(w / 2, h)
      c.lineTo(0, h - 138)
      c.clip()
      c.fillStyle = rgb
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#e3b571'
      c.fillStyle = '#dfae5c'
      for (let d of [13, 23, 38]) {
        c.lineWidth = d === 23 ? 5 : 2
        c.beginPath()
        c.moveTo(d, 0)
        c.lineTo(d, h - 138 - d)
        c.lineTo(w / 2, h - d * 1.7)
        c.lineTo(w - d, h - d - 138)
        c.lineTo(w - d, 0)
        c.stroke()
      }
      c.translate(w / 2, 470)
      c.lineWidth = 3
      circle(c, 119)
      circle(c, 112)
      poly(c, 140, 4)
      c.scale(0.65, 1.6)
      poly(c, 194, 4)
      poly(c, 183, 4)
      c.scale(1 / 0.65, 1 / 1.6)
      sun(c, 100, 8)
      c.resetTransform()
      fleck(c, w, h, 29000, 0.19)
      for (let x = 0; x < w; x++) {
        c.fillStyle = 'rgba(0,0,0,' + (0.22 + 0.16 * Math.sin(x / 13) + 0.11 * Math.sin(x / 8)) + ')'
        c.fillRect(x, 0, 1, h)
      }
    })
  }
  const clock = canvas(1024, 1024, (c, w, h) => {
    c.translate(512, 512)
    let grad = c.createRadialGradient(0, 0, 5, 0, 0, 509)
    grad.addColorStop(0, '#ffdd92')
    grad.addColorStop(0.18, '#c57429')
    grad.addColorStop(0.67, '#392018')
    grad.addColorStop(0.78, '#171316')
    grad.addColorStop(1, '#3b2218')
    c.fillStyle = grad
    c.beginPath()
    c.arc(0, 0, 510, 0, tau)
    c.fill()
    c.strokeStyle = '#da9046'
    c.fillStyle = '#fbca7a'
    for (let i = 0; i < 120; i++) {
      c.rotate(tau / 120)
      c.lineWidth = i % 5 ? 1 : 4
      line(c, 0, -460, 0, i % 5 ? -447 : -435)
      c.lineWidth = 2
      line(c, 0, -343, 0, -60)
    }
    c.lineWidth = 5
    c.strokeStyle = '#edac56'
    for (let r of [505, 487, 472, 462, 359, 347, 256, 245, 130]) circle(c, r)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '54px Georgia'
    for (let num of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']) {
      c.fillText(num, 0, -400)
      c.strokeStyle = '#ae692a'
      c.lineWidth = 3
      poly(c, 340, 3)
      c.rotate(tau / 12)
    }
    c.fillStyle = '#ffdd90'
    c.strokeStyle = '#392017'
    c.lineWidth = 5
    sun(c, 238, 16)
    c.resetTransform()
    fleck(c, w, h, 36000, 0.18)
  })
  function windowTex(cold) {
    return canvas(256, 768, (c, w, h) => {
      let g = c.createLinearGradient(0, 0, 0, h)
      for (let [i, v] of (cold
        ? ['#25394a', '#55778d', '#b1d5ee', '#67809f']
        : ['#6d2914', '#ff8c36', '#fff0ad', '#d56528']
      ).entries())
        g.addColorStop(i / 3, v)
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      // Hand-set diamond lights. A small change of thickness from one
      // pane to the next breaks up the reflected sky behind the lead.
      for (let j = 2; j <= 26; j++)
        for (let i = j % 2 ? 0 : 1; i <= 8; i += 2) {
          const x = i * 32,
            y = j * 41.5 - 300
          const v = Math.sin(17 * i + 51.83 * j)
          c.fillStyle = v > 0 ? '#fff5d0' : '#371c10'
          c.globalAlpha = 0.035 + 0.105 * Math.abs(v)
          c.beginPath()
          c.moveTo(x, y - 41.5)
          c.lineTo(x + 32, y)
          c.lineTo(x, y + 41.5)
          c.lineTo(x - 32, y)
          c.closePath()
          c.fill()
        }
      c.globalAlpha = 1
      for (const [offset, color, width] of [
        [2, '#ffe3a77a', 3],
        [0, '#352019d9', 2.55],
      ]) {
        c.strokeStyle = color
        c.lineWidth = width
        for (let i = -300; i < 1100; i += 83) {
          line(c, 0, i + offset, w, i + 332 + offset)
          line(c, 0, i + offset, w, i - 332 + offset)
        }
      }
      for (const [thickness, offset, color] of [
        [14, 2, '#40211354'],
        [11, 0, '#271c1a'],
        [7, 0, '#735133'],
        [4, 1, '#38261d'],
        [1, -3, '#edc484'],
      ]) {
        c.lineWidth = thickness
        c.strokeStyle = color
        for (let x of [5, 85, 171, 251]) line(c, x + offset, 0, x + offset, h)
        for (let y of [6, 220, 531, 760]) line(c, 0, y + offset, w, y + offset)
      }
      for (let x of [85, 171])
        for (let y of [220, 531]) {
          c.fillStyle = '#50341c'
          c.beginPath()
          c.arc(x, y, 8, 0, tau)
          c.fill()
          c.fillStyle = '#f0cc89'
          c.beginPath()
          c.arc(x - 2, y - 2, 3.6, 0, tau)
          c.fill()
        }
      fleck(c, w, h, 12000, 0.36)
      c.globalCompositeOperation = 'destination-in'
      c.beginPath()
      c.moveTo(0, 768)
      c.lineTo(0, 160)
      c.quadraticCurveTo(4, 70, 128, 0)
      c.quadraticCurveTo(252, 70, 256, 160)
      c.lineTo(256, 768)
      c.fill()
    })
  }
  const spot = canvas(128, 128, (c, w, h) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (let [r, o] of [
      [0, 1],
      [0.12, 0.68],
      [0.28, 0.34],
      [0.5, 0.128],
      [0.76, 0.04],
      [1, 0],
    ])
      g.addColorStop(r, 'rgba(255,255,255,' + o + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  return {
    noise,
    get wheel() {
      return (this.dial ??= wheel())
    },
    get stars() {
      return (this.sky ??= firmament())
    },
    get carpet() {
      return (this.round ??= textile(true))
    },
    get rug() {
      return (this.flat ??= textile(false))
    },
    get hearts() {
      return (this.red ??= hand('♦'))
    },
    get spades() {
      return (this.black ??= hand('♠'))
    },
    floor,
    banner: banner('#a91d1a'),
    blue: banner('#234753'),
    clock,
    get fanlight() {
      return (transom ??= fanlight())
    },
    bindings(collection) {
      return (tooling ??= bookTooling(collection, catalog))
    },
    relabel() {
      tooling?.relabel()
    },
    get lantern() {
      return (lantern ??= roofGlass())
    },
    window: windowTex(false),
    ice: windowTex(true),
    spot,
  }
}
// Directions in the house are set like enamel station plates. Keep each
// symbol on the same 64-unit die so thin strokes survive minification.
const roomDies = {
  arena: 'M8 20L16 45H48L56 20L41 30L32 10L23 30Z M18 52H46 M32 30L36 35L32 40L28 35Z',
  library:
    'M7 14Q20 8 32 18Q44 8 57 14V48Q44 42 32 52Q20 42 7 48Z M32 18V52 M15 24L24 26 M40 26L49 24 M15 34L24 36 M40 36L49 34',
  home: 'M9 53H55 M12 50V22H52V50 M7 15H57V22H7Z M32 46C15 44 29 30 29 30L33 36L39 28Q49 44 32 46Z',
  dorm: 'M32 8C-8 19 11 68 46 52Q53 49 56 41C33 52 17 26 32 8Z M45 9L48 18L57 21L48 24L45 33L42 24L33 21L42 18Z',
  kitchen: 'M10 43H54 M16 43C17 18 47 18 48 43 M27 18Q32 9 37 18 M13 51H51 M32 17V23',
  council:
    'M32 11V51 M18 52H46 M9 21Q32 14 55 21 M15 20L6 37H24L15 20 M6 37Q15 48 24 37 M49 20L40 37H58L49 20 M40 37Q49 48 58 37',
  cards: 'M32 8C22 19 3 31 14 43Q21 49 31 40L24 53H40L33 40Q43 49 50 43C61 31 42 19 32 8Z',
  bids: 'M10 50H54 M17 40V23H31V40 M31 40V14H46V40 M10 40H54 M20 9H25 M39 53V57',
  garden:
    'M32 55V27 M32 37Q10 41 8 17Q30 14 32 37Z M32 30Q32 8 55 10Q53 31 32 30Z M32 48Q36 33 52 36Q47 52 32 48Z',
  prison: 'M12 10V54 M25 10V54 M39 10V54 M52 10V54 M8 18H56 M8 46H56',
  death:
    'M14 10H50 M14 54H50 M19 10C19 31 29 24 32 32C35 40 45 33 45 54 M45 10C45 31 35 24 32 32C29 40 19 33 19 54 M25 20H39 M26 46H38',
  workshop:
    'M16 14L28 26 M42 40L54 52L49 57L37 45 M39 24L26 37C12 34 8 44 10 54L19 45L23 49L15 57C25 59 32 54 30 42L44 28C57 30 60 20 56 9L48 19L43 15L51 7Q36 6 39 24Z M9 11L12 8L21 14L15 20Z',
  tunnel:
    'M7 52V32A25 25 0 0 1 57 32V52 M16 52V32A16 16 0 0 1 48 32V52 M25 52V32A7 7 0 0 1 39 32V52 M7 52H57',
  exile: 'M10 45Q17 41 24 45T38 45T52 45 M20 53Q25 50 30 53T40 53 M32 8L13 37H32Z M38 15L51 37H38Z',
  vault: 'M36 23A13 13 0 1 1 10 23A13 13 0 1 1 36 23Z M32 32L53 53 M48 48L54 42 M41 41L47 35',
  scribe: 'M9 55L41 23 M16 46C17 16 41 8 56 8L52 24L40 27L47 31Q33 47 16 46Z M35 53H54',
  sky: 'M32 5L37 25L55 15L41 31L59 39L38 38L44 58L32 42L20 58L26 38L5 39L23 31L9 15L27 25Z',
  orangery: 'M8 51H56 M10 51V31L32 10L54 31V51 M8 31H56 M19 51V31L32 10L45 31V51 M28 51V31 M36 51V31',
  horology: 'M54 32A22 22 0 1 1 10 32A22 22 0 1 1 54 32Z M32 14V32L43 40 M23 5H41',
  mint: 'M11 20A21 9 0 1 1 53 20A21 9 0 1 1 11 20Z M11 20V43A21 9 0 0 0 53 43V20 M11 32A21 9 0 0 0 53 32',
  promenade:
    'M13 40Q32 57 51 40Z M32 40C32 14 13 13 10 28 M32 40C32 14 51 13 54 28 M32 35V10 M24 55H40 M32 48V55',
}
function enamel(room) {
  const cool = ['sky', 'death', 'tunnel', 'prison', 'exile', 'vault', 'scribe', 'horology'].includes(
    room.id,
  )
  const wine = ['arena', 'cards', 'bids', 'home', 'council'].includes(room.id)
  const face = cool ? '#233443' : wine ? '#452123' : '#183837'
  const t = canvas(832, 136, (c, w, h) => {
    const brass = c.createLinearGradient(0, 0, 0, h)
    for (const [at, tone] of [
      [0, '#ffdf96'],
      [0.18, '#c2904c'],
      [0.45, '#ffdc91'],
      [0.85, '#a06130'],
      [1, '#e3bb73'],
    ])
      brass.addColorStop(at, tone)
    c.fillStyle = brass
    c.fillRect(0, 0, w, h)
    const ground = c.createLinearGradient(0, 0, 0, h)
    ground.addColorStop(0, '#130f10')
    ground.addColorStop(0.2, face)
    ground.addColorStop(1, '#120f10')
    c.fillStyle = ground
    c.fillRect(5, 5, w - 10, h - 10)
    c.lineWidth = 2
    c.strokeStyle = brass
    c.strokeRect(11, 11, w - 22, h - 22)
    const stamp = (x) => {
      c.save()
      c.translate(x, h / 2)
      c.fillStyle = brass
      for (const r of [56, 50]) {
        c.lineWidth = r === 56 ? 5 : 2
        c.beginPath()
        c.arc(0, 0, r, 0, tau)
        c.fillStyle = ground
        c.fill()
        c.stroke()
      }
      c.restore()
    }
    stamp(76)
    stamp(w - 76)
    c.save()
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = 4.8
    c.translate(76 - 32 * 1.32, h / 2 - 32 * 1.32)
    c.scale(1.32, 1.32)
    c.strokeStyle = '#f3cb80'
    if (typeof Path2D !== 'undefined' && roomDies[room.id]) c.stroke(new Path2D(roomDies[room.id]))
    else c.strokeRect(12, 12, 40, 40)
    c.restore()
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    function lettering(text, x, size, limit, ink) {
      c.font = '700 ' + size + 'px Cinzel, Georgia, serif'
      const measure = c.measureText(text)
      const baseline =
        h / 2 +
        ((measure.actualBoundingBoxAscent || 0.72 * size) - (measure.actualBoundingBoxDescent || 0)) *
          0.5
      c.fillStyle = '#100807'
      c.fillText(text, x + 1.4, baseline + 3, limit)
      c.fillStyle = ink
      c.fillText(text, x, baseline, limit)
    }
    lettering(room.roman, w - 76, room.roman.length > 3 ? 36 : 45, 76, '#f3cb80')
    c.letterSpacing = '1.4px'
    lettering(room.name.toUpperCase(), w / 2, 67, w - 302, '#fff0c8')
    // Domed screws retain their highlight in the gilded corners.
    for (const x of [22, w - 22])
      for (const y of [22, h - 22]) {
        c.fillStyle = '#61432d'
        c.beginPath()
        c.arc(x, y + 1.5, 5, 0, tau)
        c.fill()
        c.fillStyle = '#d9ae6d'
        c.beginPath()
        c.arc(x, y - 1.5, 4.2, 0, tau)
        c.fill()
      }
  })
  t.userData.enamel = true
  return t
}

export function sign(name, room) {
  if (room) return enamel(room)
  return canvas(512, 80, (c, w, h) => {
    c.fillStyle = '#161418'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#b29159'
    c.lineWidth = 3
    c.strokeRect(4, 4, w - 8, h - 8)
    c.font = '36px Cinzel,serif'
    c.textAlign = 'center'
    c.fillStyle = '#ffe3a8'
    c.letterSpacing = '4px'
    c.fillText(name.toUpperCase(), 256, 53, 470)
  })
}

// Woven radial motifs for the dais, and a smaller flatweave for the lounge.
function textile(round) {
  return canvas(1024, 1024, (c, w, h) => {
    c.translate(512, 512)
    if (round) {
      let g = c.createRadialGradient(0, 0, 0, 0, 0, 504)
      for (let [r, color] of [
        [0, '#170f10'],
        [0.56, '#261419'],
        [0.81, '#652530'],
        [0.93, '#431a23'],
        [1, '#29191a'],
      ])
        g.addColorStop(r, color)
      c.fillStyle = g
      c.beginPath()
      c.arc(0, 0, 503, 0, tau)
      c.fill()
      c.strokeStyle = '#b3864d'
      for (const r of [316, 332, 340, 428, 439, 447, 481, 491, 497]) {
        c.lineWidth = [340, 439, 481].includes(r) ? 5 : 1.7
        circle(c, r)
      }
      for (let j = 0; j < 32; j++) {
        c.rotate(tau / 32)
        c.save()
        c.translate(0, 384)
        c.scale(0.91, 1.08)
        c.lineWidth = 1.8
        poly(c, 44, 4)
        poly(c, 36, 4)
        poly(c, 23, 8)
        c.rotate(tau / 8)
        poly(c, 13, 4)
        c.restore()
      }
      for (let j = 0; j < 192; j++) {
        c.rotate(tau / 192)
        c.lineWidth = j % 3 === 0 ? 4 : 2
        line(c, 0, 451, 0, j % 3 === 0 ? 477 : 463)
      }
    } else {
      c.fillStyle = '#81543d'
      c.fillRect(-512, -512, 1024, 1024)
      c.strokeStyle = '#c6986b'
      for (let i = 0; i < 4; i++) {
        c.lineWidth = 5
        for (const v of [494, 482, 422, 403]) line(c, -v, -v, v, -v)
        for (let k = -7; k <= 7; k++) {
          c.save()
          c.translate(k * 58, -453)
          poly(c, 23, 4)
          c.restore()
        }
        c.rotate(tau / 4)
      }
      for (let j = 0; j < 6; j++) {
        c.lineWidth = 5
        poly(c, 394 - 55 * j, 8, (j * tau) / 16)
      }
    }
    c.resetTransform()
    c.globalCompositeOperation = 'source-atop'
    for (let j = 0; j < w; j += 3) {
      c.fillStyle = '#0e081543'
      c.fillRect(j, 0, 1, h)
      c.fillRect(0, j, w, 1)
    }
    fleck(c, w, h, 18000, 0.24)
  })
}
function hand(suit) {
  return canvas(1024, 224, (c) => {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.translate(512, 15)
    for (let i = -3; i <= 3; i++) {
      c.save()
      c.translate(i * 122, 20 - i * i * 3)
      c.rotate(-i * 0.039)
      c.fillStyle = '#120d0aa0'
      c.beginPath()
      c.roundRect(-70, 2, 147, 192, 9)
      c.fill()
      c.fillStyle = '#f4ddab'
      c.beginPath()
      c.roundRect(-70, 0, 140, 183, 9)
      c.fill()
      c.strokeStyle = '#855326'
      c.lineWidth = 2
      c.strokeRect(-64, 6, 128, 171)
      c.fillStyle = suit === '♦' ? '#8f2027' : '#211c22'
      c.font = 'bold 33px serif'
      c.fillText(i + 4, -45, 29)
      c.font = '24px serif'
      c.fillText(suit, -45, 55)
      const pips = [
        [4],
        [1, 7],
        [1, 4, 7],
        [0, 2, 6, 8],
        [0, 2, 4, 6, 8],
        [0, 2, 3, 5, 6, 8],
        [0, 2, 3, 4, 5, 6, 8],
      ][i + 3]
      c.font = pips.length === 1 ? 'bold 53px serif' : 'bold 27px serif'
      for (const pip of pips)
        c.fillText(suit, ((pip % 3) - 1) * 24, 93 + (Math.floor(pip / 3) - 1) * 33)
      c.strokeStyle = '#c59c53'
      c.lineWidth = 1.5
      for (const [x, y] of [
        [-52, 151],
        [52, 26],
      ]) {
        c.beginPath()
        c.moveTo(x, y - 10)
        c.lineTo(x + 6, y)
        c.lineTo(x, y + 10)
        c.lineTo(x - 6, y)
        c.closePath()
        c.stroke()
      }
      c.font = 'bold 33px serif'
      c.fillText(i + 4, 45, 154)
      c.restore()
    }
  })
}
function wheel() {
  return canvas(512, 512, (c) => {
    c.translate(256, 256)
    c.fillStyle = '#1b1b20'
    c.beginPath()
    c.arc(0, 0, 255, 0, tau)
    c.fill()
    c.strokeStyle = '#d9a75c'
    c.lineWidth = 4
    c.fillStyle = '#fbdd9c'
    for (let r of [109, 118, 180, 237, 248]) circle(c, r)
    c.font = 'bold 58px Georgia'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let j = 0; j < 10; j++) {
      c.fillText(j, 0, -151)
      c.rotate(-tau / 10)
    }
    for (let j = 0; j < 50; j++) {
      line(c, 0, -230, 0, j % 5 ? -218 : -191)
      c.rotate(tau / 50)
    }
    c.lineWidth = 6
    poly(c, 88, 4)
    poly(c, 68, 4)
    sun(c, 58, 8)
  })
}
function firmament() {
  return canvas(1024, 1024, (c, w, h) => {
    const g = c.createRadialGradient(512, 512, 12, 512, 512, 701)
    g.addColorStop(0, '#112030')
    g.addColorStop(1, '#040711')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#f8feff'
    for (let i = 0; i < 1600; i++) {
      c.globalAlpha = rand() * 0.74 + 0.26
      const x = rand() * 1024,
        y = rand() * 1024
      const d = rand() * 1.94
      c.fillRect(x, y, d, d)
      if (i % 17 === 0) {
        c.fillRect(x - 4, y, 9, 1)
        c.fillRect(x, y - 4, 1, 9)
      }
    }
    c.translate(512, 512)
    c.strokeStyle = '#986d39'
    c.globalAlpha = 0.9
    for (let r of [126, 144, 283, 342, 438, 448]) circle(c, r)
    for (let i = 0; i < 48; i++) {
      c.rotate(tau / 48)
      line(c, 0, 438, 0, i % 4 === 0 ? 354 : 407)
      if (i % 4 === 0) poly(c, 342, 3)
    }
  })
}

// Leaded fanlight over the ground-floor archive. The glasswork stays neutral
// so a single draw and texture can carry four room-specific tints.
function fanlight() {
  return canvas(768, 384, (c, w, h) => {
    c.translate(w / 2, h)
    const g = c.createRadialGradient(0, 0, 19, 0, -12, 374)
    for (const [u, v] of [
      [0, '#ffdda3'],
      [0.28, '#e4cc9d'],
      [0.67, '#9f9890'],
      [0.93, '#c9aa73'],
      [1, '#453021'],
    ])
      g.addColorStop(u, v)
    c.fillStyle = g
    c.beginPath()
    c.arc(0, 0, 384, Math.PI, tau)
    c.fill()
    c.clip()
    for (let j = 0; j < 8; j++) {
      c.save()
      c.rotate(((j - 3.5) * tau) / 16)
      c.strokeStyle = '#251f1c'
      c.lineWidth = 4
      c.fillStyle = j % 2 ? '#231c1729' : '#fff5dd30'
      c.beginPath()
      c.moveTo(0, -70)
      c.bezierCurveTo(-42, -173, -57, -263, 0, -312)
      c.bezierCurveTo(57, -263, 42, -173, 0, -70)
      c.closePath()
      c.fill()
      c.stroke()
      c.fillStyle = '#26202ac5'
      c.beginPath()
      c.moveTo(0, -185)
      c.lineTo(13, -225)
      c.lineTo(0, -264)
      c.lineTo(-13, -225)
      c.closePath()
      c.fill()
      for (const dir of [-1, 1]) {
        line(c, dir * 28, -322, dir * 51, -358)
        line(c, 0, -324, dir * 26, -353)
      }
      c.restore()
    }
    for (const r of [78, 91, 315, 323, 361, 367, 378]) {
      c.strokeStyle = '#312421'
      c.lineWidth = r === 378 ? 14 : 5
      circle(c, r)
    }
  })
}
// One sheet of decorative bindings and inventory plates. The left-to-right
// volumes match the physical shelves. Case labels use the live catalogue
// where available and retain their room and volume number while offline.
function bookTooling(collection, catalog) {
  let state = 651
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const albums = [
    'I',
    'II',
    'III',
    'IV',
    'V',
    'VI',
    'VII',
    'VIII',
    'IX',
    'X',
    'XI',
    'XII',
    'XIII',
    'XIV',
    'XV',
    'XVI',
  ]
  const sheet = canvas(1024, 1024, (c, w, h) => {
    for (let i = 0; i < 16; i++) {
      c.save()
      c.translate((i % 8) * 128, Math.floor(i / 8) * 320)
      c.beginPath()
      c.rect(0, 0, 128, 320)
      c.clip()
      // Glazed calfskin, rubbed edges and a rounded shoulder.
      const edge = c.createLinearGradient(0, 0, 128, 0)
      for (const [u, v] of [
        [0, '#100804e1'],
        [0.06, '#2f0f0678'],
        [0.16, '#f4af642e'],
        [0.29, '#ffeabe12'],
        [0.62, '#1e121000'],
        [0.88, '#16080045'],
        [1, '#180906cf'],
      ])
        edge.addColorStop(u, v)
      c.fillStyle = edge
      c.fillRect(0, 0, 128, 320)
      const shadow = c.createLinearGradient(0, 0, 0, 320)
      shadow.addColorStop(0, '#190d086b')
      shadow.addColorStop(0.2, '#270a0405')
      shadow.addColorStop(0.77, '#130b1000')
      shadow.addColorStop(1, '#0a050491')
      c.fillStyle = shadow
      c.fillRect(0, 0, 128, 320)
      const foil = c.createLinearGradient(4, 64, 124, 144)
      for (const [p, v] of [
        [0, '#845431'],
        [0.27, '#dbc080'],
        [0.52, '#f4d29a'],
        [1, '#976434'],
      ])
        foil.addColorStop(p, v)
      c.lineWidth = 1.7
      c.strokeStyle = foil
      const mount = i % 3 === 0 ? 62 : 79
      c.fillStyle = '#160a086b'
      c.fillRect(12, mount, 104, 99)
      c.strokeRect(15, mount + 3, 98, 93)
      c.strokeRect(20, mount + 8, 88, 83)
      for (const y of [22, mount - 9, mount + 108, 269, 294]) {
        c.fillStyle = '#1d0f094c'
        c.fillRect(4, y, 120, 9)
        line(c, 5, y, 123, y)
        line(c, 5, y - 5, 123, y - 5)
      }
      c.textAlign = 'center'
      c.font = 'bold 28px Georgia,serif'
      c.fillStyle = foil
      c.fillText(albums[i], 64, mount + 56, 68)
      c.lineWidth = 1.2
      for (const y of [mount + 24, mount + 73]) line(c, 48, y, 80, y)
      c.save()
      c.translate(64, 224)
      c.lineWidth = 2.4
      poly(c, 22, [4, 6, 8, 5][i % 4], Math.PI / 4)
      poly(c, 12, [4, 5, 8, 6][i % 4])
      c.restore()
      // Vary the edge wear by binding. This local generator must not
      // advance the seed used by procedural geometry and the paintings.
      for (let p = 0; p < 410; p++) {
        c.fillStyle = p % 3 ? '#32160539' : '#edc28433'
        c.fillRect(4 + next() * 120, next() * 320, next() * 2.3 + 0.5, next() * 4)
      }
      c.restore()
    }
  })
  const c = sheet.image.getContext('2d')
  function labels() {
    c.clearRect(0, 640, 1024, 384)
    c.textAlign = 'center'
    for (const [wall, r] of collection.entries()) {
      for (let j = 0; j < r.games.length; j++) {
        c.save()
        c.translate((j % 2) * 512, 640 + wall * 96 + Math.floor(j / 2) * 32)
        c.font = 'bold 25px Georgia,serif'
        c.fillStyle = '#f2d59c'
        const game = catalog[r.games[j]]?.name || r.name
        c.fillText(
          r.roman + ' · ' + String(j + 1).padStart(2, '0') + '    ' + game.toUpperCase(),
          256,
          25,
          474,
        )
        c.restore()
      }
    }
    sheet.needsUpdate = true
  }
  labels()
  sheet.relabel = labels
  sheet.anisotropy = 4
  return sheet
}
