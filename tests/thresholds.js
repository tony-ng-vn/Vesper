// Render matching camera rays either side of the travel budget. The reference
// here is a motion frame with full neighbouring rooms, without postprocessing.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { clear } from '../public/plan.js'
const dir = process.env.SHOTS || 'captures/thresholds'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 848, height: 530 }, reducedMotion: 'reduce' })
const issues = [],
  results = []
page.setDefaultTimeout(90000)
page.on('pageerror', (e) => issues.push(e.message))
await page.route('**/world.js', async (route) => {
  const response = await route.fetch()
  const body =
    (await response.text()).replace(/const farArch\s*=/, 'const farArch = !window.referenceFrame && ') +
    `
   import { placeMe } from './navigation.js'
   window.gotoView=(...args)=>{placeMe(...args);me.pitch=.035;renderVersion++}
   window.warm=()=>!inMotion&&pendingMaps===0&&sightlines(roomAt(me.x,me.z),false,true).every(id=>distant.has(id))
   window.compareViews=()=>{
     const gl=renderer.getContext(),w=renderer.domElement.width,h=renderer.domElement.height
     const shot=(reference)=>{
       const start=performance.now()
       window.referenceFrame=reference
       renderer.info.reset()
       inMotion=true
       visibleRooms(oldRoom,false)
       reflectedWorld(false)
       photograph(false)
       const pixels=new Uint8Array(w*h*4)
       gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
       const time=performance.now()-start
       const visible=[...distant].filter(([,g])=>g.visible).map(([id])=>id)
       return {pixels,metrics:{ms:Math.round(time),calls:renderer.info.render.calls,tris:renderer.info.render.triangles,visible}}
     }
     const base=shot(true), approx=shot(false)
     let sum=0,black=0,different=0
     for(let k=0;k<w*h*4;k+=4){
       let c=0,old=0,now=0
       for(let j=0;j<3;j++){
         old+=base.pixels[k+j]
         now+=approx.pixels[k+j]
         c+=Math.abs(base.pixels[k+j]-approx.pixels[k+j])
       }
       sum+=c
       if(old>50&&now<10)black++
       if(c>48)different++
     }
     const canvas=document.createElement('canvas')
     canvas.width=2*w;canvas.height=h
     const ctx=canvas.getContext('2d')
     for(const [i,shot] of [base,approx].entries()){
       const b=ctx.createImageData(w,h)
       for(let j=0;j<h;j++)b.data.set(shot.pixels.subarray(j*4*w,(j+1)*4*w),(h-1-j)*4*w)
       ctx.putImageData(b,i*w,0)
     }
     inMotion=false
     renderVersion++
     return {delta:sum/(w*h*3),black,percent:different*100/(w*h),base:base.metrics,fast:approx.metrics,photo:canvas.toDataURL('image/jpeg',.9)}
   }`
  await route.fulfill({ response, body })
})
try {
  // This test forces the reduced room pass, which only Performance requests.
  await page.addInitScript(() => {
    localStorage.vesperPrefs = JSON.stringify({ quality: 'speed' })
  })
  await page.goto('http://localhost:' + (process.env.PORT || 3000))
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  for (const [id, x, z, yaw, exact] of [
    ['crown', 0, 7.32, 0],
    ['east', 0, 7.32, -1.03],
    ['library', -24, 7.32, -1.04],
    ['hall', 24, 31.3, 0],
    ['side', 25.5, 30.6, 0.06],
    ['steps', 0, -17, 0, true],
    ['garden', 0, 80.8, 0],
    ['arch', 0, 56.9, 0],
    ['door', 0, 15, 0, true],
  ]) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue
    if (!clear(x, z)) {
      console.log(id, 'obstructed')
      continue
    }
    await page.evaluate((point) => gotoView(...point), [x, z, yaw])
    await page.evaluate(async () => {
      for (let i = 0; i < 7; i++) await new Promise(requestAnimationFrame)
    })
    await page.waitForFunction(() => warm())
    const { photo, ...result } = await page.evaluate(() => compareViews())
    writeFileSync(dir + '/' + id + '.jpg', Buffer.from(photo.split(',')[1], 'base64'))
    console.log(
      id,
      result.delta.toFixed(2),
      result.percent.toFixed(2) + '%',
      result.black,
      result.base.tris,
      result.fast.tris,
    )
    results.push({ id, ...result })
    if (exact) assert.equal(result.delta, 0)
    assert.ok(!result.fast.visible.includes('vault'))
    assert.ok(result.delta < 6 && result.black < 200)
  }
  assert.deepEqual(issues, [])
} finally {
  writeFileSync(dir + '/report.json', JSON.stringify({ issues, results }, null, 2))
  await browser.close()
}
