// Source artwork is blank. Ranks, rewards, mathematical symbols, board positions,
// captions and all animation come from the game's own lesson, never generated text.
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
export const W = 1516,
  H = 930
const art = 'studio/film-art/'
for (const [name, weight] of [
  ['source-serif-4', 400],
  ['source-serif-4', 700],
  ['inter', 600],
]) {
  if (!GlobalFonts.registerFromPath(art + name + '-latin-' + weight + '-normal.ttf', name + weight))
    throw Error('Cannot load film font ' + name)
}
const [atlas, table, crown] = await Promise.all([
  loadImage(art + 'faces.png'),
  loadImage('public/lessons/art/table.webp'),
  loadImage(
    Buffer.from(
      readFileSync(art + 'crown-fill.svg', 'utf8')
        .replace('currentColor', '#ffe497')
        .replace('<svg ', '<svg width="160" height="160" '),
    ),
  ),
])
const cream = '#fff3d9',
  gold = '#efc97f',
  ink = '#231b12',
  wine = '#9d3032',
  teal = '#146c70'
const palette = { T: teal, R: wine, G: '#daa34f', W: cream, K: '#242329', B: '#254888' }
const serif = 'SIZEpx "source-serif-4400"',
  bold = 'SIZEpx "source-serif-4700"',
  sans = 'SIZEpx "inter600"'
const mat = createCanvas(W, H),
  m = mat.getContext('2d')
m.fillStyle = '#181612'
m.fillRect(0, 0, W, H)
m.drawImage(table, -190, -180, 1896, 1312)
m.fillStyle = 'rgba(43,44,40,.45)'
m.fillRect(0, 0, W, H)
const light = m.createRadialGradient(W / 2, 354, 50, W / 2, 354, 805)
light.addColorStop(0, '#dcc89932')
light.addColorStop(1, '#16171748')
m.fillStyle = light
m.fillRect(0, 0, W, H)
const rule = m.createLinearGradient(70, 0, 1446, 0)
for (const [p, col] of [
  [0, '#ffdf8500'],
  [0.5, '#e9c988cc'],
  [1, '#ffdf8500'],
])
  rule.addColorStop(p, col)
m.fillStyle = rule
m.fillRect(70, 742, W - 140, 3)
let g
export function curve(t) {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}
function rect(x, y, w, h, r, color, stroke = 0) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  if (stroke) {
    g.strokeStyle = color
    g.lineWidth = stroke
    g.stroke()
  } else {
    g.fillStyle = color
    g.fill()
  }
}
function line(x, y, X, Y, width, col) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(X, Y)
  g.strokeStyle = col
  g.lineWidth = width
  g.stroke()
}
function shade(color, blur = 0, offset = 0) {
  g.shadowColor = color
  g.shadowBlur = blur
  g.shadowOffsetY = offset
}
function text(str, x, y, size, color = cream, font = serif, max = 1376, scale = 1, raised = false) {
  if (!str) return
  g.save()
  g.textBaseline = 'alphabetic'
  g.textAlign = 'center'
  g.font = font.replace('SIZE', size)
  const metrics = g.measureText(str)
  const w = metrics.width
  const shrink = Math.min(1, max / (w * scale))
  g.translate(x, y)
  g.scale(scale * shrink, shrink)
  const base = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2
  if (raised) {
    shade('#1a0905bd', 7, 6)
    g.fillStyle = '#805129'
    g.fillText(str, 0, base + 3)
    shade('transparent')
    g.strokeStyle = '#ffeaaf'
    g.lineWidth = 2
    g.strokeText(str, 0, base)
    const metal = g.createLinearGradient(0, -size * 0.42, 0, size * 0.44)
    metal.addColorStop(0, '#fff1ac')
    metal.addColorStop(0.56, '#f1cb7c')
    metal.addColorStop(1, '#ad7336')
    color = metal
  }
  g.fillStyle = color
  g.fillText(str, 0, base)
  g.restore()
}
function caption(str, id) {
  // Keep the narration at reading size. Wrap as prose, then adjust only
  // the long three-line shots to stay inside the same bottom inset.
  let lines = ['']
  g.font = serif.replace('SIZE', 42)
  for (const word of str.split(' ')) {
    let next = (lines.at(-1) + ' ' + word).trim()
    if (g.measureText(next).width * 0.86 > 1300) lines.push(word)
    else lines[lines.length - 1] = next
  }
  if (lines.length > 3) throw Error('Long caption ' + id)
  const triple = lines.length === 3
  lines.forEach((s, i) =>
    text(
      s,
      W / 2,
      837 + (i - (lines.length - 1) / 2) * (triple ? 43 : 52),
      triple ? 38 : 42,
      cream,
      serif,
      1330,
      triple ? 0.91 : 0.86,
    ),
  )
}
function title(game, shot, part) {
  const still = createCanvas(W, H)
  g = still.getContext('2d')
  g.drawImage(mat, 0, 0)
  shade('#13090191', 10, 6)
  text(game.name, W / 2, 117, 94, cream, bold, 1320, 0.9)
  shade('#120a04a0', 7, 3)
  const words = shot.summary.toUpperCase().replace(/\s*•\s*/g, '   •   ')
  g.letterSpacing = '1.5px'
  text(words, W / 2, 682, 37, cream, sans, 1350, 0.96)
  g.letterSpacing = '0px'
  caption(part, game.id)
  return still
}
function card({ suit, value, label }, w, prize) {
  const c = createCanvas(430, 560)
  g = c.getContext('2d')
  g.translate(215, 234)
  const h = w * 1.324
  const sx = { T: 70, G: 551, R: 1032, K: 70, B: 70, W: 551 }[suit]
  const face = () => g.drawImage(atlas, sx, 121, 437, 574, -w / 2, -h / 2, w, h)
  g.save()
  shade('#100804aa', 18, 13)
  face()
  if (suit === 'K' || suit === 'B' || suit === 'W') {
    g.filter = {
      K: 'grayscale(95%) brightness(65%)',
      B: 'hue-rotate(48deg)',
      W: 'saturate(12%) brightness(130%)',
    }[suit]
    face()
  }
  g.restore()
  if (value === '♛') {
    shade('#5b290f91', 10, 6)
    g.drawImage(crown, -w * 0.265, -w * 0.265, w * 0.53, w * 0.53)
  } else {
    const symbol = /[♣♠♥♦☀☽●○★◆◇✓■▲↘↙↑]/u.test(value)
    text(value, 0, 0, w * 0.59, gold, symbol ? 'SIZEpx "DejaVu Sans"' : serif, w * 0.755, 0.98, true)
  }
  if (prize) {
    shade('#502609af', 7, 5)
    g.drawImage(crown, -36, 47, 72, 72)
    shade('#3016078c', 12, 8)
    g.drawImage(atlas, 552, 809, 432, 115, -114, 168, 228, 60)
    shade('transparent')
    text(label, 0, 192, 31, '#4f290f', sans, 176)
  } else if (label) {
    shade('#180f08ae', 5, 3)
    text(label, 0, h / 2 + 43, 31, '#decca6', sans, Math.max(w + 34, 185))
  }
  return c
}
// A link shows a transfer or comparison between adjacent cards, in the
// available gap. The branches stay behind the cards throughout the deal.
function connect(x, y, width) {
  g.save()
  g.translate(x, y)
  g.scale(width / 110, 1)
  const glow = g.createLinearGradient(0, 0, 110, 0)
  glow.addColorStop(0, '#ffe3a3')
  glow.addColorStop(0.33, '#ffdc89dd')
  glow.addColorStop(1, '#e3b66535')
  g.strokeStyle = glow
  g.lineWidth = 3.5
  shade('#ffc457', 11)
  for (const sign of [-1, 0, 1]) {
    g.beginPath()
    g.moveTo(-4, 0)
    g.bezierCurveTo(88, 0, 60, sign * 61, 115, sign * 100)
    g.stroke()
  }
  g.restore()
}
function token(s, x, y, w, h, stones) {
  const colored = s.length > 1 && palette[s[0]]
  const v = colored ? s.slice(1) : s
  const stone = stones && v === '●'
  const bg = stone ? '#8a704e' : colored || (v === '·' ? '#211e1ae0' : '#f0deb7')
  const radius = w * 0.16
  shade('#10090199', 4, 3)
  rect(x - w / 2, y - h / 2, w, h, radius, bg)
  shade('transparent')
  rect(x - w / 2, y - h / 2, w, h, radius, '#ddbf818c', 0.9)
  if (stone) {
    shade('#120e09a1', 3, 2)
    rect(x - w * 0.36, y - w * 0.36, w * 0.72, w * 0.72, w * 0.36, colored ? '#191719' : '#fff5dc')
    shade('transparent')
    return
  }
  text(
    v,
    x,
    y,
    w * 0.61,
    (!colored || s[0] === 'G') && v !== '·' ? ink : cream,
    'bold SIZEpx "DejaVu Sans"',
    w * 0.85,
  )
}
// The same cue selects the frame and controls the still-frame cache.
export function cue(shot, stage, t) {
  if (shot.type !== 'board') {
    const end = shot.prize || shot.type === 'flag' ? 0.27 : 0.85
    return Math.min(t, end)
  }
  const a = shot.board,
    { stars, moves, fence } = a,
    b = moves.length
  const progress = stage === 0 ? 0 : stage === 2 ? 1 : curve((t - 0.16) / 0.65),
    span = stars ? 8 : b
  let count = stage === 2 && stars ? 8 + Math.ceil(curve(t * 2) * 8) : Math.round(progress * span)
  if (a.after && ['T★', 'G6'].includes(a.after[moves.at(-1)]) && stage === 1)
    count = Math.min(count, b - 1)
  if (a.off || fence || a.jump) count = count >= b / 2 ? b : 0
  return count
}
function diagram(a, stage, count) {
  const { n, layout, moves, mill, fence, stars, stones } = a
  const d = mill ? 31 : Math.min(215 / n, 67),
    x = (i) => 480 + ((i % n) - (n - 1) / 2) * d,
    y = (i) => 248 + (Math.floor(i / n) - (n - 1) / 2) * d
  if (fence) {
    rect(310, 162, 340, 170, 1, gold, 5)
    if (count) {
      rect(312, 165, 336, 164, 2, '#00685733')
      rect(477, 161, 6, 173, 1, teal)
      text('+1', 395, 250, 45, cream)
      text('+1', 565, 250, 45, cream)
    }
    for (let j = 0; j < 6; j++)
      rect(302 + (j % 3) * 170, 154 + Math.floor(j / 3) * 170, 16, 16, 8, gold)
    return
  }
  if (mill) {
    for (let i = 1; i <= 3; i++) rect(480 - i * d, 248 - i * d, i * 2 * d, i * 2 * d, 1, gold, 2)
    for (let j of [1, -1]) {
      line(480 + d * j, 248, 480 + 3 * d * j, 248, 2, gold)
      line(480, 248 + d * j, 480, 248 + 3 * d * j, 2, gold)
    }
  }
  for (let i = 0; i < n * n; i++) {
    if (mill && !(i in layout) && !moves.includes(i)) continue
    let col = layout[i] ?? (a.off ? 'K·' : '·'),
      k = moves.indexOf(i)
    if (k >= 0 && k < count) {
      col =
        a.after?.[i] ??
        (a.off
          ? 'K·'
          : stars
            ? k < 8
              ? 'G☀'
              : 'T☽'
            : 'T' +
              String(col)
                .replace(/^[KTRG]/, '')
                .replace('·', '●'))
      if (a.jump && count < 2) col = 'RT'
    } else if (a.jump && count === 2 && i === 13) col = '×'
    if (stones && k === 0 && count > 0) col = '●'
    if (k >= 0 && count > 0 && k === (a.off ? 0 : count - 1) && stage !== 0)
      rect(x(i) - d * 0.5, y(i) - d * 0.5, d, d, 7, gold)
    token(col, x(i), y(i), d * 0.86, d * 0.86, stones)
  }
  if (stars || a.path) {
    for (let i = 1; i < count; i++) {
      if (stars && i === 8) continue
      const p = moves[i - 1],
        q = moves[i]
      const dx = x(q) - x(p),
        dy = y(q) - y(p)
      const gap = (d * 0.27) / Math.hypot(dx, dy)
      line(x(p) + gap * dx, y(p) + gap * dy, x(q) - gap * dx, y(q) - gap * dy, 3, '#ffdf94')
    }
  }
}
export function stage(game, shot, part, j) {
  const still = title(game, shot, part)
  const { type, items, spacing, prize } = shot
  const sprites =
    type === 'cards' &&
    items.map((item, i) => {
      const winner = prize && i === 1
      const w = Math.min(spacing * 0.78, winner ? 228 : 218)
      return {
        image: card(item, w, winner),
        x: W / 2 + (i - (items.length - 1) / 2) * spacing,
        y: items.some((a) => a.label) ? 387 : 408,
        w,
      }
    })
  if (prize) {
    g = still.getContext('2d')
    connect(541, 387, 104)
    connect(975, 387, -104)
    shade('#ffbd429c', 50)
    g.drawImage(sprites[1].image, 543, 153)
  }
  return (ctx, step) => {
    const t = step
    g = ctx
    g.drawImage(still, 0, 0)
    if (type === 'board') {
      g.save()
      g.translate(W / 2 - 960, 405 - 496)
      g.scale(2, 2)
      diagram(shot.board, j, step)
      g.restore()
    } else if (type === 'flag') {
      items.forEach(({ suit }, i) => {
        g.save()
        g.globalAlpha = 0.15 + 0.85 * curve(5 * t - i * 0.25)
        shade('#170f0aa8', 16, 10)
        rect(453, 218 + i * 184, 610, 184, 1, suit === 'W' ? '#fffdf9' : wine)
        g.restore()
      })
    } else {
      sprites.forEach(({ x, y, image }, i) => {
        const k = curve(t * 7 - (i * 0.83) / items.length)
        g.save()
        if (!prize || i !== 1) {
          g.globalAlpha = 0.24 + 0.76 * k
          const delay = (i + 0.5) / items.length
          const focus = prize ? 0 : curve(1 - Math.abs(t - 0.26 - 0.46 * delay) / 0.13)
          const lift = Math.round(8 * focus)
          if (focus) shade('rgba(255,206,103,' + 0.67 * focus + ')', 21)
          g.drawImage(image, x - 215, y - 234 + Math.round(25 * (1 - k)) - lift)
        }
        g.restore()
      })
    }
  }
}
