// Clean, repeatable game camera frames for lighting review.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
const dest = process.env.SHOTS || 'captures'
mkdirSync(dest, { recursive: true })
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })
p.setDefaultTimeout(90000)
p.on('pageerror', console.error)
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.keyboard.press('h')
  for (const [name, pos] of Object.entries({
    'Grand-Arena': [0, 7.32, 0, 0.065],
    Regalia: [1.43, 3.45, 0.41, -0.228],
    Gallery: [-4.14, 5.38, -0.65, 0.165],
    'Death-Room': [24, -16, 0, -0.03],
    Library: [-24, 7, 0, -0.07],
    'Mosaic-Hall': [-24, -17, 0.05, -0.105],
  })) {
    await p.evaluate(async ([x, z, yaw, pitch]) => {
      const w = await import('/world.js')
      w.preferences({ quality: 'fine' })
      w.placeMe(x, z, yaw)
      w.me.pitch = pitch
      for (let i = 0; i < 9; i++) await new Promise(requestAnimationFrame)
    }, pos)
    await p.waitForTimeout(850)
    await p.screenshot({ path: join(dest, name + '.jpg'), quality: 96 })
    console.log(name)
  }
} finally {
  await b.close()
}
