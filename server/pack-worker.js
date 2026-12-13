// Cold and stale files only. No player state or sockets on this thread.
// Finishing one input publishes all of its room slices atomically per path.
import { parentPort, workerData, threadId } from 'node:worker_threads'
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { packAsset, roomFiles } from '../scripts/asset-wire.js'
import { setImmediate } from 'node:timers/promises'

const { source, dir, files } = workerData
function publish(name, bytes) {
  const path = join(dir, name)
  mkdirSync(dirname(path), { recursive: true })
  const temp = path + '.' + process.pid + '.' + threadId + '.tmp'
  writeFileSync(temp, bytes)
  renameSync(temp, path)
  parentPort.postMessage(name)
}

// Yield between rooms. A guest waiting for one room can walk in before the
// remaining twenty (and the full fallbacks) have finished compression.
function* prepare(file) {
  const raw = readFileSync(join(source, file))
  yield* roomFiles(file, raw)
  const packed = packAsset(file, raw, { gzipBins: true })
  return [file, packed.length < raw.length ? packed : raw]
}

const jobs = files.map((file) => ({ file, parts: prepare(file), wanted: new Set() }))
parentPort.on('message', ([file, name]) => {
  const job = jobs.find((entry) => entry.file === file)
  if (job) job.wanted.add(name)
})
while (jobs.length) {
  const priority = jobs.findIndex((job) => job.wanted.size)
  const [job] = jobs.splice(Math.max(0, priority), 1)
  try {
    const { value, done } = job.parts.next()
    publish(...value)
    job.wanted.delete(value[0])
    if (!done) jobs.push(job)
  } catch (error) {
    if (error.code === 'EROFS' || error.code === 'EACCES') break
    console.warn('Using original asset', job.file, error.message)
  }
  await setImmediate()
}
parentPort.close()
