import { createHash } from 'node:crypto'
import { bookFormat } from '../public/stream.js'

// Construct once from the public catalogue, never from game state or a
// welcome containing chat and credentials. Repeated clauses and settings are
// exact references so a cold browser can decode them synchronously.
export function catalogDelivery(catalog) {
  const seen = new Set()
  const phrases = []
  const settings = []
  const sentences = catalog.map((g) => g.rules.split(/(?<=[.!?]) /))
  for (const parts of sentences)
    for (const part of parts) {
      if (seen.has(part) && !phrases.includes(part)) phrases.push(part)
      seen.add(part)
    }
  const rows = catalog.map(({ id, name, genre, setting, solo, style, coop }, i) => {
    const location = JSON.stringify(setting)
    if (!settings.includes(location)) settings.push(location)
    const rules = sentences[i].map((part) => {
      const index = phrases.indexOf(part)
      return index < 0 ? part : index
    })
    const row = [id, name, genre, settings.indexOf(location), rules]
    if (solo !== undefined || coop !== undefined || style !== undefined) row.push({ solo, style, coop })
    return row
  })
  const book = { rows, phrases, settings: settings.map((s) => JSON.parse(s)) }
  const edition = bookFormat + createHash('sha256').update(JSON.stringify(book)).digest('base64url')
  return (known) => {
    if (known === edition) return {}
    if (typeof known === 'string' && known.startsWith(bookFormat)) return { book, edition }
    return { catalog }
  }
}
