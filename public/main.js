import { practiceRoles } from './practice.js'
import { residentVoice } from './resident-voice.js'
import { nameplates } from './nameplates.js'
import { onStream, wire, bookFormat, installCatalog } from './stream.js'
import { renewalDelay, seatRecovery, syncPosition } from './renewal.js'
import { houseTime } from './horology.js'
import { guestStyles } from './wardrobe.js'
import { guestStore } from './guest-store.js'
import { createHouseLife, mark } from './rituals.js'
import { placeById } from './life.js'
import { openFolio } from './folio.js'
import { dressTable, tableImage } from './tabletop.js'
import { cellName, signal } from './patterns.js'
import { seatResult } from './scoring.js'
import { houseAudio } from './acoustics.js'
import { reviews, scores } from './review.js'
import { guildQuestion, scoreQuestion } from './ruling.js'
import { cardHand } from './card-hand.js'
import { crownTable } from './crown.js'
import {
  headFor,
  seated,
  captureRoom,
  standForPortrait,
  leavePortrait,
  changeLens,
  greet,
  preferences,
  init,
  keys,
  steer,
  look,
  me,
  walk,
  walkingTo,
  tableReach,
  arrive,
  stop,
  placeMe,
  replaceWalker,
  people,
  project,
} from './view.js'
import {
  address,
  seasonTitle,
  stageName,
  setting,
  sight,
  residents,
  roomAt,
  room,
  rooms,
  table,
  tableArrival,
  standingYaw,
  tables,
  distance,
  level,
} from './plan.js'
const $ = (s) => document.querySelector(s)
const icons = {
  eye: 'M2 12Q12-3 22 12Q12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  board: 'M3 4h18v16H3ZM7 8h10v8H7Z',
  play: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM10 8l6 4-6 4Z',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m-6 0 6-6',
  mouse: 'M6 8a6 6 0 0 1 12 0v8a6 6 0 0 1-12 0Zm6-2v4',
  pieces: 'M12 2 22 8 12 14 2 8Zm0 3 5 3-5 3-5-3Zm-10 7 10 6 10-6M2 16l10 6 10-6',
  map: 'M2 5 9 2l6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17',
  book: 'M12 6Q7 2 2 4v15q5-2 10 2 5-4 10-2V4q-5-2-10 2v15',
  chat: 'M21 14a4 4 0 0 1-4 4H9l-6 4v-5q-1-1-1-3V7a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4ZM7 9h10M7 13h6',
  social:
    'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2M17 4q6 4 0 8m2 3q4 1 3 6',
  settings:
    'M9.5 2h5l.7 2.6 2 .9 2.6-1 2.2 4-2 2v3l2 2-2.2 4-2.6-1-2 .9-.7 2.6h-5l-.7-2.6-2-.9-2.6 1-2.2-4 2-2v-3l-2-2 2.2-4 2.6 1 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  ash: 'M13 2c1 6-5 6-3 11-3-1-3-4-3-4-7 9 1 13 5 13 6 0 10-6 6-13 0 2-1 3-2 3 2-4-1-8-3-10ZM12 16q-4 5 0 6 4-1 0-6',
  crown: 'M2 6l5.5 5L12 4l4.5 7L22 6l-3 11H5Zm3 14h14',
  close: 'm5 5 14 14M19 5 5 19',
  diamond: 'M12 2 22 12 12 22 2 12Zm0 6 3 4-3 4-3-4Z',
  back: 'M19 12H4m8-8-8 8 8 8',
  trophy: 'M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 3v5m-5 1h10',
  enter: 'M20 4v11H4m6-6-6 6 6 6',
}
function icon(id) {
  return (
    '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    icons[id] +
    '"/></svg>'
  )
}
function esc(x) {
  return String(x ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
}
const button = (label, verb, value = '', cl = '') =>
  '<button class="btn ' +
  cl +
  '" data-do="' +
  verb +
  '" data-v="' +
  esc(value) +
  '">' +
  label +
  '</button>'
const closeBtn =
  '<button class="icon close" data-do="close" title="Close">' + icon('close') + '</button>'
const actions = (...a) => '<div class="row wrap">' + a.join('') + '</div>'
const select = (id, opts, v) =>
  '<select id="' +
  id +
  '">' +
  opts
    .map(
      ([k, t]) =>
        '<option value="' +
        k +
        '" ' +
        (String(v) === String(k) ? 'selected' : '') +
        '>' +
        esc(t) +
        '</option>',
    )
    .join('') +
  '</select>'
const guest = guestStore(window)
function readSettings() {
  try {
    const stored = JSON.parse(window.localStorage.vesperPrefs || '{}')
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
  } catch {
    return {}
  }
}
function storePreferences() {
  try {
    window.localStorage.vesperPrefs = JSON.stringify(settings)
  } catch {
    // The current tab still has its preferences in memory.
  }
}
let data = {},
  list = [],
  near,
  mode = '',
  chosen = '',
  prevLoc = '',
  toastTime,
  nearKey = '',
  lastSent = '',
  lastNet = 0,
  painted = false,
  loaded = false,
  chat = [],
  chatTo = '',
  memoryKey = '',
  guideOpen = false,
  settings = { effects: 80, ambience: 65, guests: 100, music: 0, skill: 'house', ...readSettings() },
  ac
let printTitles
const readyTitles = new Promise((done) => {
  printTitles = done
})
const games = {},
  markers = {},
  modal = $('#modal'),
  talk = $('#talk'),
  canvas = $('#view')
const hosted = document.documentElement.dataset.host === 'vercel'
const chairReturn = seatRecovery()
const socket = io({
  auth: {
    wire,
    book: bookFormat,
    ...guest.initial,
  },
  ...(hosted
    ? { path: '/api/house', addTrailingSlash: false, transports: ['websocket'], reconnectionDelay: 180 }
    : { transports: ['polling', 'websocket'] }),
})
let proposed,
  resuming = false,
  renewal,
  reconnectNotice
if (hosted) {
  // Leave time for the next handshake before a temporary function's 60 s limit.
  socket.on('connect', () => {
    clearTimeout(renewal)
    const engine = socket.io.engine
    renewal = setTimeout(() => {
      if (socket.connected && socket.io.engine === engine) engine.close()
    }, renewalDelay())
  })
}
// A seat has at most one unconfirmed move. Recheck its owner, match,
// revision and legal options against the first fresh state before resending.
let synchronized = false,
  serverOffset = 0,
  chatScope
const clockNow = () => Date.now() + serverOffset
const currentScope = () => data.match?.key || data.lobby?.key || data.season?.key || 'room'
function submitPending(s) {
  if (!proposed) return
  const m = s.match
  if (
    !m ||
    s.me.id !== proposed.owner ||
    m.key !== proposed.key ||
    m.rev !== proposed.rev ||
    m.seat !== proposed.seat ||
    !m.play ||
    !m.actions.some((a) => a.id === proposed.id)
  ) {
    proposed = null
    dismissNotice('proposal')
    showProposal()
    return
  }
  if (resuming) socket.emit('do', proposed)
}
const send = (verb, opts = {}) => {
  chairReturn.note(verb)
  const command = { owner: data.me?.id, verb, ...opts }
  if (verb === 'act') {
    if (!data.match?.play || !data.match.actions.some((a) => a.id === opts.id)) return false
    if (proposed && proposed.key === opts.key && proposed.rev === opts.rev) {
      if (proposed.id !== opts.id) toast('Your first choice is awaiting confirmation.', 'proposal')
      else if (synchronized && socket.connected) socket.emit('do', proposed)
      return false
    }
    command.seat = data.match.seat
    proposed = command
    showProposal()
    if (!synchronized || !socket.connected) {
      toast('Reconnecting. Your move will be checked when the table returns.', 'connection')
      return true
    }
  } else if (!synchronized || !socket.connected) {
    if (verb !== 'move' && verb !== 'reviewAck')
      toast('Reconnecting. Please try again once connected.', 'connection')
    return false
  }
  if (['resign', 'dismiss', 'autoplay'].includes(verb)) command.key = data.match?.key
  if (['leaveLobby', 'launch', 'invite', 'withdraw'].includes(verb)) command.key = data.lobby?.key
  if (['end', 'ready', 'accord'].includes(verb) && data.season) {
    command.key = data.season.key
    command.day = data.season.day
    command.phase = data.season.phase
    if (data.season.sheet) command.seq = data.season.seq
  }
  socket.emit('do', command)
  return true
}
const name = (id) => games[id]?.name || 'Sealed Gate'
const mySeason = () => data.season?.members.find((m) => m.id === data.me.id)
const isFree = () => !mode && talk.hidden && !film.open
function toast(msg, source) {
  const el = $('#toast')
  el.toggleAttribute('data-reconnecting', source === 'connection')
  el.toggleAttribute('data-proposal', source === 'proposal')
  el.toggleAttribute('data-chair', source === 'chair')
  el.textContent = msg
  el.classList.add('visible')
  clearTimeout(toastTime)
  toastTime = setTimeout(() => el.classList.remove('visible'), 3300)
}
// Never erase a newer chat, room or other unrelated notice.
function dismissNotice(source) {
  const notice = $('#toast[data-' + source + ']')
  if (!notice) return
  clearTimeout(toastTime)
  notice.classList.remove('visible')
  notice.removeAttribute('data-' + source)
  notice.textContent = ''
}
let soundscape
const dialogue = residentVoice(
  () => (settings.muted ? 0 : settings.effects / 100),
  () => new Audio(),
  (active) => soundscape?.speech?.(active),
)
window.addEventListener('pagehide', dialogue.stop)
function acousticState() {
  if (settings.muted || document.hidden || film.open) dialogue.stop()
  if (document.hidden && film.open) film.querySelector('video')?.pause()
  soundscape?.setEnabled(!settings.muted && !document.hidden && !film.open)
}
document.addEventListener('visibilitychange', acousticState)
function sounds() {
  const soundButton = $('#tools [data-do="sound"]')
  soundButton.innerHTML = icon(settings.muted ? 'mute' : 'sound')
  soundButton.setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute')
  soundButton.setAttribute('aria-pressed', String(!settings.muted))
  storePreferences()
}
// One graph handles effects, music and ambience. Audio is optional even
// when the browser blocks activation or loses its output device.
let engaged = false
function awaken() {
  if (
    !engaged ||
    settings.muted ||
    !window.AudioContext ||
    document.hidden ||
    film.open ||
    navigator.userActivation?.hasBeenActive === false
  )
    return
  try {
    ac ??= new AudioContext()
    if (ac.state === 'suspended' || ac.state === 'interrupted') ac.resume().catch(() => {})
    soundscape ??= houseAudio(ac, settings)
    return soundscape
  } catch {
    return null
  }
}
// Some devices have no userActivation API. Never let a network event
// or a synthetic click open an audio device. Include assistive clicks.
function engage(event) {
  if (!event.isTrusted) return
  engaged = true
  if (settings.muted || !event.target?.closest?.('[data-do="sound"]')) awaken()
}
for (const action of ['pointerdown', 'keydown', 'touchend', 'click'])
  document.addEventListener(action, engage, { capture: true, passive: true })
function tone(kind = 'click') {
  awaken()?.impact(kind)
}
function mixer() {
  return (
    '<div class="sound-mix">' +
    [
      ['effects', 'Game sounds'],
      ['ambience', 'Room ambience'],
      ['guests', 'Nearby guests'],
      ['music', 'Music'],
    ]
      .map(([id, label]) => {
        const value = Math.max(0, Math.min(100, Number(settings[id]) || 0))
        return (
          '<label><span>' +
          label +
          '</span><input type="range" min="0" max="100" step="1" data-mix="' +
          id +
          '" value="' +
          value +
          '" aria-label="' +
          label +
          '"><output>' +
          value +
          '%</output></label>'
        )
      })
      .join('') +
    '</div>'
  )
}
modal.addEventListener('input', (e) => {
  const key = e.target.dataset.mix
  if (mode !== 'settings' || !['effects', 'ambience', 'guests', 'music'].includes(key)) return
  settings[key] = e.target.valueAsNumber
  e.target.nextElementSibling.textContent = settings[key] + '%'
  storePreferences()
  awaken()?.setMix?.(settings)
})
modal.addEventListener('change', (e) => {
  if (e.target.dataset.mix === 'effects') tone('card')
  if (e.target.id === 'skill') {
    settings.skill = e.target.value
    storePreferences()
    skillReadout()
  }
})
const difficulty = [
  ['relaxed', 'Relaxed', 'A forgiving rival who leaves openings.'],
  ['house', 'House', 'Reads the table and plans ahead.'],
  ['expert', 'Expert', 'Plays for the endgame and learns from reveals.'],
]
function practiceSelector(id, practiceSeat, coop) {
  const roles = practiceRoles(id)
  if (roles) {
    const [label, first, second] = roles
    const order = select(
      'practiceSeat',
      [
        [0, first],
        [1, second],
      ],
      practiceSeat,
    )
    if (coop)
      return (
        '<div class="bot-level practice-order"><label for="practiceSeat">' +
        label +
        '</label>' +
        order +
        '</div>'
      )
    return (
      '<div class="bot-level practice-order"><label for="skill">Bot level' +
      select('skill', difficulty, settings.skill) +
      '</label><label for="practiceSeat">' +
      label +
      order +
      '</label><span id="description"></span></div>'
    )
  }
  if (coop) return ''
  return (
    '<div class="bot-level"><label for="skill">Bot level</label>' +
    select('skill', difficulty, settings.skill) +
    '<span id="description"></span></div>'
  )
}
function skillReadout() {
  const control = $('#skill')
  if (!control) return
  const hint = difficulty.find(([id]) => id === control.value) || difficulty[1]
  control.setAttribute('aria-describedby', 'description')
  $('#description').textContent = hint[2]
}
sounds()
$('[data-do="settings"]').innerHTML = icon('settings')
$('#drag').innerHTML = icon('mouse') + ' Drag to look'
$('#nav').innerHTML = [
  ['map', 'M', 'Map'],
  ['book', 'J', 'Game journal'],
  ['social', 'P', 'Players & tables'],
  ['life', 'G', 'House actions'],
  ['chat', '↵', 'Chat'],
]
  .map(
    ([a, k, t]) =>
      '<button title="' +
      t +
      '" aria-label="' +
      t +
      '" data-do="' +
      a +
      '">' +
      (a === 'life' ? mark('chair') : icon(a)) +
      '<em>' +
      k +
      '</em></button>',
  )
  .join('')
const life = createHouseLife({
  self: () => data.me,
  guests: () => list,
  panel,
  close,
  btn: button,
  name,
  send,
  sync,
  toast,
  audio: () => soundscape,
  now: clockNow,
  escape: esc,
  settings,
  graphics: () => !roomsOnly,
  busy: () => !!(data.match || data.lobby || data.season),
  catalogue: () => ({ games, seats, learn, actions }),
  photo: saveCamera,
})
function saveCamera() {
  const title = roomAt(me.x, me.z).name
  captureRoom((blob) => {
    if (!blob) return toast('Camera unavailable. Try again from the 3D house.')
    const file = document.createElement('a')
    file.href = URL.createObjectURL(blob)
    file.download = 'Vesper - ' + title + ' - ' + Date.now() + '.jpg'
    document.body.appendChild(file)
    file.click()
    file.remove()
    setTimeout(() => URL.revokeObjectURL(file.href), 60000)
    toast('Photograph · ' + title)
  })
}

let lastRest, lastHolding
let hudKey = '',
  focusRect,
  lastHeading
const focusButton = $('#focus')
function invalidatePrompt() {
  focusRect = undefined
  hudKey = ''
}
if ('ResizeObserver' in window) new ResizeObserver(invalidatePrompt).observe(focusButton)
window.addEventListener('resize', invalidatePrompt)

// One physical tape with an extra 75° on either side of north. Move it
// continuously, including during the turn into a chair.
const compass = $('#compass div')
function turnCompass(yaw) {
  if (yaw === lastHeading) return
  lastHeading = yaw
  if (!compass.firstElementChild) {
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
    const ticks = document.createDocumentFragment()
    for (let i = -10; i <= 58; i++) {
      const tick = document.createElement('i')
      tick.style.left = i * 7.5 * 0.76 + '%'
      if (i % 6 === 0) {
        tick.className = 'dir'
        tick.textContent = names[((i + 48) % 48) / 6]
      }
      ticks.appendChild(tick)
    }
    compass.appendChild(ticks)
  }
  const angle = ((((-yaw * 180) / Math.PI) % 360) + 360) % 360
  compass.style.transform = 'translate3d(' + -angle * 0.76 + '%,0,0)'
}
let roomsOnly = false,
  unavailable = false,
  accessKey = ''
function roomMode(enabled, noGL, loadingModels) {
  roomsOnly = enabled
  unavailable = noGL
  document.body.classList.toggle('still', enabled)
  $('#backplate').hidden = $('#roomAccess').hidden = !enabled
  $('#view').hidden = enabled
  if (enabled && !loadingModels && !noGL && settings.quality !== 'rooms')
    toast('Graphics paused. Room view is available during recovery.')
  if (enabled) document.body.classList.remove('clean')
  if (!walkingTo()) stop()
  accessKey = hudKey = prevLoc = ''
  if (mode === 'match' && data.match?.id === 'crown') matchView()
  if (enabled && mode === 'pose') close()
}
function escapeLabel(p) {
  if (!p) return ''
  return esc((p.table ? name(p.table) + ' · ' : '') + p.label)
}
function roomAccess(r) {
  const current = walkingTo()
  const item = !current && life.nearbyObject(r)
  const key = [
    r.id,
    item?.target || item?.room,
    seated()?.id,
    data.me.holding,
    current?.id,
    current?.x,
    data.match?.key,
    data.lobby?.key,
    data.season?.day,
    data.me.open,
  ].join('/')
  if (key === accessKey) return
  accessKey = key
  const busy = data.match || data.lobby || data.season
  $('#backplate').style.backgroundImage = 'url(/materials/rooms/' + r.id + '.webp)'
  const list = r.games
    .map((id) =>
      button(
        '<span>' +
          esc(name(id)) +
          '</span><span>' +
          (games[id] ? seats(games[id]) : 'Inspect') +
          '</span>',
        'sit',
        id,
      ),
    )
    .join('')
  $('#roomAccess').innerHTML =
    '<small>' +
    address(r.id) +
    (unavailable ? ' · Room view' : '') +
    '</small><h2>' +
    r.name +
    '</h2>' +
    (seated()
      ? '<div class="rested">' + escapeLabel(seated()) + button('Stand up', 'rise') + '</div>'
      : '') +
    (busy
      ? button(
          data.match ? 'Return to match' : data.lobby ? 'Waiting table' : 'Return to season',
          'interact',
          '',
          'primary',
        )
      : current
        ? '<p role="status">Walking through ' +
          r.name +
          '…</p>' +
          actions(button('Arrive now', 'arrive', '', 'primary'), button('Stop walking', 'interact'))
        : list || button('Enter the Orangery', 'visit', 'orangery', 'primary')) +
    (!busy && !current ? life.roomAction(r.id) : '') +
    actions(button(icon('map') + ' Map', 'map'), button(icon('book') + ' Journal', 'book'))
  near = current || (item ? null : table(seated()?.table || r.games[0]))
}
function frame(now, r, pose, heading = me.yaw, castMoved = false) {
  if (!data.me) return
  if (soundscape && !settings.muted && !document.hidden && !film.open)
    soundscape.update(r.id, me, !mode, data.match, clockNow())
  if (!painted) {
    painted = true
    const mask = $('#loading')
    mask.style.opacity = 0
    setTimeout(() => (mask.hidden = true), 490)
  }
  if (prevLoc !== r.id) {
    prevLoc = r.id
    $('#room').textContent = r.name
    $('#location small').textContent = address(r.id)
    $('#location').title = address(r.id, true) + ' · Open map'
    document.title = address(r.id) + ' · ' + r.name
    $('#markers').replaceChildren()
    nearKey = null
    hudKey = ''
    for (const t of roomsOnly ? [] : tables.filter((t) => t.room === r.id)) {
      let e = (markers[t.id] = document.createElement('button'))
      e.dataset.do = 'sit'
      e.dataset.v = t.id
      e.className = 'marker'
      e.title = name(t.id) + (games[t.id] ? ' · ' + seats(games[t.id]) : '')
      e.setAttribute('aria-label', e.title)
      e.innerHTML =
        '<i>' +
        icon(t.id === 'crown' ? 'crown' : t.id === 'seal' ? 'diamond' : 'pieces') +
        '</i><strong>' +
        esc(name(t.id)) +
        '</strong>'
      $('#markers').appendChild(e)
    }
  }
  if (now - lastNet > 100) {
    lastNet = now
    sync()
  }
  let deadline = data.match?.deadline || data.match?.expires
  if (deadline && !data.match.over && (mode === 'match' || film.open)) {
    const timer = $('#timer'),
      left = Math.max(0, Math.ceil((deadline - clockNow()) / 1000))
    const label = Math.floor(left / 60) + '∶' + String(left % 60).padStart(2, '0')
    if (timer && timer.textContent !== label) timer.textContent = label
    if (film.open) {
      const clock = film.querySelector('.filmhead p')
      const text = 'Turn clock · ' + label
      if (clock && clock.textContent !== text) clock.textContent = text
    }
  }
  if (mode === 'map') {
    const clock = $('#house-time')
    const label = houseTime(clockNow()).label
    if (clock && clock.textContent !== label) clock.textContent = label
  }
  if (mode === 'season') {
    for (const time of modal.querySelectorAll('[data-watch]')) {
      const label = tableClock(Number(time.dataset.watch))
      if (time.textContent !== label) time.textContent = label
    }
  }
  if (mode) {
    hudKey = ''
    return
  }
  const cursor = seated()
  if (cursor?.id !== lastRest || data.me.holding !== lastHolding) {
    lastRest = cursor?.id
    lastHolding = data.me.holding
    const lifeButton = $('#nav [data-do=life]')
    lifeButton.classList.toggle('occupied', !!cursor || !!lastHolding)
    lifeButton.innerHTML = mark(lastHolding ? 'tea' : 'chair') + '<em>G</em>'
    hudKey = nearKey = accessKey = ''
  }
  if (roomsOnly) return roomAccess(r)
  const viewKey = [
    pose ?? [me.x, me.z, heading, me.pitch],
    innerWidth,
    innerHeight,
    walkingTo()?.x,
    !!data.match,
    !!data.lobby,
    data.season?.day,
    data.me.open,
    cursor?.id,
  ].join('/')
  if (!castMoved && viewKey === hudKey) return
  hudKey = viewKey
  // Read only after a resize or prompt change, before writing marker styles.
  focusRect ??= focusButton.getBoundingClientRect()
  turnCompass(heading)
  let best = 99
  const lastNear = near
  near = null
  // Coordinates are in CSS pixels, independent of internal WebGL scale.
  const blocked = [],
    margin = innerWidth <= 700 ? 12 : 22
  const fits = (x, y, w, h) =>
    x - w >= margin &&
    x + w <= innerWidth - margin &&
    y - h >= (innerHeight <= 560 ? 52 : 78) &&
    y + h <= innerHeight - (innerHeight <= 560 ? 57 : 93) &&
    !blocked.some((rect) => Math.abs(rect.x - x) < rect.w + w && Math.abs(rect.y - y) < rect.h + h)
  const avoid = (x, y, w, h) => blocked.push({ x, y, w, h })
  if (focusRect.width)
    avoid(
      innerWidth / 2,
      focusRect.y + focusRect.height / 2,
      focusRect.width / 2 + 6,
      focusRect.height / 2 + 6,
    )
  const names = []
  for (let person of [...residents, ...list]) {
    let npc = !!person.hint,
      point = headFor(person) || placeById(person.rest) || person,
      d = distance(cursor || me, point)
    if (
      person.id === data.me?.id ||
      d > 15 ||
      d < 0.8 ||
      roomAt(point.x, point.z) !== r ||
      !sight(cursor || me, point, r)
    )
      continue
    const eyeY = point.y ?? level(point.x, point.z) + (person.rest ? 1.39 : 1.76)
    let p = project(point.x, eyeY + 0.42, point.z)
    const head = project(point.x, eyeY, point.z)
    const extent = Math.max(12, (innerHeight * 0.152) / d)
    if (head) avoid(head[0], head[1], extent, extent * 1.11)
    if (!p || d > (npc ? 4 : 13)) continue
    let label =
      person.name +
      (npc ? '  ·  Talk' : person.playing ? '  ·  Playing' : person.rest ? '  ·  Seated' : '')
    const half = Math.min(109, Math.ceil(label.length * 3.95 + 13))
    names.push({ person, npc, label, d, x: p[0], y: p[1], half })
  }

  let candidates = tables
    .filter((t) => t.room === r.id)
    .sort((a, b) => distance(me, a) - distance(me, b))
  for (let t of candidates) {
    let e = markers[t.id],
      p = project(t.x, level(t.x, t.z) + (['crown', 'seal'].includes(t.id) ? 2.56 : 2.15), t.z),
      d = distance(me, t)
    // Anchor the caption above the pieces when the player tilts down at a table.
    const edge = Math.min(innerHeight * 0.23, innerWidth < 700 ? 135 : 119)
    if (me.pitch < 0 && (!p || p[1] < edge) && d < t.radius + 2.6) {
      const felt = project(t.x, level(t.x, t.z) + 1.12, t.z)
      if (felt) p = [felt[0], edge]
    }
    if (!p || !sight(me, t, r)) {
      e.hidden = true
      continue
    }
    const mid = Math.abs(p[0] / innerWidth - 0.5)
    const bias = t === lastNear ? 0.32 : 0
    const score = d + mid * 8 - bias
    const closeEnough = d < tableReach(t) + bias
    if (closeEnough && mid < 0.33 + bias * 0.09 && score < best) {
      near = t
      best = score
    }
    // Keep the diamond independent of its tooltip and out of portraits.
    const radius = innerHeight <= 560 ? 17 : 22
    const y = [p[1], p[1] - 36, p[1] - 68].find((h) => fits(p[0], h, radius, radius))
    e.hidden = y === undefined
    if (e.hidden) continue
    avoid(p[0], y, radius + 5, radius + 5)
    e.style.left = Math.round(p[0]) + 'px'
    e.style.top = Math.round(y) + 'px'
    const shift = Math.min(innerWidth - 116, Math.max(116, p[0])) - p[0]
    e.style.setProperty('--tip', shift + 'px')
  }
  if (cursor) {
    near = table(cursor.table)
    if (near) markers[near.id].hidden = true
  }
  // Reserve the heads and table controls before choosing guest labels.
  const previous = new Map()
  for (const e of document.querySelectorAll('.nameplate')) previous.set(e.dataset.v, e)
  for (const { person, npc, label, x, y, half } of nameplates(names, innerWidth, previous, fits)) {
    let el = previous.get(person.id)
    if (!el) {
      el = document.createElement('button')
      el.className = 'nameplate'
      el.id = 'tag' + person.id
      el.dataset.do = npc ? 'resident' : 'dm'
      el.dataset.v = person.id
      $('#markers').appendChild(el)
    }
    previous.delete(person.id)
    el.style.maxWidth = 2 * half + 'px'
    if (el.textContent !== label) el.textContent = label
    el.style.left = x + 'px'
    el.style.top = y + 'px'
  }
  for (const e of previous.values()) e.remove()
  const item = !near && !walkingTo() && life.nearbyObject(r)
  const entrance =
    r.id === 'promenade' && !near && !data.match && !data.season && !data.lobby && !walkingTo()
  let w = walkingTo(),
    key =
      (entrance ? 'south' : near?.id || item?.target || item?.room || '') +
      (cursor?.id || '') +
      (near?.id === 'seal' && data.me.open ? 'open' : '') +
      (w ? 'walking' : '') +
      (data.match ? 'match' : data.lobby ? 'lobby' : data.season ? 'season' : '')
  if (key !== nearKey) {
    nearKey = key
    for (let [id, e] of Object.entries(markers)) e.classList.toggle('near', id === near?.id)
    let l = w
      ? 'Stop walking'
      : data.match
        ? 'Return to match'
        : data.lobby
          ? 'Waiting table'
          : data.season
            ? seasonTitle(data.season.config) + ' · Day ' + data.season.day
            : near?.id === 'seal'
              ? data.me.open
                ? 'Enter vault'
                : 'Inspect lock'
              : entrance
                ? 'Enter the Orangery'
                : item
                  ? item.action
                  : cursor
                    ? 'Play'
                    : 'Take a seat'
    const showTitle = near && !w && !data.match && !data.lobby && !data.season
    const target = showTitle
      ? '<span class="target"><strong>' +
        esc(name(near.id)) +
        '</strong>' +
        (games[near.id] ? '<span>' + seats(games[near.id]) + '</span>' : '') +
        '</span>'
      : ''
    $('#focus').innerHTML = cursor
      ? '<div class="guided seated">' +
        (cursor.table || item || data.match || data.lobby || data.season
          ? '<button class="key" data-do="interact">' +
            target +
            '<span class="verb"><kbd>E</kbd>' +
            l +
            '</span></button>'
          : '') +
        '<button class="key" data-do="rise"><kbd>C</kbd>Stand up</button></div>'
      : w
        ? '<div class="guided"><button class="key" data-do="arrive"><span class="target"><strong>' +
          esc(w.id ? name(w.id) : w.guest || roomAt(w.x, w.z)?.name || 'Destination') +
          '</strong><span>Arrive now</span></span></button><button class="key" data-do="interact" aria-label="Stop walking"><kbd>E</kbd>Stop</button></div>'
        : key
          ? '<button data-do="interact" class="key">' +
            target +
            '<span class="verb"><kbd>E</kbd>' +
            l +
            '</span></button>'
          : ''
    // Re-evaluate clearance once after the prompt changes size.
    invalidatePrompt()
  }
}
function sync() {
  if (socket.connected) lastSent = syncPosition(lastSent, me, send)
}
function portraitSession() {
  close()
  if (roomsOnly || !standForPortrait(data.me, data.me.open)) {
    toast(
      seated()
        ? 'Stand up first to pose for a portrait.'
        : 'Step into a little more open space and try again.',
    )
    return
  }
  mode = 'pose'
  modal.hidden = false
  $('#hud').hidden = true
  modal.setAttribute('aria-label', 'Portrait camera')
  modal.innerHTML =
    '<div class="camera-tools">' +
    button(icon('close'), 'close') +
    button('Turn', 'turnPortrait') +
    button('Zoom', 'lens') +
    button('Wave', 'poseWave') +
    button(mark('camera') + ' Save', 'savePortrait', '', 'primary') +
    '</div>'
  modal.querySelector('[data-do="close"]').setAttribute('aria-label', 'Close camera')
  sync()
}
function close() {
  dialogue.stop()
  leavePortrait()
  mode = ''
  modal.hidden = true
  $('#hud').hidden = false
  modal.innerHTML = ''
  guideOpen = false
  document.activeElement.blur()
}
function panel(id, tag, title, html, cls = '') {
  dialogue.stop()
  leavePortrait()
  document.body.classList.remove('clean')
  if (['life', 'seating', 'service', 'object'].includes(id)) $('#toast').classList.remove('visible')
  const same = mode === id && (id === 'lobby' || id === 'social' || id === 'season')
  mode = id
  stop()
  modal.hidden = false
  $('#hud').hidden = true
  const markup =
    '<section class="panel ' +
    cls +
    '">' +
    closeBtn +
    '<small>' +
    tag +
    '</small><h2>' +
    title +
    '</h2>' +
    html +
    '</section>'
  if (same && modal.lastPanel === markup) return
  const offset = same ? modal.firstElementChild?.scrollTop : 0
  modal.setAttribute('aria-label', title.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&'))
  modal.lastPanel = markup
  modal.innerHTML = markup
  // A new section already starts at zero. Writing scrollTop here would
  // force synchronous layout before the journal or review is populated.
  if (offset) modal.firstElementChild.scrollTop = offset
}
function approach(id, practiceSeat = 0) {
  if (data.match || data.lobby || data.season) return resume()
  if (seated()?.table === id) return seat(id, practiceSeat)
  if (id === 'eclipse' && !data.me.open) return toast('Find the locked gate in the Undercroft.')
  let t = table(id)
  if (!t) return
  if (
    distance(me, t) < t.radius + 2.4 &&
    roomAt(me.x, me.z).id === t.room &&
    sight(me, t, room(t.room))
  ) {
    seat(id, practiceSeat)
    return
  }
  // The nearby "Take a seat" prompt is a local interaction. Map routes
  // and the journal's "Walk to table" still use the chosen travel mode.
  const takeSeat = !mode && !walkingTo() && near === t && id !== 'seal'
  close()
  if (!walk(t, () => seat(id, practiceSeat), data.me.open, { takeSeat })) toast('The path is closed.')
}
const seats = (g) => (g.solo ? '1 player' : g.coop ? '2 players · Cooperative' : '2 players')
const seating = (n, total) =>
  n + ' of ' + total + ' seated · ' + (total - n) + ' ' + (total - n === 1 ? 'seat' : 'seats') + ' open'
const learn = (id) => button(icon('play') + ' Watch how to play', 'watch', id, 'learn')
// Load the optional film only on demand. Its classic script also runs in
// the offline gallery and resolves media relative to document.currentScript.
let player, loadingFilm
let filmFailures = 0
let film = document.createElement('dialog')
film.addEventListener('keydown', (e) => {
  if (e.repeat && e.key === 'Enter') e.preventDefault()
})
film.addEventListener('close', function () {
  if (!this.open) this.remove()
  acousticState()
})
function loadFilm() {
  if (loadingFilm) return loadingFilm
  // Removing a timed-out script need not cancel its download. A retry
  // must be able to finish while the original request is still stuck.
  const query = filmFailures ? '?retry=' + filmFailures : ''
  const script = document.createElement('script')
  script.src = '/lessons/player.js' + query
  const style = document.createElement('link')
  style.rel = 'stylesheet'
  style.href = '/lessons/player.css' + query
  let timer
  loadingFilm = new Promise((resolve, reject) => {
    timer = setTimeout(reject, 12000)
    let waiting = 2
    script.onload = style.onload = () => {
      if (--waiting === 0) resolve()
    }
    script.onerror = style.onerror = reject
    document.head.append(style, script)
  })
    .then(() => new window.VesperFilm())
    .catch(() => {
      script.remove()
      style.remove()
      filmFailures++
      loadingFilm = null
    })
    .finally(() => clearTimeout(timer))
  return loadingFilm
}
function watch(id) {
  if (!Object.hasOwn(games, id) || film.open) return
  stop()
  dialogue.stop()
  soundscape?.setEnabled(false)
  const game = games[id]
  const clock = !!(data.match?.deadline || data.match?.expires) && !data.match.over
  const play = () => player.show(game, { muted: !!settings.muted, clock })
  if (player) return play()

  const guide = film
  guide.className = 'panel lesson-wait'
  guide.setAttribute('aria-label', 'How to play ' + game.name)
  guide.innerHTML =
    '<small>How to play</small><h3>' + esc(game.name) + '</h3>' +
    (clock ? '<div class="filmhead"><p>Turn clock running</p></div>' : '') +
    '<p class="lesson-rules" tabindex="0">' + esc(game.rules) + '</p><p role="status"></p>' +
    actions(button('Back', 'stopFilm'), '<button class="btn primary" hidden>Retry film</button>')
  const retry = guide.querySelector('.primary')
  const message = guide.querySelector('[role=status]')
  async function request() {
    retry.hidden = true
    message.textContent = 'Loading film…'
    const ready = await loadFilm()
    // Escape, a new match or a result can dismiss this request. Another
    // game's guide may already be using the same dialog.
    if (!guide.open || !retry.isConnected) return
    if (!ready) {
      message.textContent = 'Film unavailable.'
      retry.hidden = false
      retry.focus()
      return
    }
    guide.close()
    guide.remove()
    player = ready
    film = player.dialog
    film.addEventListener('close', acousticState)
    play()
  }
  retry.onclick = request
  document.body.append(guide)
  guide.showModal()
  request()
}
function portrait(id) {
  if (id === 'scale') return 'balance'
  if (['bells', 'hunt', 'cube'].includes(id)) return 'timekeeper'
  if (id === 'crown') return 'diadem'
  if (
    [
      'dice',
      'risk',
      'race',
      'twenty',
      'difference',
      'cubes',
      'bound',
      'weights',
      'formula',
      'sum',
      'order',
      'seven',
      'oracle',
      'small',
      'bingo',
    ].includes(id)
  )
    return 'bones'
  if (
    [
      'river',
      'draw',
      'veil',
      'stock',
      'bid',
      'claim',
      'gems',
      'ledger',
      'pact',
      'sow',
      'doubt',
      'stairs',
      'memory',
      'scale',
      'bells',
      'pairs',
      'mirror',
      'recall',
    ].includes(id)
  )
    return 'stakes'
  return 'ivories'
}
// The seat request can arrive either side of the entry panel. Acknowledge
// the actual chair in the player row, away from the close and join buttons.
function updateChair() {
  const place = seated()
  const label = $('#seatPlace')
  if (!label) return
  label.textContent = place?.table === chosen ? place.label : ''
  label.hidden = !label.textContent
}
function seat(id, practiceSeat) {
  dismissNotice('chair')
  chosen = id
  const spot = table(id)
  me.yaw = seated()?.table === id ? seated().yaw : Math.atan2(me.x - spot.x, me.z - spot.z)
  me.pitch = -0.228
  sync()
  tone('open')
  if (id === 'seal')
    return panel(
      'seal',
      'Undercroft',
      'The sealed gate',
      data.me.open
        ? '<p>The passage is open.</p>' + button('Visit the Reliquary', 'sit', 'eclipse', 'primary')
        : '<p>Three brass plates bear a numeral and a digit. Search the northern walls of the Library, Living Quarters and Prison Wing. Read them in numeral order.</p><form id="unlock"><input required maxlength="3" inputmode="numeric" placeholder="Three digits"><button class="btn primary">Unlock</button></form>',
    )
  life.join(id)
  let g = games[id]
  const art = portrait(id)
  const partner = !g.solo && residents.find((a) => a.id === data.me.partner)
  let content =
    '<div class="displayCase ' +
    art +
    '" aria-hidden="true"><div class="engraving"></div>' +
    tableImage(art) +
    '</div>' +
    '<div class="players">' +
    icon('social') +
    '<b>' +
    seats(g) +
    '</b><span>' +
    (g.solo ? 'Solo challenge' : g.coop ? 'Partner bot available' : 'Bot available') +
    '</span><span id="seatPlace" aria-live="polite" hidden></span></div><p>' +
    esc(
      id === 'crown'
        ? 'Play each rank once. Highest wins crowns, lowest wins ash. Ties burn the prize. Score the most points over seven rounds.'
        : g.rules,
    ) +
    '</p>' +
    learn(id) +
    (id === 'doubt' ? button(icon('eye') + ' Masterclass · The masked rival', 'study') : '') +
    (g.solo ? '' : practiceSelector(id, practiceSeat, g.coop)) +
    '<div class="stack">' +
    button(
      (partner ? cameo(partner) : icon('diamond')) +
        (g.solo
          ? 'Begin challenge'
          : partner
            ? (g.coop ? 'Team with ' : 'Play against ') + esc(partner.name)
            : g.coop
              ? 'Practice with partner bot'
              : 'Play against bot'),
      'create',
      'practice',
      'primary',
    )
  if (!g.solo)
    content += actions(
      button('Open public table', 'create', 'open'),
      button('Private table', 'create', 'private'),
    )
  content += '</div>' + (g.solo ? '' : joinRow())
  if (id === 'crown')
    content +=
      '<div class="rule"></div>' +
      actions(
        button(icon('trophy') + ' The Twelve · 12 seats', 'twelveSetup', '', 'wide'),
        button('Survival · 3–8', 'setup', '', 'wide'),
      )
  if (table(id).room === 'library')
    content += button(icon('book') + ' Study all game rules', 'book', '', 'wide')
  content +=
    '<p class="recording">' +
    (id === 'doubt' ? 'Regular matches save moves for review' : 'Moves saved for review') +
    (data.receipt ? ' in this browser' : ' in your profile') +
    '.</p>'
  panel(
    'seat',
    address(id) + ' · ' + g.setting.room,
    name(id),
    content,
    'seating' +
      (id === 'crown'
        ? ' royal-entry'
        : ['timekeeper', 'balance'].includes(art)
          ? ' station-entry chapter-' + g.setting.season
          : ''),
  )
  updateChair()
  skillReadout()
}
function joinRow() {
  return '<form id="join"><input placeholder="Invite code" aria-label="Invite code" maxlength="8" required><button class="btn">Join table</button></form>'
}
function resume() {
  if (data.match) matchView()
  else if (data.lobby) lobby()
  else if (data.season) season()
  else if (walkingTo()) stop()
  else if (near) approach(near.id === 'seal' && data.me.open ? 'eclipse' : near.id)
  else if (life.nearbyObject()) dispatch('object', roomAt(me.x, me.z).id)
  else if (roomAt(me.x, me.z)?.id === 'promenade') dispatch('visit', 'orangery')
  else toast('Approach a table or select a destination on the map.')
}
// Match the four columns and seven rows in .directory .floor. A
// cover-cropped image must be wide enough to fill the card's height
// too. Keep the full view as the fallback and for dense displays.
const mapSizes =
  '(max-width: 650px) max(98px, min(135px, 14dvh), calc(24vw - 9px)), ' +
  'min(197px, max(106px, 15dvh, calc(24vw - 20px))), 197px'
function mapImage(id) {
  const path = '/materials/rooms/' + id
  const choices = path + '-208.webp 208w, ' + path + '-368.webp 368w, ' + path + '.webp 416w'
  return '<img alt="" sizes="' + mapSizes + '" srcset="' + choices + '" src="' + path + '.webp">'
}
function mapView() {
  let r = roomAt(me.x, me.z)
  panel(
    'map',
    address(r.id, true),
    'World map',
    '<p>House time <time id="house-time">' +
      houseTime(clockNow()).label +
      '</time> · Choose a room to walk there.</p><div class="floor">' +
      rooms
        .map(
          (a) =>
            '<button style="grid-area:' +
            (a.v + 4) +
            ' / ' +
            (a.u + 2) +
            '" class="' +
            (a === r ? 'here' : '') +
            '" title="' +
            address(a.id, true) +
            '" data-do="visit" data-v="' +
            a.id +
            '"' +
            (a === r ? ' aria-current="location"' : '') +
            '>' +
            (a.id === 'vault' && !data.me.open ? '' : mapImage(a.id)) +
            '<small>' +
            ('S' + setting(a.id).season + ' · ' + a.roman) +
            '</small><span>' +
            (a.id === 'vault' && !data.me.open ? 'Sealed' : a.name) +
            '</span></button>',
        )
        .join('') +
      '</div>' +
      actions(
        button('Find a game', 'book'),
        button('South Gardens', 'visit', 'promenade'),
        button('Tournaments', 'sit', 'crown'),
      ),
    'widepanel directory',
  )
  // Retry the full view when a compact file is absent on an older host.
  modal.querySelector('.floor').addEventListener(
    'error',
    (e) => {
      if (e.target.matches('img[srcset]')) e.target.removeAttribute('srcset')
    },
    true,
  )
}
function journal(page = 'tables') {
  openFolio(
    {
      games,
      me: data.me,
      esc,
      panel,
      select,
      icon,
      actions,
      button,
      learn,
      seats,
      settings,
      storePreferences,
    },
    page,
  )
}
function social() {
  let other = list.filter((p) => p.id !== data.me.id)
  panel(
    'social',
    'House network',
    'Players & tables',
    '<div class="stack"><small>Public tables</small>' +
      data.available
        .map((l) =>
          button(
            (l.config ? seasonTitle(l.config) : name(l.game)) +
              ' · ' +
              esc(l.name) +
              ' · ' +
              seating(l.count, l.config?.count || 2) +
              ' · Join',
            'join',
            l.key,
          ),
        )
        .join('') +
      (!data.available.length ? '<p>No open tables. Host one at any two-player game.</p>' : '') +
      joinRow() +
      '<small>Online  ·  ' +
      list.length +
      '</small>' +
      other
        .map(
          (p) =>
            '<div class="person"><b>' +
            esc(p.name) +
            '</b>  ·  ' +
            esc(roomAt(p.x, p.z)?.name) +
            (p.rest ? ' · ' + escapeLabel(placeById(p.rest)) : '') +
            actions(
              button('Walk over', 'meet', p.id),
              button('Whisper', 'dm', p.id),
              button(
                data.me.allies.includes(p.id)
                  ? 'End alliance'
                  : data.me.offers.includes(p.id)
                    ? 'Accept alliance'
                    : 'Offer alliance',
                'ally',
                p.id,
              ),
              button('Give 1 piece', 'gift', p.id),
            ) +
            '</div>',
        )
        .join('') +
      (!other.length
        ? '<p>Invite a friend from a private table or choose a resident to play against.</p>'
        : '') +
      button('Meet the residents', 'cast') +
      '</div>',
  )
}
function showChat(id = '') {
  chatTo = id
  chatScope = currentScope()
  let target = list.find((p) => p.id === id)
  talk.hidden = false
  talk.innerHTML =
    '<button class="icon close" data-do="hideChat">' +
    icon('close') +
    '</button><h3>' +
    esc(target ? 'To ' + target.name : 'Conversation') +
    '</h3><div class="transcript"></div><form id="send">' +
    (target
      ? ''
      : select('channel', [
          ['Here', data.match || data.lobby ? 'Table' : data.season ? 'Season' : 'Room'],
          ['House', 'House'],
        ])) +
    '<input required maxlength="240" placeholder="Message" autocomplete="off"><button class="btn">' +
    icon('enter') +
    '</button></form>'
  renderChat()
  $('#send input').focus()
  keys.clear()
  steer(0, 0)
}
function renderChat() {
  if (talk.hidden) return
  let e = $('.transcript')
  e.innerHTML =
    chat
      .map(
        (m) =>
          '<p><b>' +
          esc(m.from) +
          '</b> <span>' +
          esc(m.channel) +
          '</span><br>' +
          esc(m.text) +
          '</p>',
      )
      .join('') || '<p>No messages yet.</p>'
  e.scrollTop = e.scrollHeight
}
function portraitOf(style) {
  return '<img src="/materials/guest-' + style.id + '.webp" alt="">'
}
function wardrobe() {
  const here = guestStyles[data.me.color] || guestStyles[0]
  panel(
    'wardrobe',
    'Vesper · Dressing room',
    'Your wardrobe',
    '<div class="guest-styles">' +
      guestStyles
        .map(
          (style) =>
            '<button data-do="wear" data-v="' +
            style.id +
            '" aria-pressed="' +
            (style === here) +
            '" style="--dye:' +
            style.dye +
            ';--trim:' +
            style.accent +
            '">' +
            portraitOf(style) +
            '<b>' +
            esc(style.name) +
            '</b></button>',
        )
        .join('') +
      '</div>' +
      '<p role="status">Wearing ' +
      esc(here.name) +
      '. Other guests can see your outfit.</p>' +
      actions(
        button('Player profile', 'profile'),
        !roomsOnly && !seated() ? button(mark('camera') + ' Pose', 'pose') : '',
        button('Done', 'close', '', 'primary'),
      ),
    'wardrobe-panel',
  )
}
function profile() {
  panel(
    'profile',
    'Your identity',
    'Player profile',
    '<div class="identity">' +
      portraitOf(guestStyles[data.me.color] || guestStyles[0]) +
      '<h3>' +
      esc(data.me.name) +
      '</h3><p>' +
      data.me.pieces +
      ' pieces  ·  ' +
      data.me.wins +
      ' wins</p>' +
      button(mark('wardrobe') + ' Wardrobe', 'wardrobe') +
      '</div><form id="nickname"><input maxlength="18" required value="' +
      esc(data.me.name) +
      '"><button class="btn primary">Rename</button></form><p>Earn a piece for each win outside a tournament. Trade with anyone online through the players panel.</p>' +
      '<div class="saveinfo"><small>Progress</small><p>' +
      (!guest.saved
        ? 'Site storage unavailable. Keep this tab open to continue as this guest.'
        : data.receipt
          ? 'Preview saves your profile and practice games in this browser. Live multiplayer needs the same server.'
          : 'Saved on the server. Keep this browser’s site data to return as the same guest.') +
      '</p></div>' +
      actions(
        button('Match history', 'recordsPage', 0),
        (data.me.hasBook || data.season?.sheet) ? button('Season chronicle', 'twelveBook') : '',
        button('My record', 'book', 'record'),
        button('Players & tables', 'social'),
      ) +
      (data.receipt
        ? ''
        : '<div class="saveinfo"><small>Bot training</small><p>Allow your moves from future matches to be included in training exports. Your name and chat are excluded.</p><button class="btn" data-do="training" aria-pressed="' +
          !!data.me.training +
          '">Training data · ' +
          (data.me.training ? 'On' : 'Off') +
          '</button></div>'),
  )
}
modal.addEventListener('change', (e) => {
  if (mode === 'settings' && ['quality', 'sensitivity', 'motion', 'travel'].includes(e.target.id)) {
    if (unavailable && e.target.id === 'quality') {
      e.target.value = 'rooms'
      return toast('3D rendering needs WebGL 2.')
    }
    settings[e.target.id] = e.target.value
    document.body.classList.toggle('still-motion', settings.motion === 'still')
    preferences(settings)
    storePreferences()
  }
})
function hideInterface() {
  if (roomsOnly) return toast('Room view keeps navigation visible.')
  if (mode) close()
  document.body.classList.toggle('clean')
  if (document.body.classList.contains('clean')) toast('Press H or tap the scene to restore controls.')
}
const soundLabel = () => (settings.muted ? 'Unmute sound' : 'Mute sound')
function settingsPanel() {
  panel(
    'settings',
    'Vesper   /   Controls',
    'Settings',
    '<details class="controls-note"><summary>Movement and shortcuts</summary><p>Open house actions with G. C sits nearby or stands up. Walk with WASD or the arrow keys. Hold Shift to run. Drag to look, or turn with Q and R. Page Up and Page Down tilt the camera. Home levels it.</p><p>On touch screens, steer with the left stick and swipe to look around. Choose a table marker or press E to interact. Use M for the map, J for the journal, P for guests and Enter for chat.</p></details>' +
      '<div class="config"><label for="quality">Rendering</label>' +
      select(
        'quality',
        [
          ['auto', 'Automatic'],
          ['fine', 'High detail'],
          ['print', 'Native · up to 4K'],
          ['speed', 'Performance'],
          ['rooms', 'Room view'],
        ],
        unavailable ? 'rooms' : settings.quality || 'auto',
      ) +
      '<label for="sensitivity">Look speed</label>' +
      select(
        'sensitivity',
        [
          ['slow', 'Precise'],
          ['normal', 'Normal'],
          ['fast', 'Fast'],
        ],
        settings.sensitivity || 'normal',
      ) +
      '<label for="motion">Animation</label>' +
      select(
        'motion',
        [
          ['device', 'Follow device'],
          ['still', 'Reduced'],
        ],
        settings.motion || 'device',
      ) +
      '<label for="travel">Guided travel</label>' +
      select(
        'travel',
        [
          ['walk', 'Walk'],
          ['direct', 'Arrive instantly'],
        ],
        settings.travel || 'walk',
      ) +
      '</div>' +
      mixer() +
      actions(
        button(soundLabel(), 'sound'),
        button('Hide interface · H', 'clean'),
        button('Return to arena', 'spawn'),
        button('Edit profile', 'profile'),
      ),
  )
}
const inbox = document.createElement('aside')
inbox.id = 'inbox'
inbox.hidden = true
inbox.setAttribute('aria-live', 'polite')
document.body.append(inbox)
let incoming,
  inviteKey = ''
function refreshInvites() {
  const busy = data.match || data.season || data.lobby
  if (busy) incoming = null
  const pending = data.invitations?.filter((i) => i.until > clockNow()) || []
  const i = incoming || pending[0]
  const sig = JSON.stringify([i, pending.length, !!busy, !!incoming])
  if (sig === inviteKey) return
  inviteKey = sig
  inbox.hidden = !i || !!busy
  if (inbox.hidden) return
  inbox.innerHTML =
    '<small>' +
    esc(i.season ? 'Season invitation' : address(i.game)) +
    (pending.length > 1 ? ' · ' + pending.length : '') +
    '</small><h3>' +
    esc(i.season ? seasonTitle(i) : name(i.game)) +
    '</h3><p>' +
    esc(i.from || i.host) +
    ' invited you' +
    (i.season ? '' : ' to ' + esc(games[i.game]?.setting.room || 'the house')) +
    ' · ' +
    seating(i.count, i.capacity) +
    '</p>' +
    actions(
      button('Accept', incoming ? 'acceptLink' : 'accept', i.key, 'primary'),
      button('Decline', incoming ? 'declineLink' : 'decline', i.key),
    )
  tone('open')
}
setInterval(() => {
  if (!inbox.hidden) refreshInvites()
}, 1000)
function inspectLink() {
  const match = location.hash.match(/^#join=([a-f0-9]{8})$/i)
  if (!match || !loaded) return
  if (data.match || data.lobby || data.season)
    return toast('Leave your current table before joining another.')
  history.replaceState(null, '', location.pathname + location.search)
  send('inspectInvite', { code: match[1] })
}
window.addEventListener('hashchange', inspectLink)
socket.on('previewInvite', (i) => {
  if (!i) return toast('Table closed, full or host offline.')
  incoming = i
  refreshInvites()
})
function inviteList() {
  const el = $('#inviteList')
  if (!el || !data.lobby) return
  const guests = list.filter((p) => !p.busy && p.id !== data.me.id && !data.lobby.ids.includes(p.id))
  const pending = new Set(data.lobby.sent?.map((invite) => invite.id))
  const html =
    guests
      .map((p) => {
        const sent = pending.has(p.id)
        const label = sent ? 'Cancel invite' : 'Invite'
        return (
          '<div><span>' +
          (seatMask(p.color) || '<img alt="" src="/mask.svg">') +
          '<span><b>' +
          esc(p.name) +
          '</b><em>' +
          (sent ? 'Invitation sent' : esc(roomAt(p.x, p.z)?.name || 'Vesper')) +
          '</em></span></span>' +
          '<button class="btn" data-do="' +
          (sent ? 'withdraw' : 'invite') +
          '" data-v="' +
          esc(p.id) +
          '" aria-label="' +
          label +
          ' ' +
          esc(p.name) +
          '">' +
          label +
          '</button></div>'
        )
      })
      .join('') || '<p>No other players available. Share the link to bring someone in.</p>'
  if (el.stamp !== html) {
    // An invite becomes Cancel, or a player changes rooms. Keep keyboard
    // focus on the same guest even if the list has changed underneath.
    const id = el.contains(document.activeElement) ? document.activeElement.dataset.v : null
    el.innerHTML = html
    el.stamp = html
    if (id) el.querySelector('button[data-v="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true })
  }
}
async function shareLink(native) {
  const l = data.lobby
  if (!l) return
  const url = location.origin + location.pathname + '#join=' + l.key
  try {
    if (native && navigator.share)
      return await navigator.share({
        title: 'Vesper',
        text:
          'Join my ' +
          (l.config ? seasonTitle(l.config) : name(l.game)) +
          ' table · ' +
          seating(l.ids.length, l.config?.count || 2),
        url,
      })
    await navigator.clipboard.writeText(url)
    toast('Invitation link copied.')
  } catch (e) {
    if (e.name !== 'AbortError') window.prompt('Copy your invitation link', url)
  }
}
function lobby() {
  let l = data.lobby,
    total = l.config?.count || 2,
    free = l.ids.length < total,
    host = l.ids[0] === data.me.id
  panel(
    'lobby',
    (l.private ? 'Private invitation' : 'Public table') +
      ' · ' +
      (l.config ? seasonTitle(l.config) : address(l.game)),
    l.config ? seasonTitle(l.config) + ' lobby' : name(l.game),
    '<div class="players"><b>' +
      total +
      ' players</b> · ' +
      seating(l.ids.length, total) +
      '</div>' +
      '<p>' +
      l.names
        .map((name, i) => esc(name) + (l.online && !l.online.includes(l.ids[i]) ? ' (offline)' : ''))
        .join('  ·  ') +
      (l.config ? ' · Bots fill any empty seats at launch.' : ' · Starts when both seats are filled.') +
      '</p>' +
      (free
        ? '<div class="row inviteCode"><div class="code">' +
          l.key +
          '</div>' +
          button('Copy link', 'copyLink') +
          (navigator.share ? button('Share', 'shareLink') : '') +
          '</div><small>Invite a player</small><div id="inviteList"></div>'
        : '') +
      actions(
        l.config && host ? button('Begin season', 'launch', '', 'primary') : '',
        button('Chat', 'chat'),
        button('Leave table', 'leaveLobby'),
      ),
  )
  inviteList()
}

// The larger programme and its styles only travel to guests using it.
// A slow import must not reopen a dismissed sheet or cover a newer deal.
let twelveUI, preparing
function programmeFor(show) {
  if (twelveUI) return show(twelveUI)
  const owner = data.me.id, scope = currentScope(), screen = mode
  const current = () => data.me?.id === owner && currentScope() === scope && mode === screen
  if (!preparing) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = '/twelve.css'
    const styled = new Promise((resolve, reject) => {
      link.onload = resolve
      link.onerror = reject
      document.head.append(link)
    })
    preparing = Promise.all([import('./twelve.js'), styled]).then(([{ programme }]) => {
      twelveUI = programme({
        panel, button, esc, name, icon, send, watchTables, toast,
        getState: () => data,
        openRecord: (id) => historyView.open(id),
        create(edition, mode) {
          sync()
          send('create', { game: 'crown', mode, config: { format: 'twelve', edition } })
        },
      })
    }).catch(() => {
      link.remove()
      preparing = null
    })
  }
  preparing.then(() => {
    if (!current()) return
    if (twelveUI) show(twelveUI)
    else toast('The programme could not load. Try opening it again.')
  })
}
socket.on('seasonBook', (book) => {
  if (book?.owner === data.me?.id && (mode === 'season' || mode === 'profile'))
    programmeFor((ui) => ui.archive(book))
})
function setup() {
  let ids = Object.values(games)
    .filter((g) => !g.solo && !g.coop)
    .map((g) => [g.id, g.name])
  let options = (a) => a.map((k) => [k, k])
  panel(
    'setup',
    'Grand Arena   /   Tournament',
    'Survival',
    '<p>3–8 players · Bots can fill open seats. Daily leaders earn two pieces. Last place loses one. Crown & Ash can seat everyone at once. Standings break ties by wins, then starting seed. Survive to the final to earn ten house pieces.</p><div class="config">' +
      [
        ['Players', 'count', options([3, 4, 5, 6, 7, 8]), 4],
        ['Starting pieces', 'bank', options([1, 3, 5, 8]), 3],
        ['Day one', 'first', ids, 'crown'],
        ['Day two', 'second', ids, 'dice'],
        ['Day three', 'third', ids, 'bid'],
        ['Final', 'final', ids, 'crown'],
        ['Elimination', 'duel', [['none', 'Last place out'], ...ids], 'stairs'],
        [
          'Crown & Ash',
          'group',
          [
            ['yes', 'One shared table'],
            ['no', 'Pairs'],
          ],
          'yes',
        ],
        [
          'Exile trial',
          'exile',
          [
            ['yes', 'One return each'],
            ['no', 'Disabled'],
          ],
          'yes',
        ],
      ]
        .map(([label, id, opts, v]) => '<label>' + label + select(id, opts, v) + '</label>')
        .join('') +
      '</div><p>The daily games repeat. The bottom two face the elimination game unless last place goes out directly. A win against the Keeper in exile grants one return.</p>' +
      actions(
        button('Play with bots', 'start', 'practice', 'primary'),
        button('Invite friends', 'start', 'private'),
        button('Public lobby', 'start', 'open'),
      ),
    'widepanel',
  )
}
function tableClock(ms) {
  const seconds = Math.max(0, Math.ceil((ms - clockNow()) / 1000))
  return Math.floor(seconds / 60) + '∶' + String(seconds % 60).padStart(2, '0')
}
function watchTables(t) {
  if (!t.running) {
    const unready = (t.waiting || []).filter((id) => id !== data.me.id)
    if (!unready.length) return ''
    const names = unready
      .map((id) => {
        const m = t.members.find((p) => p.id === id)
        return m ? esc(m.name) + (t.online?.includes(id) ? '' : ' (rejoining)') : ''
      })
      .filter(Boolean)
    return '<div class="next-round" role="status">Waiting for ' + names.join(', ') + '</div>'
  }
  if (!t.tables?.length) return ''
  return (
    '<section class="score-rail" aria-label="Tournament scores">' +
    t.tables
      .map((table, i) => {
        const { game, round, names, score, deadline, over } = table
        const single = games[game]?.solo || games[game]?.coop
        const clock =
          deadline && !over
            ? '<time data-watch="' +
              Number(deadline) +
              '" aria-label="Time remaining">' +
              tableClock(deadline) +
              '</time>'
            : ''
        return (
          '<div><div class="pair-head"><small>Table ' +
          (i + 1) +
          ' · ' +
          esc(name(game)) +
          '</small><span>' +
          (over ? 'Finished' : 'Round ' + Number(round)) +
          '</span>' +
          clock +
          '</div>' +
          '<div class="pair-line">' +
          (single && games[game]?.coop
            ? '<div><span>' + esc(names.join(' & ')) + '</span><b>' + Number(score[0]) + '</b></div>'
            : names
                .slice(0, single ? 1 : names.length)
                .map(
                  (who, j) => '<div><span>' + esc(who) + '</span><b>' + Number(score[j]) + '</b></div>',
                )
                .join('')) +
          '</div></div>'
        )
      })
      .join('') +
    '</section>'
  )
}
function season() {
  if (data.season.sheet) {
    if (!twelveUI && mode !== 'season')
      panel('season', seasonTitle(data.season.config), 'Opening the programme',
        actions(button('Retry', 'interact')))
    return programmeFor((ui) => ui.season())
  }
  let t = data.season,
    done = t.phase === 'complete',
    ready = t.ready.includes(data.me.id),
    winner = t.members.find((m) => m.id === t.winner),
    mine = mySeason()
  let members = [...t.members].sort(
    (a, b) =>
      Number(b.alive) - Number(a.alive) || b.pieces - a.pieces || b.wins - a.wins || a.seed - b.seed,
  )
  let playing =
    t.phase === 'main'
      ? mine.alive
      : t.phase === 'duel'
        ? t.bottom.includes(mine.id)
        : t.phase === 'exile'
          ? t.out === mine.id
          : mine.alive
  let title = done
    ? esc(winner.name) + ' wins'
    : { main: 'Main match', duel: 'Death Room', exile: 'Exile trial', final: 'The final' }[t.phase]
  let html = done
    ? '<p>The season is complete. The champion earns ten house pieces.</p>'
    : '<p>' +
      name(t.next) +
      '  ·  ' +
      (t.running
        ? 'Other matches are in progress.'
        : !mine.alive
          ? 'You have been eliminated. Follow the remaining rounds.'
          : playing
            ? 'You have a seat.'
            : 'You are watching this round.') +
      '</p>'
  if (!done) html += watchTables(t)
  if (t.phase === 'main' && t.config.group && t.next === 'crown')
    html +=
      '<p>All survivors share one table. Top scores gain two pieces, lowest scores lose one. A full tie is neutral.</p>'
  html +=
    '<table><thead><tr><th>Seed</th><th>Player</th><th>Wins</th><th>Pieces</th></tr></thead><tbody>' +
    members
      .map(
        (m) =>
          '<tr class="' +
          (m.id === mine.id ? 'mine' : '') +
          '"><td>' +
          m.seed +
          '</td><td>' +
          esc(m.name) +
          (m.id === mine.id ? ' · You' : '') +
          (!m.alive
            ? ' · Out'
            : m.returned
              ? ' · Returned'
              : t.phase === 'duel' && t.bottom.includes(m.id)
                ? ' · At risk'
                : t.phase === 'exile' && t.out === m.id
                  ? ' · Exiled'
                  : '') +
          '</td><td>' +
          m.wins +
          '</td><td>' +
          m.pieces +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>'
  html +=
    '<div class="logs">' +
    t.log
      .slice(0, 5)
      .map((a) => '<div>' + esc(a) + '</div>')
      .join('') +
    '</div>'
  html += actions(
    done
      ? button('Return to the house', 'end', '', 'primary')
      : t.running
        ? ''
        : button(
            ready ? 'Ready' : playing ? 'Start ' + name(t.next) : 'Advance round',
            'ready',
            '',
            'primary',
          ),
    button('Chat', 'chat'),
    done ? '' : button('Explore', 'close'),
    done || t.running ? '' : button('Leave season', 'confirmEnd'),
  )
  panel('season', 'Survival   /   Day ' + t.day, title, html, 'standings')
  const start = $('.standings [data-do=ready]')
  if (start && t.waiting && t.waiting.length && (ready || !playing)) start.disabled = true
}
const arrangements = [
  [],
  [4],
  [1, 7],
  [1, 4, 7],
  [0, 2, 6, 8],
  [0, 2, 4, 6, 8],
  [0, 2, 3, 5, 6, 8],
  [0, 2, 3, 4, 5, 6, 8],
]
const suits = {
  '♦': 'M12 1Q15 7 22 12Q15 17 12 23Q9 17 2 12Q9 7 12 1ZM12 3V20L19 12Z',
  '♥': 'M12 22C9 17 1 11 1 7C1 1 9 0 12 6C15 0 23 1 23 7C23 11 15 17 12 22Z',
  '♠': 'M12 1C10 5 1 10 1 15C1 21 9 21 11 16Q11 21 7 23H17Q13 21 13 16C16 21 23 21 23 15C23 10 14 5 12 1Z',
  '♣': 'M11 16C8 23 -1 19 1 13Q3 8 9 11C0 -2 24 -2 15 11Q21 8 23 13C25 19 16 23 13 16Q13 21 17 23H7Q11 21 11 16Z',
}
const ink = (suit) =>
  '<svg aria-hidden="true" class="suit" viewBox="0 0 24 24"><path fill-rule="nonzero" d="' +
  suits[suit] +
  '"/></svg>'
function actionFace(a) {
  const label = String(a.label),
    card = /^(10|[1-9ATJQK])([♠♣♥♦])$/.exec(label)
  const die = '⚀⚁⚂⚃⚄⚅'.indexOf(label) + 1
  if (card && a.kind === 'card') {
    const [, rank, suit] = card,
      points = arrangements[Number(rank)]
    let pips =
      points?.length > 1
        ? points
            .map(
              (k) =>
                '<i style="grid-area:' +
                (1 + Math.floor(k / 3)) +
                ' / ' +
                (1 + (k % 3)) +
                '" class="' +
                (k > 5 ? 'lower' : '') +
                '">' +
                ink(suit) +
                '</i>',
            )
            .join('')
        : ''
    return (
      '<span class="rank">' +
      rank +
      suit +
      '</span><span class="pips" aria-hidden="true">' +
      pips +
      '</span><span class="rank" aria-hidden="true">' +
      rank +
      suit +
      '</span><b class="single" aria-hidden="true">' +
      (points
        ? (points.length === 1 ? '<span class="monogram"></span>' : '') + ink(suit)
        : rank + suit) +
      '</b>'
    )
  }
  if (a.kind === 'die' && die > 0 && die <= 6) {
    const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]][die - 1]
    return (
      '<span class="diceFace" aria-label="Die showing ' +
      die +
      '">' +
      pips
        .map((k) => '<i style="grid-area:' + (1 + Math.floor(k / 3)) + ' / ' + (1 + (k % 3)) + '"></i>')
        .join('') +
      '</span>'
    )
  }
  return esc(label)
}
// Only decorate public state. Each legal move and its id come from the match.
function stripItem(item) {
  const value = String(item.text)
  const card = /^(10|[1-9ATJQK])([♠♣♥♦])$/.exec(value)
  const state = item.lit ? ' lit' : item.done ? ' spent' : ''
  if (card) {
    const [, rank, suit] = card
    return (
      '<span class="chip shared-card ' +
      (/[♦♥]/.test(suit) ? 'red' : 'black') +
      state +
      '"><b>' +
      rank +
      '</b>' +
      ink(suit) +
      '<span class="suit-name">' +
      suit +
      '</span></span>'
    )
  }
  return (
    '<span class="chip' +
    state +
    '"' +
    (item.lit ? ' aria-current="step"' : '') +
    '>' +
    esc(value) +
    '</span>'
  )
}
function equation(value) {
  const stones = { '★': 'star', '◆': 'gem', '▲': 'ruby' }
  return String(value)
    .split(' ')
    .map((k) => (stones[k] ? '<i class="weight ' + stones[k] + '">' + k + '</i>' : esc(k)))
    .join(' ')
}
function chairAvailable(m) {
  return (
    m?.id === 'crown' &&
    seated()?.table === 'crown' &&
    !roomsOnly &&
    !guideOpen &&
    m.names.length === 2 &&
    !m.over
  )
}
function fromChair() {
  return mode === 'match' && settings.fromChair && chairAvailable(data.match)
}
// Match projections use wardrobe indices, never guest IDs. A missing
// index is a bot, solo game or older save. Keep those seats text-only.
function seatMask(index) {
  const style = Number.isInteger(index) && guestStyles[index]
  if (!style) return ''
  return (
    '<i class="seat-mask" aria-hidden="true" style="--velvet:' +
    style.dye +
    ';--mask:url(/materials/guest-' +
    style.id +
    '.webp)"></i>'
  )
}
// Load the archive and teaching cards only on request, including a
// resumed practice. A late response cannot cover a different screen.
let diceStudy, fetchingStudy
function studyFor(show) {
  if (diceStudy) return show(diceStudy)
  const page = modal.firstElementChild
  const here = () => page?.isConnected && page === modal.firstElementChild
  fetchingStudy ??= import('./dice-study.js').then(({ studio }) =>
    studio({ panel, button, actions, actionFace, tone }),
  )
  fetchingStudy.then(
    (ui) => {
      diceStudy = ui
      if (here()) show(ui)
    },
    () => {
      fetchingStudy = null
      if (here()) toast('The masterclass could not load. Try again.')
    },
  )
}
const fan = cardHand(awaken)
function matchView() {
  let m = data.match,
    g = games[m.id],
    i = m.seat,
    opp = 1 - i
  // Season results can stay open after the next day has started.
  const t = data.season
  const stage = m.twelve || (t?.sheet && { stage: t.sheet.stage, leg: t.sheet.leg, day: t.day })
  const where = stage
    ? seasonTitle(m.twelve || t.config) + ' · ' + stageName(stage, true)
    : m.study ? 'Masterclass' : address(m.id)
  let group = m.names.length > 2
  let win = m.winner === (g.coop ? 0 : i),
    solo = g.solo
  let title =
    m.over && group
      ? 'Table results'
      : m.over
        ? m.winner === -1
          ? 'Draw'
          : win
            ? solo
              ? 'Solved'
              : g.coop
                ? 'Shared victory'
                : 'Victory'
            : solo
              ? 'Challenge ended'
              : 'Defeat'
        : g.name
  // Private rematch state is supplied only while both guests are at this table.
  const next = m.rematch
  const again =
    !m.over || data.season
      ? ''
      : !next
        ? button('Play again', 'again')
        : next.requested
          ? button('Cancel request', 'rematch')
          : !next.online
            ? '<button class="btn" data-do="rematch" disabled title="Waiting for the other guest to reconnect">Guest offline</button>'
            : button(
                next.offered ? 'Accept rematch' : 'Rematch',
                'rematch',
                '',
                next.offered ? 'offer' : '',
              )
  if (m.id === 'crown') {
    return present(
      m,
      crownTable(m, {
        seatMask,
        where,
        seatAvailable: chairAvailable(m),
        atChair: settings.fromChair && chairAvailable(m),
        esc,
        button,
        actions,
        icon,
        learn,
        rules: guideOpen,
        season: data.season,
        heading: title,
        again,
      }),
    )
  }
  const flip = m.id === 'memory' && m.actions[0]?.id === 'turn'
  const card = m.memorize && m.play && (flip || memoryKey !== m.key + m.round)
  const sealed =
    m.id === 'dice' && m.sealedLabel ? 'Die ' + ('⚀⚁⚂⚃⚄⚅'.indexOf(m.sealedLabel) + 1) : m.sealedLabel
  let turn = m.over
    ? m.summary === m.score.join(' – ')
      ? scores(m, m.score)
      : m.summary
    : m.play
      ? m.turn === -1
        ? 'Seal your move'
        : 'Your turn'
      : m.turn === -1
        ? (sealed ?? 'Move') + ' sealed · Waiting'
        : g.coop
          ? 'Partner’s turn'
          : 'Opponent’s turn'
  if ((m.overlapLow || flip) && m.play) turn = card ? 'Study six cards' : 'Pick two positions'
  let top =
    '<div class="seatTop">' +
    button(icon('back') + ' House', 'close') +
    '<small>' +
    where +
    '   /   ' +
    (m.over ? g.name : 'Round ' + m.round + (m.of ? ' of ' + m.of : '')) +
    '</small>' +
    actions(
      '<button class="btn" data-do="chat" aria-label="Chat">' + icon('chat') + '</button>',
      button(icon('book') + (m.scout ? ' Rules & report' : ' Rules'), 'rules'),
    ) +
    '</div>'
  let status =
    '<div class="matchTitle"><small class="mobile-edition">' +
    where +
    (m.over ? ' · ' + esc(g.name) : ' · Round ' + m.round) +
    '</small><h2>' +
    title +
    '</h2><span role="status">' +
    esc(turn) +
    ' <b id="timer"></b></span></div>'
  let score = (p) =>
    '<div class="rival ' +
    (p === i ? 'you' : '') +
    '"><span>' +
    (p === i ? 'You' : esc(m.names[p])) +
    '</span><strong>' +
    m.score[p] +
    '</strong>' +
    seatMask(m.portraits?.[p]) +
    '</div>'
  let center = group
    ? '<div class="score group">' + m.names.map((_, p) => score(p)).join('') + '</div>'
    : '<div class="score">' + score(i) + (solo ? '' : score(opp)) + '</div>'
  if (guideOpen)
    center +=
      '<div class="rules"><h3>' +
      g.name +
      '</h3>' +
      guildQuestion(m, esc) +
      (m.previousRules ? '' : scoreQuestion(m.id, i, m.over ? m.round : m.round - 1, m.ruling, esc)) +
      '<p>' +
      (m.previousRules ? esc(m.previousRules) : g.rules) +
      '</p>' +
      (twelveUI?.scout(m) || '') +
      actions(m.previousRules ? '' : learn(m.id), button('Back to game', 'rules')) +
      '</div>'
  else if (card)
    center +=
      (flip || m.overlapLow
        ? '<h3 class="hint">Remember each position</h3>' +
          '<div class="row wrap strip" role="img" aria-label="Three shared cards, face down">' +
          '<span class="chip shared-card covered"></span>'.repeat(3) +
          '</div><div class="hand memorize position-study">'
        : '<div class="hint">Remember these positions in order.</div><div class="hand memorize">') +
      m.memorize
        .map(
          (v, k) =>
            '<span class="card' +
            (/[♦♥]/.test(v) ? ' red' : '') +
            '"><small>' +
            (k + 1) +
            '</small>' +
            esc(String(v).replace(/^T(?=[♠♣♥♦])/, '10')) +
            '</span>',
        )
        .join('') +
      '</div>' +
      (flip
        ? button('Turn over', 'act', 'turn', 'primary')
        : button('Turn over', 'hideCards', '', 'primary'))
  else {
    let moves = new Set(m.actions.map((a) => a.id))
    let playBtn = (a) =>
      button(actionFace(a), 'act', a.id, (a.kind || 'move') + (/[♦♥]/.test(a.label) ? ' red' : ''))
    let hands = m.actions.filter((a) => a.kind !== 'cell')
    if (['scale', 'rect', 'cubes', 'sum', 'pyramid', 'mirror', 'tower', 'magic'].includes(m.id))
      hands.sort((a, b) => Number(a.id) - Number(b.id))
    if (!m.over && ['bells', 'scale', 'bid'].includes(m.id)) {
      const object = { bells: 'timekeeper', scale: 'balance', bid: 'stakes' }[m.id]
      center += tableImage(object, 'instrument')
    }
    if (m.hint && !m.over) center += '<h3 class="hint">' + esc(m.hint) + '</h3>'
    if (m.strip?.length)
      center += '<div class="row wrap strip">' + m.strip.map(stripItem).join('') + '</div>'
    if (m.cols) {
      let n = m.cols,
        lines = m.lines
          ? '<svg class="lines" viewBox="0 0 ' +
            n +
            ' ' +
            n +
            '">' +
            m.lines
              .map(
                ([a, b]) =>
                  '<line x1="' +
                  ((a % n) + 0.5) +
                  '" y1="' +
                  (Math.floor(a / n) + 0.5) +
                  '" x2="' +
                  ((b % n) + 0.5) +
                  '" y2="' +
                  (Math.floor(b / n) + 0.5) +
                  '" stroke="#3c271c" stroke-width=".044"/>',
              )
              .join('') +
            '</svg>'
          : ''
      center +=
        '<div class="grid ' +
        (['eclipse', 'relay'].includes(m.id) ? 'lights ' : '') +
        (lines ? 'linked' : '') +
        '" style="--n:' +
        n +
        ';--rows:' +
        Math.ceil(m.cells.length / n) +
        '">' +
        lines +
        m.cells
          .map((c, index) => {
            let can = moves.has(c.id),
              flag = m.id === 'flags' ? signal(c.text) : null,
              token = ['○', '●'].includes(c.text)
            return (
              '<button ' +
              (can ? 'data-do="act" data-v="' + c.id + '"' : 'disabled') +
              ' aria-label="' +
              cellName(index, n) +
              ' ' +
              esc(flag?.description ?? c.text) +
              '" class="cell ' +
              (c.lit ? 'lit ' : '') +
              (c.text === '☀' ? 'glowing ' : '') +
              (lines && !c.text ? 'empty' : '') +
              '">' +
              (flag
                ? '<img class="signal" src="' + flag.file + '" alt="">'
                : token
                  ? '<i class="stone ' + (c.text === '●' ? 'black' : '') + '"></i>'
                  : m.id === 'scale'
                    ? equation(c.text)
                    : esc(c.text)) +
              '</button>'
            )
          })
          .join('') +
        '</div>'
    }
    if (!m.over && m.prompt && (m.play || m.id !== 'river')) center += '<p>' + esc(m.prompt) + '</p>'
    if (hands.length) center += '<div class="hand">' + hands.map(playBtn).join('') + '</div>'
    else if (!m.play && !m.over && !m.cols)
      center += '<div class="hand"><span class="card reverse">' + icon('diamond') + '</span></div>'
    if (m.over)
      center += actions(
        button(
          data.season ? 'Standings' : 'Return to world',
          'dismiss',
          '',
          next?.offered && next.online ? '' : 'primary',
        ),
        m.study ? button('Replay masterclass', 'repeatStudy') : button('Review moves', 'review', m.key),
        m.study ? '' : again,
      )
  }
  let logs = '<div class="logs">' + m.log.map((x) => '<div>' + esc(x) + '</div>').join('') + '</div>'
  let bottom =
    '<div class="seatBottom">' +
    logs +
    (m.over
      ? ''
      : group
        ? button(m.auto ? 'Take control' : 'Auto-play', 'autoplay')
        : button('Resign', 'confirmResign')) +
    '</div>'
  let surface = ['Poker', 'Bluff', 'Sealed cards', 'Prediction'].includes(g.genre)
    ? 'wine'
    : [
          'Memory',
          'Arithmetic',
          'Deduction',
          'Logic',
          'Knowledge',
          'Counting',
          'Observation',
          'Wordplay',
        ].includes(g.genre)
      ? 'slate'
      : g.genre === 'Auction'
        ? 'umber'
        : 'jade'
  if (data.season?.phase === 'duel') surface = 'slate'
  const markup =
    '<div class="tabletop inlaid ' +
    (g.style || surface) +
    (['bells', 'bid', 'bingo', 'gems', 'bound'].includes(m.id) ? ' auction' : '') +
    '" data-game="' +
    m.id +
    '">' +
    top +
    status +
    '<div class="felt">' +
    center +
    '</div>' +
    bottom +
    '</div>'
  present(m, markup)
}
// On a short phone, a ruling near the bottom of a long review can open
// below the fold. Move only as far as needed to read the answer.
modal.addEventListener(
  'toggle',
  ({ target }) => {
    if (target.matches('.score-question[open]')) target.scrollIntoView({ block: 'nearest' })
  },
  true,
)
function present(m, markup) {
  const previous = modal.querySelector('.tabletop')
  // A heartbeat or a move hidden from this seat can repeat the same view.
  if (previous && modal.tableKey === m.key && modal.lastTable === markup) return
  const scroll = previous?.scrollTop || 0
  const focus = document.activeElement
  const activeMove = focus?.matches('[data-do="act"]') ? focus.dataset.v : null
  leavePortrait()
  document.body.classList.remove('clean')
  dialogue.stop()
  mode = 'match'
  stop()
  modal.hidden = false
  $('#hud').hidden = true
  modal.setAttribute('aria-label', games[m.id]?.name || 'Vesper')
  modal.innerHTML = markup
  modal.lastTable = markup
  const root = modal.firstElementChild
  if (previous && modal.tableKey === m.key) root.classList.add('carried')
  modal.tableKey = m.key
  // Complete all board and piece mutations in one pass before focus or a
  // nonzero scroll restoration needs the finished layout.
  dressTable(root, m, actionFace)
  if (m.study && !guideOpen) studyFor((ui) => ui.mount(root, m))
  if (m.id === 'crown') fan.deal(root, m)
  if (proposed) showProposal()
  if (scroll) root.scrollTop = scroll
  if (m.id === 'memory' && activeMove === 'turn')
    modal.querySelector('[data-memory="1"]')?.focus({ preventScroll: true })
  else if (activeMove != null)
    modal
      .querySelector('[data-do="act"][data-v="' + CSS.escape(activeMove) + '"]')
      ?.focus({ preventScroll: true })
}
// A local outline acknowledges a legal press. Only a server projection can
// seal a move, spend a card, change the turn, or reveal an outcome.
let proposalTimer
function showProposal() {
  clearTimeout(proposalTimer)
  const root = modal.querySelector('.tabletop')
  if (!root) return
  const prompt = root.querySelector('.royal-prompt, .matchTitle [role=status]')
  if (!proposed) {
    const busy = root.querySelector('[data-do=act][aria-busy]')
    busy?.removeAttribute('aria-busy')
    if (busy?.dataset.v === 'turn') root.querySelector('.position-study')?.removeAttribute('inert')
    if (prompt?.hasAttribute('data-before')) {
      prompt.firstChild.data = prompt.dataset.before
      delete prompt.dataset.before
    }
    return
  }
  const action = root.querySelector('[data-do=act][data-v="' + CSS.escape(proposed.id) + '"]')
  if (!action) return
  action.setAttribute('aria-busy', 'true')
  if (proposed.id === 'turn') root.querySelector('.position-study')?.setAttribute('inert', '')
  // Avoid flashing a second prompt for ordinary round trips. Keep the
  // authoritative countdown visible even while reconnecting.
  proposalTimer = setTimeout(() => {
    if (!action.isConnected || prompt?.firstChild?.nodeType !== Node.TEXT_NODE) return
    prompt.dataset.before = prompt.firstChild.data
    prompt.firstChild.data = 'Awaiting confirmation… '
  }, 150)
}
function cameo(npc) {
  return '<span class="cameo"><img src="/materials/cast-' + npc.id + '.webp" alt=""></span>'
}
function residentList() {
  panel(
    'residentList',
    'Vesper · Practice partners',
    'The residents',
    '<p>Visit a resident to hear a clue or choose a practice partner.</p>' +
      '<div class="people-grid">' +
      residents
        .map((npc) => {
          const partner = npc.id === data.me.partner
          const loc = roomAt(npc.x, npc.z)
          return (
            '<button data-do="findResident" data-v="' +
            npc.id +
            '"' +
            (partner ? ' class="partner"' : '') +
            '>' +
            cameo(npc) +
            '<span><strong>' +
            esc(npc.name) +
            '</strong><span>' +
            esc(loc.name) +
            '</span><em>' +
            (partner ? 'Your partner' : 'Season ' + setting(loc.id).season) +
            '</em></span></button>'
          )
        })
        .join('') +
      '</div>',
    'people-book',
  )
}
function meet(id) {
  const npc = residents.find((r) => r.id === id)
  if (!npc) return
  function hello() {
    me.yaw = Math.atan2(me.x - npc.x, me.z - npc.z)
    me.pitch = -0.13
    sync()
    resident(npc.id)
  }
  close()
  // Use the same checked route as a physical table, even in Room view.
  if (!walk({ x: npc.x, z: npc.z, guest: npc.name }, hello, data.me.open)) toast('This path is closed.')
}
function resident(id) {
  greet(id)
  const npc = residents.find((n) => n.id === id),
    h = data.me.history?.[id]
  let memory = h
    ? '<p>We have played ' +
      h.played +
      ' ' +
      (h.played === 1 ? 'match' : 'matches') +
      '. You won ' +
      h.wins +
      '. Our last table was ' +
      name(h.last) +
      '. ' +
      (h.pact == null ? '' : h.pact ? 'I remember your betrayal.' : 'You kept our last pact.') +
      '</p>'
    : ''
  panel(
    'resident',
    'Resident of ' + roomAt(npc.x, npc.z).name,
    npc.name,
    '<div class="resident-portrait">' +
      cameo(npc) +
      '<div><blockquote>“' +
      esc(npc.hint) +
      '”</blockquote><button type="button" class="resident-listen">' +
      icon('sound') +
      '<span>Listen</span></button><span role="status" aria-atomic="true"></span></div></div>' +
      memory +
      actions(
        button(
          data.me.partner === id ? 'Release partner' : 'Choose as practice partner',
          'partner',
          id,
          'primary',
        ),
        button('Visit ' + name(npc.game), 'sit', npc.game),
      ),
    'conversation',
  )
  dialogue.attach(npc, modal)
}
function dispatch(verb, val) {
  if (verb === 'act') {
    if (data.match) awaken()?.playAction?.(data.match, val, fan.index(val))
  } else if (verb !== 'sound') tone('click')
  if (life.dispatch(verb, val)) return
  if (verb === 'twelveSetup') return programmeFor((ui) => ui.setup())
  if (verb.startsWith('twelve')) return programmeFor((ui) => ui.dispatch(verb, val))
  switch (verb) {
    case 'perspective':
      if (chairAvailable(data.match)) {
        settings.fromChair = !settings.fromChair
        storePreferences()
        me.yaw = seated().yaw
        me.pitch = -0.135
        matchView()
      }
      break
    case 'recentDecision':
      return historyView.recent()
    case 'recordsPage':
      return historyView.open('', Number(val) || 0)
    case 'review':
      return historyView.open(val)
    case 'swapRank':
      return historyView.swap(val)
    case 'practiceAnswer':
      return historyView.rehearse(val)
    case 'rehearse':
      return historyView.rehearse()
    case 'reviewStep':
      return historyView.step(Number(val))
    case 'downloadReview':
      return historyView.download()
    case 'training':
      return send('training', { enabled: !data.me.training })
    case 'watch':
      return watch(val)
    case 'stopFilm':
      return film.close()
    case 'withdraw':
    case 'invite':
      return send(verb, { to: val })
    case 'copyLink':
      return shareLink(false)
    case 'shareLink':
      return shareLink(true)
    case 'acceptLink':
    case 'accept':
      talk.hidden = true
      if (film.open) film.close()
      incoming = null
      send('join', { code: val, invited: verb === 'accept' })
      refreshInvites()
      break
    case 'decline':
      return send('decline', { code: val })
    case 'declineLink':
      incoming = null
      refreshInvites()
      break
    case 'cast':
      return residentList()
    case 'findResident':
      return meet(val)
    case 'resident':
      resident(val)
      break
    case 'partner':
      sync()
      send(verb, { to: val })
      close()
      break
    case 'sound':
      settings.muted = !settings.muted
      acousticState()
      soundscape?.setMix?.(settings)
      sounds()
      tone()
      // Keep the keyboard focus and scroll position when muting.
      if (mode === 'settings') {
        const toggle = modal.querySelector('[data-do="sound"]')
        if (toggle) toggle.textContent = soundLabel()
      }
      break
    case 'settings':
      settingsPanel()
      break
    case 'clean':
      hideInterface()
      break
    case 'spawn':
      placeMe(0, 7.32)
      sync()
      close()
      break
    case 'close':
      close()
      break
    case 'map':
      mapView()
      break
    case 'book':
      journal(val || 'tables')
      break
    case 'social':
      social()
      break
    case 'pose':
      return portraitSession()
    case 'poseWave':
      return send('gesture', { id: 'wave' })
    case 'savePortrait':
      return saveCamera()
    case 'turnPortrait':
      changeLens(true)
      sync()
      return
    case 'lens':
      return changeLens(false)
    case 'wardrobe':
      wardrobe()
      return
    case 'wear':
      if (mode === 'wardrobe') send('wardrobe', { id: Number(val) })
      return
    case 'profile':
      profile()
      break
    case 'visit': {
      let r = room(val)
      if (val === 'vault' && !data.me.open) return approach('seal')
      close()
      if (roomAt(me.x, me.z) === r) return
      const landmark = ['orangery', 'promenade', 'mint', 'horology'].includes(r.id)
      if (
        !walk(
          { x: r.x, z: r.z + (landmark ? 9 : 4) },
          landmark
            ? () => {
                me.yaw = 0
                me.pitch = r.id === 'promenade' ? 0.165 : 0.15
              }
            : null,
          data.me.open,
        )
      )
        toast('Path unavailable. Try a table in the journal.')
      break
    }
    case 'sit':
      approach(val)
      break
    case 'arrive':
      if (arrive(data.me.open)) sync()
      break
    case 'interact':
      resume()
      break
    case 'hideChat':
      talk.hidden = true
      break
    case 'chat':
      showChat()
      break
    case 'dm':
      close()
      showChat(val)
      break
    case 'ally':
    case 'gift':
      send(verb, { to: val })
      break
    case 'study':
      return studyFor((ui) => ui.invite())
    case 'repeatStudy':
    case 'startStudy':
      if (verb === 'repeatStudy' && !(data.match?.over && data.match.study && send('dismiss'))) return
      sync()
      return send('create', { mode: 'practice', game: 'doubt', study: true })
    case 'create':
      sync()
      send(verb, {
        mode: val,
        game: chosen,
        ...(val === 'practice' && $('#skill') ? { skill: $('#skill').value } : {}),
        ...(val === 'practice' && $('#practiceSeat')?.value === '1' ? { practiceSeat: 1 } : {}),
      })
      break
    case 'join':
      send(verb, { code: val })
      break
    case 'setup':
      setup()
      break
    case 'start': {
      let read = (s) => $('#' + s).value
      let config = {
        group: read('group') === 'yes',
        count: +read('count'),
        pieces: +read('bank'),
        playlist: ['first', 'second', 'third'].map(read),
        final: read('final'),
        duel: read('duel'),
        exile: read('exile') === 'yes',
        knockout: read('duel') !== 'none',
      }
      sync()
      send('create', { mode: val, game: 'crown', config })
      break
    }
    case 'act':
      if (data.match) send('act', { key: data.match.key, rev: data.match.rev, id: val })
      break
    case 'rules':
      guideOpen = !guideOpen
      matchView()
      if (guideOpen && data.match?.scout && !twelveUI)
        programmeFor(() => {
          if (guideOpen) matchView()
        })
      break
    case 'hideCards':
      memoryKey = data.match.key + data.match.round
      matchView()
      break
    case 'rematch': {
      const m = data.match
      if (m?.over && m.rematch) send(verb, { key: m.key, request: !m.rematch.requested })
      break
    }
    case 'again': {
      const { id, seat, partnerId } = data.match
      send('dismiss')
      close()
      setTimeout(() => approach(id, partnerId ? seat : 0), 180)
      break
    }
    case 'confirmEnd':
      panel(
        'confirm',
        seasonTitle(data.season?.config),
        'Leave the season?',
        '<p>A bot will take your place. This cannot be undone.</p>' +
          actions(button('Keep playing', 'interact'), button('Leave', 'end')),
      )
      break
    case 'confirmResign':
      panel(
        'confirm',
        'Current table',
        'Concede this match?',
        actions(button('Keep playing', 'interact'), button('Resign', 'resign')),
      )
      break
    case 'autoplay':
    case 'end':
    case 'resign':
    case 'leaveLobby':
    case 'launch':
    case 'dismiss':
    case 'ready':
      send(verb)
      break
  }
}
document.addEventListener('click', (e) => {
  let b = e.target.closest('[data-do]')
  if (b && data.me) dispatch(b.dataset.do, b.dataset.v)
  else if (e.target === modal) close()
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  let f = e.target,
    v = f.querySelector('input').value.trim()
  if (!v) return
  if (f.id === 'join') send('join', { code: v })
  if (f.id === 'unlock') {
    sync()
    send('unlock', { code: v })
  }
  if (f.id === 'nickname') {
    send('name', { name: v })
    close()
  }
  if (f.id === 'send') {
    const channel = $('#channel')?.value
    if (!chatTo && channel === 'Here' && chatScope !== currentScope()) {
      toast('You changed tables. Reopen chat to choose who receives this message.')
      return
    }
    if (!send('chat', { to: chatTo, text: v, channel, scope: chatScope })) return
    f.querySelector('input').value = ''
    tone('send')
  }
})
const historyView = reviews({
  socket,
  send,
  getData: () => data,
  mode: () => mode,
  panel,
  esc,
  button,
  actions,
  actionFace,
  icon,
  name,
  toast,
})
// A failed first handshake never fires the normal disconnect event.
// Keep the loading screen truthful while Socket.IO retries on its own.
socket.on('connect_error', () => {
  if (!loaded) $('#loading small').textContent = 'Trouble connecting. Retrying…'
})
socket.on('welcome', (welcome) => {
  const { token, feed } = welcome
  clearTimeout(reconnectNotice)
  resuming = loaded && socket.auth.token === token
  if (loaded) lastSent = ''
  if (socket.auth.token !== token) delete socket.auth.receipt
  guest.welcome(token)
  socket.auth.token = token
  installCatalog(games, socket.auth, welcome)
  printTitles()
  if (resuming) {
    const seen = new Set(chat.map((m) => m.id))
    chat = [...chat, ...feed.filter((m) => m.id && !seen.has(m.id))].slice(-80)
  } else chat = feed
  renderChat()
  prevLoc = ''
})
onStream(socket, (event, data) => (event === 'people' ? receivePeople(data) : receiveState(data)))
function receivePeople(a) {
  life.peers(list, a)
  const chairsChanged =
    mode === 'seating' &&
    (list.length !== a.length || a.some((p, i) => p.rest !== list[i].rest || p.id !== list[i].id))
  list = a
  if (chairsChanged) life.seating()
  if (mode === 'lobby') inviteList()
  hudKey = ''
  people(a.filter((p) => p.id !== data.me?.id))
}
socket.on('notice', toast)
socket.on('chat', (m) => {
  chat.push(m)
  if (chat.length > 80) chat.shift()
  if (talk.hidden) toast(m.from + ' · ' + m.text)
  renderChat()
})
socket.on('disconnect', (reason) => {
  synchronized = false
  clearTimeout(renewal)
  clearTimeout(reconnectNotice)
  if (reason === 'io server disconnect')
    toast('This guest is active in another tab. Use a separate browser profile for a second guest.')
  else
    reconnectNotice = setTimeout(() => {
      if (!socket.connected) toast('Reconnecting…', 'connection')
    }, 1250)
})
function receiveState(s) {
  const restored = !synchronized
  const returning = restored && resuming
  synchronized = true
  if (restored) dismissNotice('reconnecting')
  if (Number.isFinite(s.now)) serverOffset = s.now - Date.now()
  submitPending(s)
  resuming = false
  if (s.receipt !== socket.auth.receipt || (restored && !guest.saved && s.receipt)) {
    if (s.receipt) socket.auth.receipt = s.receipt
    else delete socket.auth.receipt
    if (!guest.checkpoint(socket.auth.token, s.receipt) && loaded)
      toast('Browser storage full. Keep this tab open.')
  }
  let old = data
  data = s
  if (restored) replaceWalker(old.me, s.me)
  historyView.connected(s.me.id, restored)
  refreshInvites()
  if (mode === 'profile' && old.me?.training !== s.me.training) profile()
  const changedTable = s.match?.key !== old.match?.key
  const settled = s.match?.over && !old.match?.over
  // A match can end while the guide is open, without changing its key.
  // Show the result instead of leaving a stopped turn clock over the table.
  if (changedTable || settled) {
    guideOpen = false
    if (film.open) film.close()
  }
  if (!loaded) {
    $('#loading small').textContent = 'Entering the house'
    loaded = true
    if (!guest.saved) toast('Site storage unavailable. Keep this tab open to keep playing.')
    inspectLink()
    const entrances = new Map([
      ['#gardens', [0, 80.8, 0.19]],
      ['#season-1', [0, 57.2, 0.215]],
      ['#season-2', [-24, 56.8, 0.16]],
      ['#season-3', [24, 56.8, 0.16]],
    ])
    const door = entrances.get(location.hash)
    if (door && !s.lobby && !s.match && !s.season) {
      placeMe(door[0], door[1])
      me.pitch = door[2]
      sync()
    } else {
      placeMe(s.me.x, s.me.z, s.me.yaw)
      if (s.me.z === 7.32) me.pitch = 0.039
    }
  }
  if (!old.me || old.me.pieces !== s.me.pieces) $('#pieces').innerHTML = icon('pieces') + s.me.pieces
  $('#pieces').title = s.me.pieces + ' house pieces'
  if ((s.match && !old.match) || (s.lobby && !old.lobby)) dismissNotice('chair')
  life.changed(old.me, s.me, null, !!(s.match || s.lobby || mode === 'seat'))
  if (mode === 'seat' && s.me.rest !== old.me?.rest) updateChair()
  if (old.match && old.me.id === s.me.id && !s.match && !s.season && !s.me.rest && !walkingTo()) {
    const yaw = standingYaw(me, old.match.id)
    if (yaw != null) {
      me.yaw = yaw
      me.pitch = -0.109
      sync()
    }
  }
  if (old.me?.color !== s.me.color) {
    const avatar = $('#profile img')
    avatar.onerror = () => {
      avatar.onerror = null
      avatar.src = '/mask.svg'
    }
    avatar.src = '/materials/guest-' + s.me.color + '.webp'
    if (mode === 'wardrobe') {
      wardrobe()
      modal.querySelector('[data-do=wear][aria-pressed=true]')?.focus({ preventScroll: true })
    }
  }
  $('#player').textContent = s.me.name
  $('#status').textContent = s.season
    ? 'Day ' + s.season.day
    : s.match
      ? 'At the table'
      : s.me.rest
        ? 'Seated'
        : 'Exploring'
  if (s.match && !old.match && (s.season || placeById(s.me.rest)?.table !== s.match.id)) {
    const dest = tableArrival(s.match.id, s.season ? undefined : me)
    if (dest) {
      placeMe(dest.x, dest.z, dest.yaw)
      sync()
    }
  }
  if (!old.match && s.match && !s.season && !s.me.rest) life.join(s.match.id)
  if (returning) {
    const request = chairReturn.request(old, s, !roomsOnly && settings.quality !== 'rooms' && !walkingTo())
    if (request) send('sit', request)
  }
  if (settings.fromChair && chairAvailable(s.match) && (old.me?.rest !== s.me.rest || !old.match)) {
    me.yaw = seated().yaw
    me.pitch = -0.135
  }
  if (s.match?.reveal && s.match.round !== old.match?.round && !s.match.over && old.match)
    tone('reveal')
  if (settled) tone(seatResult(s.match.winner, s.match.seat, games[s.match.id]?.coop))
  if (s.match && (mode === 'match' || changedTable || settled)) matchView()
  else if (!s.match && s.lobby && (mode === 'lobby' || !old.lobby)) lobby()
  else if (
    !s.match &&
    s.season &&
    (mode === 'season' || !old.season || old.match || s.season.phase !== old.season?.phase)
  )
    season()
  else if (
    !s.match &&
    !s.season &&
    !s.lobby &&
    (old.match || old.lobby || old.season || (mode === 'seal' && s.me.open))
  )
    close()
  else if (mode === 'social' && !$('#join input:focus')) social()
}
const keyAlias = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' }
window.onkeydown = (e) => {
  if (!data.me || film.open || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.code === 'Escape' && document.body.classList.contains('clean')) return hideInterface()
  if (e.code === 'Escape') {
    if (!talk.hidden) talk.hidden = true
    else if (mode) close()
    else stop()
    return
  }
  if (e.code === 'Tab' && mode && talk.hidden) {
    const order = [...modal.querySelectorAll('button,input,select,textarea,summary,a[href]')].filter(
      (el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length,
    )
    if (
      order.length &&
      (!order.includes(e.target) || e.target === (e.shiftKey ? order[0] : order.at(-1)))
    ) {
      e.preventDefault()
      ;(e.shiftKey ? order.at(-1) : order[0]).focus()
      return
    }
  }
  if (e.target.matches('input,select,textarea') || e.repeat) return
  if (e.code === 'Enter' && e.target.closest('button,summary')) return
  if (
    mode === 'history' &&
    !e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    ['ArrowLeft', 'ArrowRight'].includes(e.code)
  ) {
    const arrow = e.code === 'ArrowLeft' ? -1 : 1
    if (document.querySelector('.review-nav [data-v="' + arrow + '"]')) {
      e.preventDefault()
      historyView.step(arrow)
    }
    return
  }
  if (!talk.hidden) return
  if (e.code === 'KeyC' && !mode) {
    e.preventDefault()
    life.quick()
    return
  }
  if (e.code === 'KeyH' && !mode) return hideInterface()
  let k = keyAlias[e.code] || e.code
  if (!mode && !roomsOnly && !e.metaKey && !e.altKey && !e.ctrlKey) {
    if (k === 'Home') {
      e.preventDefault()
      me.pitch = 0
      return
    }
    if (['KeyQ', 'KeyR', 'PageUp', 'PageDown'].includes(k)) {
      e.preventDefault()
      if (walkingTo()) stop()
      keys.add(k)
      return
    }
  }
  if (['KeyS', 'KeyW', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(k)) {
    if (!mode && !roomsOnly) {
      keys.add(k)
      if (!ac) tone('walk')
    }
    return
  }
  let act = {
    KeyG: 'life',
    KeyM: 'map',
    KeyJ: 'book',
    KeyP: 'social',
    Enter: 'chat',
    KeyE: 'interact',
  }[k]
  if (act) {
    e.preventDefault()
    if (mode === act) close()
    else if (!mode || act === 'chat') dispatch(act)
  }
}
// Returning false cancels the native Space action on buttons and checkboxes.
window.onkeyup = (e) => {
  keys.delete(keyAlias[e.code] || e.code)
}
window.onblur = () => stop()
let drag = null,
  startX = 0,
  startY = 0
canvas.onpointerdown = (e) => {
  if (!talk.hidden) {
    talk.hidden = true
    return
  }
  if (!isFree()) return
  if (walkingTo()) stop()
  startX = e.clientX
  startY = e.clientY
  drag = e.pointerId
  canvas.setPointerCapture(drag)
}
canvas.onpointermove = (e) => {
  if (e.pointerId === drag) look(e.movementX, e.movementY)
}
canvas.onpointerup = (e) => {
  if (
    e.pointerId === drag &&
    Math.hypot(e.clientX - startX, e.clientY - startY) < 5 &&
    document.body.classList.contains('clean')
  )
    hideInterface()
}
canvas.onlostpointercapture = () => (drag = null)
const stick = $('#joystick')
function moveStick(e) {
  if (!stick.hasPointerCapture(e.pointerId)) return
  const b = stick.getBoundingClientRect(),
    x = e.clientX - b.left - b.width / 2,
    y = e.clientY - b.top - b.height / 2
  const k = Math.max(1, Math.hypot(x, y) / 34)
  stick.firstChild.style.transform = 'translate(' + x / k + 'px,' + y / k + 'px)'
  steer(x, y)
}
stick.onpointerdown = (e) => {
  if (!isFree()) return
  if (walkingTo()) stop()
  stick.setPointerCapture(e.pointerId)
  moveStick(e)
}
stick.onpointermove = moveStick
stick.onlostpointercapture = () => {
  steer(0, 0)
  stick.firstChild.style.transform = ''
}
// Fonts and optional 3D models load independently of the live table.
document.body.classList.toggle('still-motion', settings.motion === 'still')
preferences(settings)
init(canvas, {
  catalog: games,
  readyTitles,
  roomMode,
  leavingRoom() {
    // Do not let an old marker or the E shortcut claim a table behind
    // us while a direct transfer prepares the destination.
    near = null
    prevLoc = ''
    focusButton.replaceChildren()
    $('#markers').replaceChildren()
  },
  visitorStep: (x, z) => soundscape?.visitorStep?.(x, z),
  residentCue: (kind, point) => soundscape?.social?.(kind, point),
  rise: () => send('rise'),
  life: () => data.me,
  clock: clockNow,
  inGame: () => mode === 'match',
  opponent: () => (fromChair() || !mode ? data.match : null),
  restoreSeat: () =>
    mode === 'match' && data.match?.id === 'crown' && !!settings.fromChair && !!seated() && !guideOpen,
  paused: () => (!!mode && mode !== 'pose' && !fromChair()) || film.open,
  free: isFree,
  open: () => data.me?.open,
  paint: frame,
})
people(list.filter((p) => p.id !== data.me?.id))
