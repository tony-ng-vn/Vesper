import { graphics } from './graphics.js'
import { encoding } from './encoding.js'
import { openStore } from './sqlite.js'
import { receipts } from './vault.js'
import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { fileURLToPath } from 'node:url'
import { attach } from './network.js'
const app = express()
const http = createServer(app)
const dir = fileURLToPath(new URL('../', import.meta.url))
// A packed host takes one immutable client snapshot at boot. Keep the
// normal development host live and free of build-tool dependencies.
let packed
if (process.argv.includes('--packed') || process.env.VESPER_PACKED === '1') {
  const { browserFiles } = await import('../scripts/browser-build.js')
  packed = (await browserFiles(dir + 'public')).files
}
app.use(encoding(dir, packed))
app.use(graphics(dir))
app.use('/lib', express.static(dir + 'node_modules/three/build'))
app.use('/fonts', express.static(dir + 'node_modules/@fontsource'))
app.use(express.static(dir + 'public'))
const io = new Server(http, { maxHttpBufferSize: 65536 })
attach(
  io,
  process.env.DATABASE_URL
    ? {}
    : process.env.VESPER_PREVIEW === '1'
      ? { vault: receipts(process.env.VESPER_SAVE_KEY) }
      : { store: openStore() },
)
http.listen(Number(process.env.PORT || 3000), '0.0.0.0', () =>
  console.log('Vesper listening', http.address().port),
)
