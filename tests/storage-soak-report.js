// Summarize a completed NDJSON progress stream, or use --partial to inspect
// an active run. Counts come from confirmed game and archive observations.
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const partial = process.argv.includes('--partial')
const raw = readFileSync(0, 'utf8')
const text = partial ? raw.slice(0, raw.lastIndexOf('\n') + 1) : raw
const lines = text
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
const first = lines[0],
  last = lines.at(-1)
assert.equal(first.phase, 'start')
const snapshots = lines.filter((r) => r.phase === 'sample')
const live = lines.filter((r) => r.phase === 'live-timeout')
const drain = lines.find((r) => r.phase === 'outbox-drain')
const complete = last.phase === 'complete'
if (!partial) assert.ok(complete, 'Missing a successful completion record')
if (complete) {
  const s = last.stats
  assert.equal(s.unexpectedDisconnects, 0)
  assert.equal(s.decisions, s.completed * 14)
  assert.equal(s.foreignDenied, s.privateReviews)
  assert.equal(s.privateReviews, s.completed * 2)
  assert.equal(s.interruptedSeats, s.cycles)
  assert.equal(s.timeouts, live.length)
  assert.equal(s.recoveredTimeouts, first.days)
  assert.equal(last.simulatedJumpMs, first.days * 86400000)
  assert.equal(snapshots.at(-1).storage.records, s.completed + s.timeouts + s.recoveredTimeouts)
}
function range(values) {
  if (!values.length) return null
  const sorted = values.slice().sort((a, b) => a - b)
  const q = (p) => sorted[Math.ceil(values.length * p) - 1]
  return { first: values[0], median: q(0.5), p95: q(0.95), max: q(1), last: values.at(-1) }
}
const measurements = first.mode === 'sqlite' ? 1 : 2
const workers = Array.from({ length: measurements }, (_, i) => {
  const frames = snapshots.map((r) => r.samples[i])
  const heap = frames.map((f) => f.heapAfter)
  const window = Math.floor(heap.length / 4)
  return {
    rssBytes: range(frames.map((f) => f.rss)),
    heapAfterCollectionBytes: range(heap),
    sockets: range(frames.map((f) => f.resources.TCPSocketWrap || 0)),
    timers: range(frames.map((f) => f.resources.Timeout || 0)),
    loopIntervalMs: range(frames.map((f) => f.maxLoopSampleMs)),
    cpuMs: first.days ? null : (frames.at(-1)?.cpuMs ?? null),
    // Ignore initial cache warmup. Comparing retained heap is indicative
    // only. These values cannot establish the absence of a leak.
    heapMedianChangeBytes:
      first.days || window < 3
        ? null
        : range(heap.slice(-window)).median - range(heap.slice(window, window * 2)).median,
  }
})
const result = {
  sourceSha256: createHash('sha256').update(text).digest('hex'),
  completed: complete,
  phase: last.phase,
  mode: first.mode,
  wire: first.wire,
  clients: first.clients,
  clock: first.clock,
  elapsedMs: last.elapsedMs,
  activeMs: last.activeMs ?? null,
  simulatedJumpMs: last.simulatedJumpMs ?? null,
  plannedSeconds: first.seconds,
  coveredDays: last.day,
  lastObserved: last.stats,
  samples: snapshots.length,
  liveServerMsAfterCutoff: range(live.map((l) => l.serverMsAfterCutoff)),
  walkingMs: range(snapshots.flatMap((r) => (r.walkMs == null ? [] : [r.walkMs]))),
  matchMs: range(snapshots.flatMap((r) => (r.gameMs == null ? [] : [r.gameMs]))),
  archive: snapshots.at(-1)?.storage ?? null,
  pendingOutbox: first.mode === 'sqlite' ? null : range(snapshots.map((r) => r.storage.pending)),
  outboxDrain: drain && {
    initial: drain.initial,
    remaining: drain.remaining,
    waitedMs: drain.waitedMs,
  },
  runnerRssBytes: range(snapshots.map((r) => r.runnerRss)),
  workers,
}
console.log(JSON.stringify(result, null, 2))
