// Pack the immutable GPU input once, before the first guest enters. No
// request does a synchronous compression job. A read-only checkout can
// still serve the original files. Source assets stay usable by the bakers.
import { readFileSync, statSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import express from 'express'
import { packAsset, wireFiles } from '../scripts/asset-wire.js'

export function graphics(root) {
  const source = join(root, 'public')
  const dir = join(root, '.vesper-wire')
  const recipe = statSync(join(root, 'scripts/asset-wire.js')).mtimeMs
  const active = new Set()
  for (const file of wireFiles(source)) {
    const input = join(source, file)
    const target = join(dir, file)
    try {
      const cache = statSync(target, { throwIfNoEntry: false })
      if (!cache || cache.mtimeMs < Math.max(recipe, statSync(input).mtimeMs)) {
        const raw = readFileSync(input)
        const packed = packAsset(file, raw, { gzipBins: true })
        if (packed.length >= raw.length) continue
        mkdirSync(dirname(target), { recursive: true })
        const temp = target + '.' + process.pid + '.tmp'
        writeFileSync(temp, packed)
        renameSync(temp, target)
      }
      active.add('/' + file)
    } catch (error) {
      if (error.code === 'EROFS' || error.code === 'EACCES') break
      console.warn('Using original asset', file, error.message)
    }
  }
  const serve = express.static(dir)
  return (req, res, next) => (active.has(req.path) ? serve(req, res, next) : next())
}
