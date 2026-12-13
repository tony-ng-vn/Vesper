// The local host has no CDN. Keep the compressed representation of each
// shipped text module in memory and collapse simultaneous misses for a file.
// Only public assets enter this cache. Raw byte ranges stay uncompressed.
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

const fingerprint = (bytes) => '"' + createHash('sha256').update(bytes).digest('base64url') + '"'

// Match express.static for negotiated partial reads of in-memory assets.
// A stale validator or multiple non-contiguous ranges get the whole file.
function original(req, res, name, bytes, tag) {
  res.type(extname(name)).set({
    ETag: tag,
    'Cache-Control': 'public, max-age=0',
    'Accept-Ranges': 'bytes',
  })
  if (req.fresh) return res.status(304).end()
  const validator = req.headers['if-range']
  if (req.headers.range && (!validator || validator === tag)) {
    const part = req.range(bytes.length, { combine: true })
    if (part === -1 && /^bytes=/i.test(req.headers.range))
      return res
        .status(416)
        .set('Content-Range', 'bytes */' + bytes.length)
        .end()
    if (part.type === 'bytes' && part.length === 1) {
      const { start, end } = part[0]
      res.status(206).set('Content-Range', 'bytes ' + start + '-' + end + '/' + bytes.length)
      return res.send(bytes.subarray(start, end + 1))
    }
  }
  return res.send(bytes)
}

export function encoding(root, packed) {
  const cache = new Map()
  const tags = new Map()
  packed?.forEach((bytes, name) => tags.set(name, fingerprint(bytes)))
  return async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    const name = req.path === '/' ? 'index.html' : req.path.slice(1)
    const bundle = packed?.get(name)
    const relative = bundle ? 'public/' + name : source(req.path)
    if (!relative) return next()
    res.vary('Accept-Encoding')
    const encoding = req.acceptsEncodings('br', 'gzip', 'identity')
    if (!encoding) return res.status(406).end()
    const sendOriginal = () => (bundle ? original(req, res, name, bundle, tags.get(name)) : next())
    if (encoding === 'identity' || (req.headers.range && req.acceptsEncodings('identity')))
      return sendOriginal()
    const path = join(root, relative)
    const key = encoding + ':' + relative
    try {
      const info = bundle ? null : await lstat(path)
      if (info && !info.isFile()) return next()
      const version = bundle ? 'packed' : info.ino + ':' + info.ctimeMs + ':' + info.size
      let item = cache.get(key)
      if (item?.version !== version) {
        item = {
          version,
          pending: (bundle ? Promise.resolve(bundle) : readFile(path))
            .then(compress[encoding])
            .then((bytes) => ({
              bytes,
              etag: fingerprint(bytes),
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
      return sendOriginal()
    }
  }
}
