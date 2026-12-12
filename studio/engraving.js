import { writeFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
const out = (id, src) => writeFileSync('public/materials/' + id, src)
const repeat = (n, body) =>
  Array.from(
    { length: n },
    (_, i) => '<g transform="rotate(' + (i * 360) / n + ')">' + body + '</g>',
  ).join('')
const plate = (content) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-250 -250 500 500" stroke="#e8c077" fill="none" stroke-width="1.25">' +
  content +
  '</svg>'
const face = [240, 237, 222, 218, 207, 177, 171, 109, 104, 54, 33, 20]
  .map((r) => '<circle r="' + r + '"/>')
  .join('')
out(
  'astrolabe.svg',
  plate(
    face +
      repeat(120, '<path d="M0 -237v10M0 -206v6"/>') +
      repeat(
        24,
        '<path d="M0 -238v17M0 -209v31M-5 -191l5 -11 5 11-5 10z"/><circle cy="-214" r="1.9" fill="#efca86"/>',
      ) +
      repeat(
        12,
        '<path d="M-44 -165Q26 -156 17 -89Q13 -60 0 -54Q-13 -60 -17 -89Q-26 -156 44 -165M0 -165L-9 -91 0 -35 9 -91Z"/><circle cy="-150" r="7"/>',
      ) +
      repeat(
        8,
        '<path d="M0 -209L21 -53 0 -20-21 -53zM0 -207V-20" stroke-width="2"/><path d="M0 -164L9 -51 0 -32Z" fill="#edd592"/>',
      ),
  ),
)
const corner =
  '<path d="M69 10H89V30M89 19Q78 20 79 10M73 10L89 26M95 35L85 25M65 5L75 15M76 25L80 20 85 24 80 29Z"/><path d="M91 40L87 36 91 32 95 36Z" fill="#a7803e"/><path d="M9 47L12 54 9 61 6 54Z"/>'
out(
  'engraved.svg',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="none" fill="none" stroke="#a67d3d" stroke-width=".85">' +
    corner +
    '<g transform="rotate(180 50 70)">' +
    corner +
    '</g><path d="M10 44V98M90 42V96M36 10H66M64 130H34" stroke-dasharray="1.2,1.8"/></svg>',
)
let seed = 731
function random() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const c = createCanvas(512, 512),
  ctx = c.getContext('2d'),
  a = ctx.createImageData(512, 512)
for (let y = 0; y < 512; y++)
  for (let x = 0; x < 512; x++) {
    const i = 4 * (y * 512 + x),
      f = Math.round(
        126 + (random() - 0.5) * 91 + (random() - 0.5) * 32 + 17 * Math.cos((x + y) * Math.PI * 0.5),
      )
    a.data.set([f, f, f, 255], i)
  }
ctx.putImageData(a, 0, 0)
out('baize.webp', c.toBuffer('image/webp', 82))
