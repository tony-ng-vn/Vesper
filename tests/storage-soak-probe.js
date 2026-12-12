// Preloaded only inside the disposable servers forked by storage-soak.
// The simulation clock advances between sessions, never during actions.
import assert from 'node:assert/strict'
import { monitorEventLoopDelay } from 'node:perf_hooks'
assert.ok(process.send && process.env.PORT === '0' && process.env.VESPER_PREVIEW === '0')
const day = Number(process.env.FIXTURE_DAY)
assert.ok(Number.isInteger(day) && day >= 0 && day <= 7)
if (day) {
  const clock = Date.now
  Date.now = () => clock() + day * 86400000
}
const delay = monitorEventLoopDelay({ resolution: 50 })
delay.enable()
process.on('message', (message) => {
  if (message !== 'snapshot') return
  const before = process.memoryUsage()
  global.gc()
  const memory = process.memoryUsage()
  const resources = {}
  for (const kind of process.getActiveResourcesInfo()) resources[kind] = (resources[kind] || 0) + 1
  const cpu = process.cpuUsage()
  process.send({
    rss: memory.rss,
    heapBefore: before.heapUsed,
    heapAfter: memory.heapUsed,
    external: memory.external,
    resources,
    cpuMs: Math.round((cpu.user + cpu.system) / 1000),
    maxLoopSampleMs: Math.round(delay.max / 1e6),
  })
  delay.reset()
})
// A killed runner must not leave a live server behind.
process.once('disconnect', () => process.exit(0))
