// Four original botanical cutouts. Leaves sit on twigs, roses on the ends of
// longer stalks. They are distributed through volumes, never camera-facing.
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
const page = createCanvas(1024, 1024),
  ctx = page.getContext('2d')
let state = 6347
const roll = () => (state = (state * 16807) % 2147483647) / 2147483647
function paint(tint) {
  ctx.fillStyle = tint
  ctx.fill()
}
function twig(x, y, X, Y, width) {
  ctx.strokeStyle = '#624633'
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(X, Y)
  ctx.stroke()
}
function leaf(x, y, r, a, c) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  const w = 0.28 + r * 0.002
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(-r * w, r * 0.22, -r * w, r * 0.72, 0, r)
  ctx.bezierCurveTo(r * w, r * 0.72, r * w, r * 0.22, 0, 0)
  paint(c)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, r)
  ctx.bezierCurveTo(r * w, r * 0.72, r * w, r * 0.22, 0, 0)
  paint('rgba(255,255,222,.107)')
  ctx.restore()
}
function blossom(x, y, r) {
  const h = roll() < 0.48 ? 7 : 31,
    s = roll() < 0.6 ? 71 : 45
  const l = roll() < 0.6 ? 40 : 71
  for (let j = 0; j < 18; j++) {
    const a = j * 2.4,
      k = 1 - j / 22
    ctx.beginPath()
    ctx.ellipse(
      x + r * k * 0.63 * Math.cos(a),
      y + r * k * 0.56 * Math.sin(a),
      r * k * 0.49,
      r * k * 0.31,
      a + 1.57,
      0,
      Math.PI * 2,
    )
    paint('hsl(' + h + ',' + s + '%,' + (l + roll() * 26 - 6) + '%)')
  }
}
for (let section = 0; section < 4; section++) {
  ctx.save()
  ctx.translate((section % 2) * 512, section > 1 ? 512 : 0)
  ctx.beginPath()
  ctx.rect(4, 4, 504, 504)
  ctx.clip()
  const dark = section === 1
  const tree = section === 0
  const flowers = section === 3
  const petals = []
  for (let j = 0; j < (tree ? 56 : 42); j++) {
    const a = (roll() - 0.5) * 2.64
    const s = Math.sin(a),
      c = Math.cos(a)
    const r = 205 * Math.sqrt(roll()),
      x = 256 + s * r,
      y = 264 - c * r * 0.64 + roll() * 127 - 42
    const root = tree ? 256 : 190 + roll() * 136
    const parX = 0.52 * x + 0.48 * root + roll() * 26 - 13,
      parY = 257 + y * 0.41
    if (j % 5 === 1) twig(root, 500, parX, parY, tree ? 4.5 : 2.6)
    twig(parX, parY, x, y, tree ? 2.55 : 1.54)
    const n = dark ? 32 : 25
    for (let k = 0; k < n; k++) {
      const t = roll(),
        u = x + (parX - x) * t * 0.65,
        v = y + (parY - y) * t * 0.69
      const tint = dark ? 94 : tree ? 74 : 101
      leaf(
        u,
        v,
        12 + roll() * (tree ? 27 : 38),
        a + Math.PI + roll() * 3.5 - 1.75,
        'hsl(' +
          (tint + roll() * 23 - 16) +
          ',' +
          (31 + roll() * 24) +
          '%,' +
          ((dark ? 16 : tree ? 23 : 18) + roll() * 19 - (v - 204) * 0.046) +
          '%)',
      )
    }
    if (flowers && roll() < 0.49) petals.push([x, y + roll() * 52, 13 + roll() * 19])
  }
  for (const p of petals) blossom(...p)
  ctx.restore()
}
writeFileSync('public/materials/leaves.webp', page.toBuffer('image/webp', 91))
