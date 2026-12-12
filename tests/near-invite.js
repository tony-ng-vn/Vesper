// Same room, different tables. A guest's eye is attached to a chair while
// their standing position stays on the walkable floor. Check both on a real
// invitation, without a reload or a link that resets the prior position.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const base = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const dir = process.env.SHOTS
if (dir) mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-webgl', '--disable-gpu'],
})
const errors = []
async function enter(mobile) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 800 },
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(base)
  await p.waitForSelector('#loading[hidden]', { state: 'attached' })
  await p.click('#tools [data-do=settings]')
  await p.selectOption('#travel', 'direct')
  await p.click('.close')
  return p
}
async function shot(p, name) {
  if (dir && p)
    await p.screenshot({ path: dir + '/' + name + '.jpg', quality: 92, animations: 'disabled' })
}
async function position(p) {
  return p.evaluate(async () => {
    const { me, seated } = await import('/navigation.js')
    const { roomAt, clear, sight, distance, table } = await import('/plan.js')
    const r = roomAt(me.x, me.z)
    const mill = table('mill')
    return {
      room: r?.id,
      chair: seated()?.id ?? null,
      game: seated()?.table ?? null,
      x: me.x,
      z: me.z,
      clear: clear(me.x, me.z),
      nearMill: distance(me, mill) <= mill.radius + 3.3 && sight(me, mill, r),
      mill: distance(me, mill),
      crown: distance(me, table('crown')),
    }
  })
}
function checkMill(spot, seated) {
  assert.equal(spot.room, 'arena')
  assert.equal(spot.clear, true)
  assert.equal(spot.nearMill, true, JSON.stringify(spot))
  assert.ok(spot.mill < spot.crown)
  assert.equal(spot.game, seated ? 'mill' : null)
  if (seated) assert.match(spot.chair, /^mill-/)
  else assert.equal(spot.chair, null)
}
let host, guest
try {
  host = await enter(false)
  guest = await enter(true)
  const nickname = 'Iris ' + Math.random().toString(36).slice(2, 9)
  await guest.click('#profile')
  await guest.fill('#nickname input', nickname)
  await guest.click('#nickname button')
  await guest.click('[data-do=life]')
  await guest.click('[data-do=seating]')
  await guest.locator('[data-do=place][data-v^="crown-"]:enabled').first().click()
  await guest.waitForSelector('#roomAccess .rested [data-do=rise]')
  const before = await position(guest)
  console.log('Original seat', before)
  assert.equal(before.room, 'arena')
  assert.equal(before.game, 'crown')
  assert.equal(before.clear, true)
  assert.equal(before.nearMill, false)
  assert.ok(before.crown < before.mill)

  await host.click('#roomAccess [data-v="mill"]')
  await host.click('[data-v=private]')
  const invite = host.getByRole('button', { name: 'Invite ' + nickname, exact: true })
  const mask = host.locator('#inviteList > div').filter({ hasText: nickname }).locator('.seat-mask')
  const appearance = await mask.evaluate((el) => el.style.getPropertyValue('--mask'))
  assert.ok(appearance.includes(await guest.locator('#profile img').getAttribute('src')))
  await shot(host, 'invite-guest')
  await invite.focus()
  await invite.press('Enter')
  await host.waitForSelector('#inviteList [data-do=withdraw]:focus')
  await guest.waitForSelector('#inbox [data-do=accept]')
  await shot(guest, 'at-crown')
  await guest.tap('#inbox [data-do=accept]')
  const seats = []
  for (const p of [host, guest]) {
    await p.waitForSelector('.tabletop[data-game="mill"]')
    await p.waitForFunction(async () => (await import('/navigation.js')).seated()?.table === 'mill')
    const spot = await position(p)
    checkMill(spot, true)
    seats.push(spot)
  }
  console.log('Playing', seats)
  assert.notEqual(seats[0].chair, seats[1].chair)
  assert.equal(await guest.locator('#toast.visible').filter({ hasText: /Chair [0-9]/ }).count(), 0)
  const opposite = host.locator('.score .rival:not(.you) .seat-mask')
  assert.equal(await opposite.evaluate((el) => el.style.getPropertyValue('--mask')), appearance)
  await shot(guest, 'at-mill')

  // Stand up without forfeiting. Returning to the game must still work.
  await guest.keyboard.press('Escape')
  await guest.tap('#roomAccess .rested [data-do=rise]')
  await guest.waitForSelector('#roomAccess .rested', { state: 'detached' })
  const standing = await position(guest)
  console.log('Standing', standing)
  checkMill(standing, false)
  await shot(guest, 'standing')
  await guest.tap('#roomAccess [data-do=interact]')
  await guest.waitForSelector('.tabletop[data-game="mill"]')
  await guest.click('[data-do=confirmResign]')
  await guest.click('[data-do=resign]')
  for (const p of [host, guest]) {
    await p.click('[data-do=dismiss]')
    await p.waitForSelector('#roomAccess [data-v="mill"]')
    checkMill(await position(p), false)
  }
  await guest.tap('#roomAccess [data-do=map]')
  await guest.tap('[data-do=visit][data-v=home]')
  await guest.waitForFunction(async () => {
    const { me } = await import('/navigation.js')
    return (await import('/plan.js')).roomAt(me.x, me.z)?.id === 'home'
  })
  const away = await position(guest)
  assert.equal(away.clear, true)
  assert.equal(away.chair, null)
  await shot(guest, 'away')
  assert.deepEqual(errors, [])
  console.log('Passed same-room invitation, distinct chairs, standing, return and room change.')
} catch (e) {
  await shot(host, 'error-host')
  await shot(guest, 'error-guest')
  throw e
} finally {
  await browser.close()
}
