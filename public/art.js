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
export function textures() {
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
      c.strokeStyle = '#301e1bd0'
      c.lineWidth = 3
      for (let i = -300; i < 1100; i += 83) {
        line(c, 0, i, w, i + 332)
        line(c, 0, i, w, i - 332)
      }
      for (let x of [5, 85, 171, 251]) {
        c.lineWidth = 10
        line(c, x, 0, x, h)
      }
      for (let y of [6, 220, 531, 760]) {
        c.lineWidth = 9
        line(c, 0, y, w, y)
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
    window: windowTex(false),
    ice: windowTex(true),
    spot,
  }
}
export function sign(name) {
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
