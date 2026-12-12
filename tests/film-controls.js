// A gallery deep link opens before any user activation. A posed preview must
// never consume narration, unless the viewer deliberately seeks past it.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=document-user-activation-required'],
})
const base = process.env.GAME_URL || 'http://localhost:' + (process.env.PORT || 3000)
const url = process.env.LIBRARY || base + '/lessons/index.html'
const scenarios = [
  ['first Play', 390, 844, async (p) => p.locator('.vp-play').tap(), 0],
  ['panel tap', 844, 390, async (p) => p.locator('.vp-panel').tap(), 0],
  ['keyboard', 1366, 768, async (p) => p.keyboard.press('Space'), 0],
  [
    'muted start',
    320,
    568,
    async (p) => {
      await p.locator('.vp-sound').tap()
      await p.locator('.vp-play').tap()
    },
    0,
  ],
  [
    'arrow before play',
    390,
    844,
    async (p) => {
      await p.keyboard.press('ArrowRight')
      await p.locator('.vp-play').tap()
    },
    5,
  ],
  [
    'user scrub',
    844,
    390,
    async (p) => {
      await p.locator('.vp-slider input').tap()
      await p.locator('.vp-play').tap()
    },
    12,
  ],
  [
    'chapter before play',
    390,
    844,
    async (p) => {
      await p.locator('.vp-badge').tap()
      await p.locator('.chapters nav button').last().tap()
    },
    'outcome',
  ],
]
try {
  for (const [name, width, height, activate, expected] of scenarios) {
    // Chromium retains activation across same-tab navigations.
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: width < 1000,
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(String(e)))
    await p.addInitScript(() => {
      window.plays = []
      document.addEventListener(
        'play',
        (e) => {
          if (e.target instanceof HTMLVideoElement)
            window.plays.push([e.target.currentTime, e.target.muted])
        },
        true,
      )
    })
    try {
      await p.goto(url + '#crown')
      await p.waitForFunction(() => {
        const video = document.querySelector('video')
        return video?.paused && video.readyState > 1 && !video.seeking && video.currentTime > 1
      })
      assert.equal(await p.locator('.vp-time span').first().innerText(), '0:00', name)
      assert.equal(await p.locator('.vp-slider input').inputValue(), '0', name)
      const at =
        expected === 'outcome'
          ? await p.evaluate(() => entries.find((x) => x.id === 'crown').times[2])
          : expected
      await activate(p)
      await p.waitForFunction(() => window.plays.length)
      const [first, muted] = await p.evaluate(() => window.plays[0])
      assert.ok(Math.abs(first - at) < 0.3, name + ' started at ' + first + ' instead of ' + at)
      assert.equal(muted, name === 'muted start')
      await p.waitForFunction(() => !document.querySelector('video').paused)
      await p.locator('.vp-play').tap()
      await p.waitForFunction(() => document.querySelector('video').paused)
      await p.keyboard.press('Escape')
      await p.locator('video').waitFor({ state: 'detached' })
      assert.deepEqual(errors, [])
      console.log(name, first.toFixed(3), 'seconds')
    } finally {
      await p.close()
    }
  }
  // The gallery uses the same player as a live match. Recreate its longest
  // cooperative heading and its active clock at narrow and 5:4 breakpoints.
  const p = await browser.newPage({ isMobile: true, hasTouch: true })
  await p.goto(url)
  await p.evaluate(async () => {
    player.show(
      entries.find((entry) => entry.id === 'constellation'),
      { clock: true },
    )
    await document.fonts.ready
  })
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 844],
    [480, 384],
    [568, 320],
    [640, 512],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    const problems = await p.evaluate(() => {
      const issues = []
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
      const timer = document.querySelector('.filmhead p')
      const badge = document.querySelector('.vp-badge')
      if (badge.scrollWidth > badge.clientWidth + 1) issues.push('clipped name or seat count')
      for (const text of ['Turn clock running', 'Turn clock · 59∶59']) {
        timer.textContent = text
        const top = [rect('.filmhead p'), rect('.vp-badge'), rect('.vp-close')]
        for (const [i, box] of top.entries()) {
          if (
            box.left < 0 ||
            box.right > innerWidth ||
            box.top < 0 ||
            box.bottom > rect('.vp-panel').top
          )
            issues.push('clipped header')
          for (const other of top.slice(i + 1)) {
            if (
              box.right > other.left &&
              box.left < other.right &&
              box.top < other.bottom &&
              box.bottom > other.top
            )
              issues.push('overlap')
          }
        }
      }
      return issues
    })
    assert.deepEqual(problems, [], width + ' × ' + height)
  }
  await p.close()
  console.log('Turn clock and co-op seats fit all eight screens')
} finally {
  await browser.close()
}
