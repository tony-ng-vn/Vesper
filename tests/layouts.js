// Build first-turn fixtures with the real engine. The hooks below exist only
// in this test page. Never add them to the browser application.
import { catalog, start, view } from '../server/games.js'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = 'http://localhost:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS || 'captures/layouts'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl'],
})
const page = await browser.newPage({ reducedMotion: 'reduce' })
const issues = []
page.on('pageerror', (e) => issues.push(e.message))
const all = catalog().map(({ id }) => {
  const s = start(id, ['Alexandra', 'Montgomery'])
  return { ...view(s, 0), key: 'test' + id }
})
await page.route('**/main.js', async (route) => {
  const response = await route.fetch()
  await route.fulfill({
    response,
    body:
      (await response.text()) +
      `
 window.layoutTest=(items)=>{
   const faulty=[]
   for(const m of items){
     close()
     data.match=null
     seat(m.id)
     const problems=[]
     function check(query,tag){
       for(const el of modal.querySelectorAll(query)){
         if (el.clientWidth && el.scrollWidth>el.clientWidth+2){
           problems.push(tag+':'+el.className+' +'+(el.scrollWidth-el.clientWidth));break
         }
       }
     }
     const panel=modal.querySelector('.seating')
     if(!panel?.querySelector('.players') || !panel?.querySelector('.learn'))problems.push('details')
     check('.seating,.players,.seating p,.seating button,.stack','entry')
     const roles=practiceRoles(m.id)
     if (roles) {
       const control=panel.querySelector('#practiceSeat')
       if(control?.value!=='0' || control.options[0].text!==roles[1])
         problems.push('missing first role')
       seat(m.id, 1)
       const second=modal.querySelector('#practiceSeat')
       if(!!modal.querySelector('#skill')===(m.id==='constellation'))
         problems.push('practice level')
       if(second?.value!=='1' || second.options[1].text!==roles[2])
         problems.push('missing second role')
       for(const select of modal.querySelectorAll('.practice-order select')){
         if(!select.labels.length || select.getBoundingClientRect().height<44)
           problems.push('practice control '+select.id)
       }
       check('.practice-order,.practice-order label,.practice-order select','practice')
     } else if(panel.querySelector('#practiceSeat')) problems.push('unexpected seat selector')
     data.match=m
     matchView()
     check('.tabletop,.felt,.hand,.grid,.matchTitle,.hint,.row,.move,.strip,.cell,.card','match')
     const r=modal.querySelector('.felt').getBoundingClientRect()
     for(const e of modal.querySelectorAll('.felt [data-do=act]')){
       const c=e.getBoundingClientRect()
       if(c.x<r.left-1 || c.right>r.right+1 || c.y<Math.max(0,r.top)-1 ||
          c.bottom>Math.min(innerHeight,r.bottom)+1 || c.height<8 || c.width<8){
         problems.push('action '+e.className+' at '+Math.round(c.x)+','+Math.round(c.y)+
           ' ends at '+Math.round(c.bottom)+' / '+Math.round(Math.min(innerHeight,r.bottom)))
         break
       }
     }
     if(problems.length)faulty.push([m.id,problems])
   }
   return faulty
 }`,
  })
})
try {
  await page.goto(base)
  await page.waitForSelector('#loading[hidden]', { state: 'attached' })
  const report = {}
  for (let [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [1280, 800],
    [375, 667],
    [844, 390],
    [1024, 620],
    [393, 852],
  ]) {
    await page.setViewportSize({ width, height })
    const problems = await page.evaluate((items) => layoutTest(items), all)
    console.log(width, JSON.stringify(problems).slice(0, 880))
    report[width] = problems
  }
  writeFileSync(dir + '/layouts.json', JSON.stringify({ games: all.length, issues, report }, null, 2))
  assert.deepEqual(issues, [])
  assert.equal(Object.values(report).flat().length, 0)
  console.log(all.length, 'games × 2 states × 9 sizes')
} finally {
  await browser.close()
}
