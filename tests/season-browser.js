import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    ...(process.env.ROOMS
      ? ['--disable-webgl']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
let errors = []
async function open(width, height) {
  const p = await b.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(60000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('Error:', e)
  })
  await p.route('**/main.js', async (route) => {
    const res = await route.fetch()
    await route.fulfill({
      response: res,
      body:
        (await res.text()) +
        `
       window.checkedVenues=new Map()
       onStream(socket, (label, s)=>{
         if(label !== 'state') return
         if(s.match && s.season) {
           const id=s.match.id
           const where=roomAt(me.x,me.z)?.id
           const expected=table(id)
           window.checkedVenues.set(s.match.key,{id, where,room:expected?.room,range:distance(me,expected)-expected.radius})
         }
       })
    `,
    })
  })
  await p.goto('http://localhost:' + (process.env.PORT || 3000))
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  return p
}
async function shot(p, id) {
  if (process.env.SHOTS)
    await p.screenshot({
      path: process.env.SHOTS + '/' + id + '.jpg',
      quality: 93,
      animations: 'disabled',
    })
}
async function press(p, s) {
  await p.locator(s).first().click()
}
try {
  let p = await open(1100, 730)
  let mobile = await open(393, 852)
  await shot(mobile, 'mobile')
  if (process.env.ROOMS) await press(p, '#roomAccess [data-v=crown]')
  else await p.keyboard.press('e')
  await press(p, '[data-v="private"]')
  const code = await p.locator('.code').textContent()
  await press(mobile, '[data-do="social"]')
  await mobile.fill('#join input', code)
  await press(mobile, '#join button')
  await p.waitForSelector('.hand button')
  await mobile.waitForSelector('.hand button')
  await shot(mobile, 'mobileMatch')
  await press(mobile, '.hand button')
  await press(p, '.hand button')
  await p.getByText(/Round 2 of 7/).waitFor()
  console.log('Two browsers advanced a private match')
  await press(mobile, '[data-do="confirmResign"]')
  await press(mobile, '[data-do="resign"]')
  await press(p, '[data-do="dismiss"]')
  await mobile.close()
  await p.waitForSelector('#hud:visible')
  if (process.env.ROOMS) await press(p, '#roomAccess [data-v=crown]')
  else await p.keyboard.press('e')
  await press(p, '[data-do="setup"]')
  for (let [key, v] of [
    ['count', '3'],
    ['first', 'crown'],
    ['second', 'twenty'],
    ['third', 'twenty'],
    ['duel', 'twenty'],
    ['final', 'twenty'],
  ])
    await p.selectOption('#' + key, v)
  await shot(p, 'setup')
  await press(p, '[data-do="start"][data-v="practice"]')
  await p.waitForSelector('[data-do="ready"]')
  await shot(p, 'standings')
  for (let i = 0; i < 200; i++) {
    if (!i) console.log('Starting the tournament')
    let action = await p.evaluate(() => {
      for (let verb of ['dismiss', 'end', 'ready', 'act']) {
        let el = document.querySelector('[data-do="' + verb + '"]')
        if (el && el.offsetWidth) {
          if (verb === 'act') el = [...document.querySelectorAll('[data-do="act"]')].at(-1)
          if (verb !== 'end') el.click()
          return verb
        }
      }
    })
    if (action === 'end') {
      console.log('Season finished')
      break
    }
    if (action === 'ready') console.log('Advancing stage')
    if (i === 1) await shot(p, 'sharedTable')
    await p.waitForTimeout(300)
  }
  await p.waitForSelector('[data-do="end"]')
  const actual = await p.evaluate(() => [...window.checkedVenues.values()])
  assert.ok(actual.length > 0)
  for (const v of actual) {
    assert.equal(v.where, v.room, JSON.stringify(v))
    assert.ok(v.range > 0 && v.range < 1.5, JSON.stringify(v))
  }
  console.log('Verified tournament landings', actual)
  await shot(p, 'champion')
  await press(p, '[data-do="end"]')
  await p.waitForSelector('#hud:visible')
  await shot(p, 'afterseason')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
