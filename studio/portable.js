// Pack the SAME gallery, scripts, styles and movies for a single-file download.
// Only the selected video is assigned to the media element, even in this edition.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { catalog } from '../server/games.js'
const root = 'public/lessons/'
const text = (path) => readFileSync(root + path, 'utf8')
const assets = {}
const types = {
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
}
for (const folder of ['art', 'posters']) {
  for (const name of readdirSync(root + folder)) {
    const mime = types[extname(name)]
    if (mime)
      assets[folder + '/' + name] =
        'data:' + mime + ';base64,' + readFileSync(root + folder + '/' + name).toString('base64')
  }
}
const player = text('player.js')
  .replace('new URL(path, base).href', 'embedded[path] || document.getElementById(path).textContent')
  .replace("new URL('.', document.currentScript.src)", 'null')
let html = text('index.html')
  .replace('<link rel="stylesheet" href="player.css">', '<style>' + text('player.css') + '</style>')
  .replace(/url\((art\/[^)]+)\)/g, (_, key) => 'url(' + assets[key] + ')')
  .replace('href="art/diamond-fill.svg"', 'href="' + assets['art/diamond-fill.svg'] + '"')
  .replace("'posters/'+g.id+'.webp'", "embedded['posters/'+g.id+'.webp']")
  .replace('if(location.protocol===', 'if(true||location.protocol===')
const movies = catalog().map(({ id }) => {
  const file = id + '.mp4'
  return (
    '<script type="application/octet-stream" id="' +
    file +
    '">data:video/mp4;base64,' +
    readFileSync(root + file).toString('base64') +
    '</script>'
  )
})
const licenses = readdirSync(root + 'art')
  .filter((name) => name.endsWith('.txt'))
  .map((name) => text('art/' + name))
const scripts =
  '<script>const embedded=' + JSON.stringify(assets) + '</script><script>' + player + '</script>'
html = html.replace(
  '<script src="player.js"></script>',
  () => '<!--' + licenses.join('\n') + '-->\n' + movies.join('\n') + '\n' + scripts,
)
if (
  html.includes('src="player.js"') ||
  html.includes('stylesheet') ||
  !html.includes('document.getElementById(path)')
)
  throw Error('Gallery template changed')
writeFileSync(process.argv[2] || 'Vesper-Films.html', html)
