// Five policies, identical cold and warm controls, no live profiles. Keep the
// unmodified staged JS in each packed trial. Only change the HTML hints.
import { cp, mkdtemp, mkdir, symlink, writeFile, rm, readdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = resolve(process.env.RESULTS || 'captures/client-lab')
const variants = ['native', 'split', 'entry', 'shared', 'both']
const repeats = Number(process.env.REPEAT || variants.length)
assert.ok(Number.isSafeInteger(repeats) && repeats > 0)
await mkdir(out, { recursive: true })
assert.equal((await readdir(out)).length, 0, 'Choose a fresh RESULTS directory')
const tmp = await mkdtemp(join(tmpdir(), 'vesper-entries-'))
try {
  for (const d of ['public', 'node_modules']) await symlink(join(root, d), join(tmp, d), 'junction')
  for (const d of ['package.json', 'server', 'scripts'])
    await cp(join(root, d), join(tmp, d), { recursive: true, filter: (p) => !p.endsWith('preview.js') })
  const link = pathToFileURL(join(root, 'scripts/browser-build.js')).href
  // A real server starts for each sample. Do not intercept browser requests
  // or mutate the directory from which other guests are playing.
  await writeFile(
    join(tmp, 'scripts/browser-build.js'),
    'import {browserFiles as pack} from ' +
      JSON.stringify(link) +
      '\n' +
      'export async function browserFiles(directory){\n' +
      ' const result=await pack(directory), key=process.env.HINTS\n' +
      ' let html=result.files.get("index.html").toString()\n' +
      ' if(["entry","split"].includes(key))html=html.replace(/<link rel="modulepreload"[^>]*>/g,"")\n' +
      ' if(["entry","both"].includes(key)) html=html.replace("</head>",\'<link rel="modulepreload" href="/main.js" /></head>\')\n' +
      ' result.files.set("index.html",Buffer.from(html))\n' +
      ' return result\n}\n',
  )
  for (let i = 0; i < repeats; i++) {
    for (let j = 0; j < variants.length; j++) {
      const policy = variants[(j + 2 * i) % variants.length]
      console.log(i, policy)
      const child = spawn(process.execPath, [join(root, 'bench/visit.mjs'), 'fallback'], {
        stdio: 'inherit',
        env: {
          ...process.env,
          HINTS: policy,
          VESPER_PACKED: policy === 'native' ? '0' : '1',
          SOURCE_DIR: tmp,
          RESULTS: join(out, policy),
          INDEX: String(i),
          REPEAT: '1',
          START_ONLY: '1',
          RTT: process.env.RTT || '55',
          MBPS: process.env.MBPS || '10',
        },
      })
      const [code] = await once(child, 'exit')
      assert.equal(code, 0, policy)
    }
  }
} finally {
  await rm(tmp, { recursive: true, force: true })
}
