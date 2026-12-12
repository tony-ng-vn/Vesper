// Compare cached turns to fresh geometry at the *same* view, not to another
// camera pose. Read the frames in the render callback before swap/clear.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 896, height: 560 }, reducedMotion: 'reduce' })
await p.addInitScript(() => localStorage.setItem('vesperPrefs', JSON.stringify({ quality: 'speed' })))
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(-650))
})
await p.route('**/world.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()).replace('nowInHouse = hooks.clock || Date.now', 'nowInHouse = () => 1797106500000') +
      `
 window.turnReady=()=>!!oldRoom && !!renderer?.info.render.calls && !pendingMaps
 window.compareTurn=()=>{
   const gl=renderer.getContext()
   const {width:w,height:h}=renderer.domElement
   function read() {
     const a=new Uint8Array(w*h*4)
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
     return a
   }
   const approx=read()
   const calls=renderer.info.render.calls
   visibleRooms(oldRoom,false)
   photograph(false)
   const direct=read()
   let sum=0, border=0, black=0
   for(let i=0;i<approx.length;i+=4){
     const delta=(Math.abs(approx[i]-direct[i])+Math.abs(approx[i+1]-direct[i+1])+Math.abs(approx[i+2]-direct[i+2]))/3
     sum+=delta
     const x=i/4%w,y=Math.floor(i/(4*w))
     if(x<3||x>=w-3||y<3||y>=h-3){
       border+=delta
       if(approx[i]+approx[i+1]+approx[i+2]<4)black++
     }
   }
   return {calls,width:w,quality,mean:sum/(w*h),border:border/((w+h)*6),black}
 }`,
  })
})
try {
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 80000 })
  await p.waitForFunction(() => window.turnReady?.())
  const stats = await p.evaluate(async () => {
    const w = await import('/world.js')
    const frame = () => new Promise(requestAnimationFrame)
    const results = []
    w.people([{ id: 'walker', x: -1, z: 1.7, yaw: 0.12, color: 1 }])
    // The first glimpse also streams adjacent rooms. Let those complete
    // before testing the steady pan path. A map arrival invalidates it.
    for (let i = 0; i < 6 || !turnReady(); i++) {
      if (i > 240) throw Error('room never became ready')
      await frame()
    }
    for (const [yaw, pitch] of [
      [0.01, 0.04],
      [0.07, 0.05],
      [-0.035, 0.03],
      [-0.04, 0.035],
      [-0.05, 0.04],
      [0.72, 0.18],
      [0.7, 0.16],
    ]) {
      w.me.yaw = yaw
      w.me.pitch = pitch
      await frame()
      results.push(compareTurn())
    }
    return results
  })
  console.table(stats)
  assert.deepEqual(errors, [])
  assert.ok(stats.every((s) => s.quality === 'speed' && s.width <= 528))
  assert.ok(stats.some((s) => s.calls < 15))
  assert.ok(stats.every((s) => s.mean < 13 && s.border < 23 && s.black < 5))
} finally {
  await browser.close()
}
