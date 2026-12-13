import { createCanvas, loadImage } from '@napi-rs/canvas'
import { perimeter } from '../public/granary.js'
import { harvestFrames } from './sequence.js'
import { curve } from './timeline.js'

const grain = await loadImage('public/materials/oak.webp')
const pits = perimeter.map((cell) => [((cell % 4) - 1.5) * 107, (Math.floor(cell / 4) - 1.5) * 99])
const cups = [
  [-320, 0],
  [320, 0],
]
const tau = Math.PI * 2
const ease = (t) => 1 - (1 - t) ** 2

function disk(g, x, y, r, fill) {
  g.beginPath()
  g.arc(x, y, r, 0, tau)
  g.fillStyle = fill
  g.fill()
}

function gradient(g, y, r, colors) {
  const paint = g.createLinearGradient(-r * 0.36, y - r, r * 0.36, y + r)
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color))
  return paint
}
const metal = ['#fff3be', '#be8246', '#83512a', '#e8c481']
function line(g, x, y, r, width, color) {
  g.beginPath()
  g.arc(x, y, r, 0, tau)
  g.lineWidth = width
  g.strokeStyle = color
  g.stroke()
}
function legend(g, str, x, y, font, color) {
  g.save()
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.shadowColor = '#100704'
  g.shadowBlur = 3
  g.shadowOffsetY = 2
  g.fillText(str, x, y)
  g.restore()
}
function seed(g, x, y, r, rotation) {
  g.save()
  g.translate(x, y)
  g.rotate(rotation)
  g.scale(0.78, 1)
  const l = g.createRadialGradient(-r * 0.33, -r * 0.44, 0, 0, 0, r)
  for (const [k, c] of [
    [0, '#fff7cc'],
    [0.23, '#ffe09a'],
    [0.7, '#d99134'],
    [1, '#84501f'],
  ])
    l.addColorStop(k, c)
  g.shadowColor = '#110602e0'
  g.shadowBlur = 3
  g.shadowOffsetY = 2
  disk(g, 0, 0, r, l)
  g.restore()
}
function inlay() {
  const a = createCanvas(488, 444)
  const g = a.getContext('2d')
  g.translate(244, 222)
  g.save()
  g.shadowColor = '#140801cc'
  g.shadowOffsetY = 9
  g.shadowBlur = 12
  g.beginPath()
  g.roundRect(-223, -207, 446, 414, 52)
  g.fillStyle = '#25140b'
  g.fill()
  g.restore()
  g.beginPath()
  g.roundRect(-221, -205, 442, 410, 51)
  g.save()
  g.clip()
  g.drawImage(grain, -224, -206, 448, 412)
  g.fillStyle = gradient(g, 0, 205, ['#91603760', '#3e1d08a0', '#221004b8'])
  g.fillRect(-221, -205, 442, 410)
  g.restore()
  g.strokeStyle = gradient(g, 0, 205, metal)
  g.lineWidth = 3
  g.stroke()
  for (const [x, y] of pits) {
    g.save()
    g.translate(x, y)
    disk(g, 0, 0, 45, gradient(g, 0, 45, metal))
    disk(g, 0, 0, 43, gradient(g, 0, 43, ['#130b06', '#3e2312', '#996339']))
    disk(g, 0, 1, 38, gradient(g, 0, 38, ['#120a06', '#392213', '#482c19']))
    line(g, 0, 1, 38, 1, '#f9d08f48')
    g.restore()
  }
  return a
}
export function sowing(shot, chapter) {
  const base = inlay()
  const { first, reply, beats, last } = harvestFrames(shot.board)
  const pause = beats.findIndex((b) => b.seat === 1)
  return (g, t) => {
    // The first collection lands on "You take four", followed by the reply.
    const progress =
      chapter === 0
        ? 0
        : chapter === 2
          ? beats.length
          : t < 0.49
            ? Math.min(1, Math.max(0, (t - 0.05) / 0.34)) * pause
            : pause + Math.min(1, (t - 0.49) / 0.22) * (beats.length - pause)
    const i = Math.floor(progress)
    const step = progress === 0 ? first : progress === pause ? reply : beats[i] || last
    const { board, score, seat, from, to, count } = step
    const k = curve(progress - i)
    const collecting = count && to === undefined
    g.save()
    g.translate(758, 406)
    g.drawImage(base, -244, -222)
    const accent = gradient(g, 0, 60, metal)
    // Clockwise arc sits in the same four unused central cells as the live board.
    g.beginPath()
    g.arc(0, 0, 48, -Math.PI * 0.48, Math.PI * 1.36)
    g.lineWidth = 7
    g.strokeStyle = accent
    g.stroke()
    g.beginPath()
    g.moveTo(-12, -49)
    g.lineTo(-44, -48)
    g.lineTo(-31, -24)
    g.closePath()
    g.fillStyle = accent
    g.fill()
    for (const [s, [x, y]] of cups.entries()) {
      const active = s === seat
      g.save()
      g.translate(x, y)
      if (active) {
        g.shadowColor = '#f9bd55c2'
        g.shadowBlur = 18
      }
      disk(g, 0, 0, 70, gradient(g, 0, 70, metal))
      g.shadowBlur = 0
      disk(
        g,
        0,
        0,
        active ? 65 : 68,
        gradient(g, 0, 68, s ? ['#983b36', '#4e1516'] : ['#206462', '#092d2d']),
      )
      line(g, 0, 0, 59, 1.5, '#ffdc9280')
      legend(g, s ? 'RIVAL' : 'YOU', 0, -101, '600 27px "inter600"', active ? '#fff0c1' : '#e5c799')
      legend(g, String(score[s]), 0, -3, '700 74px "source-serif-4700"', '#ffedbf')
      if (active && chapter === 2) legend(g, 'NEXT', 0, 101, '600 26px "inter600"', '#ffdd91')
      g.restore()
    }
    for (const [j, [x, y]] of pits.entries()) {
      if (j === from || (j === to && k > 0.25)) {
        g.save()
        g.shadowBlur = 13
        g.shadowColor = '#ffcd50'
        line(g, x, y, 44, 4, '#ffe091')
        g.restore()
      }
      if (collecting && j === from) continue
      const n = board[j]
      for (let q = 0; q < n; q++) {
        const a = (q * tau) / n
        seed(g, x + Math.sin(a) * 31, y - Math.cos(a) * 31, 6.4, 0.27 * q + 0.3)
      }
      legend(g, String(n), x, y - 1, '700 39px "source-serif-4700"', n ? '#ffedbe' : '#a58869')
    }
    if (count) {
      const [x, y] = pits[from],
        [u, v] = collecting ? cups[seat] : pits[to]
      for (let q = 0; q < count; q++) {
        const a = (q * tau) / count
        const f = count === 1 ? k : curve((k - 0.05 * q) * 1.19)
        const h = f * (1 - f) * 4
        const dx = (1 - f) * x + f * u + Math.sin(a) * 24 * (1 - f)
        const dy = (1 - f) * y + f * v - Math.cos(a) * 24 * (1 - f) - h * 24
        seed(g, dx, dy, 7 + 7 * h, a + ease(f) * 2)
      }
    }
    g.restore()
  }
}
