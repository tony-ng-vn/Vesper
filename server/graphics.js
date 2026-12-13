import { statSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import express from 'express'
import { rooms } from '../public/plan.js'
import { roomPath, wireFiles } from '../scripts/asset-wire.js'

// A cache hit needs no worker, even on a read-only deployment. On first
// boot the lobby and sockets are usable while lighting files are packed.
// A request waits only for the file it needs. A failure falls through to
// the original asset and the same decoder fallback as a read-only host.
export function graphics(root) {
  const source = join(root, 'public')
  const dir = join(root, '.vesper-wire')
  const recipe = statSync(join(root, 'scripts/asset-wire.js')).mtimeMs
  const active = new Set(),
    pending = new Map(),
    files = []
  function current(name, revision) {
    try {
      return statSync(join(dir, name), { throwIfNoEntry: false })?.mtimeMs >= revision
    } catch {
      return false
    }
  }
  for (const file of wireFiles(source)) {
    const names = [file, ...rooms.map((r) => roomPath(file, r.id)).filter(Boolean)]
    const input = statSync(join(source, file), { throwIfNoEntry: false })
    if (!input) continue
    const revision = Math.max(recipe, input.mtimeMs)
    if (names.every((name) => current(name, revision))) {
      for (const name of names) active.add('/' + name)
    } else {
      files.push(file)
      for (const name of names) pending.set('/' + name, { ...Promise.withResolvers(), file })
    }
  }
  let worker
  if (files.length) {
    try {
      worker = new Worker(new URL('./pack-worker.js', import.meta.url), {
        workerData: { source, dir, files },
        execArgv: [],
      })
    } catch (err) {
      console.warn('Using original assets', err.message)
      pending.clear()
    }
  }
  if (worker) {
    worker.on('message', (name) => {
      const key = '/' + name
      active.add(key)
      pending.get(key)?.resolve()
      pending.delete(key)
    })
    worker.on('error', (err) => console.warn('Using original assets', err.message))
    worker.on('exit', () => {
      for (const item of pending.values()) item.resolve()
      pending.clear()
      worker = undefined
    })
  }
  const serve = express.static(dir)
  return (req, res, next) => {
    const key = req.path
    if (active.has(key)) return serve(req, res, next)
    const item = pending.get(key)
    if (!item) return next()
    if (!item.asked) {
      worker.postMessage([item.file, key.slice(1)])
      item.asked = true
    }
    return item.promise.then(() => {
      if (!res.destroyed) return active.has(key) ? serve(req, res, next) : next()
    })
  }
}
