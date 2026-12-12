// Shared physical gestures, service and seating outside the rules engine.
// The room is authoritative. Never show an occupied chair or a carried
// object locally until the server acknowledges it.
import { roomAt, distance, sight, room } from './plan.js'
import { caseInView, objectIn, openCase, openObject } from './objects.js'
import { places, placeById, refreshments, gestures, seatsAt } from './life.js'
import { me, seated, setSeat, walk, walkingTo, stop } from './navigation.js'

const paths = {
  book: 'M12 6Q7 2 2 4v15q5-2 10 2 5-4 10-2V4q-5-2-10 2v15',
  trunk: 'M3 10V8q0-3 3-3h12q3 0 3 3v11H3ZM3 11h18M7 5v14M17 5v14M11 11v3h2v-3',
  wardrobe: 'M9 6q0-5 4-3t-1 6v2L2 17v2h20v-2l-10-6',
  wave: 'M8 21c-4-2-4-5-6-8-1-2 1-3 2-2l3 3L5 5q0-2 2-1l3 7-1-8q1-2 2 0l2 7V4q1-2 2 0l1 7 1-4q1-2 2 0v9q-1 5-6 6M19 2q3 1 3 5M2 4q-2 2 0 4',
  nod: 'M9 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-6 15v-2q6-9 12 0v2M16 5q5 2 4 8m-3-3 3 3 2-4',
  bow: 'M17 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM3 20v-7q3-10 10-6M9 20l2-7 2 6 5 1M4 8q2-6 9-6',
  clap: 'M7 21 3 16l4-8q1-1 2 0l-2 5 6-8q2-1 2 1l-5 8 8-8q2 0 1 2l-6 8 6-5q2-1 2 1l-5 7-5 3M4 5l1-1M9 2v2M2 10H1',
  toast: 'M6 3h12l-1 7q-5 7-10 0zM12 14v6m-4 1h8M7 8h10',
  chair: 'M5 12V6Q5 3 8 3h8q3 0 3 3v6M3 13q0-1 2-1h14q2 0 2 1v3H3ZM5 16v5m14-5v5',
  tea: 'M3 8h14v4q0 7-7 7t-7-7ZM17 9h2a3 3 0 1 1-2 5M2 21h16M8 2q-2 2 0 4m5-4q-2 2 0 4',
  camera: 'M2 7h5l2-3h6l2 3h5v13H2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  music:
    'M9 17V6l11-3v12M9 9l11-3M9 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0Zm11-2a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0Z',
}
export const mark = (id) =>
  '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[id] +
  '"/></svg>'
const drink = (id) => refreshments.find((r) => r.id === id)?.label
const groupNames = { bed: 'Bedside', stool: 'Supper table', sofa: 'Fireside sofas' }
const action = {
  wave: 'You wave.',
  clap: 'You applaud.',
  bow: 'You bow.',
  nod: 'You nod.',
  toast: 'You raise your glass.',
  sip: 'You take a sip.',
  eat: 'You finish your cake.',
}
const locator = () => roomAt(me.x, me.z)
export function createHouseLife({
  self,
  guests,
  panel,
  close,
  btn,
  name,
  send,
  sync,
  toast,
  audio,
  now,
  escape,
  settings,
  photo,
  graphics,
  busy,
  catalogue,
}) {
  const nearest = (items) => items.slice().sort((a, b) => distance(me, a) - distance(me, b))[0]
  const inside = (p) => p.room === locator()?.id
  const counter = () =>
    nearest(
      places.filter(
        (p) => p.kind === 'service' && inside(p) && distance(me, p) <= 5 && sight(me, p, locator()),
      ),
    )
  const diningChair = () => {
    const p = seated()
    return p?.kind === 'stool' && p.room === 'kitchen' && p.id === self()?.rest && inside(p) ? p : null
  }
  const occupant = (p) => guests().find((g) => g.rest === p.id && g.id !== self()?.id)
  const nearby = () => places.filter((p) => p.kind !== 'service' && inside(p))
  const free = (p) => !occupant(p)
  const houseName = (p) => (p.table ? name(p.table) : groupNames[p.kind] || p.label)
  const row = (symbol, title, note, verb, id = '') =>
    btn(
      mark(symbol) + '<span>' + escape(title) + '<small>' + escape(note) + '</small></span><i>›</i>',
      verb,
      id,
      'visit-stop',
    )
  const nearbyObject = (r = locator()) => {
    if (busy()) return
    if (r?.id === 'arena') return seated() ? undefined : caseInView(me)
    const p = objectIn(r?.id)
    if (!p) return
    if (seated()) {
      if (diningChair()) return { room: 'kitchen', action: drink(self()?.holding) || 'Order a tray' }
      return
    }
    if (p.room === 'kitchen' && self()?.holding) return
    const d = distance(me, p)
    if (d > 2.15) return
    const bearing = Math.atan2(me.x - p.x, me.z - p.z)
    if (Math.cos(me.yaw - bearing) > 0.68) return p
  }
  const itemFor = (id) => id === 'arena' ? nearbyObject() : objectIn(id)
  const roomAction = (id) => {
    const p = itemFor(id)
    if (!p || busy()) return ''
    if (p.room === 'kitchen') {
      if (self()?.holding) return btn(mark('tea') + drink(self().holding), 'life')
      if (diningChair()) return btn(mark('tea') + 'Order a tray', 'service')
    }
    return btn(
      mark(p.room === 'dorm' ? 'trunk' : p.room === 'kitchen' ? 'tea' : 'book') + p.action,
      'object',
      p.room,
    )
  }
  function inspect(id) {
    const p = itemFor(id)
    if (!p || p.room !== id || !inside(p) || busy()) return
    if (p.target) {
      stop()
      return openCase(p, { ...catalogue(), panel, btn, escape })
    }
    if (id === 'kitchen' && diningChair()) return service()
    const read = () => {
      if (busy() || !inside(p)) return
      const eye = seated() || me
      const d = distance(eye, p)
      if (d > 2.15) return toast('Walk closer to the ' + p.label.toLowerCase() + '.')
      me.yaw = Math.atan2(eye.x - p.x, eye.z - p.z)
      me.pitch = Math.atan2(p.y - (seated() ? eye.height + 0.837 : 1.81), d)
      sync()
      if (id === 'kitchen') service()
      else openObject(p, self(), settings, { panel, btn, escape, name })
    }
    if (distance(seated() || me, p) <= 2.15) {
      stop()
      read()
    } else travel(p, read, true)
  }
  const menu = () => {
    const held = self()?.holding,
      r = locator(),
      rest = seated()
    const choice = nearest(nearby().filter(free))
    const active = audio()?.recital?.()
    let html =
      '<div class="gestures">' +
      gestures
        .filter((x) => x.id !== 'toast')
        .map((g) => btn(mark(g.id) + g.label, 'perform', g.id))
        .join('') +
      '</div>'
    if (held)
      html +=
        '<div class="carrying"><b>' +
        drink(held) +
        '</b><div>' +
        btn(held === 'cake' ? 'Eat' : 'Sip', 'sip', '', 'primary') +
        (held === 'cake' ? '' : btn('Toast', 'perform', 'toast')) +
        btn('Put away', 'returnCup') +
        '</div></div>'
    html += '<div class="house-stops">'
    const item = itemFor(r.id)
    if (item && r.id !== 'kitchen' && !busy()) {
      const near = !!item.target || distance(seated() || me, item) <= 2.15
      html += row(
        r.id === 'dorm' ? 'trunk' : 'book',
        item.label,
        (near ? '' : 'Walk over · ') + item.action,
        'object',
        r.id,
      )
    }
    if (rest) html += row('chair', 'Stand up', houseName(rest) + ' · ' + rest.label, 'rise')
    else if (choice)
      html += row('chair', 'Sit nearby', houseName(choice) + ' · ' + choice.label, 'place', choice.id)
    if (nearby().length)
      html += row(
        'chair',
        rest ? 'Change seats' : 'Choose a seat',
        r.name + ' · ' + nearby().filter((p) => p.id !== rest?.id && free(p)).length + ' free',
        'seating',
      )
    if (!held)
      html += row(
        'tea',
        diningChair() ? 'Order a tray' : 'Tea & supper',
        diningChair()?.label || counter()?.label || 'Visit a counter or take a Refectory dining chair',
        'service',
      )
    html += row(
      'music',
      active ? 'Stop recital' : 'First Light',
      active
        ? 'Pipe organ · Playing'
        : r.id === 'orangery'
          ? 'Play the organ · 1 minute'
          : 'Walk to the organ in the Orangery',
      'music',
    )
    if (r.id === 'dorm')
      html += row('wardrobe', 'Open wardrobe', 'Choose your mask and coat', 'wardrobe')
    if (graphics())
      html += row('camera', 'Take a photograph', 'Save your view without the interface', 'photograph')
    if (graphics() && !rest)
      html += row('camera', 'Pose for a portrait', 'Turn, wave or bring the lens closer', 'pose')
    html += '</div><p class="life-note">C to sit or stand · G for house actions</p>'
    panel('life', 'House actions', r.name, html, 'life-panel')
  }
  function seating() {
    const here = locator()
    const groups = new Map()
    for (const p of nearby()) {
      const id = p.table || p.kind
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(p)
    }
    const html = [...groups.values()]
      .map((group) => {
        let occupied = ''
        const buttons = group
          .map((p, i) => {
            const who = occupant(p)
            const selected = seated()?.id === p.id
            if (who) occupied += '<small>' + escape(p.label + ' · ' + who.name) + '</small>'
            return (
              '<button class="btn" data-do="' +
              (selected ? 'rise' : 'place') +
              '" data-v="' +
              p.id +
              '" aria-label="' +
              escape(
                houseName(p) +
                  ' · ' +
                  p.label +
                  (who ? ' · ' + who.name : selected ? ' · Stand up' : ''),
              ) +
              '"' +
              (who ? ' disabled' : '') +
              (selected ? ' aria-pressed="true"' : '') +
              '>' +
              (selected ? 'You' : i + 1) +
              '</button>'
            )
          })
          .join('')
        return (
          '<section class="place-list"><b>' +
          escape(houseName(group[0])) +
          '</b><div>' +
          buttons +
          '</div>' +
          occupied +
          '</section>'
        )
      })
      .join('')
    panel(
      'seating',
      here.name,
      'Choose a seat',
      html + btn('House actions', 'life', '', 'wide'),
      'life-panel',
    )
  }
  function service() {
    if (self()?.holding) return menu()
    const seat = diningChair()
    const spot = seat || counter()
    let html
    if (spot) {
      html =
        (seat
          ? '<p>We’ll bring your tray to ' + escape(seat.label) + '.</p>'
          : '<p>Choose something to take with you.</p>') +
        '<div class="tray">' +
        refreshments
          .map((p) =>
            btn(
              '<span class="plate ' + p.id + '"><i></i></span>' + p.label,
              seat ? 'orderTray' : 'serve',
              seat ? p.id + '/' + seat.id : p.id,
            ),
          )
          .join('') +
        '</div>'
    } else {
      html =
        '<div class="house-stops">' +
        places
          .filter((p) => p.kind === 'service')
          .sort((a, b) => distance(a, me) - distance(b, me))
          .map((p) =>
            row('tea', p.label, room(p.room).name + ' · Walk to the counter', 'counter', p.id),
          )
          .join('') +
        '</div>'
    }
    panel(
      'service',
      spot ? locator().name : 'House service',
      seat ? 'Order a tray' : spot?.label || 'Tea & supper',
      html + btn('House actions', 'life', '', 'wide'),
      'life-panel',
    )
    const heading = document.querySelector('.life-panel h2')
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
  }
  function travel(p, callback, alwaysWalk = false) {
    close()
    if (!alwaysWalk && distance(me, p) < 2.08 && inside(p) && sight(me, p, locator())) {
      stop()
      sync()
      callback()
      return
    }
    if (
      !walk(
        { x: p.x, z: p.z, guest: p.label, radius: 0.59 },
        () => {
          sync()
          if (inside(p) && sight(me, p, locator())) callback()
          else toast('Walk around to the other side.')
        },
        self().open,
      )
    )
      toast('The path is closed.')
  }
  function sit(p) {
    if (!p || occupant(p)) return toast('That seat is taken.')
    travel(p, () => send('sit', { id: p.id }))
  }
  function quick() {
    if (walkingTo()) {
      stop()
      return
    }
    if (seated()) {
      close()
      return send('rise')
    }
    const p = nearest(nearby().filter(free))
    if (p) sit(p)
    else menu()
  }
  function join(id) {
    if (seated()?.table === id) return
    const p = nearest(
      seatsAt(id).filter(
        (p) => inside(p) && free(p) && distance(me, p) <= 6 && sight(me, p, locator()),
      ),
    )
    if (p) send('sit', { id: p.id, auto: true })
  }
  function dispatch(verb, id) {
    switch (verb) {
      case 'object':
        inspect(id)
        break
      case 'life':
        menu()
        break
      case 'meet': {
        const friend = guests().find((g) => g.id === id)
        if (!friend) return toast('This guest has left the house.')
        const p = placeById(friend.rest) || friend
        const dest = roomAt(p.x, p.z)
        if (dest?.id === 'vault' && !self().open) return toast('Unlock the Reliquary first.')
        travel({ x: p.x, z: p.z, room: dest.id, label: friend.name }, () => {
          const current = guests().find((g) => g.id === id)
          if (!current) return toast('This guest has left the house.')
          const there = placeById(current.rest) || current
          if (distance(me, there) > 3.5) return toast(current.name + ' has moved on.')
          me.yaw = Math.atan2(me.x - there.x, me.z - there.z)
          me.pitch = current.rest ? -0.18 : 0
          sync()
          toast('Near ' + current.name + ' · Open house actions to wave.')
        })
        break
      }
      case 'seating':
        seating()
        break
      case 'place':
        sit(placeById(id))
        break
      case 'rise':
        close()
        send('rise')
        break
      case 'service':
        service()
        break
      case 'counter':
        travel(placeById(id), service)
        break
      case 'orderTray': {
        const [item, tray] = id.split('/')
        close()
        sync()
        send('serve', { id: item, tray })
        break
      }
      case 'serve':
        close()
        sync()
        send('serve', { id })
        break
      case 'perform':
        close()
        send('gesture', { id })
        break
      case 'sip':
      case 'returnCup':
        close()
        send(verb)
        break
      case 'photograph':
        close()
        photo()
        break
      case 'music': {
        close()
        const hub = room('orangery')
        const start = () => {
          if (settings.muted) {
            toast('Turn on sound to hear the organ.')
            return
          }
          const a = audio()
          if (!a?.recital) return toast('Audio unavailable.')
          a.update(hub.id, me, true, null, now())
          toast(a.recital(!a.recital()) ? 'First Light · Pipe organ' : 'Recital ended.')
        }
        if (locator() === hub) start()
        else
          travel({ x: hub.x, z: hub.z + 4, room: hub.id, label: 'Orangery organ' }, () => {
            me.yaw = 0
            me.pitch = 0.23
            start()
          })
        break
      }
      default:
        return false
    }
    return true
  }
  function changed(before, after, peer, playing = false) {
    if (!after) return
    if (!peer && (after.rest !== before?.rest || (!after.rest && seated()))) {
      const s = placeById(after.rest)
      if (!s || (inside(s) && !walkingTo())) setSeat(after.rest)
      else send('rise')
    }
    if (!before) return
    const pulse = after.motion
    const gesture = pulse && pulse.at !== before.motion?.at && now() - pulse.at < 2450
    const localSound = (kind) =>
      audio()?.social?.(kind, peer, {
        seat: placeById(after.rest || before.rest)?.kind,
        holding: after.holding || before.holding,
      })
    if (after.rest !== before.rest) {
      localSound(after.rest ? 'sit' : 'rise')
      // The match header already identifies the table. A chair notice covers it on phones.
      if (!peer && !playing && after.rest && seated())
        toast(houseName(seated()) + ' · ' + seated().label)
    }
    if (after.holding !== before.holding && !gesture) {
      localSound(after.holding ? 'serve' : 'returnCup')
      if (!peer && after.holding) toast(drink(after.holding) + ' · Open House actions to enjoy it.')
    }
    if (gesture) {
      localSound(pulse.id)
      if (!peer) toast(action[pulse.id])
    }
  }
  function peers(before, after) {
    if (!before.length) return
    const prior = new Map()
    for (const p of before) prior.set(p.id, p)
    const room = locator()
    if (!room) return
    const own = self()?.id
    // Don't spend a voice on the far edge of the room if a nearer
    // guest is making the same gesture. Most updates contain none.
    const changes = []
    for (const g of after) {
      const old = prior.get(g.id)
      if (g.id === own || !old) continue
      if (old.rest === g.rest && old.holding === g.holding && old.motion?.at === g.motion?.at) continue
      const location = placeById(g.rest) || g
      const d = distance(me, location)
      if (d >= 8 || roomAt(location.x, location.z) !== room) continue
      changes.push({ old, g, location, d })
    }
    changes.sort((a, b) => a.d - b.d)
    for (const { old, g, location } of changes)
      changed(old, g, { id: g.id, x: location.x, z: location.z, room: room.id, motion: g.motion })
  }
  return { dispatch, join, quick, changed, peers, seating, roomAction, nearbyObject }
}
