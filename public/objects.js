// Room-local positions on the built furniture, in metres. These are points
// to look at. Walkers must stop short of them on the real room footprint.
import { room, table } from './plan.js'
import { journeys } from './folio.js'
import { placeById } from './life.js'

function anchor(id, label, action, x, y, z) {
  const r = room(id)
  return { room: id, label, action, x: r.x + x, y, z: r.z + z }
}
const counter = placeById('kitchen-tea')
const objects = new Map([
  ['library', anchor('library', 'North bookcase', 'Read a book', -5.65, 1.45, -10.48)],
  ['scribe', anchor('scribe', 'Scroll cabinet', 'Read a scroll', 4.916, 1.668, -10.161)],
  ['dorm', anchor('dorm', 'Travelling trunk', 'Open the trunk', -4.61, 0.441, 6.613)],
  ['kitchen', { ...counter, action: 'Visit the counter', y: counter.height }],
])
export const objectIn = (id) => objects.get(id)

// Follow the guest's existing bookmark and journey preferences. A malformed
// or out-of-date local bookmark must never grant access to a sealed room.
export function readingFor(me, settings) {
  const saved = Array.isArray(settings.marks) ? settings.marks : []
  for (let i = saved.length - 1; i >= 0; i--) {
    const id = saved[i]
    if (table(id) && id !== 'seal' && (id !== 'eclipse' || me.open)) return { id, saved: true }
  }
  const lesson = ['cipher', 'tour', 'word'].find((id) => !me.ledger?.[id]?.finished)
  return { id: lesson || 'cipher', saved: false }
}

export function nextVisit(me) {
  for (const [i, path] of journeys.entries()) {
    const id = path.ids.find((id) => !me.ledger?.[id]?.finished)
    if (id) return { id, season: i + 1, note: path.notes[path.ids.indexOf(id)] }
  }
}

// Tiny illustrations for the open page. All labels, choices and saved data
// stay outside the drawing, and no remote resource is needed to read a page.
const carvings = {
  library:
    '<g transform="rotate(-8 70 43)"><path d="M40 8H96V74H40Q32 74 32 66V16Q32 8 40 8Z" fill="#18483d"/><path d="M37 16H104V78H37Q29 78 29 72V21Z" fill="url(#vellum)"/><path d="M31 17H105V71H31Z" fill="#15342f"/><path d="M42 17V71M47 22H99V66H47Z"/><path d="M73 27L89 44L73 61L57 44Z M73 33L82 44L73 55L64 44Z"/><path d="M71 40H75V48H71Z" fill="#fbd891"/><path d="M85 72V85L90 81L95 85V72" fill="#913c24"/></g>',
  scribe:
    '<g transform="rotate(-8 70 43)"><path d="M27 22V66H115V22z" fill="url(#vellum)"/><path d="M44 33H96M44 40H96M44 47H88M44 54H72" stroke="#91603b"/><path d="M35 18Q26 11 20 19V68Q26 60 35 66ZM105 18Q114 11 120 19V68Q114 60 105 66Z" fill="url(#vellum)"/><ellipse cx="27" cy="68" rx="8" ry="4" fill="#91603b"/><ellipse cx="113" cy="68" rx="8" ry="4" fill="#91603b"/><circle cx="88" cy="58" r="9" fill="#963525"/><path d="M84 55L88 62L92 55"/></g>',
  dorm: '<g><path d="M19 40Q19 17 39 17H101Q121 17 121 40V72H19Z" fill="#70361f"/><path d="M19 42H121V72H19Z" fill="#462419"/><path d="M38 17V72H46V17ZM94 17V72H102V17Z" fill="#312214"/><path d="M20 40H120M20 66H120"/><path d="M60 35H80V52H60Z" fill="url(#vellum)"/><circle cx="70" cy="42" r="3" fill="#3b2415"/><path d="M70 43V48" stroke="#3b2415"/><path d="M60 58V61H80V58"/></g>',
}
function drawing(id) {
  return (
    '<svg class="carving" viewBox="0 0 140 88" stroke="#dbb271" stroke-width="1.35" fill="none" aria-hidden="true"><defs><linearGradient id="vellum" x2="0" y2="1"><stop stop-color="#fff1d6"/><stop offset="1" stop-color="#c89253"/></linearGradient></defs>' +
    carvings[id] +
    '</svg>'
  )
}

export function openObject(p, me, settings, { panel, btn, escape, name }) {
  const walk = (id) => btn('Visit ' + escape(name(id)), 'sit', id, 'primary')
  const film = (id) => btn('Watch how to play', 'watch', id)
  let copy, choices
  if (p.room === 'library') {
    const { id, saved } = readingFor(me, settings)
    copy = saved ? 'You left a ribbon here.' : '“Try this one first. I’ll keep your place.” — Iris'
    copy += '<strong>' + escape(name(id)) + '</strong>'
    choices = film(id) + walk(id) + btn('Browse all rules', 'book')
  } else if (p.room === 'scribe') {
    copy = '“Read back the last choice you made. Would you make it again?”'
    choices =
      btn('Review a recent decision', 'recentDecision', '', 'primary') +
      btn('All match history', 'recordsPage', 0)
  } else if (p.room === 'dorm') {
    const next = nextVisit(me)
    copy = next
      ? 'A note for your next stop in Season ' +
        next.season +
        '.<strong>' +
        escape(name(next.id)) +
        '</strong>' +
        escape(next.note)
      : 'All three journeys are complete. Your seals are in the journal.'
    choices =
      (next ? walk(next.id) : '') +
      btn('Open wardrobe', 'wardrobe') +
      btn('See journeys', 'book', 'visits')
  } else return
  panel(
    'object',
    room(p.room).name,
    p.label,
    drawing(p.room) + '<p>' + copy + '</p><div class="stack">' + choices + '</div>',
    'life-panel artefact',
  )
  document.querySelector('.artefact h2')?.setAttribute('tabindex', '-1')
  document.querySelector('.artefact h2')?.focus({ preventScroll: true })
}
