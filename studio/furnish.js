// Original leaded glass, enamel and silk patterns for the Vesper house.
// Recreate with node studio/furnish.js. No browser-time canvas work.
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync, mkdirSync } from 'node:fs'
const dir = 'public/materials'
mkdirSync(dir, { recursive: true })
const pi = Math.PI,
  tau = pi * 2
let seed = 47281
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
function surface(name, w, h, paint, grain = 9) {
  const canvas = createCanvas(w, h)
  const c = canvas.getContext('2d')
  c.lineJoin = 'round'
  c.lineCap = 'round'
  paint(c, w, h)
  const p = c.getImageData(0, 0, w, h)
  for (let i = 0; i < p.data.length; i += 4) {
    const d = (rnd() - 0.5) * grain
    for (let k = 0; k < 3; k++) p.data[i + k] += d
  }
  c.putImageData(p, 0, 0)
  writeFileSync(dir + '/furnish-' + name + '.webp', canvas.toBuffer('image/webp', 84))
}
function path(c, stroke, weight, fill, trace) {
  c.beginPath()
  trace()
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.lineWidth = weight
    c.strokeStyle = stroke
    c.stroke()
  }
}
function line(c, x, y, u, v, col, l = 1) {
  path(c, col, l, null, () => {
    c.moveTo(x, y)
    c.lineTo(u, v)
  })
}
function circle(c, x, y, r, outline, l, col) {
  path(c, outline, l, col, () => c.arc(x, y, r, 0, tau))
}
function diamond(c, x, y, w, h, outline, l, col) {
  path(c, outline, l, col, () => {
    c.moveTo(x - w, y)
    c.lineTo(x, y - h)
    c.lineTo(x + w, y)
    c.lineTo(x, y + h)
    c.closePath()
  })
}
function rot(c, x, y, a, render) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  render()
  c.restore()
}
function leaf(c, x, y, angle, w, h, outline, l, col) {
  rot(c, x, y, angle, () => {
    path(c, outline, l, col, () => {
      c.moveTo(0, 0)
      c.bezierCurveTo(-w, -h * 0.28, -w * 0.5, -h * 0.73, 0, -h)
      c.bezierCurveTo(w * 0.76, -h * 0.69, w * 0.83, -h * 0.34, 0, 0)
      c.closePath()
    })
  })
}
function glaze(c, x, y, rad, colors) {
  const g = c.createRadialGradient(x, y, 1, x, y, rad)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
function grad(c, x, y, u, v, colors) {
  const g = c.createLinearGradient(x, y, u, v)
  colors.forEach((q, i) => g.addColorStop(i / (colors.length - 1), q))
  return g
}
// Small uneven shifts of value break the rows into separate sheets of glass.
const palette = {
  honey: [
    '#fff9de',
    '#ffe4a2',
    '#e5ac6f',
    '#573923',
    '#564832',
    '#406549',
    '#a0ac5b',
    '#da7833',
    '#a75229',
  ],
  dusk: [
    '#fff5cd',
    '#8dc5d3',
    '#61799e',
    '#212245',
    '#202237',
    '#28626b',
    '#62aaaf',
    '#8ebdd5',
    '#bf9353',
  ],
  thyme: [
    '#fcf3c8',
    '#ebc079',
    '#a4c7af',
    '#254744',
    '#383932',
    '#324b45',
    '#50826d',
    '#c36d35',
    '#95642e',
  ],
}
for (const [name, colors] of Object.entries(palette)) {
  surface(
    name,
    576,
    416,
    (c, w, h) => {
      const [pearl, sun, haze, edge, lead, g1, g2, g3, g4] = colors
      c.fillStyle = glaze(c, w * 0.51, h * 0.46, w * 0.63, [pearl, sun, haze, edge])
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 1200; i++) {
        c.fillStyle = rnd() > 0.5 ? '#69552a09' : '#fff9ca0c'
        c.beginPath()
        c.ellipse(rnd() * w, rnd() * h, rnd() * 11, rnd() * 30, rnd() * pi, 0, tau)
        c.fill()
      }
      for (let x = -16; x < w + 48; x += 48)
        for (let y = -5; y < h + 40; y += 60) {
          diamond(c, x, y, 24, 30, lead + '97', 1.55, rnd() > 0.4 ? '#fff9bf12' : '#2310250b')
        }
      for (let j = 0; j < 4; j++) {
        c.strokeStyle = [lead, g4, lead, lead][j]
        c.lineWidth = [7, 5, 2, 2][j]
        const k = [6, 12, 19, 28][j]
        c.strokeRect(k, k, w - k * 2, h - k * 2)
      }
      for (const x of [24, w - 24])
        for (const y of [24, h - 24]) {
          diamond(c, x, y, 16, 16, lead, 2.5, g1)
          circle(c, x, y, 5, lead, 1.8, pearl)
        }
      for (let s of [-1, 1]) {
        c.save()
        if (s < 0) {
          c.translate(w, 0)
          c.scale(-1, 1)
        }
        // A copper branch rises out of the sill. Thrush berries and magnolia buds
        // are separate glass cuts, with a bed of lead round each.
        for (let p = 0; p < 3; p++) {
          const x = 36 + 27 * p,
            y = h - 24
          const dx = 44 + p * 56,
            dy = -172 + p * 55
          const stem = () => {
            c.moveTo(x, y)
            c.quadraticCurveTo(x + 18 + p * 26, y + dy * 0.82, x + dx, y + dy)
          }
          path(c, lead, 6, null, stem)
          path(c, g4, 2, null, stem)
          for (let k = 0; k < 4; k++) {
            const t = 0.13 + k * 0.197,
              u = x + t * (2 * (1 - t) * (18 + p * 26) + t * dx),
              v = y + dy * t * (2 * (1 - t) * 0.82 + t)
            leaf(
              c,
              u,
              v,
              (k % 2 ? 1.13 : -0.24) + p * 0.32,
              10 + rnd() * 5,
              30 + rnd() * 30,
              lead,
              2,
              k % 2 ? g2 : g1,
            )
            if (k % 2) circle(c, u - 2, v - 4, 5 + rnd() * 4, lead, 1.9, g3)
          }
          for (let j = -2; j <= 2; j++)
            leaf(
              c,
              x + dx,
              y + dy,
              0.28 * j + 0.45,
              12,
              27 + 5 * Math.cos(j),
              lead,
              1.8,
              j % 2 ? g3 : sun,
            )
          circle(c, x + dx, y + dy, 6, lead, 2, g4)
        }
        path(c, lead, 4, null, () => {
          c.moveTo(24, 220)
          c.bezierCurveTo(81, 124, 95, 57, 221, 25)
        })
        for (let j = 0; j < 8; j++) {
          const t = j / 8,
            u = 30 + 158 * t + 34 * t * t,
            v = 210 - 291 * t + 107 * t * t
          leaf(c, u, v, j % 2 ? 1.61 : -0.21, 9, 31, lead, 1.7, j % 2 ? g2 : g1)
          circle(c, u, v, 5, lead, 1.4, j % 3 ? sun : g3)
        }
        c.restore()
      }
      const m = w / 2
      circle(c, m, 140, 71, lead, 3.5, haze)
      circle(c, m, 140, 63, lead, 2.5, sun)
      for (let n = 0; n < 16; n++)
        rot(c, m, 140, (n * tau) / 16, () => diamond(c, 0, -48, 7, 15, lead, 2, n % 2 ? g2 : g3))
      circle(c, m, 140, 32, lead, 3, pearl)
      if (name === 'dusk') {
        circle(c, m + 8, 136, 26, null, 0, '#597094')
        for (let j = 0; j < 28; j++)
          diamond(c, 82 + rnd() * 376, 45 + rnd() * 290, 1.8, 3.4, '#fffcd7', 0.5, '#fffed6')
      } else {
        for (let n = 0; n < 10; n++)
          rot(c, m, 140, (n * tau) / 10, () => leaf(c, 0, 0, 0, 7, 28, lead, 1.6, n % 2 ? g3 : pearl))
        circle(c, m, 140, 9, lead, 2, g1)
      }
    },
    15,
  )
}
// Enamel rose. Geometry has a stepped bezel and structural ribs over the glass.
surface(
  'oriel',
  832,
  832,
  (c, w, h) => {
    c.translate(w / 2, h / 2)
    const rim = '#422c1b'
    circle(c, 0, 0, 415, rim, 4, glaze(c, 0, 0, 410, ['#fff7cc', '#c2cbb1', '#658d82', '#183938']))
    for (let i = 0; i < 48; i++)
      rot(c, 0, 0, (i * tau) / 48, () => {
        line(c, 0, -99, 0, -414, rim, 3)
        diamond(c, 0, -378, 17, 29, rim, 2.5, i % 2 ? '#ddaa65' : '#e8d890')
        for (const j of [274, 321]) circle(c, 0, -j, 7, rim, 2, '#edbc69')
        if (i % 2) return
        path(c, rim, 4, i % 4 ? '#9fb68c' : '#b9cec1', () => {
          c.moveTo(0, -100)
          c.quadraticCurveTo(-45, -203, 0, -284)
          c.quadraticCurveTo(45, -203, 0, -100)
        })
        diamond(c, 0, -195, 13, 62, rim, 2, '#638e83')
        circle(c, 0, -194, 8, rim, 2, '#f9e699')
        rot(c, 0, 0, tau / 48, () => diamond(c, 0, -310, 33, 45, rim, 4, '#42786f'))
      })
    for (const r of [80, 95, 103, 346, 352, 400, 410]) circle(c, 0, 0, r, rim, 4)
    circle(c, 0, 0, 79, rim, 2, '#d89b45')
    for (let i = 0; i < 12; i++)
      rot(c, 0, 0, (i * tau) / 12, () => leaf(c, 0, 0, 0, 15, 75, rim, 2, '#fff4b6'))
    circle(c, 0, 0, 24, rim, 2, '#2e634e')
  },
  19,
)
// Book room wool runner. Slight colour variations are picked from the same dye lot.
surface(
  'runner',
  448,
  1536,
  (c, w, h) => {
    c.fillStyle = '#652b22'
    c.fillRect(0, 0, w, h)
    for (let n = 0; n < 4500; n++) {
      c.fillStyle = n % 2 ? '#ffeeaa0d' : '#00000013'
      c.fillRect(rnd() * w, rnd() * h, rnd() * 11, rnd() * 2)
    }
    const rim = '#be9456',
      shade = '#3d201c',
      ink = '#253b38'
    for (const n of [5, 14, 37, 43, 51]) {
      c.lineWidth = n === 14 ? 6 : 3
      c.strokeStyle = n === 14 ? ink : rim
      c.strokeRect(n, n, w - n * 2, h - n * 2)
    }
    for (const s of [25, w - 25])
      for (let i = 0; i < 60; i++) diamond(c, s, 28 + i * 25, 7.5, 9, rim, 1.6, ink)
    for (const s of [25, h - 25])
      for (let i = 0; i < 15; i++) diamond(c, 49 + 25 * i, s, 8, 7.5, rim, 1.6, ink)
    for (let y = 120; y < h - 76; y += 35)
      for (let x = 84; x < w - 61; x += 35) diamond(c, x, y, 3, 5, '#9b5032', 2, shade)
    for (let j = -2; j <= 2; j++) {
      const y = h / 2 + j * 279
      for (let r of [1, 0.87, 0.61])
        diamond(
          c,
          w / 2,
          y,
          162 * r,
          133 * r,
          r === 0.87 ? shade : rim,
          r === 0.87 ? 5 : 2,
          r === 1 ? ink : '#6f3524',
        )
      for (let k = 0; k < 8; k++)
        rot(c, w / 2, y, (k * tau) / 8, () => {
          diamond(c, 0, -48, 12, 36, rim, 1.8, ink)
          circle(c, 0, -29, 5, shade, 1, rim)
        })
      for (let s of [-1, 1])
        for (let t of [-1, 1]) diamond(c, 224 + s * 119, y + t * 97, 21, 30, rim, 2, ink)
    }
  },
  29,
)
// Marquetry. The relief on each panel is an inset, bounded by solid stiles.
surface(
  'iris',
  336,
  616,
  (c, w, h) => {
    const edge = '#162322',
      gold = '#be9153',
      ivory = '#ead299'
    c.fillStyle = grad(c, 0, 0, w, h, ['#113733', '#2d5750', '#16302f'])
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 340; i++) line(c, i, 0, i + rnd() * 6, h, i % 2 ? '#0b231e35' : '#b3b79c15', 1)
    c.translate(w / 2, h / 2)
    for (let i of [0, 1, 2]) {
      c.lineWidth = 2 + i * 0.8
      c.strokeStyle = i === 1 ? edge : gold
      c.strokeRect(-w / 2 + 9 + 6 * i, -h / 2 + 9 + 6 * i, w - 18 - 12 * i, h - 18 - 12 * i)
    }
    for (let s of [-1, 1])
      for (let t of [-1, 1]) {
        const x = (w / 2 - 36) * s,
          y = (h / 2 - 36) * t
        diamond(c, x, y, 11, 11, gold, 2, edge)
        line(c, x, y, x, 165 * t, gold, 1.8)
        line(c, x, y, 52 * s, y, gold, 1.8)
      }
    for (let r of [98, 103, 111]) circle(c, 0, -64, r, gold, 1.9)
    for (let i = 0; i < 24; i++)
      rot(c, 0, -64, (i * tau) / 24, () => {
        diamond(c, 0, -81, 6, 17, gold, 1.8, i % 2 ? edge : '#508072')
        if (i % 2 === 0) diamond(c, 0, -149, 10, 19, gold, 2, edge)
      })
    for (let s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      for (let j = 0; j < 5; j++) {
        leaf(c, 0, 173 + j * 9, 0.21 + j * 0.22, 11, 141 - j * 11, gold, 2.2, j % 2 ? edge : '#488673')
        leaf(c, 0, 173 + j * 9, 0.21 + j * 0.22, 2.3, 111 - j * 11, null, 0, gold)
      }
      c.restore()
    }
    line(c, 0, 220, 0, -23, gold, 5)
    for (let n = 0; n < 9; n++)
      rot(c, 0, -64, (n * tau) / 9, () =>
        leaf(c, 0, 0, 0, 13, 62, gold, 2.1, n % 3 === 0 ? ivory : '#c0a262'),
      )
    circle(c, 0, -64, 19, edge, 3, gold)
    circle(c, 0, -64, 12, gold, 3, edge)
    diamond(c, 0, 184, 18, 56, gold, 2, edge)
    diamond(c, 0, 184, 6, 27, ivory, 2, ivory)
  },
  13,
)
// Gilt tooling leaves the underlying leather visible. The shader colours
// each cover separately. No book label is baked into a puzzle or menu.
surface(
  'spine',
  128,
  512,
  (c, w, h) => {
    const gold = '#bf8f4e',
      lit = '#edcd7a',
      dark = '#180c078d'
    c.fillStyle = grad(c, 0, 0, w, 0, ['#1909029a', '#c790331a', '#ffcc760f', '#09040358'])
    c.fillRect(0, 0, w, h)
    for (const y of [34, 76, 193, 373, 417, 479]) {
      c.fillStyle = '#0b080449'
      c.fillRect(0, y - 6, w, 13)
      line(c, 6, y, 121, y, gold, 4)
      line(c, 6, y - 4, 121, y - 4, lit, 1.6)
    }
    c.strokeStyle = gold
    c.lineWidth = 3
    c.strokeRect(11, 88, 106, 89)
    c.fillStyle = '#1e130958'
    c.fillRect(13, 90, 102, 85)
    for (let j = 0; j < 5; j++) {
      const a = [21, 17, 27, 20, 31][j]
      line(c, a, 102 + j * 15, w - a, 102 + j * 15, j === 1 ? lit : gold, j === 1 ? 7 : 3)
    }
    for (let i = 0; i < 6; i++)
      rot(c, 64, 281, (i * tau) / 6, () => leaf(c, 0, 0, 0, 11, 39, gold, 2, dark))
    diamond(c, 64, 281, 44, 72, gold, 2, null)
    diamond(c, 64, 281, 11, 22, lit, 1.5, gold)
    for (let i = 0; i < 3; i++) diamond(c, 43 + i * 21, 451, 9, 13, gold, 3, dark)
  },
  8,
)
