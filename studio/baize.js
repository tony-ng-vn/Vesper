// Bake contact shading for table pieces. No player state enters this pass.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, Path2D } from '@napi-rs/canvas'
import { rooms, table } from '../public/plan.js'
import { receivers, layout } from '../public/baize.js'
// Original line drawings in millimetres. These are house marks for display
// pieces only. A player's cards and score are never sent to this tool.
const marks = {
  small: 'M-27 11 L-16 -10 -5 11 M5 -11 L16 10 27 -11',
  recall:
    'M-23 12 L-23 -13 21 -13 21 12 Z M-12 11 C-11 -1 9 -1 11 11 M-6 -4 A6 5 0 1 0 6 -4 A6 5 0 1 0 -6 -4 Z',
  claim: 'M-11 -3 Q-15 -16 -1 -15 C16 -17 13 -3 2 0 L2 5 M2 11 L2 14',
  river: 'M-29 -3 Q-21 -13 -12 -5 T6 -5 T24 -5 M-29 8 Q-21 -2 -12 6 T6 6 T24 6',
  draw: 'M-11 10 L-23 5 -15 -16 -3 -11 M-5 15 L-9 -8 9 -11 14 12 Z',
  twenty: 'M-19 -7 C-16 -21 10 -11 -13 8 L-18 11 -1 11 M8 -7 L14 -11 14 11 M7 11 L21 11',
  memory: 'M-25 0 Q0 -24 25 0 Q0 24 -25 0 Z M-6 0 A6 6 0 1 0 6 0 A6 6 0 1 0 -6 0 Z',
  stairs: 'M-25 12 H-12 V4 H0 V-4 H12 V-12 H25',
  weights:
    'M-23 -6 L23 -6 M0 -13 V12 M-8 12 L8 12 M-16 -6 L-24 7 Q-16 12 -8 7 Z M16 -6 L8 7 Q16 12 24 7 Z',
  risk: 'M-19 -10 H19 M-16 -9 V10 H16 V-9 M-16 1 H16 M-8 -9 V1 M6 2 V10',
  flags: 'M-16 14 V-13 C-5 -23 6 -3 20 -12 V4 C6 14 -5 -6 -16 4',
  formula: 'M-25 0 H-6 M-15 -9 V9 M7 -6 H25 M7 6 H25',
  oracle: 'M-21 0 L-6 -4 0 -16 6 -4 21 0 6 4 0 16 -6 4 Z',
  bid: 'M-19 -4 L-4 -19 5 -10 -10 5 Z M-2 -2 L16 15 M-20 14 L-3 14',
  stock: 'M-20 11 L-9 -3 0 5 L17 -15 M6 -15 H17 V-4',
  pact: 'M-4 -10 H-10 A10 10 0 0 0 -10 10 H-4 M4 -10 H10 A10 10 0 0 1 10 10 H4 M-8 0 H8',
  veil: 'M-21 -10 Q0 -3 21 -10 Q22 21 0 7 Q-22 21 -21 -10 Z M-15 -1 L-7 2 M15 -1 L7 2',
  bound: 'M-20 12 L0 -12 20 12 M-20 -12 L0 12 20 -12',
}

// Each display hand gives a small example from the rules. The backs on
// the memory tables show symbols or position marks, not private answers.
const examples = {
  small: ['4', '5', '7'],
  recall: ['+', 'star', 'up'],
  claim: ['6', '?', '8'],
  river: ['9', '9', '4'],
  draw: ['8', '3', 'void'],
  twenty: ['7', '4', '10'],
  memory: ['1', '?', '6'],
  stairs: ['3', '4', '8'],
  weights: ['2', '5', '7'],
  risk: ['1', '3', '5'],
  flags: ['sun', 'cross', 'band'],
  formula: ['7', '+', '4'],
  oracle: ['1', '?', '24'],
  // Auction bids, share values, the three seals, the outcomes of
  // sharing and betrayal, and three bids within Gold Standard's limit.
  bid: ['1', '4', '7'],
  stock: ['2', '5', '9'],
  veil: ['sun', 'moon', 'star'],
  pact: ['1', '3', '5'],
  bound: ['1', '2', '4'],
}
const symbols = {
  0: 'M0 -14 C-13 -14 -13 14 0 14 C13 14 13 -14 0 -14Z',
  1: 'M-7 -9 L1 -14 V14 M-7 14 H8',
  2: 'M-9 -8 C-7 -20 13 -15 7 -3 L-9 14 H9',
  3: 'M-8 -10 Q0 -18 6 -11 Q13 -3 -1 -1 Q12 -1 7 10 Q2 18 -8 11',
  4: 'M4 14 V-14 L-10 6 H10',
  5: 'M8 -14 H-7 L-9 -1 C12 -11 14 17 -2 14 L-9 11',
  6: 'M6 -14 C-6 -11 -13 3 -7 11 C3 21 13 7 7 1 Q1 -5 -7 1',
  7: 'M-10 -14 H9 L-5 14',
  8: 'M0 0 C-13 -3 -11 -14 0 -14 C11 -14 13 -3 0 0 C-13 3 -11 14 0 14 C11 14 13 3 0 0 Z',
  9: 'M-6 14 C6 11 13 -3 7 -11 C-3 -21 -13 -7 -7 -1 Q-1 5 7 -1',
  '?': marks.claim,
  '+': 'M-12 0 H12 M0 -12 V12',
  up: 'M0 -12 L13 11 H-13 Z',
  star: 'M0 -14 L4 -5 15 -5 6 3 10 14 0 7 -10 14 -6 3 -15 -5 -4 -5Z',
  sun: 'M-8 0 A8 8 0 1 0 8 0 A8 8 0 1 0 -8 0 M-15 0 H-14 M15 0 H14 M0 -14 V-15 M0 14 V15 M-10 -10 L-11 -11 M10 10 L11 11 M10 -10 L11 -11 M-10 10 L-11 11',
  moon: 'M8 -14 C-16 -17 -16 17 8 14 Q-7 0 8 -14 Z',
  void: 'M-10 0 A10 12 0 1 0 10 0 A10 12 0 1 0 -10 0 M-12 13 L12 -13',
  cross: 'M-15 -10 H15 V10 H-15Z M-4 -10 V10 M-15 0 H15',
  band: 'M-15 -10 H15 V10 H-15Z M-15 0 H15',
}
function value(c, draw, id, slot) {
  const mark = examples[id][slot]
  if (mark in symbols) draw(symbols[mark], 5.7, 255)
  else {
    c.scale(0.8, 1)
    c.translate(-12, 0)
    draw(symbols[mark[0]], 5.3, 255)
    c.translate(24, 0)
    draw(symbols[mark[1]], 5.3, 255)
  }
}

function stamp(c, x, y, size, id, type, slot) {
  const card = type === 'card'
  const ink = (v) => 'rgb(' + v + ',' + v + ',' + v + ')'
  const draw = (path, n, v) => {
    c.lineWidth = n
    c.strokeStyle = ink(v)
    c.stroke(new Path2D(path))
  }
  const ring = (r, n, v) => {
    c.beginPath()
    c.arc(0, 0, r, 0, 2 * Math.PI)
    c.lineWidth = n
    c.strokeStyle = ink(v)
    c.stroke()
  }
  c.save()
  c.translate(x + 0.5 * size, y + 0.5 * size)
  c.scale((0.9 * size) / (card ? 196 : 192), (0.9 * size) / (card ? 303 : 192))
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (card) {
    // Twin escutcheons frame the two pairs of raised enamel corner pips.
    draw(
      'M-89 -124 Q-73 -124 -73 -141 H73 Q73 -124 89 -124 V124 Q73 124 73 141 H-73 Q-73 124 -89 124 Z',
      2.7,
      182,
    )
    draw('M-82 -94 H-38 V-133 H67 Q67 -118 82 -118 V94 H38 V133 H-67 Q-67 118 -82 118 Z', 2.6, 119)
    draw('M-64 0 L0 -64 64 0 0 64 Z', 3.1, 214)
    draw('M-72 0 L0 -72 72 0 0 72 Z', 1.4, 171)
    for (let k = 0; k < 2; k++) {
      c.save()
      c.rotate(k * Math.PI)
      c.translate(0, -99)
      draw(marks[id], 4.95, 180)
      draw('M-58 20 H-38 L-27 31 M58 20 H38 L27 31', 2.6, 133)
      c.translate(-57, 41)
      c.scale(1.03, 1.09)
      value(c, draw, id, slot)
      c.restore()
    }
    // Centre pips cover a diamond 100 mm across. Use the spare areas
    // to engrave the edges and seals of the decks without an extra map.
    if (slot === 0) {
      for (let j = -4; j <= 4; j++) {
        c.fillStyle = ink(j % 2 ? 71 : 53)
        c.fillRect(-18, j * 5.5 - 1, 36, 2.2)
      }
      c.restore()
      return
    }
    if (slot === 2) {
      c.scale(0.64, 0.73)
      draw(marks[id], 6.8, 227)
      c.restore()
      return
    }
    // The six companion chips reuse this otherwise concealed circle.
    c.scale(31 / 96, 31 / 96)
  }
  ring(84, card ? 10 : 5, 216)
  ring(64, card ? 7 : 3, 174)
  const n = card ? 8 : 16
  for (let i = 0; i < n; i++) {
    c.rotate((2 * Math.PI) / n)
    c.fillStyle = ink(195)
    c.fillRect(-5, -80, 10, 11)
  }
  if (card) draw('M-37 0 L0 -40 37 0 0 40 Z', 13, 255)
  else {
    c.save()
    c.translate(0, -22)
    c.scale(1.66, 1.42)
    draw(marks[id], 4.4, 236)
    c.restore()
    c.translate(0, 28)
    c.scale(1.36, 1.36)
    value(c, draw, id, slot)
  }
  c.restore()
}

const base = process.env.STUDIO
if (!base) throw new Error('Set STUDIO to the directory containing geometry/')
const folder = join(base, 'felt')
const geometry = join(base, 'geometry')
const out = process.env.BAIZE_OUT || 'public/materials/baize'
const compiler = join(folder, 'receiver')
const N = +(process.env.BAIZE_SOURCE || 384),
  K = +(process.env.BAIZE_RAYS || 64)
const size = +(process.env.BAIZE_SIZE || 192)
const trace = process.env.BAIZE_REUSE !== '1'
mkdirSync(folder, { recursive: true })
mkdirSync(out, { recursive: true })
if (trace)
  execFileSync(process.env.CXX || 'g++', [
    '-O3',
    '-std=c++17',
    'studio/baize.cpp',
    '-l:libembree4.so.4',
    '-o',
    compiler,
  ])
for (const r of rooms) {
  const ids = receivers(r)
  if (!ids.length || (process.argv.length > 2 && !process.argv.slice(2).includes(r.id))) continue
  const ranges = JSON.parse(readFileSync(join(geometry, r.id + '.tables.json')))
  const { cols, rows } = layout(ids)
  const canvas = createCanvas(size * cols, size * rows)
  const c = canvas.getContext('2d')
  c.fillStyle = '#000'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.imageSmoothingQuality = 'high'
  for (const [i, { id, height, half, print, slot }] of ids.entries()) {
    const x = (i % cols) * size,
      y = Math.floor(i / cols) * size
    if (print) {
      if (process.env.BAIZE_CONTACT_ONLY !== '1') stamp(c, x, y, size, id, print, slot)
      continue
    }
    const t = table(id)
    const { first, count } = ranges[id]
    const dest = join(folder, id + (height ? '-board' : '') + '-' + N + '-' + K + '.r8')
    if (trace)
      execFileSync(
        compiler,
        [
          join(geometry, r.id + '.bin'),
          first,
          count,
          t.x - r.x,
          t.z - r.z,
          half || t.radius,
          ['cards', 'council'].includes(r.id) ? 24 : 8,
          N,
          K,
          +(r.id === 'orangery'),
          dest,
          height,
        ].map(String),
      )
    const data = readFileSync(dest)
    if (data.length !== N * N || !data.some((v) => v > 4)) throw new Error(id + ' invalid illumination')
    const crop = createCanvas(N, N)
    const painter = crop.getContext('2d')
    const pixels = painter.createImageData(N, N)
    for (let p = 0; p < data.length; p++) {
      const j = p * 4
      pixels.data[j] = pixels.data[j + 1] = pixels.data[j + 2] = data[p]
      pixels.data[j + 3] = 255
    }
    painter.putImageData(pixels, 0, 0)
    c.drawImage(crop, x, y, size, size)
  }
  const bytes = canvas.toBuffer('image/webp', 93)
  writeFileSync(join(out, r.id + '.webp'), bytes)
  console.log(r.id, ids.length, bytes.length)
}
