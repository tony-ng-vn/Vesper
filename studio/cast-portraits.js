// Resolve the game masks against transparency. Supersampling and encoding
// happen in Chromium so the shader and texture paths match the game.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { residents } from '../public/plan.js'
import { guestStyles } from '../public/wardrobe.js'
import { bundle } from './cast-bundle.js'
const guests = process.argv.includes('--guests')
const destination = process.argv.slice(2).find((arg) => arg !== '--guests') || 'public/materials'
mkdirSync(destination, { recursive: true })
const html = `<!doctype html>
<meta charset="utf-8">
<script type="module">
${bundle}
loadMesh()
const nap=await new T.TextureLoader().loadAsync(texture)
nap.wrapS=nap.wrapT=T.RepeatWrapping
const canvas=document.createElement('canvas')
const size=384
canvas.width=canvas.height=size
const ctx=canvas.getContext('2d',{willReadFrequently:true})
ctx.imageSmoothingQuality="high"
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setSize(3*size,3*size)
renderer.setClearColor(0,0)
const scene=new T.Scene(),figures=new Map()
const camera=new T.PerspectiveCamera(33,1,.01,12)
const studio={id:'arena'}
const company=createCompany(T,kit,{velvetNR:{value:nap}},{value:null},scene,figures,()=>0,()=>studio)
company.light(shadows())
const angles=[-.193,.201,-.271,.238,-.274,.049,.281,-.263,.263,-.052,.012,-.038]
const guest=${guests}
window.render=i=>{
  const g=company.actor(i,i,guest?{x:0,z:0,yaw:-Math.PI,color:i}:null)
  const f=figures.get(i)
  for(let j=0;j<23;j++)company.animate({x:0,z:1.76},studio,.1,j*.1,false,false)
  f.shadow.visible=false
  const angle=angles[i]||0, radius=(f.cut%2?1.047:1.176)*g.scale.y*(guest?1.05:1)
  const target=g.position.y+(f.cut%2?1.604:1.617)*g.scale.y
  camera.position.set(radius*Math.sin(angle),target+.016,radius*Math.cos(angle))
  camera.lookAt(0,target,0)
  renderer.render(scene,camera)
  ctx.clearRect(0,0,size,size)
  ctx.drawImage(renderer.domElement,0,0,size,size)
  const pixels=ctx.getImageData(0,0,size,size).data
  let visible=0,open=0
  for(let p=3;p<pixels.length;p+=4){if(pixels[p]>225)visible++;if(!pixels[p])open++}
  if(visible<size*size*.19||open<size*size*.22)throw Error('Missing mask or transparency')
  let encoded,quality=.936
  for(;quality>.6;quality-=.025){
    encoded=canvas.toDataURL('image/webp',quality).split(',')[1]
    if(encoded.length<40000)break
  }
  company.remove(i,f)
  return {encoded,quality}
}
</script>`
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(135000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.setContent(html)
  await page.waitForFunction(() => typeof window.render === 'function')
  const finished = []
  for (const [i, resident] of (guests ? guestStyles : residents).entries()) {
    const { encoded, quality } = await page.evaluate((i) => window.render(i), i)
    const data = Buffer.from(encoded, 'base64')
    const file = join(destination, (guests ? 'guest-' : 'cast-') + resident.id + '.webp')
    if (data.length > 30000 || data.subarray(8, 12).toString() !== 'WEBP')
      throw Error('Unsupported image ' + file)
    console.log(file, resident.name, quality.toFixed(3), data.length)
    finished.push([file, data])
  }
  if (errors.length) throw Error(errors.join('\n'))
  for (const [file, data] of finished) writeFileSync(file, data)
} finally {
  await browser.close()
}
