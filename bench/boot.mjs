// Compare real local cold and warm starts without touching either cache.
// node bench/boot.mjs /path/to/previous .    (REPEAT=3 by default)
import { strict as check } from 'node:assert'
import { mkdtempSync, cpSync, rmSync, symlinkSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { io } from 'socket.io-client'
import { onStream, wire } from '../public/stream.js'
import { wireFiles, roomPath } from '../scripts/asset-wire.js'
import { rooms } from '../public/plan.js'
import { withHouse } from './local.mjs'

const main = [
  'materials/atelier.bin',
  'materials/fields/arena.bin',
  'materials/bounce/arena.vgi',
  'materials/views/arena.vst',
  'materials/watch.bin',
]
const all = wireFiles().flatMap((file) => [
  file,
  ...rooms.map((r) => roomPath(file, r.id)).filter(Boolean),
])
const count = Number(process.env.REPEAT || 3)
check(Number.isSafeInteger(count) && count > 0)
const paths = process.argv.slice(2).map((x) => resolve(x))
check(paths.length > 0)
let reference

function joinSeat(url) {
  return new Promise((ok, fail) => {
    const socket = io(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: { wire },
    })
    const clock = setTimeout(() => {
      socket.close()
      fail(new Error('First seat timed out'))
    }, 60000)
    socket.on('connect_error', (err) => {
      clearTimeout(clock)
      socket.close()
      fail(err)
    })
    onStream(socket, (type, state) => {
      if (type === 'state' && state.me) {
        clearTimeout(clock)
        socket.close()
        ok()
      }
    })
  })
}
// Linux ticks, from process start, including child threads. A scheduling
// delay can slow down wall time without costing the server more CPU.
function ticks(pid) {
  if (process.platform !== 'linux') return
  const line = readFileSync('/proc/' + pid + '/stat', 'utf8')
  const fields = line.slice(line.lastIndexOf(')') + 2).split(' ')
  return +fields[11] + +fields[12]
}
async function measure(source, trial) {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-cold-'))
  try {
    for (const folder of ['node_modules', 'public', 'package.json'])
      symlinkSync(join(source, folder), join(dir, folder))
    for (const folder of ['scripts', 'server'])
      cpSync(join(source, folder), join(dir, folder), { recursive: true })
    for (const mode of ['cold', 'warm']) {
      const start = performance.now()
      const elapsed = () => +(performance.now() - start).toFixed(1)
      const row = { source, trial, mode }
      await withHouse(
        async ({ url, pid }) => {
          row.listening = elapsed()
          row.listeningTicks = ticks(pid)
          const responses = new Map()
          async function ask(name) {
            const data = await fetch(url + '/' + name)
            check.equal(data.status, 200, name)
            const bytes = Buffer.from(await data.arrayBuffer())
            responses.set(name, bytes)
          }
          await Promise.all([
            joinSeat(url).then(() => (row.seat = elapsed())),
            ask('').then(() => (row.html = elapsed())),
            Promise.all(main.map(ask)).then(() => (row.room = elapsed())),
          ])
          await Promise.all(all.filter((f) => !main.includes(f)).map(ask))
          row.complete = elapsed()
          row.completeTicks = ticks(pid)
          const digest = createHash('sha256')
          row.body = 0
          for (const file of all) {
            const data = responses.get(file)
            digest.update(file).update(data)
            row.body += data.length
          }
          row.sha = digest.digest('hex')
          reference ??= row.sha
          check.equal(row.sha, reference)
          const file = main[0],
            sample = responses.get(file)
          const headers = await fetch(url + '/' + file, { method: 'HEAD' })
          check.equal(+headers.headers.get('content-length'), sample.length)
          const range = await fetch(url + '/' + file, { headers: { Range: 'bytes=3-82' } })
          check.equal(range.status, 206)
          check.deepEqual(Buffer.from(await range.arrayBuffer()), sample.subarray(3, 83))
          console.log(JSON.stringify(row))
        },
        { cwd: dir },
      )
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
for (let trial = 0; trial < count; trial++) {
  for (const source of trial % 2 ? [...paths].reverse() : paths) await measure(source, trial)
}
