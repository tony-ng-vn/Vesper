// Use one local browser and an independent disposable Socket.IO guest.
// The observer's camera is placed at walkable points. The other player
// uses normal public commands, including the actual seat and counter.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { io } from 'socket.io-client'
import { placeById } from '../public/life.js'
import { clear } from '../public/plan.js'

const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS || 'captures/cast-guests'
mkdirSync(dir, { recursive: true })
const viewport = { width: +process.env.WIDTH || 1248, height: +process.env.HEIGHT || 800 }
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--num-raster-threads=1',
  ],
})
const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
const errors = [],
  log = []
page.setDefaultTimeout(75000)
page.on('pageerror', (e) => errors.push(e.message.slice(0, 320)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-460))
})
await page.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
 window.observeGuest=id=>{
  const f=figures.get(id)
  if(!f?.peer)return null
  const {peer,g,ware}=f
  return {
   visible:g.visible,position:g.position.toArray(),style:f.style,
   rest:peer.seat?.id||null,fold:peer.sit,holding:ware?f.carrying:null,
   gesture:peer.gesture||'',head:f.headHeight,
   light:f.body.material.uniforms.houseLight.value.toArray(),
   direction:f.body.material.uniforms.houseDirection.value.toArray(),
   props:ware?ware.geometry.index.count/3:0,draws:renderer.info.render.calls,
   buffer:[renderer.domElement.width,renderer.domElement.height],
   rig:f.bone.packed.every(Number.isFinite),hand:f.bone.packed[13*16+13],
  }
 }`,
  })
})
let owner
const visitor = io(base, { autoConnect: false, transports: ['websocket'] })
visitor.on('notice', (message) => errors.push(message))
const send = (verb, opts = {}) => visitor.emit('do', { owner, verb, ...opts })
const move = (x, z, yaw) => {
  assert.ok(clear(x, z), 'Walking anchor ' + x + ',' + z)
  send('move', { x, z, yaw })
}
async function view(x, z, to, pitch) {
  assert.ok(clear(x, z), 'Camera ' + x + ',' + z)
  await page.evaluate(
    async ({ x, z, yaw, pitch }) => {
      const w = await import('/world.js')
      w.placeMe(x, z, yaw)
      w.me.pitch = pitch
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
    },
    { x, z, yaw: Math.atan2(x - to.x, z - to.z), pitch },
  )
  await page.waitForFunction((id) => {
    const f = window.observeGuest(id)
    return f?.visible && f.buffer[0] >= innerWidth - 1
  }, owner)
}
async function wait(expected, timeout = 20000) {
  return page.waitForFunction(
    ({ owner, expected }) => {
      const p = window.observeGuest(owner)
      return (
        p &&
        (p.visible || expected.rest === null) &&
        Object.entries(expected).every(([key, value]) => p[key] === value)
      )
    },
    { owner, expected },
    { timeout },
  )
}
async function shot(name, expected) {
  await wait(expected)
  const sample = await page.evaluate((id) => window.observeGuest(id), owner)
  assert.ok(sample.rig, 'Invalid rig for ' + name)
  await page.screenshot({ path: join(dir, name + '.jpg'), quality: 95 })
  log.push({ name, ...sample })
  console.log(name, sample.buffer, sample.draws, sample.props)
}
try {
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  await page.keyboard.press('h')
  owner = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Local visitor failed to connect')), 12000)
    visitor.once('state', (s) => {
      clearTimeout(timeout)
      resolve(s.me.id)
    })
    visitor.connect()
  })
  const seat = placeById('crown-6')
  move(seat.x + Math.sin(seat.yaw) * 1.15, seat.z + Math.cos(seat.yaw) * 1.15, seat.yaw - 0.58)
  send('wardrobe', { id: 2 })
  send('sit', { id: seat.id })
  await view(-1.14, 3.15, seat, -0.32)
  await shot('01-crown', { rest: seat.id, fold: 1, style: 2 })
  send('wardrobe', { id: 6 })
  await shot('02-pearl', { rest: seat.id, fold: 1, style: 6 })
  send('gesture', { id: 'clap' })
  await shot('03-applause', { gesture: 'clap' })
  await wait({ gesture: '' })
  send('rise')
  await wait({ rest: null, fold: 0 })
  const sofa = placeById('sofa-3')
  move(22.44, 5.95, sofa.yaw + 0.4)
  send('wardrobe', { id: 5 })
  send('serve', { id: 'tea' })
  send('sit', { id: sofa.id })
  await view(22.21, 6.04, sofa, -0.275)
  await shot('04-tea', { rest: sofa.id, fold: 1, style: 5, holding: 'tea' })
  send('gesture', { id: 'toast' })
  await shot('05-toast', { gesture: 'toast', holding: 'tea' })
  send('sip')
  await shot('06-sip', { gesture: 'sip', holding: 'tea' })
  await wait({ gesture: '', holding: null })
  send('rise')
  await wait({ rest: null, fold: 0 })
  const stool = placeById('supper-3')
  move(53.73, 15.76, 0)
  send('serve', { id: 'coffee' })
  send('wardrobe', { id: 4 })
  move(47, 27.37, stool.yaw)
  send('sit', { id: stool.id })
  await view(47.52, 32.06, stool, -0.221)
  await shot('07-coffee', { rest: stool.id, holding: 'coffee', style: 4 })
  send('sip')
  await wait({ gesture: 'sip' })
  await wait({ gesture: '', holding: null })
  send('rise')
  await wait({ rest: null, fold: 0 })
  move(53.73, 15.76, 0)
  send('serve', { id: 'cake' })
  send('wardrobe', { id: 7 })
  const bed = placeById('bed-2')
  move(42.12, -5.99, bed.yaw)
  send('sit', { id: bed.id })
  await view(42.32, -5.95, bed, -0.322)
  await shot('08-cake', { rest: bed.id, holding: 'cake', style: 7 })
  send('sip')
  await shot('09-bite', { gesture: 'eat', holding: 'cake' })
  await wait({ gesture: '', holding: null })
  send('gesture', { id: 'wave' })
  await shot('10-wave', { gesture: 'wave' })
  await wait({ gesture: '' })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  send('gesture', { id: 'wave' })
  await wait({ gesture: 'wave' })
  const poses = await page.evaluate(async (id) => {
    const samples = []
    for (let i = 0; i < 16; i++) {
      await new Promise(requestAnimationFrame)
      const f = window.observeGuest(id)
      if (f?.gesture !== 'wave') break
      samples.push(f.hand)
    }
    return samples
  }, owner)
  assert.ok(new Set(poses).size > 1, 'Need two distinct live wave frames')
  send('rise')
  await wait({ rest: null, fold: 0 })
  visitor.disconnect()
  await page.waitForFunction((id) => !window.observeGuest(id), owner)
  assert.deepEqual(errors, [])
  console.log('Distinct wave frames', new Set(poses).size)
} catch (error) {
  console.error(errors, owner && (await page.evaluate((id) => window.observeGuest?.(id), owner)))
  await page.screenshot({ path: join(dir, 'failed.jpg') })
  throw error
} finally {
  visitor.disconnect()
  writeFileSync(join(dir, 'report.json'), JSON.stringify({ viewport, log, errors }, null, 2))
  await browser.close()
}
