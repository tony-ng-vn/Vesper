// A hand is a row of native action buttons, followed by the same faces
// when the dealer confirms a seal. Keep only this seat's order, in memory.
// We never edit a projection, manufacture an action or activate a button.
export function cardHand(audio) {
  let key, seat, order, cancel
  const rank = (card) => card.dataset.v || card.querySelector('.value').textContent
  const index = (id) => order?.indexOf(id)
  function deal(root, match) {
    cancel?.()
    cancel = null
    if (key !== match.key || seat !== match.seat || match.over) {
      key = match.key
      seat = match.seat
      order = null
    }
    const row = root.querySelector('.hand')
    if (!row) return
    const cards = [...row.children]
    if (order) {
      cards.sort((a, b) => index(rank(a)) - index(rank(b)))
      row.append(...cards)
      fan(cards)
      order = cards.map(rank)
    }
    if (!match.play) return
    const prompt = root.querySelector('.royal-prompt').firstChild
    if (match.round === 1)
      prompt.data =
        (matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click') + ' to seal · Hold to lift'
    cancel = handle(row, prompt, audio, () => {
      order = [...row.children].map(rank)
    })
  }
  return { deal, index }
}

function fan(cards) {
  cards.forEach((c, i) => c.style.setProperty('--place', i - (cards.length - 1) / 2))
}

function handle(row, prompt, audio, remember) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const count = row.children.length
  const sound = (kind, slot) => audio()?.impact(kind, (slot - (count - 1) / 2) * 0.157)
  const busy = () => row.querySelector('[aria-busy]')
  const resting = prompt.data
  let press, grip, hold, suppress, listeners

  function start(card, e) {
    press = { card, id: e?.pointerId, x: e?.clientX, y: e?.clientY }
    listeners = new AbortController()
    const options = { signal: listeners.signal }
    window.addEventListener('blur', cancel, options)
    window.addEventListener('resize', cancel, options)
    document.addEventListener('visibilitychange', cancel, options)
    document.addEventListener('keydown', escape, options)
    if (!e) return lift()
    card.setPointerCapture(e.pointerId)
    hold = setTimeout(lift, 265)
  }

  function lift() {
    if (!row.isConnected || busy()) return cancel()
    clearTimeout(hold)
    const { card, id } = press
    const cards = [...row.children]
    const from = cards.indexOf(card)
    const width = card.offsetWidth
    const step = count > 1 ? (cards.at(-1).offsetLeft - cards[0].offsetLeft) / (count - 1) : width
    // Measure once at pickup. Leave the live clock and the previous
    // showdown clear, even on a phone laid on its side.
    const hand = row.getBoundingClientRect()
    const table = row.parentElement.getBoundingClientRect()
    const head = hand.top - prompt.parentElement.getBoundingClientRect().bottom
    const floor =
      row.nextElementSibling?.getBoundingClientRect().top ?? table.bottom - table.height * 0.08
    const foot = floor - hand.bottom
    const room = (head + foot) / 2
    const gap = Math.min(8, room * 0.7)
    const extra = Math.max(0, Math.min((width < 68 ? 0.35 : 0.134) * hand.height, room - gap))
    const scale = 1 + (2 * extra) / hand.height
    const travel = (table.width - width * scale) / 2 - 10
    const origin = (from - (count - 1) / 2) * step
    const point = id == null ? 0 : (press.x - table.left - table.width / 2 - origin) / width
    grip = {
      card,
      cards,
      step,
      travel,
      origin,
      from,
      to: from,
      min: extra + gap - head,
      max: foot - extra - gap,
      point,
    }
    card.style.setProperty('--enlarge', scale)
    row.classList.add('arranging')
    card.classList.add('raised')
    if (id != null) suppress = true
    else card.classList.add('keyed')
    sound('lift', from)
    slide()
  }

  function slide(dx = 0, dy = 0) {
    const { card, from, cards, step, travel, origin, min, max, to } = grip
    const x = Math.max(-travel - origin, Math.min(travel - origin, dx))
    const y = Math.max(min, Math.min(max, min * 0.72 + dy * 0.44))
    const slot = dx / step + from
    const next = Math.abs(slot - to) > 0.59 ? Math.max(0, Math.min(count - 1, Math.round(slot))) : to
    card.style.translate = x + 'px ' + y + 'px'
    card.style.setProperty('--bank', Math.max(-4, Math.min(4, grip.point * 6 - dx / step)) + 'deg')
    if (next !== to) {
      cards.forEach((c, i) => {
        if (c === card) return
        const dir = i > from && i <= next ? -1 : i < from && i >= next ? 1 : 0
        c.style.translate = dir ? dir * step + 'px' : ''
      })
      sound('riffle', next)
      grip.to = next
    }
    // Repeat the rank above a thumb. Never announce a strategic hint.
    const position = next + 1 + ' of ' + count
    const name = 'Card ' + card.dataset.v + ' · '
    const hint =
      count === 1
        ? name + (press.id == null ? '↓ Put back' : 'Let go to put back')
        : press.id == null
          ? '← → Move · ↓ Place · ' + position
          : name + (next === from ? 'Slide to arrange' : 'Position ' + position)
    if (prompt.data !== hint) prompt.data = hint
  }

  function put(place) {
    if (!press) return
    clearTimeout(hold)
    listeners.abort()
    if (press.id != null && !place) suppress = true
    press = null
    if (!grip) return
    const { cards, card, from, to, step } = grip
    grip = null
    // A drop can land midway through the neighbours' slide. Continue from
    // the painted positions instead of jumping to the new layout first.
    const travel = reduce.matches
      ? null
      : cards.map((c) => getComputedStyle(c).translate.split(' ').map(parseFloat))
    const dest = place ? to : from
    if (dest !== from) {
      // Move the neighbours, keeping the held button connected and focused.
      if (dest > from) card.before(...cards.slice(from + 1, dest + 1))
      else card.after(...cards.slice(dest, from))
      fan([...row.children])
      remember()
    }
    row.classList.remove('arranging')
    card.classList.remove('raised', 'keyed')
    card.style.removeProperty('--bank')
    card.style.removeProperty('--enlarge')
    prompt.data = resting
    const after = [...row.children]
    cards.forEach((c, i) => {
      c.style.translate = ''
      if (!travel) return
      const x = (travel[i][0] || 0) + (i - after.indexOf(c)) * step
      const y = travel[i][1] || 0
      if (Math.abs(x) + Math.abs(y) >= 1)
        c.animate([{ translate: x + 'px ' + y + 'px' }, { translate: 'none' }], {
          duration: 175,
          easing: 'cubic-bezier(.19,.78,.26,1)',
        })
    })
    if (place) sound('settle', dest)
  }
  function cancel() {
    put(false)
  }
  function escape(e) {
    if (e.key !== 'Escape') return
    e.preventDefault()
    cancel()
  }

  row.onpointerdown = (e) => {
    if (e.button !== 0) return
    if (press) cancel()
    if (!e.isPrimary) return
    suppress = false
    const card = e.target.closest('button')
    if (card && !busy()) start(card, e)
  }
  row.onpointermove = (e) => {
    if (press?.id !== e.pointerId) return
    const dx = e.clientX - press.x,
      dy = e.clientY - press.y
    if (!grip && Math.hypot(dx, dy) >= 8) lift()
    if (grip) slide(dx, dy)
  }
  row.onpointerup = (e) => {
    if (press?.id !== e.pointerId) return
    row.onpointermove(e)
    put(true)
  }
  row.onpointercancel = row.onlostpointercapture = (e) => {
    if (press?.id === e.pointerId) cancel()
  }
  row.oncontextmenu = (e) => {
    if (press) e.preventDefault()
  }
  row.onclick = (e) => {
    if ((suppress && (e.detail || e.pointerType)) || press?.id != null) {
      e.preventDefault()
      e.stopPropagation()
    } else if (press) cancel()
  }
  row.onfocusout = () => {
    if (press?.id == null) cancel()
  }
  row.onkeydown = (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || busy()) return
    if (e.key === 'ArrowUp') {
      if (!press) start(e.target)
    } else if (!grip || press.id != null) return
    else if (e.key === 'ArrowDown') put(true)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const next = grip.to + (e.key === 'ArrowLeft' ? -1 : 1)
      if (next >= 0 && next < count) slide((next - grip.from) * grip.step)
    } else return
    e.preventDefault()
  }
  return cancel
}
