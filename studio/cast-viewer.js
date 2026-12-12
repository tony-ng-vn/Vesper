// Package the same costumes, actor code, camera controls and clues into a
// standalone inspection room. Open the HTML locally without a game server.
import { readFileSync as read, writeFileSync } from 'node:fs'
import { data, bundle } from './cast-bundle.js'
const frame = read('studio/cast-viewer.html', 'utf8')
const licenses = [read('node_modules/three/LICENSE', 'utf8')]
const fonts = read('public/style.css', 'utf8')
  .split(':root')[0]
  .replaceAll(/url\(\/fonts\/([^/]+)\/files\/([^)]+)\)/g, (_, font, file) => {
    const root = 'node_modules/@fontsource/' + font
    licenses.push(read(root + '/LICENSE', 'utf8'))
    return 'url(' + data(read(root + '/files/' + file), 'font/woff2') + ')'
  })
const html = frame
  .replace('%%FONTS%%', () => fonts)
  .replace('%%MARK%%', () => read('public/crest.svg', 'utf8'))
  .replace('%%SCRIPT%%', () => bundle + read('studio/cast-stage.js', 'utf8'))
  .replace('%%LICENSES%%', () => licenses.join('\n\n'))
const out = process.argv[2] || 'docs/Cast.html'
writeFileSync(out, html)
console.log(out, Buffer.byteLength(html), 'bytes')
