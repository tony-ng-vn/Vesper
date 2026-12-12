// The local host has no CDN. Keep the compressed representation of each
// shipped text module in memory and collapse simultaneous misses for a file.
// Dynamic replies, authenticated data, recordings and ranges stay untouched.
import { lstat, readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, gzip, constants } from 'node:zlib'
import { createHash } from 'node:crypto'

const zip = promisify(gzip)
const brotli = promisify(brotliCompress)
const compress = {
  br: (bytes) => brotli(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }),
  gzip: (bytes) => zip(bytes, { level: 6 }),
}

function source(path) {
  if (path === '/') return 'public/index.html'
  if (path === '/lessons/') return 'public/lessons/index.html'
  if (/^\/(?:lessons\/)?[a-z][a-z0-9.-]*\.(js|css|html|svg|json|vtt)$/.test(path))
    return 'public' + path
  if (/^\/lib\/three\.(module|core)\.min\.js$/.test(path))
    return 'node_modules/three/build/' + path.slice(5)
}

export function encoding(root) {
  const cache = new Map()
  return async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const relative = source(req.path)
    if (!relative) return next()
    res.vary('Accept-Encoding')
    const encoding = req.acceptsEncodings('br', 'gzip', 'identity')
    if (!encoding) return res.status(406).end()
    if (encoding === 'identity' || (req.headers.range && req.acceptsEncodings('identity')))
      return next()
    const path = join(root, relative)
    const key = encoding + ':' + relative
    try {
      const info = await lstat(path)
      if (!info.isFile()) return next()
      const version = info.ino + ':' + info.ctimeMs + ':' + info.size
      let item = cache.get(key)
      if (item?.version !== version) {
        item = {
          version,
          pending: readFile(path)
            .then(compress[encoding])
            .then((bytes) => ({
              bytes,
              etag: '"' + createHash('sha256').update(bytes).digest('base64url') + '"',
            })),
        }
        cache.set(key, item)
      }
      const { bytes, etag } = await item.pending
      res
        .type(extname(path))
        .set({ 'Content-Encoding': encoding, ETag: etag, 'Cache-Control': 'public, max-age=0' })
      return res.send(bytes)
    } catch {
      // Missing file or failed compression. Let express.static handle the
      // original resource and try the encoded representation next request.
      cache.delete(key)
      return next()
    }
  }
}
