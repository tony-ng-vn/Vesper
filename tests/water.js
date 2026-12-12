import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { fountains } from '../public/palace.js'
import { clear } from '../public/plan.js'

const points = {
  terrace: [8.55, 74.9, 0.637, -0.153],
  lip: [5.85, 74.23, 0, -0.324],
  west: [-8.48, 74.66, -0.679, -0.187],
}
function checkGeometry() {
  const sky = new T.Texture()
  const { fountain, reflect } = fountains(T, sky)
  const uniforms = fountain.children[0].material.uniforms
  const view = new T.PerspectiveCamera(65, 16 / 9, 0.045, 95)
  const original = {},
    canvas = new EventTarget()
  let target = original,
    captures = 0
  const renderer = {
    domElement: canvas,
    getRenderTarget: () => target,
    setRenderTarget: (t) => {
      target = t
    },
    render(_, mirror) {
      captures++
      assert.equal(target.width, 336)
      assert.equal(target.height, 144)
      assert.ok(Math.abs(mirror.position.y - (2 * 0.576 - view.position.y)) < 1e-6)
    },
  }
  for (const [x, z, yaw, pitch] of Object.values(points)) {
    assert.ok(clear(x, z))
    view.position.set(x, 1.81, z)
    view.rotation.set(pitch, yaw, 0, 'YXZ')
    assert.equal(reflect(renderer, null, view, true), true)
    assert.equal(target, original)
    assert.equal(reflect(renderer, null, view, true), false)
    const mat = uniforms.basinMatrix.value
    const u = Math.sign(x) * 5.85
    const landing = new T.Vector3(u, 0.576, 71.4)
    const reflectedEye = new T.Vector3(x, 2 * 0.576 - view.position.y, z)
    const facade = landing.clone().sub(reflectedEye).multiplyScalar(3).add(reflectedEye)
    const sample = facade.applyMatrix4(mat)
    landing.applyMatrix4(mat)
    assert.ok(Math.hypot(landing.x - sample.x, landing.y - sample.y) < 1e-6)
    for (const y of [0.541, 0.576, 0.579, 1.1]) {
      const q = new T.Vector3(u, y, 71.4).applyMatrix4(mat)
      assert.ok(Math.abs(q.x) < 1 && Math.abs(q.y) < 1)
      assert.equal(q.z < -1, y < 0.577)
      q.applyMatrix4(uniforms.basinInverse.value)
      assert.ok(Math.hypot(u - q.x, q.y - y, 71.4 - q.z) < 1e-5)
    }
  }
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.equal(uniforms.basinReady.value, 0)
  assert.equal(reflect(renderer, null, view, true), true)
  view.position.set(0, 1.81, 80)
  view.rotation.set(0, Math.PI, 0, 'YXZ')
  assert.equal(reflect(renderer, null, view, true), false)
  assert.equal(captures, Object.keys(points).length + 1)
  console.log('Basin height, projection, clip, reuse, restore and culling passed')
}
checkGeometry()
if (process.argv.includes('--geometry')) process.exit(0)

const dir = process.env.SHOTS || 'captures/water'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
const width = Number(process.env.WIDTH || 1160),
  height = Math.round((width * 9) / 16)
const report = []
const errors = []
async function changedPixels(a, b) {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas')
  const ctx = createCanvas(width, height).getContext('2d')
  const read = async (path) => {
    ctx.drawImage(await loadImage(dir + '/' + path + '.png'), 0, 0)
    return ctx.getImageData(0, 0, width, height).data
  }
  const [before, after] = [await read(a), await read(b)]
  let count = 0
  for (let i = 0; i < before.length; i += 4) {
    if (
      Math.abs(before[i] - after[i]) +
        Math.abs(before[i + 1] - after[i + 1]) +
        Math.abs(before[i + 2] - after[i + 2]) >
      18
    )
      count++
  }
  return count
}
const instrumentation = `
  window.monitorWater=()=>{
    window.passes=[]
    const draw=renderer.render.bind(renderer)
    renderer.render=(scene,camera)=>{
      const t=renderer.getRenderTarget()
      if(t?.texture.name!=='Garden · water reflection')return draw(scene,camera)
      const before=renderer.info.render.calls, n=renderer.info.render.triangles, start=performance.now()
      draw(scene,camera)
      window.passes.push({
        width:t.width,height:t.height,draws:renderer.info.render.calls-before,
        triangles:renderer.info.render.triangles-n,cpuMS:performance.now()-start})
    }
  }
  window.basinState=()=>({
    width:renderer.domElement.width,height:renderer.domElement.height,
    moving:inMotion,pendingMaps,room:oldRoom?.id,
    ready:waterFeature?.fountain.children[0].material.uniforms.basinReady?.value,
    passes:window.passes.slice()
  })
  window.basinPixels=()=>{
    const rt=waterFeature.fountain.children[0].material.uniforms.basinColor.value.renderTarget
    const {width:w,height:h}=rt
    const pixels=new Uint8Array(w*h*4)
    renderer.readRenderTargetPixels(rt,0,0,w,h,pixels)
    const canvas=document.createElement('canvas')
    canvas.width=w; canvas.height=h
    const ctx=canvas.getContext('2d')
    const image=ctx.createImageData(w,h)
    let low=255,high=0
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
      const k=(y*w+x)*4, s=((h-y-1)*w+x)*4
      for(let c=0;c<3;c++){
        let b=pixels[s+c]
        image.data[k+c]=255*Math.pow(b/255,1/2.2)
        low=Math.min(low,b);high=Math.max(high,b)
      }
      image.data[k+3]=255
    }
    ctx.putImageData(image,0,0)
    return {low,high,png:canvas.toDataURL().split(',')[1]}
  }
  window.waterOnly=(enabled,phase=0)=>{
    waterFeature.fountain.children[0].material.uniforms.basinReady.value=enabled?1:0
    waterFeature.time.value=phase
    composeActors(true)
  }
`
async function run(before) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(75000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(-940))
      console.error(errors.at(-1))
    }
  })
  await page.route('**/world.js', async (route) => {
    const response = await route.fetch()
    let body = await response.text()
    if (before) body = body.replace('waterFeature?.reflect(', 'waterFeature?.reflect?.(')
    await route.fulfill({ response, body: body + '\n' + instrumentation })
  })
  if (before)
    await page.route('**/palace.js', (r) =>
      r.fulfill({ body: readFileSync(process.env.BEFORE_WATER), contentType: 'text/javascript' }),
    )
  try {
    await page.goto('http://127.0.0.1:' + (process.env.PORT || 3000))
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    await page.keyboard.press('h')
    await page.evaluate(() => window.monitorWater())
    const selected = process.argv.slice(2)
    for (const [name, point] of Object.entries(points)) {
      if (selected.length && !selected.includes(name)) continue
      const label = (before ? 'before-' : '') + name
      const stat = await page.evaluate(async (point) => {
        const w = await import('/world.js')
        const start = performance.now()
        w.placeMe(...point)
        w.me.pitch = point[3]
        for (let i = 0; i < 180; i++) {
          await new Promise(requestAnimationFrame)
          const status = window.basinState()
          if (i > 4 && !status.moving && !status.pendingMaps && status.room === 'promenade') break
        }
        return { ...window.basinState(), settleMS: performance.now() - start }
      }, point)
      await page.screenshot({ path: dir + '/' + label + '.png' })
      report.push({ label, point, ...stat })
      writeFileSync(dir + '/frames.json', JSON.stringify({ report, errors }, null, 2))
      console.log(
        label,
        stat.width,
        stat.height,
        Math.round(stat.settleMS),
        'ms',
        stat.passes.at(-1) || 'sky',
      )
      assert.deepEqual(errors, [])
      if (before) continue
      assert.equal(stat.ready, 1)
      const raw = await page.evaluate(() => window.basinPixels())
      assert.ok(raw.high - raw.low >= 45)
      writeFileSync(dir + '/' + label + '-map.png', Buffer.from(raw.png, 'base64'))
      if (name === 'terrace') {
        await page.evaluate(() => window.waterOnly(false))
        await page.screenshot({ path: dir + '/sky-only.png' })
        await page.evaluate(() => window.waterOnly(true, 0.51))
        await page.screenshot({ path: dir + '/wave.png' })
        const next = await page.evaluate(() => window.basinState().passes.length)
        assert.equal(next, stat.passes.length)
        const sky = await changedPixels(label, 'sky-only'),
          wave = await changedPixels(label, 'wave')
        console.log('Pixels changed by architecture / moving water', sky, wave)
        report.at(-1).pixels = { sky, wave }
        writeFileSync(dir + '/frames.json', JSON.stringify({ report, errors }, null, 2))
        assert.ok(sky > width * height * 0.001)
        assert.ok(wave > width * height * 0.001)
      }
    }
    if (!before && process.env.RESET_WATER === '1') {
      const prior = await page.evaluate(() => {
        const count = window.basinState().passes.length
        window.loseBasin = document
          .querySelector('canvas')
          .getContext('webgl2')
          .getExtension('WEBGL_lose_context')
        window.loseBasin.loseContext()
        return count
      })
      await page.waitForTimeout(480)
      await page.evaluate(() => window.loseBasin.restoreContext())
      await page.waitForFunction(
        (n) => window.basinState().passes.length > n && window.basinState().ready === 1,
        prior,
      )
      await page.screenshot({ path: dir + '/restored.png' })
      console.log('Basin redrawn after WebGL reset')
    }
  } finally {
    await page.close()
  }
}
try {
  if (process.env.BEFORE_WATER) await run(true)
  await run(false)
  assert.ok(report.length > 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
