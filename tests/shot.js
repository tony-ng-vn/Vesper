import { chromium } from 'playwright-core'
import { join } from 'node:path'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  p.on('pageerror', (e) => console.error(e))
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.waitForSelector('.marker.near')
  await p.screenshot({ path: join(process.env.SHOTS || '.', 'arena.jpg'), quality: 94 })
} finally {
  await b.close()
}
