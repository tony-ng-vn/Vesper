// Work only with flat browser files. Never follow a browser import
// into the server, local saves, node_modules or an unlisted publication.
import { build } from 'esbuild'
import { basename, join, resolve } from 'node:path'
import { readdirSync, readFileSync } from 'node:fs'

export async function browserFiles(directory) {
  const root = resolve(directory)
  const modules = new Set(
    readdirSync(root, { withFileTypes: true })
      .filter((file) => file.isFile() && /^[a-z][a-z0-9-]*\.js$/.test(file.name))
      .map((file) => file.name),
  )
  const result = await build({
    absWorkingDir: root,
    entryPoints: ['./main.js'],
    outdir: 'web',
    format: 'esm',
    bundle: true,
    minify: true,
    splitting: true,
    target: 'es2022',
    chunkNames: 'play-[hash]',
    write: false,
    metafile: true,
    plugins: [
      {
        name: 'published-modules',
        setup(b) {
          b.onResolve({ filter: /.*/ }, ({ path }) => {
            if (path === '/lib/three.module.min.js') return { path, external: true }
            if (path.startsWith('./') && modules.has(path.slice(2)))
              return { path: join(root, path.slice(2)) }
            throw new Error('Unpublished browser dependency: ' + path)
          })
        },
      },
    ],
  })
  // Hint only imports required for entry. WebGL, the tournament, historical
  // analysis and opponent studies must stay off the first connection.
  const js = result.metafile.outputs['web/main.js']
  const hints = js.imports
    .filter((x) => x.kind === 'import-statement' && !x.external)
    .map((x) => '<link rel="modulepreload" href="/' + basename(x.path) + '" />')
    .join('\n    ')
  const index = join(root, 'index.html')
  const html = readFileSync(index, 'utf8')
  const files = new Map()
  for (const file of result.outputFiles) files.set(basename(file.path), Buffer.from(file.contents))
  files.set('index.html', Buffer.from(html.replace('</head>', hints + '\n  </head>')))
  return { files, modules }
}
