// Room-local positions on the built furniture, in metres. These are points
// to look at. Walkers must stop short of them on the real room footprint.
import { room, roomAt, setting, table, traversable } from './plan.js'
import { cases } from './cases.js'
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

const reach = 2.15
const threshold = Math.min(...cases.map((p) => Math.max(Math.abs(p.x), Math.abs(p.z)))) - reach
// A cabinet is usable only when the guest actually faces the books. Work
// in the horizontal plane and test the ray height at the front of the shelf.
export function caseInView(eye) {
  if (
    !eye ||
    Math.max(Math.abs(eye.x), Math.abs(eye.z)) < threshold ||
    roomAt(eye.x, eye.z)?.id !== 'arena'
  )
    return
  const dx = -Math.sin(eye.yaw),
    dz = -Math.cos(eye.yaw)
  for (const p of cases) {
    const side = Math.abs(p.x) > Math.abs(p.z)
    const normal = side ? dx : dz
    const wall = side ? p.x : p.z
    if (normal * Math.sign(wall) < 0.42) continue
    const origin = side ? eye.x : eye.z
    const d = (wall - origin) / normal
    if (!(d > 0 && d <= reach)) continue
    const across = side ? eye.z + dz * d - p.z : eye.x + dx * d - p.x
    if (Math.abs(across) > 1.17) continue
    const y = 1.81 + Math.tan(eye.pitch ?? 0) * d
    if (!(y >= 0.97 && y <= 2.7)) continue
    // Stop the clearance test just short of the built-in cabinet itself.
    // Otherwise an edge of the corner column can be read through the stone.
    const t = Math.max(0, (Math.sign(wall) * 10 - origin) / normal)
    if (traversable(eye, { x: eye.x + dx * t, z: eye.z + dz * t })) return p
  }
}

let chapters
function lessonTimes(sheet) {
  // Load just the existing chapter index, lazily. A slow or missing index
  // cannot block browsing, seat counts, navigation or the film player.
  chapters ??= fetch('/lessons/chapters.json')
    .then((r) => r.json())
    .catch(() => {
      chapters = null
    })
  chapters.then((book) => {
    if (!book || !sheet.isConnected) return
    for (const button of sheet.querySelectorAll('[data-do=watch]')) {
      const s = Math.round(book[button.dataset.v]?.duration)
      if (s > 0 && Number.isFinite(s))
        button.append(' · ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'))
    }
  })
}

export function openCase(p, { games, seats, learn, actions, panel, btn, escape }) {
  const r = room(p.target)
  const edition = setting(r.id)
  const ids = r.games.filter((id) => games[id])
  // Show the whole roster first if a single open rules page would fill
  // the viewport. Native disclosure controls keep keyboard navigation.
  const compact = matchMedia('(max-height: 620px)').matches
  const listing = ids
    .map((id, i) => {
      const g = games[id]
      return (
        '<div class="listing"><details name="case-game"' +
        (i || compact ? '' : ' open') +
        '><summary><b>' +
        escape(g.name) +
        '</b><span>' +
        escape(seats(g)) +
        '</span></summary>' +
        '<div class="entry"><small>' +
        (g.solo ? 'Solo · Untimed' : '90 s per online turn · Untimed practice') +
        '</small><p>' +
        escape(g.rules) +
        '</p>' +
        actions(btn('Walk to table', 'sit', id, 'primary'), learn(id)) +
        '</div></details></div>'
      )
    })
    .join('')
  panel(
    'object',
    escape(edition.world + ' · ' + edition.chapter),
    'Table guide',
    '<div class="editions"><button data-do="visit" data-v="' +
      r.id +
      '">Walk to room</button>' +
      '<button data-do="book">Full journal</button></div>' +
      '<div class="leaves"><div class="journal trip folio-body" role="group" aria-label="' +
      escape(r.name + ' · Season ' + edition.season) +
      '"><div class="room-tab">' +
      '<img alt="" src="/materials/rooms/' +
      r.id +
      '.webp"><span><small>Season ' +
      edition.season +
      ' · ' +
      ids.length +
      ' games</small><strong>' +
      escape(r.name) +
      '</strong></span></div>' +
      listing +
      '</div></div>',
    'folio cabinet',
  )
  const sheet = document.querySelector('.cabinet')
  sheet.querySelector('summary')?.focus({ preventScroll: true })
  sheet.addEventListener(
    'toggle',
    (event) => {
      const d = event.target
      if (d.open && (compact || d !== sheet.querySelector('details')))
        d.scrollIntoView({ block: 'nearest' })
    },
    true,
  )
  lessonTimes(sheet)
}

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
