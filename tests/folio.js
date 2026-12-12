import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgl']})
const page=await browser.newPage({viewport:{width:1366,height:820},reducedMotion:'reduce'})
page.setDefaultTimeout(16000)
const issues=[]
page.on('pageerror',e=>{issues.push(String(e)); console.log('Page error',String(e))})
const click=q=>page.locator(q).first().click()
const ready=()=>page.waitForSelector('#loading[hidden]',{state:'attached'})
const journal=async()=>{await page.keyboard.press('j');await page.waitForSelector('.folio .journal')}
const sheet=v=>click('[data-collection='+v+']')
const dimensions=[[1366,820],[390,844],[320,564],[568,320]]
const render=async(name)=>{
 await page.evaluate(()=>document.fonts.ready)
 for(const [width,height] of dimensions){
    await page.setViewportSize({width,height})
    if (process.env.SHOTS) {
      mkdirSync(process.env.SHOTS,{recursive:true})
      await page.screenshot({path:process.env.SHOTS+'/'+name+width+'.jpg',quality:94,animations:'disabled'})
    }
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.folio,.leaves,.folio-body,.directory-controls,.folio summary,.record-line,.stats table,.route-cover,.editions,.folio .entry')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.tagName)),[],name+' overflow at '+width)
 }
 await page.setViewportSize({width:1366,height:820})
}
try {
 await page.goto(process.env.GAME_URL || 'http://localhost:'+(process.env.PORT||3000))
 await ready()
 await journal()
 assert.equal(await page.locator('.journal details').count(),61)
 await render('tables')
 await page.selectOption('#whichSeason','1')
 await page.fill('#filter','Crown & Ash')
 await click('[data-mark=crown]')
 await page.selectOption('#filterPlay','marked')
 assert.equal(await page.locator('.listing').count(),1)
 await click('.listing summary')
 await render('saved')
 await click('.listing [data-do=sit]')
 await page.waitForSelector('#skill')
 await page.selectOption('#skill','expert')
 await click('[data-v=practice]')
 await page.waitForSelector('.hand button')
 for(const n of [7,2,4,1,5,3,6]){
   await click('.hand button[data-v="'+n+'"]')
   await page.waitForFunction((n)=>!document.querySelector('.hand button[data-v="'+n+'"]'),n)
 }
 await page.waitForSelector('.royal-result')
 await click('[data-do=dismiss]')
 await page.waitForSelector('#hud:visible')
 await page.reload()
 await ready()
 await journal()
 await page.selectOption('#filterPlay','marked')
 assert.equal(await page.locator('.listing').count(),1)
 await page.waitForSelector('.listing i')
 await sheet('visits')
 assert.equal(await page.locator('.route-cover em').first().textContent(),'1 / 3')
 await render('journey')
 await sheet('record')
 await render('record')
 assert.equal(await page.locator('.record-line b').first().textContent(),'1')
 assert.match(await page.locator('.stats').textContent(),/7 decisions/)
 await click('.stat-head button')
 await click('.record-link')
 await page.waitForSelector('.record-turn')
 assert.deepEqual(issues,[])
 console.log('Passed, all 61 entries, bookmarked expert match, persisted journey, totals and participant history, 16 responsive cases.')
} catch(e) {
 console.log(page.url(),(await page.locator('body').innerText()).slice(-430))
 throw e
}finally {await browser.close()}
