// Pack the immutable GPU input once, before the first guest enters. No
// request does a synchronous compression job. A read-only checkout can
// still serve the original files. Source assets stay usable by the bakers.
import { readFileSync, statSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import express from 'express'
import { rooms } from '../public/plan.js'
import { packAsset, roomFiles, roomPath, wireFiles } from '../scripts/asset-wire.js'

export function graphics(root) {
  const source = join(root, 'public')
  const dir = join(root, '.vesper-wire')
  const recipe = statSync(join(root, 'scripts/asset-wire.js')).mtimeMs
  const active = new Set()
  function publish(path, data) {
    mkdirSync(dirname(path), { recursive: true })
    const temp = path + '.' + process.pid + '.tmp'
    writeFileSync(temp, data)
    renameSync(temp, path)
  }
  for (const file of wireFiles(source)) {
    const input = join(source, file)
    const target = join(dir, file)
    try {
      const parts = rooms.map((r) => roomPath(file, r.id)).filter(Boolean)
      const revision = Math.max(recipe, statSync(input).mtimeMs)
      if (
        [file, ...parts].some(
          (name) => !(statSync(join(dir, name), { throwIfNoEntry: false })?.mtimeMs >= revision),
        )
      ) {
        const raw = readFileSync(input)
        const packed = packAsset(file, raw, { gzipBins: true })
        if (packed.length >= raw.length && !parts.length) continue
        for (const [name, bytes] of roomFiles(file, raw)) publish(join(dir, name), bytes)
        publish(target, packed.length < raw.length ? packed : raw)
      }
      for (const part of parts) active.add('/' + part)
      active.add('/' + file)
    } catch (error) {
      if (error.code === 'EROFS' || error.code === 'EACCES') break
      console.warn('Using original asset', file, error.message)
    }
  }
  const serve = express.static(dir)
  return (req, res, next) => (active.has(req.path) ? serve(req, res, next) : next())
}
