// Same browser actions against any checkout, including the unmodified release.
// No route interception. A new profile per sample keeps cold and repeat distinct.
import { chromium, firefox, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { chrome, withHouse, save, repeat, output } from './local.mjs'
import { mkdir } from 'node:fs/promises'

const engine = process.env.ENGINE || 'chromium'
const driver = { chromium, firefox, webkit }[engine]
assert.ok(driver, 'unknown ENGINE')
const profiles = {
  desktop: { width: 1088, height: 680 },
  phone: { width: 390, height: 844, touch: true },
  fallback: { width: 390, height: 844, touch: true, noGL: true },
  rooms: { width: 1088, height: 680, rooms: true },
  gardens: { width: 1088, height: 680, garden: true },
}
const requested = process.argv.slice(2)
assert.ok(/^\d+$/.test(process.env.INDEX || '0'), 'INDEX must be a nonnegative integer')
const names = requested.length ? requested : Object.keys(profiles)
const latency = Number(process.env.RTT || 0)
const mbps = Number(process.env.MBPS || 0)
const lights = Boolean(process.env.START_ONLY)
const shots = process.env.CAPTURE === '1'
const preview = process.env.PREVIEW === '1'
function observe({ rooms }) {
  if (rooms) localStorage.setItem('vesperPrefs', JSON.stringify({ quality: 'rooms' }))
  const trace = (window.traceVisit = {
    frames: [],
    longTasks: [],
    paints: {},
    inputs: [],
    outcomes: {},
    handlers: [],
  })
  const ms = () => Math.round(performance.now() * 10) / 10
  let previous
  const raf = (stamp) => {
    if (previous && stamp - previous > 20)
      trace.frames.push([Math.round(stamp), Math.round(stamp - previous)])
    // The loading mask may clear into an interim room view while 3D
    // shaders and assets prepare. Record both paths without layout reads.
    if (trace.paints.reveal && !trace.paints.firstWorldTarget) {
      const canvas = document.getElementById('view')
      const access = document.getElementById('roomAccess')
      if (access && !access.hidden && access.querySelector('button'))
        trace.paints.firstRoomTarget ??= ms()
      if (
        canvas &&
        !canvas.hidden &&
        canvas.width > 320 &&
        document.querySelector('#location #room')?.textContent?.trim()
      ) {
        trace.paints.firstWorldTarget = ms()
        trace.paints.worldSize = [canvas.width, canvas.height]
      }
    }
    previous = stamp
    requestAnimationFrame(raf)
  }
  requestAnimationFrame(raf)
  if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver((list) => {
      for (const row of list.getEntries())
        trace.longTasks.push([Math.round(row.startTime), Math.round(row.duration)])
    }).observe({ entryTypes: ['longtask'] })
  }
  for (const type of ['keydown', 'click', 'input']) {
    window.addEventListener(
      type,
      (event) => {
        const start = ms()
        trace.inputs.push(start)
        if (!trace.watch) return
        const { label, selector, removed } = trace.watch
        trace.watch = undefined
        // Record in the page. An external waitFor visibly overestimates
        // a quick deal while the controller is between polls. No forced layout.
        const delay = () => Math.round((ms() - start) * 10) / 10
        const result = (trace.outcomes[label] = {
          type,
          queue: Math.max(0, Math.round((start - event.timeStamp) * 10) / 10),
        })
        function inspect() {
          result.nextFrame ??= delay()
          const seen =
            label === 'filmStart'
              ? document.querySelector('video')?.currentTime > 0
              : label === 'arrive'
                ? document.querySelector('#room')?.textContent === 'The Orangery'
                : label === 'search'
                  ? document.querySelectorAll('.journal details').length < trace.unfiltered &&
                    !!document.querySelector(selector)
                  : !!document.querySelector(selector) !== !!removed
          if (!seen) {
            if (delay() < 120000) requestAnimationFrame(inspect)
            return
          }
          result.presentInDOM = delay()
          requestAnimationFrame(() => (result.followingFrame = delay()))
        }
        requestAnimationFrame(inspect)
      },
      true,
    )
  }
  if (PerformanceObserver.supportedEntryTypes.includes('event')) {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        if (e.name === 'keydown' || e.name === 'click' || e.name === 'pointerdown')
          trace.handlers.push([
            e.name,
            Math.round(e.startTime),
            Math.round(e.processingStart - e.startTime),
            Math.round(e.processingEnd - e.processingStart),
            e.duration,
          ])
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 })
  }
  const changes = new MutationObserver(() => {
    const mask = document.getElementById('loading')
    if (!mask) return
    if (mask.style.opacity === '0') trace.paints.reveal ??= ms()
    if (mask.hidden) {
      trace.paints.ready ??= ms()
      changes.disconnect()
    }
  })
  changes.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['hidden', 'style'],
  })
}
async function session(browser, conn, name, id) {
  const { width, height, touch, rooms, noGL, garden } = profiles[name]
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: !!touch,
    isMobile: !!touch && engine !== 'firefox',
    reducedMotion: 'reduce',
  })
  const timeout = Number(process.env.TIMEOUT || 120000)
  page.setDefaultTimeout(timeout)
  await page.addInitScript(observe, { rooms })
  const cdp = engine === 'chromium' ? await page.context().newCDPSession(page) : null
  if (noGL && !cdp)
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind.includes('webgl') ? null : original.call(this, kind, ...args)
      }
    })
  await cdp?.send('Network.enable')
  const profile = process.env.PROFILE === '1'
  assert.ok(cdp || !(latency || mbps || profile), 'network emulation and CPU sampling require Chromium')
  if (profile) {
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.start')
  }
  if (latency || mbps)
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency,
      downloadThroughput: mbps ? mbps * 125000 : -1,
      uploadThroughput: mbps ? mbps * 62500 : -1,
    })
  const requests = [],
    events = {},
    inflight = new Map(),
    errors = []
  let phase = 'cold'
  cdp?.on('Network.requestWillBeSent', ({ requestId, request, timestamp }) => {
    const u = new URL(request.url)
    if (u.origin !== conn.url) return
    const entry = {
      phase,
      path: u.pathname,
      start: timestamp,
      range: !!(request.headers.Range || request.headers.range),
    }
    requests.push(entry)
    inflight.set(requestId, entry)
  })
  cdp?.on('Network.responseReceived', ({ requestId, response }) => {
    const row = inflight.get(requestId)
    if (!row) return
    row.status = response.status
    row.mime = response.mimeType
    row.encoding =
      response.headers['Content-Encoding'] || response.headers['content-encoding'] || 'identity'
    row.hit = !!response.fromDiskCache
    if (response.status >= 400) errors.push([row.path, response.status])
  })
  cdp?.on('Network.loadingFinished', ({ requestId, encodedDataLength, timestamp }) => {
    const row = inflight.get(requestId)
    if (!row) return
    row.ms = Math.round(1000 * (timestamp - row.start))
    row.bytes = encodedDataLength
    inflight.delete(requestId)
  })
  const packet =
    (dir) =>
    ({ response }) => {
      const data = response.payloadData
      const key =
        dir +
        '/' +
        (data.match(/^42\["([\w:-]+)"/)?.[1] || (response.opcode === 2 ? 'binary' : 'transport'))
      const row = (events[key] ??= { count: 0, bytes: 0 })
      row.count++
      row.bytes += Buffer.byteLength(data, response.opcode === 2 ? 'base64' : 'utf8')
    }
  cdp?.on('Network.webSocketFrameReceived', packet('in'))
  cdp?.on('Network.webSocketFrameSent', packet('out'))
  if (!cdp) {
    // Only the TCP relay is used for byte comparisons between engines. The
    // optional CDP record is a path-by-path breakdown specific to Chromium.
    page.on('response', (r) => {
      const u = new URL(r.url())
      if (u.origin === conn.url)
        requests.push({ phase, path: u.pathname, start: performance.now() / 1000, status: r.status() })
    })
  }
  page.on('pageerror', (e) => {
    errors.push(e.message)
    if (process.env.DEBUG_VISIT) console.error(e.message)
  })
  if (process.env.DEBUG_VISIT)
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 180))
    })
  const metrics = {}
  const debug = process.env.DEBUG_VISIT === '1'
  const wait = async (s) => page.locator(s).first().waitFor({ state: 'visible' })
  const tap = async (s) => (touch ? page.locator(s).first().tap() : page.locator(s).first().click())
  const key = async (k) => page.keyboard.press(k)
  const take = async (key) => {
    if (shots && id === 0) {
      await mkdir(output, { recursive: true })
      await page.screenshot({ path: output + '/' + name + '-' + key + '.jpg', quality: 95 })
    }
  }
  async function mark(next) {
    await page.evaluate(() => document.fonts.ready)
    await conn.quiet(200, 60000)
    const line = conn.mark(phase)
    if (debug) console.log(name, phase, line.total, metrics)
    phase = next
  }
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((end) =>
          requestAnimationFrame(() => requestAnimationFrame(() => end(performance.now()))),
        ),
    )
  async function measure(label, act, condition, removed) {
    const i = await page.evaluate(
      (watch) => {
        if (watch.label === 'search')
          traceVisit.unfiltered = document.querySelectorAll('.journal details').length
        traceVisit.watch = watch
        return traceVisit.inputs.length
      },
      {
        label,
        selector: removed || (typeof condition === 'string' ? condition : null),
        removed: !!removed,
      },
    )
    await act()
    await (typeof condition === 'string' ? wait(condition) : condition())
    const end = await settle()
    const start = await page.evaluate((i) => traceVisit.inputs[i], i)
    assert.ok(start, 'expected user event ' + label)
    assert.ok(
      await page.evaluate((label) => Number.isFinite(traceVisit.outcomes[label]?.presentInDOM), label),
      'missing frame for ' + label,
    )
    metrics[label] = Math.round((end - start) * 10) / 10
  }
  async function nav(cold) {
    if (cold)
      await page.goto(conn.url + (garden ? '/#gardens' : '/'), { waitUntil: 'domcontentloaded' })
    else await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#loading[hidden]', { state: 'attached' })
    if (rooms || noGL) await wait('#roomAccess button[data-v=crown]')
    else {
      await wait('#view')
      await page.waitForFunction(() => document.querySelector('#view').width > 320)
      await wait(garden || !cold ? '#location' : '#focus [data-do=interact]')
    }
    const ready = await settle()
    const report = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      const fp = performance.getEntriesByType('paint')
      return {
        ...traceVisit.paints,
        response: nav ? Math.round(nav.responseStart) : null,
        dcl: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        fcp: Math.round(fp.find((x) => x.name === 'first-contentful-paint')?.startTime || 0),
        width: document.querySelector('#view').width,
        height: document.querySelector('#view').height,
        room: document.getElementById('room').textContent,
      }
    })
    report.interactive = Math.round(ready)
    if (cold) await take('start')
    if (debug) console.log(name, cold ? 'start' : 'repeat', report)
    return report
  }
  const timeline = () =>
    page.evaluate(() => ({
      frames: traceVisit.frames,
      longTasks: traceVisit.longTasks,
      handlers: traceVisit.handlers,
      outcomes: traceVisit.outcomes,
    }))
  try {
    const cold = await nav(true)
    if (profile) {
      const {
        profile: { nodes, timeDeltas, samples },
      } = await cdp.send('Profiler.stop')
      const frames = new Map(nodes.map((v) => [v.id, v.callFrame]))
      const leaves = new Map()
      for (const [i, sample] of samples.entries()) {
        const { url, functionName, lineNumber } = frames.get(sample)
        const path = url.startsWith(conn.url) ? new URL(url).pathname : ''
        const label = [path, lineNumber + 1, functionName].join(' ')
        leaves.set(label, (leaves.get(label) || 0) + timeDeltas[i])
      }
      cold.sampledMs = [...leaves]
        .sort((a, b) => b[1] - a[1])
        .map(([k, d]) => [k, Math.round(d / 100) / 10])
    }
    await mark('explore')
    if (!lights) {
      if (garden) {
        await measure('map', () => key('m'), '.floor')
        await measure('route', () => tap('.floor [data-v=orangery]'), '[data-do=arrive]')
        await measure(
          'arrive',
          () => tap('[data-do=arrive]'),
          () =>
            page.waitForFunction(() => document.querySelector('#room')?.textContent === 'The Orangery'),
        )
        await wait('#view')
        await take('inside')
        await mark('afterGarden')
      } else {
        await measure('journal', () => key('j'), '#filter')
        await measure(
          'search',
          () => page.fill('#filter', 'Crown'),
          '.journal details:has([data-v=crown])',
        )
        await key('Escape')
        await measure('map', () => key('m'), '.floor')
        await page.keyboard.press('Escape')
        await wait('#hud')
        await measure(
          'seat',
          () => (rooms || noGL ? tap('#roomAccess [data-v=crown]') : key('e')),
          '.players',
        )
        assert.match(await page.innerText('.players'), /2 players/)
        await mark('lesson')
        await measure(
          'filmStart',
          () => tap('[data-do=watch]'),
          () => page.waitForFunction(() => document.querySelector('video')?.currentTime > 0),
        )
        await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.55)
        await page.locator('video').evaluate((v) => {
          v.pause()
          v.currentTime = 17
        })
        await page.waitForFunction(
          () =>
            !document.querySelector('video').seeking &&
            document.querySelector('video').currentTime >= 16.9,
        )
        await page.waitForFunction(
          () => document.querySelector('.vp-summary')?.textContent?.trim().length > 0,
        )
        await take('film')
        await mark('match')
        await key('Escape')
        await page.locator('video').waitFor({ state: 'detached' })
        await measure('deal', () => tap('[data-v=practice]'), '.hand button.card')
        await take('hand')
        for (const [i, rank] of [7, 2, 4, 1, 5, 3, 6].entries()) {
          const sel = '.hand button.card[data-v="' + rank + '"]'
          await measure(
            'round' + (i + 1),
            () => tap(sel),
            () => page.locator(sel).waitFor({ state: 'detached' }),
            sel,
          )
        }
        await wait('.royal-result')
        await mark('review')
        await measure('review', () => tap('[data-do=review]'), '.record-turn')
        assert.match(await page.innerText('.record-turn'), /You played 7/)
        await measure('swap', () => tap('[data-do=swapRank][data-v="1"]'), '.record-comparison')
        await tap('.chronicle [data-do=interact]')
        await tap('[data-do=dismiss]')
        await wait('#hud')
      }
    }
    const first = await timeline()
    await mark('warm')
    const warm = await nav(false)
    await mark('history')
    if (!lights && !garden) {
      await tap('#profile')
      await measure('history', () => tap('[data-do=recordsPage]'), '.record-link')
      await measure('reopen', () => tap('.record-link'), '.record-turn')
      assert.match(await page.innerText('.record-turn'), /You played 7/)
    }
    await mark('close')
    const second = await timeline()
    const t0 = requests[0].start
    for (const r of requests) r.start = Math.round(1000 * (r.start - t0))
    assert.deepEqual(errors, [])
    return {
      name,
      id,
      version: browser.version(),
      engine,
      latency,
      mbps,
      preview,
      lights,
      cold,
      warm,
      metrics,
      phases: conn.phases,
      total: conn.snapshot(),
      events,
      requests,
      first,
      second,
      errors,
    }
  } catch (error) {
    await mkdir(output, { recursive: true })
    await page.screenshot({ path: output + '/' + name + '-fail.jpg', timeout: 10000 }).catch(() => {})
    console.error(
      name,
      phase,
      errors,
      metrics,
      (
        await page
          .locator('body')
          .innerText({ timeout: 3000 })
          .catch(() => '?')
      ).slice(0, 440),
    )
    throw error
  } finally {
    await page.context().close()
  }
}

for (const name of names) {
  const profile = profiles[name]
  assert.ok(profile, 'unknown profile ' + name)
  const browser =
    engine !== 'chromium'
      ? await driver.launch({ executablePath: driver.executablePath() })
      : await chromium.launch({
          executablePath: chrome,
          args: [
            ...(profile.noGL
              ? ['--disable-webgl']
              : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
          ],
        })
  try {
    for (let step = 0; step < repeat; step++) {
      const id = step + Number(process.env.INDEX || 0)
      const sample = await withHouse((conn) => session(browser, conn, name, id), { preview })
      await save(name + '-' + id, sample)
      console.log(
        name,
        id,
        sample.total.total,
        'bytes · start',
        sample.cold.ready,
        'ms · repeat',
        sample.warm.ready,
        'ms ·',
        sample.first.longTasks.length,
        'long tasks',
      )
    }
  } finally {
    await browser.close()
  }
}
