// Run against a disposable house. Native CSS selection, browser decoding
// and paint, with identical legal deals from the real rules engine.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { view, start, play } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'

const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const out = process.env.SHOTS || 'captures/plates'
const sizes = (process.env.SIZES || '320x568,390x844,1280x800,1920x1080,390x844x2,390x844x3').split(',')
const cases = (process.env.GAMES || 'entry,crown,ash,spent,river,small,scale,bells,bid').split(',')
let seed = 20711
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
// A different prize or coaching line can move a small card a fraction of
// a pixel. Compare the same completed game instead of two random reviews.
function review(id) {
  const s = start('crown', ['Rose', 'Amber'])
  s.pots = id === 'reviewAsh' ? [-4, 3, 5, -2, 2, 1, 4] : [3, -4, 5, -2, 2, 1, 4]
  const match = { s, ids: ['guest', 'other'] },
    users = { guest: {} }
  match.record = beginRecord(match, users)
  for (const [i, rank] of [7, 2, 4, 1, 5, 3, 6].entries()) {
    assert.ok(recordMove(match, 0, String(rank), 'human'))
    assert.ok(recordMove(match, 1, String(id === 'reviewDraw' ? rank : i + 1), 'bot'))
  }
  assert.ok(s.over)
  const picked = playerRecord(completeRecord(id, match, users), 'guest')
  return { ...picked, ended: 1796827500000 }
}
function deal(id) {
  if (id.startsWith('review')) return review(id)
  if (id.startsWith('entry')) return null
  const s = start(['ash', 'crown', 'spent'].includes(id) ? 'crown' : id, ['Rose', 'Amber'])
  if (s.id === 'crown') {
    s.pots = [3, -4, 5, -2, 2, 1, 4]
    if (id === 'ash') s.pots = [-4, 3, 5, -2, 2, 1, 4]
    if (id === 'spent')
      for (let r = 1; r <= 4; r++) {
        assert.ok(play(s, 0, String(r)))
        assert.ok(play(s, 1, String([1, 5, 2, 3][r - 1])))
      }
  }
  return { ...view(s, 0), key: id + '-art' }
}
const states = Object.fromEntries(cases.map((id) => [id, deal(id)]))
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--disable-webgl', '--disable-gpu', '--no-sandbox', '--mute-audio'],
})
try {
  for (const size of sizes) {
    const [width, height, dpr = 1] = size.split('x').map(Number)
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 700,
      isMobile: width < 700,
      deviceScaleFactor: dpr,
      reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(75000)
    const fixture = async (route) => {
      const response = await route.fetch()
      await route.fulfill({
        response,
        body:
          (await response.text()) +
          `
       window.poseEntry=seat
       window.poseReview=record=>{
          let reply
          const local = reviews({
            socket:{on:(event,handler)=>{if(event==='records')reply=handler}},
            send:(_,q)=>reply({...q,rows:[record]}),
            getData:()=>({me:data.me,match:{over:true}}),
            mode:()=>mode,panel,esc,button,actions,actionFace,icon,name,toast,
          })
          return local.open(record.id)
       }
       window.poseTable=m=>{
          data.match=m
          matchView()
          const timer=modal.querySelector('#timer')
          if(timer)timer.textContent='1∶30'
       }`,
      })
    }
    await page.route('**/main.js', fixture)
    await page.goto(base)
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    await page.unroute('**/main.js', fixture)
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    for (const id of cases) {
      if (id.startsWith('entry')) {
        if (id === 'entry') await page.click('#roomAccess [data-v=crown]')
        else await page.evaluate((game) => poseEntry(game), id.slice(5).toLowerCase())
        await page.waitForSelector('.players')
        await page.waitForTimeout(250)
        await page.waitForSelector('#toast.visible', { state: 'hidden' })
      } else if (id.startsWith('review')) {
        await page.evaluate((m) => poseReview(m), states[id])
        await page.locator('.record-hand .chosen').first().scrollIntoViewIfNeeded()
      } else await page.evaluate((m) => poseTable(m), states[id])
      const path = out + '/' + id + '-' + size
      const boxes = await page.evaluate(async () => {
        const root = document.querySelector('#modal')
        await document.fonts.ready
        await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode()))
        const files = new Set()
        const boxes = []
        const pattern =
          /\/materials\/(compact\/)?(ivory-ash|ivory-card|cinder(-lit)?|sovereign(-lit)?|timekeeper|balance|diadem|stakes)\.webp/
        for (const el of root.querySelectorAll('*')) {
          const src = el.matches('img') ? el.currentSrc : getComputedStyle(el).backgroundImage
          const url = src.match(pattern)
          if (!url) continue
          files.add(url[0])
          const r = el.getBoundingClientRect(),
            s = devicePixelRatio
          if (!r.width || !r.height) continue
          const area = [
            Math.max(0, Math.floor(r.x * s)),
            Math.max(0, Math.floor(r.y * s)),
            Math.min(innerWidth * s, Math.ceil(r.right * s)),
            Math.min(innerHeight * s, Math.ceil(r.bottom * s)),
          ]
          boxes.push({ file: url[2], compact: !!url[1], area })
        }
        await Promise.all(
          Array.from(files, async (src) => {
            const img = new Image()
            img.src = src
            await img.decode()
          }),
        )
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        return boxes
      })
      assert.ok(boxes.length, id + ' has no visible tabletop art')
      writeFileSync(path + '.json', JSON.stringify(boxes))
      await page.screenshot({ path: path + '.png', animations: 'disabled', scale: 'device' })
    }
    await page.close()
    assert.deepEqual(errors, [])
    console.log(size, cases.join(','))
  }
} finally {
  await browser.close()
}
