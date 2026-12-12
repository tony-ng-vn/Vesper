import { receipts } from '../server/vault.js'
import preview from '../server/preview.js'
// Vercel pins each upgraded connection to the Node function that accepted it.
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { attach } from '../server/network.js'

const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(
    JSON.stringify({
      game: 'Vesper',
      transport: 'websocket',
      storage: process.env.DATABASE_URL ? 'postgresql' : 'encrypted-browser-checkpoint',
    }),
  )
})
const io = new Server(server, {
  path: '/api/house',
  addTrailingSlash: false,
  serveClient: false,
  transports: ['websocket'],
  maxHttpBufferSize: 65536,
  allowRequest(req, done) {
    let ok = false
    try {
      ok = new URL(req.headers.origin).host === (req.headers['x-forwarded-host'] || req.headers.host)
    } catch {
      /* Only browser clients from the game origin. */
    }
    done(null, ok)
  },
})
attach(io, process.env.DATABASE_URL ? {} : { vault: receipts(process.env.VESPER_SAVE_KEY || preview) })
export default server
