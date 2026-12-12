// Inspect the deployed WebGL characters at eye height. Camera placement is
// scripted, motion runs on the unmodified game clock and the public Talk UI.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS || 'captures/cast'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const viewport = { width: +process.env.WIDTH || 1060, height: +process.env.HEIGHT || 740 }
const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
const log = [],
  errors = []
page.setDefaultTimeout(160000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (event) => {
  if (event.type() === 'error') errors.push(event.text())
})
await page.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
    window.castSample = id => {
      const f=figures.get(id)
      const {body,bone,g}=f
      const geo=body.geometry
      const seam=geo.attributes.seam
      let shadowed=false
      for(let k=3;k<seam.array.length;k+=4)if(seam.array[k]>63){shadowed=true;break}
      return {
        id, buffer:[renderer.domElement.width,renderer.domElement.height],
        sceneDraws:renderer.info.render.calls, sceneTriangles:renderer.info.render.triangles,
        visible:g.visible, position:g.position.toArray(),heading:g.rotation.y,
        greeting:f.hello,reply:f.reply,seconds:castSeconds,repliedAt:f.lastReply,shadowed,close:f.near,triangles:geo.index.count/3,
        rig:Array.from(bone.packed),stride:body.material.uniforms.stride.value
      }
    }
    import { placeMe } from './navigation.js'
   window.faceResident=(id,d,a)=>{
      const r=residents.find(o=>o.id===id)
      const yaw=r.yaw+a
      placeMe(r.x+Math.sin(yaw)*d,r.z+Math.cos(yaw)*d,yaw)
      me.pitch=-.258
    }
  `,
  })
})
async function settle() {
  await page.evaluate(async () => {
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
  })
  await page.waitForFunction(() => window.castSample('bot0').buffer[0] >= innerWidth - 1)
}
async function capture(label, id) {
  const { rig, ...sample } = await page.evaluate((id) => window.castSample(id), id)
  assert.ok(sample.visible)
  assert.ok(sample.shadowed, 'Missing local shade for ' + label)
  assert.ok(rig.every(Number.isFinite))
  await page.screenshot({ path: join(dir, label + '.png') })
  log.push({ label, ...sample })
  console.log(label, sample.buffer, sample.sceneDraws, sample.sceneTriangles)
  return rig
}
try {
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await settle()
  await page.keyboard.press('h')
  await capture('01-arrival', 'bot0')
  await page.evaluate(() => faceResident('bot0', 1.77, 0.16))
  await settle()
  const idle = await capture('02-mara', 'bot0')
  await settle()
  assert.deepEqual(await page.evaluate(() => castSample('bot0').rig), idle)
  await page.keyboard.press('h')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => castSample('bot0').greeting > 0.12)
  const greeting = await capture('03-welcome', 'bot0')
  assert.notDeepEqual(greeting, idle)
  await page.locator('#tagbot0').click()
  await page.locator('#modal').waitFor({ state: 'visible' })
  await page.waitForFunction(
    () => document.querySelector('.resident-portrait img')?.naturalWidth === 384,
  )
  const opacity = await page.locator('#modal .conversation').evaluate(async (dialog) => {
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished))
    return getComputedStyle(dialog).opacity
  })
  assert.equal(opacity, '1')
  await page.screenshot({ path: join(dir, '03-talk.png') })
  await page.keyboard.press('Escape')
  await page.locator('#modal').waitFor({ state: 'hidden' })
  await page.waitForFunction(() => castSample('bot0').reply > 0.08, null, { timeout: 45000 })
  await capture('04-reply', 'bot0')
  await page.keyboard.press('h')
  await page.evaluate(async () => {
    const w = await import('/world.js')
    w.placeMe(0.35, 80.7, -0.072)
    w.me.pitch = -0.17
  })
  await settle()
  await page.waitForFunction(() => Math.abs(castSample('visitor-0').stride) > 0.08)
  const step = await capture('05-promenade', 'visitor-0')
  await page.waitForFunction(
    (z) => Math.abs(castSample('visitor-0').position[2] - z) > 0.39,
    log.at(-1).position[2],
  )
  const next = await capture('06-promenade', 'visitor-0')
  assert.notDeepEqual(step, next)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [i, name] of [
    [3, 'iris'],
    [8, 'perrin'],
    [10, 'mercer'],
  ]) {
    await page.evaluate((i) => window.faceResident('bot' + i, 1.48, 0.15), i)
    await settle()
    await capture(name, 'bot' + i)
  }
  assert.deepEqual(errors, [])
} catch (error) {
  const { rig, ...sample } = await page.evaluate(() => window.castSample?.('bot0') || {})
  console.log('Last visible state', sample)
  await page.screenshot({ path: join(dir, 'failed.png') })
  throw error
} finally {
  writeFileSync(join(dir, 'cast.json'), JSON.stringify({ viewport, log, errors }, null, 2))
  await browser.close()
}
