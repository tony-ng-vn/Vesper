// Orthographic view from above and to the east. Rotate each die around its
// contact edge, including the small rise of the centre halfway through a roll.
import { courseMoves, dieFaces, rollGain } from '../public/rolling.js'
import { curve } from './timeline.js'

const patterns = [
  [],
  [[0, 0]],
  [
    [-1, 1],
    [1, -1],
  ],
  [
    [-1, 1],
    [0, 0],
    [1, -1],
  ],
  [
    [-1, 1],
    [1, -1],
    [-1, -1],
    [1, 1],
  ],
]
patterns.push([...patterns[4], ...patterns[1]], [...patterns[4], [-1, 0], [1, 0]])

function die(g, x, t, dark, code, focus) {
  const [up, north, east] = dieFaces(code)
  const a = (t * Math.PI) / 2
  const c = Math.cos(a),
    s = Math.sin(a)
  const scale = 74
  function point([i, j, k]) {
    const X = i * c + k * s,
      Z = k * c - i * s
    return [
      (0.866 * X - 0.5 * j) * scale,
      (0.32 * X + 0.554 * j - 0.768 * Z) * scale,
      0.384 * X + 0.665 * j + 0.64 * Z,
    ]
  }
  const axis = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  const colors = dark ? ['#50494a', '#201f24', '#0e0e15'] : ['#fff6d7', '#d3b889', '#826035']
  const pips = dark ? '#fed681' : '#272024'
  g.save()
  // At rest frame the leading faces. Both dice travel the same distance.
  g.translate(x + 0.866 * scale * (s - c), 385 + 0.32 * scale * (s - c))
  g.save()
  g.translate(3, 80)
  g.scale(1, 0.43)
  const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 134)
  shadow.addColorStop(0, '#130904c4')
  shadow.addColorStop(1, '#13090400')
  g.fillStyle = shadow
  g.fillRect(-134, -134, 268, 268)
  g.restore()
  g.translate(0, -(c + s - 1) * 0.768 * scale)
  const faces = []
  for (const [k, n] of [east, 7 - north, up].entries()) {
    for (const sign of [1, -1]) {
      const normal = axis[k].map((v) => v * sign)
      const [x, y, z] = point(normal)
      if (z <= 0.001) continue
      const [u, v] = [point(axis[(k + 1) % 3]), point(axis[(k + 2) % 3])]
      faces.push({
        x,
        y,
        u,
        v,
        n: sign > 0 ? n : 7 - n,
        z,
        light: k === 2 ? c : k === 0 ? -s * sign : 0,
      })
    }
  }
  for (const { x, y, u, v, n, light } of faces.sort((a, b) => a.z - b.z)) {
    g.save()
    g.transform(u[0], u[1], v[0], v[1], x, y)
    const fill = g.createLinearGradient(-1, -1, 0.72, 1)
    fill.addColorStop(0, colors[0])
    fill.addColorStop(1, colors[1])
    g.beginPath()
    g.roundRect(-1, -1, 2, 2, 0.15)
    g.fillStyle = fill
    g.fill()
    g.fillStyle = 'rgba(24,9,3,' + 0.4 * (1 - Math.max(0, light)) + ')'
    g.fill()
    g.lineWidth = 0.045
    g.strokeStyle = dark ? '#938162' : colors[2]
    g.stroke()
    g.lineWidth = 0.014
    g.strokeStyle = n === focus ? '#ffe699' : dark ? '#a595705a' : '#fffbea89'
    g.beginPath()
    g.roundRect(-0.92, -0.92, 1.84, 1.84, 0.1)
    g.stroke()
    for (const [a, b] of patterns[n]) {
      g.beginPath()
      g.arc(a * 0.536, b * 0.536, n === 1 ? 0.203 : 0.15, 0, 2 * Math.PI)
      g.fillStyle = pips
      g.fill()
      g.lineWidth = 0.025
      g.strokeStyle = dark ? '#a07738' : '#f6daab'
      g.stroke()
    }
    g.restore()
  }
  g.restore()
}

function course(g, gold, t) {
  const size = 49
  g.save()
  g.translate(758 - 2 * size, 378 - 2 * size)
  g.lineWidth = 2
  for (let i = 0; i < 25; i++) {
    const x = (i % 5) * size,
      y = Math.floor(i / 5) * size,
      hot = gold.includes(i)
    g.beginPath()
    g.roundRect(x - 22, y - 22, 44, 44, 6)
    g.fillStyle = hot ? '#d69940' : '#221910b8'
    g.fill()
    g.strokeStyle = hot ? '#ffe4a1' : '#d2ab745f'
    g.stroke()
    if (hot || i === 24) {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '23px "inter600"'
      g.fillStyle = hot ? '#392308' : '#f4dda7'
      g.fillText(hot ? '×2' : '◆', x, y)
    }
  }
  if (t === 0) {
    g.lineWidth = 4
    g.strokeStyle = '#edce80'
    for (const angle of [0, Math.PI / 2]) {
      g.save()
      g.rotate(angle)
      g.beginPath()
      g.moveTo(23, 0)
      g.lineTo(59, 0)
      g.moveTo(49, -9)
      g.lineTo(59, 0)
      g.lineTo(49, 9)
      g.stroke()
      g.restore()
    }
  }
  g.translate(t * size, 0)
  for (const k of [-1, 1]) {
    g.beginPath()
    g.arc(0, 0, 16, (Math.PI / 2) * k, (Math.PI / 2) * k + Math.PI)
    g.closePath()
    g.fillStyle = k === 1 ? '#fff3d0' : '#221b24'
    g.fill()
    g.strokeStyle = '#edc273'
    g.lineWidth = 2
    g.stroke()
  }
  g.restore()
}

export function rollScene(shot, chapter, write) {
  const { dice, gold } = shot.board
  const right = dice.map((_, i) => courseMoves(shot.board, i)[0])
  const upper = right.map((r) => r.top)
  const gain = rollGain(
    right.map((r) => r.at),
    upper,
    gold,
  )
  return (g, step) => {
    const t = chapter === 0 ? 0 : chapter === 1 ? curve((step - 0.45) / 0.15) : 1
    course(g, gold, t)
    for (const [i, code] of dice.entries()) {
      const x = 758 + (i ? 1 : -1) * 314
      const value = t === 0 ? dieFaces(code)[2] : upper[i]
      die(g, x, t, i, code, value)
      const mine = i ? 'RIVAL' : 'YOU'
      const caption =
        chapter === 2
          ? mine + '   +' + gain[i]
          : t > 0 && t < 1
            ? mine
            : mine + (t ? '   TOP ' : '   EAST ') + value
      g.save()
      if (chapter === 2 && gain[i] > 0) {
        g.shadowColor = '#ffc454'
        g.shadowBlur = 24 * curve(step * 25)
      }
      write(
        caption,
        x,
        565,
        33,
        chapter === 2 && gain[i] > 0 ? '#ffe09b' : '#f0e1c6',
        'SIZEpx "inter600"',
        263,
      )
      g.restore()
    }
  }
}
