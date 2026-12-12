// Capture the playable scene for the map. Run against a local development server.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { rooms } from '../public/plan.js'
import { mapThumbnails } from './room-thumbnails.js'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const p = await b.newPage({ viewport: { width: 936, height: 544 }, reducedMotion: 'reduce' })
const angles = {
  orangery: [0, 9, 0, 0.215],
  promenade: [0, 8.8, 0, 0.19],
  horology: [0, 8, 0, 0.114],
  mint: [0, 8, 0, 0.16],
  arena: [0, 7.32, 0, 0.02],
  library: [0, 7, 0, -0.08],
  home: [-1, 5.6, Math.PI / 2, -0.18],
  dorm: [0, 0, 0.58, -0.13],
  kitchen: [0, 1, 3.06, -0.06],
  council: [0, 9, 0.54, -0.1],
  cards: [0, 8, 0.08, -0.025],
  bids: [0, 7, 0, -0.1],
  garden: [0, 7, 0.05, -0.13],
  prison: [0, 8, 0.28, -0.04],
  death: [0, 8, 0, -0.025],
  workshop: [0, 7, 0.3, -0.13],
  tunnel: [0, -6, 0, -0.15],
  exile: [0, 6, 0, -0.07],
  vault: [0, 5.3, 0, -0.18],
  scribe: [0, 7, 0.18, -0.05],
  sky: [0, 7, 0.12, 0.24],
}
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-600))
})
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 75000 })
  await p.keyboard.press('h')
  await p.waitForSelector('body.clean', { state: 'attached' })
  mkdirSync('public/materials/rooms', { recursive: true })
  for (const r of rooms) {
    if (process.argv[2] && !process.argv.slice(2).includes(r.id)) continue
    const [x, z, yaw, pitch] = angles[r.id]
    await p.evaluate(
      async ([x, z, yaw, pitch]) => {
        const w = await import('/world.js')
        w.preferences({ quality: 'fine' })
        w.placeMe(x, z, yaw)
        w.me.pitch = pitch
        for (let i = 0; i < 9; i++) await new Promise(requestAnimationFrame)
      },
      [x + r.x, z + r.z, yaw, pitch],
    )
    const frame = await p.screenshot()
    const c = createCanvas(416, 242)
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(await loadImage(frame), 0, 0, 416, 242)
    writeFileSync('public/materials/rooms/' + r.id + '.webp', c.toBuffer('image/webp', 88))
    await mapThumbnails(r.id)
    console.log(r.id)
    if (errors.length) throw Error(errors.join('\n'))
  }
} finally {
  await b.close()
}
