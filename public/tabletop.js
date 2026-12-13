import { dieFaces, courseMoves } from './rolling.js'
// Live table finishing pass. The legal buttons, HUD, clock and actions all come
// from matchView's private server projection. Artwork can fail independently.
import { cellName } from './patterns.js'
import { card, sharedPick, trio } from './scoring.js'

// Serve the same transparent piece in the doorway and on the actual
// board. CSS sizes the artwork, so swapping density never moves a control.
export function tableImage(name, kind = '') {
  const full = '/materials/' + name + '.webp'
  const compact = '/materials/compact/' + name + '.webp'
  let variants = ''
  if (name === 'diadem') {
    // The narrow layout uses at most 156 CSS pixels of painted crown,
    // fitting two device pixels per CSS pixel in the 312px plate.
    variants =
      ' sizes="(max-width: 480px) and (max-height: 940px) 156px, ' +
      '(max-aspect-ratio: 5/4) and (min-height: 1920px) 624px, 312px"' +
      ' srcset="' +
      compact +
      ' 312w, ' +
      full +
      ' 624w"'
  } else if (['timekeeper', 'balance', 'stakes'].includes(name)) {
    variants = ' srcset="' + compact + ' 1x, ' + full + ' 2x"'
  }
  return '<img alt=""' + (kind ? ' class="' + kind + '"' : '') + variants + ' src="' + full + '">'
}

const faces = '⚀⚁⚂⚃⚄⚅'
const symbols = { '☀': 'amber', '♦': 'jade', '●': 'onyx' }
const boardKinds = {
  lattice: ['mill', 'goats'],
  country: ['garden', 'walls', 'trail', 'orbit', 'ledger'],
  lineGame: ['five', 'blind', 'stack'],
  passage: ['tour', 'cube', 'maze', 'path', 'route'],
  starmap: ['constellation', 'hunt'],
  question: [
    'sum',
    'word',
    'cubes',
    'magic',
    'mirror',
    'difference',
    'rect',
    'pyramid',
    'tower',
    'bingo',
    'seven',
  ],
}
const kinds = new Map(Object.entries(boardKinds).flatMap(([k, ids]) => ids.map((id) => [id, k])))

function part(tag, kind, value) {
  const el = document.createElement(tag)
  el.className = kind
  if (value != null) el.textContent = value
  return el
}
function shape(tag, attributes) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attributes)) e.setAttribute(key, value)
  return e
}
// Etch the same vector path on questions, face-up pieces and answers. Use
// the original value as the action ID, regardless of the local emoji font.
const emblems = new Map([
  [
    '♠',
    [
      'Spade',
      'M12 1C9 6 2 8 2 14a5 5 0 0 0 9 3Q11 21 8 23H16Q13 21 13 17a5 5 0 0 0 9-3C22 8 15 6 12 1Z',
    ],
  ],
  ['◆', ['Diamond', 'M12 1 23 12 12 23 1 12Z']],
  ['♣', ['Club', 'M9 10a5 5 0 1 1 6 0A5 5 0 1 1 13 17Q13 21 16 23H8Q11 21 11 17A5 5 0 1 1 9 10Z']],
  ['★', ['Star', 'M12 1 15 8 23 9 17 14 19 22 12 18 5 22 7 14 1 9 9 8Z']],
  [
    '☀',
    [
      'Sun',
      'M12 0 14 5 20.5 3.5 19 10 24 12 19 14 20.5 20.5 14 19 12 24 10 19 3.5 20.5 5 14 0 12 5 10 3.5 3.5 10 5Z M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0Z',
    ],
  ],
  ['☽', ['Moon', 'M5 2A10.3 10.3 0 1 1 5 22Q22 12 5 2Z']],
  ['✚', ['Cross', 'M9 2H15V9H22V15H15V22H9V15H2V9H9Z']],
  ['▲', ['Triangle', 'M12 2 23 21H1Z']],
])
function stamp(el, value, prefix = '') {
  const mark = emblems.get(value)
  if (!mark) return
  const [name, d] = mark
  const svg = shape('svg', { viewBox: '0 0 24 24', class: 'imprint', 'aria-hidden': true })
  svg.append(shape('path', { d, fill: 'currentColor', 'fill-rule': 'evenodd' }))
  el.setAttribute('aria-label', prefix + name)
  const label = el.querySelector('small')
  el.replaceChildren(svg)
  if (label) el.prepend(label)
}
function prop(name, kind = 'prop') {
  const el = part('img', kind)
  el.alt = ''
  el.onerror = () => el.remove()
  el.src = '/materials/table/' + name + '.webp'
  return el
}
// Keep a glyph or the previous ink in place until an image has loaded.
function substitute(el, name) {
  const img = prop(name)
  img.onload = () => el.classList.add('engraved')
  el.append(img)
}
function die(el, n, actionFace) {
  const holder = part('span', 'pip-die')
  // Only an integer 1..6 enters the static pip template.
  holder.innerHTML = actionFace({ kind: 'die', label: faces[n - 1] })
  el.replaceChildren(holder)
}
function instrument(felt, name) {
  if (felt.querySelector('.instrument')) return
  felt.querySelector('.hint')?.before(prop(name, 'instrument'))
}
function stone(black) {
  return part('i', black ? 'stone black' : 'stone')
}
function winningRoute(m, n, cells) {
  if (!m.over || !(m.winner >= 0)) return
  const k = m.cells.findIndex((c) => c.lit)
  if (k < 0) return
  const own = ['○', '●'][m.winner]
  const x = k % n,
    y = Math.floor(k / n)
  for (const [dx, dy] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    const route = [k]
    for (const sign of [-1, 1]) {
      for (
        let xx = x + dx * sign, yy = y + dy * sign;
        xx >= 0 && xx < n && yy >= 0 && yy < n;
        xx += dx * sign, yy += dy * sign
      ) {
        if (!String(m.cells[yy * n + xx].text).startsWith(own)) break
        route.push(yy * n + xx)
      }
    }
    if (route.length >= (m.id === 'stack' ? 4 : 5))
      route.forEach((k) => cells[k].classList.add('connected'))
  }
}

// Use the values sent by the game engine and align every total with its line.
function totals(m, grid) {
  const fields = m.totals
  const hint = grid.parentElement.querySelector('.hint')
  const legend = grid.parentElement.querySelector('p')
  if (!legend || !hint || fields?.length !== 16) return
  hint.textContent = m.cells.some((c) => c.lit)
    ? 'Select a second tile to swap'
    : 'Swap tiles to make each line total 175'
  legend.textContent = 'Diagonals'
  for (const [i, side] of ['left', 'right'].entries()) {
    const diagonal = part('span', 'diagonal ' + side, fields[14 + i])
    diagonal.setAttribute('aria-label', 'From top ' + side + ': ' + fields[14 + i])
    if (fields[14 + i] === 175) diagonal.classList.add('balanced')
    legend.append(diagonal)
  }
  const status = grid.parentElement.querySelector('.score .rival span')
  if (status) status.textContent = 'Balanced lines'
  fields.slice(0, 14).forEach((v, i) => {
    const label = part(
      'span',
      'sum-mark ' + (i < 7 ? 'row-sum' : 'col-sum') + (v === 175 ? ' balanced' : ''),
      v,
    )
    label.style.setProperty('--slot', i % 7)
    label.setAttribute('aria-label', (i < 7 ? 'Row ' : 'Column ') + ((i % 7) + 1) + ' totals ' + v)
    grid.append(label)
  })
}

// Each stack has one shaded block per level and a separate, high contrast
// count. Zero stays visible, even though its plinth carries no blocks.
function quarry(el, height) {
  const blocks = part('span', 'quarry')
  blocks.setAttribute('aria-hidden', 'true')
  for (let level = 0; level < height; level++) {
    const block = part('i', '')
    block.style.setProperty('--level', level)
    blocks.append(block)
  }
  el.replaceChildren(blocks, part('b', '', height))
  el.classList.toggle('bare', height === 0)
}
function arithmetic(grid, m) {
  const felt = grid.parentElement
  const hint = felt.querySelector('.hint')
  if (m.id === 'pyramid') {
    const links = shape('svg', { viewBox: '0 0 7 4', class: 'joints', 'aria-hidden': true })
    for (const [k, c] of m.cells.entries()) {
      if (!c.text || k >= 21) continue
      const x = (k % 7) + 0.5,
        y = Math.floor(k / 7) + 1
      links.append(shape('path', { d: 'M' + x + ' ' + (y - 0.5) + 'V' + y + 'm-1 .5v-.5h2v.5' }))
    }
    grid.prepend(links)
  }
  if (m.id === 'word') grid.style.setProperty('--n', 6)
  if (hint && m.id === 'magic') hint.textContent = 'Make every line total 15'
  if (hint && m.id === 'pyramid') hint.textContent = 'Add each pair to find the stone above'
  if (hint && m.id === 'tower') hint.textContent = 'Calculate from the bottom up'
}
// In alternating games the first medallion is always the local seat,
// which need not own the light stones. Keep the pieces and score in sync.
function pieceScores(felt, m) {
  const goats = m.id === 'goats'
  const lattice = kinds.get(m.id) === 'lattice'
  if (!lattice && kinds.get(m.id) !== 'lineGame') return
  const hint = felt.querySelector('.hint')
  if (
    hint &&
    m.play &&
    m.reserve?.[m.seat] &&
    m.hint.endsWith('Place from reserve (' + m.reserve[m.seat] + ')')
  ) {
    hint.textContent = goats ? 'Place a goat' : 'Place a ' + (m.seat ? 'black' : 'white') + ' stone'
  }
  felt.querySelectorAll('.score .rival').forEach((player, k) => {
    const seat = k ? 1 - m.seat : m.seat
    const score = player.querySelector('strong')
    const shade = seat ? 'ebony' : 'ivory'
    player.classList.add('piece-score', shade)
    const captured = goats && seat === 1
    const side = goats ? (seat ? 'Tigers' : 'Goats') : seat ? 'Black' : 'White'
    const unit = captured ? ' captured' : lattice ? ' on board' : ' longest line'
    const label = side + ', ' + m.score[seat] + unit
    score.setAttribute('aria-label', label)
    player.title = label
    if (!lattice || !Array.isArray(m.reserve)) return
    const capacity = goats ? (captured ? 5 : 20) : 9
    const count = captured ? m.score[seat] : m.reserve[seat]
    if (!Number.isInteger(count) || count < 0 || count > capacity) return
    const text = captured ? count + '/5 caught' : count + ' in reserve'
    const name = player.querySelector('span')
    const holder = part('div', 'piece-count')
    name.replaceWith(holder)
    holder.append(name, part('small', '', text))
    player.title += ', ' + text

    // At a full table, lay out reserves beside the board. Smaller screens
    // use only the live counts. Empty sockets stay visible as pieces leave.
    const rack = part('div', 'stock-tray ' + (k ? 'far' : 'near') + (goats ? ' pasture' : ''))
    rack.setAttribute('aria-hidden', 'true')
    for (let j = 0; j < capacity; j++) {
      const well = part('i', 'stock-well')
      if (j < count) well.append(goats ? prop('pawn') : stone(seat))
      rack.append(well)
    }
    felt.append(rack)
  })
}
// The light die is always local. Show both sets of public bearings
// even while a sealed player waits for the other roll.
function showCourse(grid, m, previous, actionFace) {
  const { at, dice, gold } = m.course
  const header = grid.parentElement.querySelector('.hint')
  const labels = ['You', 'Rival']
  const sides = dice.map(dieFaces)
  if (header) {
    header.replaceChildren()
    header.classList.add('bearings')
    header.setAttribute('aria-label', m.hint)
    for (const label of ['', 'Top', 'North', 'East']) {
      const heading = part('span', 'bearing-label', label)
      if (label) heading.dataset.short = label[0]
      header.append(heading)
    }
    for (const i of [0, 1]) {
      header.append(part('span', i ? 'other-die' : 'your-die', labels[i]))
      for (const n of sides[i]) header.append(part('b', '', n))
    }
  }
  const approach = courseMoves(m.course, 1).map((x) => x.at)
  return (el, k, valid) => {
    let name = ''
    if (gold.includes(k)) el.classList.add('double')
    if (at.includes(k)) {
      const pair = at[0] === at[1]
      el.classList.add('course-dice')
      if (pair) el.classList.add('together')
      el.replaceChildren()
      const names = []
      for (const i of [0, 1]) {
        if (at[i] !== k) continue
        const holder = part('span', 'pip-die ' + (i ? 'dark-die' : 'light-die'))
        holder.innerHTML = actionFace({ kind: 'die', label: faces[sides[i][0] - 1] })
        names.push((i ? 'Rival' : 'Your') + ' die, top ' + sides[i][0])
        const from = previous?.cells?.findIndex((t) => t && faces.includes(t[i])) ?? -1
        if ((k === from + 1 || k === from + 5) && from >= 0)
          holder.classList.add(k === from + 1 ? 'roll-east' : 'roll-south')
        el.append(holder)
      }
      return names.join('. ') + (gold.includes(k) ? '. Double score' : '')
    }
    if (valid) {
      el.replaceChildren()
      const right = k === at[0] + 1
      el.dataset.direction = right ? '→' : '↓'
      name = right ? 'Roll right' : 'Roll down'
      if (approach.includes(k)) {
        el.classList.add('meeting')
        el.append(part('span', 'meeting-dot'))
        name += ', rival can meet you'
      }
    }
    if (gold.includes(k)) name += name ? ', double score' : 'Double score'
    return name
  }
}

function board(grid, m, actionFace, previous) {
  pieceScores(grid.parentElement, m)
  const { id, cols: n } = m
  const kind = kinds.get(id)
  if (kind) grid.classList.add(kind)
  // In a short landscape viewport keep the full-height board in the middle.
  if (!m.over && !['bingo', 'flags', 'word', 'scale'].includes(id))
    grid.closest('.inlaid')?.classList.add('board-layout')
  const cells = Array.from(grid.querySelectorAll('.cell'))
  const course = m.course ? showCourse(grid, m, previous, actionFace) : null
  const dicePos = id === 'cube' ? m.cells.findIndex((c) => c.text && faces.includes(c.text)) : -1
  const loneMove = id === 'tour' && m.cells.every((c) => !c.text)
  for (const [k, el] of cells.entries()) {
    const entry = m.cells[k]
    const text = String(entry.text ?? '')
    const valid = !el.disabled
    let name = ''
    if (
      previous?.cells &&
      entry.text !== previous.cells[k] &&
      (!kind || kind !== 'question' || id === 'seven' || id === 'bingo')
    )
      el.classList.add('placed')
    if (kind === 'passage' || kind === 'country' || kind === 'starmap') {
      if (((k % n) + Math.floor(k / n)) % 2 === 1) el.classList.add('alternate')
      if (
        valid &&
        id !== 'hunt' &&
        !loneMove &&
        !['garden', 'walls', 'orbit', 'trail', 'ledger'].includes(id)
      )
        el.classList.add('destination')
      if (text === '×') el.classList.add('blocked')
      if (id === 'tour' && text) el.classList.add('visited')
      if (text === '⚑' || (text === '★' && id === 'route')) el.classList.add('goal')
      if (text === '♟') {
        name = 'Pawn'
        substitute(el, 'pawn')
      }
      if (k === dicePos && m.faces) {
        name = 'Top ' + m.faces[0]
        die(el, m.faces[0], actionFace)
      }
      if (course) name = course(el, k, valid)
      else if (id === 'cube' && valid) {
        // Direction only. Players still work out which face will land up.
        el.dataset.direction = k === dicePos + 1 ? '→' : '↓'
        name = k === dicePos + 1 ? 'Roll right' : 'Roll down'
      }
      if (id === 'hunt' && text === '✹') {
        name = 'Lantern'
        substitute(el, 'lantern')
      }
      if (id === 'hunt' && text && text !== '✹') {
        el.classList.add('surveyed')
        name = 'Distance ' + text
      }
      if (id === 'constellation' && (text === '☽' || text === '☀')) {
        name = text === '☀' ? 'Sun' : 'Moon'
        substitute(el, text === '☀' ? 'sun' : 'moon')
      }
    }
    if (kind === 'lattice') {
      if (text === '·') {
        el.classList.add('well')
        name = 'Intersection'
      } else if (text === '♜' || text === '♙') {
        name = text === '♜' ? 'Tiger' : 'Goat'
        substitute(el, text === '♜' ? 'rook' : 'pawn')
      }
    }
    if (kind === 'lineGame') {
      if (id === 'stack' && text) {
        const top = stone(text[0] === '●')
        top.textContent = text[1]
        el.replaceChildren(top)
        el.dataset.height = text[1]
        name = (text[0] === '○' ? 'Ivory' : 'Dark') + ' stack of ' + text[1]
        if (text[1] === '3') name += ', locked'
        if (!m.over && m.stackGuard && entry.lit && text[1] === '2') {
          el.classList.add('guarded')
          name += ', protected for one reply'
        }
      }
      if (id === 'blind' && /[◆✦✤✧]/.test(text)) el.classList.add('sigil')
    }
    if (id === 'sow' && text) {
      name = text + (text === '1' ? ' seed' : ' seeds')
      el.classList.add('seedbed')
      const seeds = part('span', 'grain')
      for (let i = 0; i < Number(text); i++) {
        const seed = part('i', '')
        seed.style.setProperty('--around', i / Number(text) + 'turn')
        seeds.append(seed)
      }
      el.append(seeds)
    }
    if (id === 'fence') {
      if (text === '•') el.classList.add('nail')
      if (text === '' || text === '━' || text === '┃') {
        const across = Math.floor(k / n) % 2 === 0
        el.classList.add('bar', across ? 'across' : 'down')
        if (text) el.classList.add('drawn')
        name = (across ? 'Horizontal' : 'Vertical') + ' edge' + (text ? ', drawn' : '')
      }
    }
    if (kind === 'question') {
      if (!text) el.classList.add('void')
      if (text === '?') el.classList.add('unknown')
      if (id === 'cubes') quarry(el, Number(text))
      if (id === 'mirror' && k % n === 0) el.dataset.row = 1 + Math.floor(k / n)
    }
    if (['mirror', 'difference', 'pairs'].includes(id)) stamp(el, text, cellName(k, n) + ' ')
    if (id === 'pairs' && text === '✧') {
      name = 'Face down'
      el.classList.add('face-down')
    }
    if (text === '○' || text === '●') name = text === '○' ? 'Ivory stone' : 'Dark stone'
    if (id === 'relay' || id === 'eclipse') {
      if (text === '☀') stamp(el, text)
      name = text === '☀' ? 'Lit' : 'Unlit'
      el.setAttribute('aria-pressed', String(text === '☀'))
    }
    if (id === 'seven' && valid) {
      name = 'Tile ' + text
      el.setAttribute('aria-pressed', String(!!entry.lit))
    }
    if (!name && !text && valid) name = 'Empty'
    if (name) el.setAttribute('aria-label', cellName(k, n) + ' ' + name)
  }
  if (kind === 'lineGame') {
    winningRoute(m, n, cells)
    axes(grid, n, cells)
  }
  if (kind === 'question') arithmetic(grid, m)
  if (!course && ['cube', 'path', 'maze', 'goats'].includes(id)) travel(m, previous, cells)
  if (id === 'seven') totals(m, grid)
  if (id === 'hunt' && !m.over) {
    const hint = grid.parentElement.querySelector('.hint')
    if (hint) hint.prepend(prop('lantern', 'miniature'))
  }
  if (kind === 'country' && cells.some((el) => el.disabled && /^\d+$/.test(el.textContent)))
    grid.classList.add('restricted')
  if (id === 'sow') grid.append(part('i', 'clockwise', '↻'))
  if (id === 'relay' || id === 'eclipse') lightPreview(grid, n, cells)
  if (n >= 7 || kind === 'lattice' || id === 'stack') aim(grid, n, cells)
}

// Map the public move log onto both edges without taking any space from a
// legal target. Labels live outside the numbered grid tracks.
function axes(grid, n, cells) {
  const row = [],
    col = []
  for (let i = 0; i < n; i++) {
    row.push(part('span', 'axis along-y', i + 1))
    col.push(part('span', 'axis along-x', String.fromCharCode(65 + i)))
    for (const el of [row[i], col[i]]) {
      el.style.setProperty('--index', i)
      el.setAttribute('aria-hidden', 'true')
      grid.append(el)
    }
  }
  let active = []
  function clear() {
    for (const el of active) el.classList.remove('aimed')
    active = []
  }
  function mark(event) {
    clear()
    const k = cells.indexOf(event.target.closest('.cell'))
    if (k < 0) return
    active = [row[Math.floor(k / n)], col[k % n]]
    for (const el of active) el.classList.add('aimed')
  }
  grid.addEventListener('pointerover', mark)
  grid.addEventListener('pointerleave', clear)
  grid.addEventListener('focusin', mark)
  grid.addEventListener('focusout', clear)
}

// Only animate a travel arc when a single public piece actually moved.
// Never infer ownership behind a blind sigil or tween a whole fresh round.
function travel(m, previous, cells) {
  if (!previous?.cells || previous.cells.length !== m.cells.length) return
  const n = m.cols
  const movable = (t) =>
    m.id === 'cube' ? (t && faces.includes(t) ? 'die' : '') : /^[♙♜♟]$/.test(t) ? t : ''
  const src = [],
    dst = []
  for (const [k, c] of m.cells.entries()) {
    const start = movable(previous.cells[k]),
      end = movable(c.text)
    if (start === end) continue
    if (start) src.push([k, start])
    if (end) dst.push([k, end])
  }
  if (dst.length !== 1) return
  const [to, kind] = dst[0]
  const origin = src.filter(([, piece]) => kind === piece)
  if (origin.length !== 1) return
  const from = origin[0][0]
  const x = (from % n) - (to % n),
    y = Math.floor(from / n) - Math.floor(to / n)
  if (Math.max(Math.abs(x), Math.abs(y)) > (m.id === 'goats' ? 2 : 1)) return
  const target = cells[to]
  target.classList.add('travels')
  target.style.setProperty('--dx', x)
  target.style.setProperty('--dy', y)
}

// A light press toggles the same cross for both games. Mark it on focus too.
function lightPreview(grid, n, cells) {
  function show(e) {
    const k = cells.indexOf(e.target.closest('.cell:not(:disabled)'))
    for (const [j, cell] of cells.entries()) {
      const d = Math.abs((j % n) - (k % n)) + Math.abs(Math.floor(j / n) - Math.floor(k / n))
      cell.classList.toggle('affected', k >= 0 && d === 1)
    }
  }
  function clear() {
    for (const cell of cells) cell.classList.remove('affected')
  }
  grid.addEventListener('pointerover', show)
  grid.addEventListener('pointerleave', clear)
  grid.addEventListener('focusin', show)
  grid.addEventListener('focusout', clear)
}

// Lift a coordinate just above a finger without intercepting the native click.
function aim(grid, n, cells) {
  const felt = grid.parentElement
  const label = part('span', 'aim')
  label.setAttribute('aria-hidden', 'true')
  const hide = () => label.remove()
  grid.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.button !== 0) return
    const k = cells.indexOf(e.target.closest('.cell:not(:disabled)'))
    if (k < 0) return
    const rect = cells[k].getBoundingClientRect(),
      area = felt.getBoundingClientRect()
    label.textContent = cellName(k, n)
    label.style.left = rect.left + rect.width / 2 - area.left + 'px'
    label.style.top = Math.max(35, rect.top - area.top - 18) + 'px'
    felt.append(label)
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave'])
    grid.addEventListener(event, hide)
}

function strips(felt, m, actionFace) {
  const { id } = m
  const row = felt.querySelector('.strip')
  if (!row) return
  const chips = Array.from(row.querySelectorAll('.chip'))
  if (id === 'gems') {
    let current
    for (const [j, chip] of chips.entries()) {
      const name = symbols[m.strip[j]?.text]
      if (!name) continue
      if (m.strip[j].lit) current = name
      chip.setAttribute('aria-label', name + (m.strip[j].done ? ', sold' : ''))
      substitute(chip, name)
    }
    if (current && !m.over) {
      instrument(felt, current)
      const hint = felt.querySelector('.hint')
      if (hint) {
        const matches = m.holdings
        if (matches?.length === 3) {
          hint.textContent = current[0].toUpperCase() + current.slice(1)
          const holdings = part('span', 'collection')
          const names = ['Amber', 'Jade', 'Onyx']
          matches.forEach((v, i) => holdings.append(part('span', '', names[i] + ' ' + v)))
          hint.append(holdings)
        }
      }
    }
  }
  if (id === 'bound') {
    for (const chip of chips) {
      chip.dataset.color = chip.textContent[0]
    }
    const hint = felt.querySelector('.hint')
    if (hint && m.holdings?.length === 3) {
      const cache = part('span', 'collection')
      for (const [i, v] of m.holdings.entries()) {
        const piece = part('span', '', ['Red', 'Blue', 'Yellow'][i] + ' ')
        piece.dataset.color = 'RBY'[i]
        piece.append(part('b', '', v))
        cache.append(piece)
      }
      hint.replaceChildren(cache)
    }
  }
  if (id === 'doubt' || id === 'race') {
    row.classList.add('rolls')
    for (const chip of chips) {
      const n = Number(chip.textContent)
      if (Number.isInteger(n) && n > 0 && n <= 6) die(chip, n, actionFace)
    }
  }
  if (id === 'doubt' || id === 'claim') {
    const label =
      id === 'doubt' ? 'Your dice' : chips[0]?.textContent === '?' ? 'Hidden card' : 'Your card'
    row.prepend(part('span', 'private-label', label))
    const hint = felt.querySelector('.hint')
    if (m.play && hint?.textContent === 'No claim yet')
      hint.textContent = id === 'doubt' ? 'Claim a count × face' : 'Claim your value or higher'
  }
  if (id === 'river' || id === 'memory')
    for (const rank of row.querySelectorAll('.shared-card b')) {
      if (rank.textContent === 'T') rank.textContent = '10'
    }
  if (['twenty', 'draw', 'race', 'risk'].includes(id) && chips.length > 5) row.classList.add('packed')
  if (['lock', 'cipher', 'order'].includes(id)) {
    const cursor = chips.find((chip) => chip.textContent === '·')
    if (cursor && !m.over && m.play) cursor.classList.add('next')
  }
}

// The large rank in the centre survives tiny screens. Traditional corner
// indices and multi-pip faces take over only when the card itself is wide.
function indexCard(el, label) {
  const match = /^(10|[1-9ATJQK])([♠♣♥♦◆])$/.exec(label)
  if (!match) return
  const rank = match[1] === 'T' ? '10' : match[1]
  const suit = match[2]
  const index = part('span', 'card-index')
  index.append(part('b', '', rank), part('span', '', suit))
  el.setAttribute(
    'aria-label',
    rank + ' ' + { '♠': 'spades', '♣': 'clubs', '♥': 'hearts', '♦': 'diamonds', '◆': 'weight' }[suit],
  )
  el.classList.add('indexed')
  if (!el.querySelector('.rank')) el.replaceChildren()
  if (match[1] === 'T')
    for (const value of el.querySelectorAll('.rank, .single')) value.textContent = rank + suit
  el.append(index)
}

function validThrow(values) {
  return (
    Array.isArray(values) &&
    values.length === 3 &&
    values.every((d) => Number.isInteger(d) && d >= 1 && d <= 6)
  )
}
function throwClass(values) {
  const score = trio(values)
  const type = score >= 90 ? 'Triple' : score >= 60 ? 'Straight' : score >= 30 ? 'Pair' : 'High'
  return type + ' · ' + values.reduce((sum, d) => sum + d, 0)
}
// Discarded dice never enter the other seat’s projection. The same physical
// trio shows a committed hand while waiting and the last public showdown.
function throwRow(values, caption, actionFace) {
  const group = part('div', 'throw-row')
  const rack = part('div', 'throw-dice')
  for (const value of values) {
    const place = part('div', 'throw-place')
    die(place, value, actionFace)
    rack.append(place)
  }
  const label = part('div', 'throw-caption')
  label.append(part('div', 'throw-name', caption))
  group.append(label, rack, part('div', 'throw-class', throwClass(values)))
  return group
}
function lastThrow(closing, m, actionFace) {
  if (m.id !== 'dice' || m.trios?.length !== 2 || !m.trios.every(validThrow)) return false
  const round = part('div', 'last-throw')
  const scores = m.trios.map(trio)
  for (const p of [m.seat, 1 - m.seat]) {
    const name = p === m.seat ? 'You' : m.names[p]
    const row = throwRow(m.trios[p], name, actionFace)
    if (scores[p] > scores[1 - p]) {
      row.classList.add('took-point')
      const badge = part('b', 'throw-earned', '+1')
      badge.setAttribute('aria-label', 'One point')
      row.querySelector('.throw-caption').append(badge)
    }
    round.append(row)
  }
  const title = scores[0] === scores[1] ? 'Last throw · Tie' : 'Last throw'
  closing.append(part('small', '', title), round)
  return true
}
function waiting(felt, m, actionFace) {
  const back = felt.querySelector('.hand .reverse')
  if (!back) return
  const rack = back.parentElement
  if (m.sealedLabel == null) {
    // Claimants and dice players already have their private pieces on display.
    if (felt.querySelector('.strip') || m.id === 'oracle') rack.remove()
    return
  }
  const label = String(m.sealedLabel)
  rack.classList.add('sealed-rack')
  if (m.id === 'dice' && label.length === 1 && faces.includes(label)) {
    back.className = 'kept-face'
    die(back, faces.indexOf(label) + 1, actionFace)
    if (validThrow(m.kept)) {
      rack.classList.add('keep-throw')
      const held = throwRow(m.kept, 'Kept', actionFace)
      held.querySelector('.throw-class').remove()
      const dropped = part('div', 'throw-row')
      dropped.append(part('div', 'throw-name', 'Discarded'), back)
      rack.replaceChildren(held, dropped)
    }
  } else if (['stairs', 'river', 'weights'].includes(m.id)) {
    back.className = 'card' + (/[♦♥]/.test(label) ? ' red' : '')
    indexCard(back, label)
  } else {
    back.className = 'sealed-token'
    back.replaceChildren(part('span', '', label), part('small', '', 'Sealed'))
    if (m.id === 'veil' || m.id === 'stock') {
      const name = label.toLowerCase()
      if (['sun', 'moon', 'star', 'tea', 'silk', 'salt'].includes(name)) {
        const art = prop(name, 'kept-seal')
        art.alt = label + ' sealed'
        if (m.market) {
          const value = m.market.prices[m.sealed]
          back.replaceChildren(
            art,
            part('span', '', label + ' · ' + value),
            part('small', '', value === 2 && m.market.warrants[m.seat] ? 'Warrant sealed' : 'Sealed'),
          )
        } else art.onload = () => back.replaceWith(art)
      }
    }
  }
}
function oracle(felt, buttons) {
  const hint = felt.querySelector('.hint')
  if (hint) hint.prepend(prop('orb', 'miniature'))
  if (!buttons.length) return
  // Leave eliminated numbers face down in their original places. Only the
  // server's remaining choices are buttons and they keep their original IDs.
  const rack = buttons[0].parentElement
  const clues = part('div', 'questions')
  const guesses = part('div', 'numbers')
  clues.setAttribute('role', 'group')
  clues.setAttribute('aria-label', 'Ask a private question')
  guesses.setAttribute('role', 'group')
  guesses.setAttribute('aria-label', 'Guess their number')
  const legal = new Map()
  for (const b of buttons) {
    if (b.dataset.v.startsWith('q')) {
      clues.append(b)
      b.setAttribute('aria-label', 'Ask ' + b.textContent)
    } else {
      legal.set(b.dataset.v, b)
      b.setAttribute('aria-label', 'Guess ' + b.textContent)
    }
  }
  for (let i = 1; i <= 24; i++) {
    const b = legal.get(String(i))
    if (b) guesses.append(b)
    else {
      const gone = part('span', 'gone', i)
      gone.setAttribute('aria-hidden', 'true')
      guesses.append(gone)
    }
  }
  rack.append(clues, guesses)
}
function predictions(felt, m, buttons) {
  const hint = felt.querySelector('.hint')
  if (hint && Number.isInteger(m.dealer)) {
    const dealer = part('span', 'dealer', m.dealer)
    dealer.setAttribute('aria-label', 'Dealer shows ' + m.dealer)
    hint.replaceChildren(
      dealer,
      part('span', '', m.play ? 'Will their card be higher or lower?' : 'Dealer’s card'),
    )
  }
  if (!buttons.length) return
  const rack = buttons[0].parentElement
  const wagers = new Map()
  for (const button of buttons) {
    const [number, direction] = button.textContent.trim().split(/\s+/)
    if (!wagers.has(number)) wagers.set(number, part('span', 'wager'))
    button.dataset.wager = direction
    button.setAttribute(
      'aria-label',
      'Play ' + number + ', predict ' + (direction === '↑' ? 'higher' : 'lower'),
    )
    button.replaceChildren(part('b', '', number), part('span', '', direction))
    const pair = wagers.get(number)
    if (direction === '↑') pair.prepend(button)
    else pair.append(button)
  }
  rack.append(...wagers.values())
}
function formula(felt, m, buttons) {
  if (!buttons.length) return
  const rack = buttons[0].parentElement
  if (m.turn === -1) {
    rack.classList.add('formula-offers')
    const strip = felt.querySelector('.strip')
    strip?.prepend(part('span', 'formula-private', 'Your digits'))
    for (const button of buttons) {
      const digit = button.dataset.v.at(-1)
      button.setAttribute('aria-label', 'Claim two ' + digit + 's')
      button.replaceChildren(part('span', '', digit), part('span', '', digit))
    }
    rack.before(part('p', 'operation', 'Pick one pair. Matching claims cancel.'))
    return
  }
  const digits = buttons.every((b) => /^\d+$/.test(b.dataset.v))
  rack.classList.add(digits ? 'digits' : 'operators')
  if (digits) felt.querySelector('.strip')?.remove()
  const message = m.hint?.endsWith('0 of 3')
    ? 'Pair blocked. Use all three digits.'
    : m.hint?.endsWith('0 of 5')
      ? 'Pairs split. Choose a digit.'
      : digits
        ? 'Choose a digit'
        : buttons.some((b) => b.dataset.v === 'bank')
          ? 'Choose an operation or bank'
          : 'Choose an operation'
  rack.before(part('p', 'operation', message))
}
function drawAction(felt, m, buttons) {
  const name = { twenty: 'pack', draw: 'pack', race: 'shaker', risk: 'well' }[m.id]
  const roll = buttons.find((b) => b.dataset.v === 'roll')
  if (roll) {
    roll.classList.add('draw')
    roll.prepend(prop(name))
    const bank = buttons.find((b) => b.dataset.v === 'bank')
    if (bank) bank.prepend(part('span', 'coin'))
  } else instrument(felt, name)
  if (m.id === 'risk') {
    const gauge = part('div', 'exposure')
    gauge.setAttribute('aria-hidden', 'true')
    for (let k = 0; k < 8; k++) gauge.append(part('i', k <= (m.strip?.length || 0) ? 'full' : ''))
    felt.querySelector('.hint')?.after(gauge)
  }
}
// Numeric buttons can stand for a bid, a guess or one of several identical
// cards. Give them meaningful names without changing the visible layout.
function nameChoice(button, id, index, count) {
  const value = button.dataset.v
  if (!/^\d+$/.test(value)) return
  const text = button.textContent.trim()
  let label
  if (['bound', 'bid', 'gems', 'bingo', 'bells'].includes(id)) {
    const unit = id === 'bells' ? 'second' : 'coin'
    label = 'Bid ' + value + ' ' + unit + (value === '1' ? '' : 's')
  } else if (['lock', 'cipher', 'order'].includes(id)) label = 'Enter ' + text
  else if (id === 'claim') label = 'Claim ' + text
  else if (id === 'doubt') {
    const [n, face] = text.split(' × ')
    label = 'Claim ' + n + (n === '1' ? ' die' : ' dice') + ' showing ' + face
  } else if (id === 'formula') label = 'Play ' + text + ', card ' + (index + 1) + ' of ' + count
  else if (id === 'memory') label = 'Keep positions ' + text.replace(' + ', ' and ')
  else if (id === 'mirror') label = 'Row ' + text
  else if (kinds.get(id) === 'question' && /^\d+$/.test(text)) label = 'Answer ' + text
  if (label) button.setAttribute('aria-label', label)
}

// Only the final seal is a move. Keep a local draft across Rules and
// redraws, scoped to one seat and deal. Never put the hidden faces in DOM.
let memoryDraft
function pickPositions(rack, m) {
  const deal = [m.key, m.seat, m.round, m.rev].join('/')
  if (memoryDraft?.deal !== deal) memoryDraft = { deal, picks: [] }
  const { picks } = memoryDraft
  const legal = new Map(m.actions.map((a) => [a.id, a]))
  const seal = part('button', 'btn position-seal')
  seal.type = 'button'
  seal.setAttribute('aria-live', 'polite')
  const slots = Array.from({ length: 6 }, (_, k) => {
    const slot = part('button', 'position-card')
    slot.type = 'button'
    slot.dataset.memory = k + 1
    slot.setAttribute('aria-label', 'Position ' + (k + 1))
    slot.append(part('span', '', k + 1))
    slot.addEventListener('click', () => {
      if (seal.hasAttribute('aria-busy')) return
      const index = picks.indexOf(k)
      if (index !== -1) picks.splice(index, 1)
      else {
        if (picks.length === 2) picks.shift()
        picks.push(k)
      }
      update()
    })
    return slot
  })
  function update() {
    for (const [k, slot] of slots.entries()) slot.setAttribute('aria-pressed', picks.includes(k))
    const [a, b] = [...picks].sort((x, y) => x - y)
    const action = b != null && legal.get(String(10 * a + b))
    seal.disabled = !action
    seal.classList.toggle('primary', !!action)
    if (action) {
      seal.dataset.do = 'act'
      seal.dataset.v = action.id
      seal.textContent = 'Seal ' + (a + 1) + ' and ' + (b + 1)
    } else {
      delete seal.dataset.do
      delete seal.dataset.v
      seal.textContent = picks.length ? 'Choose one more' : 'Choose two cards'
    }
  }
  update()
  rack.classList.add('position-cards')
  rack.setAttribute('role', 'group')
  rack.setAttribute('aria-label', 'Face-down positions')
  rack.replaceChildren(...slots)
  rack.after(seal)
}

function hand(felt, m, actionFace) {
  const { id } = m
  if (id === 'recall' || (kinds.get(id) === 'question' && !['word', 'seven', 'bingo'].includes(id)))
    felt.classList.add('quiz')
  const buttons = Array.from(felt.querySelectorAll('.hand [data-do="act"]'))
  if (!m.play && !m.over) waiting(felt, m, actionFace)
  if (id === 'memory') {
    if (m.overlapLow && buttons.length) return pickPositions(buttons[0].parentElement, m)
    memoryDraft = undefined
    // Keep the position on the face until the player turns the cards over.
    for (const [k, c] of felt.querySelectorAll('.memorize .card').entries()) {
      const number = c.querySelector('small')
      indexCard(c, m.memorize[k])
      if (!c.classList.contains('indexed')) continue
      c.prepend(number)
      c.setAttribute('role', 'img')
      c.setAttribute('aria-label', 'Position ' + (k + 1) + ', ' + c.getAttribute('aria-label'))
    }
  }
  if (id === 'recall') {
    for (const [k, c] of felt.querySelectorAll('.memorize .card').entries()) {
      stamp(c, m.memorize[k], k + 1 + '. ')
    }
  }
  if (id === 'difference' || id === 'recall') {
    for (const button of buttons) stamp(button, button.dataset.v)
  }
  for (const [k, b] of buttons.entries()) {
    if (b.classList.contains('card')) indexCard(b, m.actions[k].label)
    else nameChoice(b, id, k, buttons.length)
  }
  if (id === 'dice') {
    buttons.forEach((b, i) => {
      const n = faces.indexOf(m.actions[i]?.label) + 1
      if (n > 0) b.setAttribute('aria-label', 'Discard die ' + (i + 1) + ', showing ' + n)
    })
  }
  if (id === 'veil' || id === 'stock') {
    for (const button of buttons) {
      const name = button.textContent.toLowerCase()
      if (['sun', 'moon', 'star', 'tea', 'silk', 'salt'].includes(name)) button.prepend(prop(name))
      if (m.market) {
        const value = m.market.prices[button.dataset.v]
        const backed = value === 2 && m.market.warrants[m.seat] > 0
        button.classList.add('quoted')
        button.append(
          part('strong', 'market-price', String(value)),
          part(
            'small',
            'market-term',
            backed
              ? 'Use warrant'
              : value === 9 && m.market.warrants[1 - m.seat]
                ? 'At risk'
                : value === 5
                  ? 'Beats 2'
                  : value === 2
                    ? 'No warrant'
                    : 'No catch',
          ),
        )
        button.setAttribute(
          'aria-label',
          name + ' at ' + value + (backed ? ', spends a warrant and takes eleven against nine' : ''),
        )
      }
    }
  }
  if (id === 'pact') {
    for (const button of buttons) {
      const share = button.dataset.v === '0'
      button.prepend(prop(share ? 'bond' : 'breach'))
      const terms = part('small', 'terms')
      terms.append(
        part('span', '', (share ? '+3' : '+5') + ' if they share'),
        part('span', '', (share ? '0' : '+1') + ' if they betray'),
      )
      button.append(terms)
    }
  }
  if (id === 'small') predictions(felt, m, buttons)
  if (id === 'oracle') oracle(felt, buttons)
  if (id === 'formula') formula(felt, m, buttons)
  if (id === 'doubt') {
    const first = buttons.find((b) => b.dataset.v !== 'check')
    if (first) first.style.setProperty('--begin', ((Number(first.dataset.v) - 1) % 6) + 1)
  }
  for (const button of buttons) {
    if (button.dataset.v === 'bank') button.classList.add('bank')
  }
  if (!m.over) {
    if (['race', 'risk', 'draw', 'twenty'].includes(id)) drawAction(felt, m, buttons)
    if (id === 'order' || id === 'cipher' || id === 'lock') instrument(felt, 'lock')
  }
}

// The dealer uses the empty ledger, yielding its place to the first real
// entry. These are mechanics only, never hints about a private hand.
const guidance = {
  five: 'Diagonals count. Scores show the longest line.',
  blind: 'Sigils hide who placed each stone.',
  stack: 'Cover rival stones up to three layers high.',
  garden: 'Each friendly tile sharing an edge adds 2.',
  walls: 'The highest free tile beside yours is blocked.',
  trail: 'Start anywhere. Then follow a shared edge.',
  orbit: 'Trap one rival between two of yours to steal it.',
  mill: 'Line up three stones to take a rival stone.',
  goats: 'Trap the tigers before they catch five goats.',
  tour: 'Move two squares, then one at a right angle.',
  stairs: 'Higher wins 2. One rank below wins 3 instead.',
  small: 'Play a number and predict their card for 2.',
  bid: 'Only the winning bidder pays. Ties cancel.',
  bells: 'Both spend their time, even on a tie.',
  bingo: 'Both pay. Completing a line adds 4.',
  gems: 'Each matching jewel you own adds 2.',
  pact: 'You can talk before you commit.',
  veil: 'The Keeper can tell the truth or bluff in chat.',
  weights: 'Heavier wins unless the sum goes over the limit.',
  stock: 'Pick the same firm and you split its value.',
  dice: 'Triples beat a run. A run beats a pair.',
  river: 'Keep two cards for your best five-card hand.',
  memory: 'Keep two from memory to add to the flop.',
  twenty: 'Going over 21 scores zero.',
  draw: 'A void costs all your unbanked points.',
  race: 'Roll a one and lose your unbanked points.',
  risk: 'Each draw adds one chance in eight of a loss.',
  claim: 'A caught bluff gives the challenger 6.',
  doubt: 'Count that face across both hands.',
  rect: 'Single squares and overlaps count.',
  cubes: 'Include every cube under the top layer.',
  sum: 'Diagonals count. Count each line just once.',
  pyramid: 'Add the two stones directly below each one.',
  tower: 'Apply each new floor to the running total.',
  magic: 'Each row, column and diagonal totals 15.',
  pairs: 'Match two tiles to take another turn.',
  cipher: 'Use four different digits. No repeats.',
  lock: 'Choose three digits. Repeats are allowed.',
  sow: 'Collect all the seeds in the last pit you reach.',
  hunt: 'Misses show distance in steps, no diagonals.',
  maze: 'Reach the flag before you run out of steps.',
  path: 'Extend the path to trap your opponent.',
  relay: 'Turn all lights off together. Presses flip a cross.',
  eclipse: 'Turn all lights off. Each press flips a cross.',
  seven: 'Choose two tiles to exchange them.',
  formula: 'Take a pair you want, or block one your rival needs.',
  oracle: 'Ask privately or guess their secret number.',
  order: 'Use 1 to 5 once each. Only exact spots count.',
  ledger: 'Stay at or below 25 after four picks.',
  cube: 'Roll right or down to score the new top face.',
  bound: 'Score twice your smallest set plus saved coins.',
  route: 'Land exactly on the star.',
  fence: 'Complete a square to take another turn.',
  constellation: 'Link both pairs without crossing paths.',
}

function dealer(root, felt, m, actionFace) {
  const ledger = root.querySelector('.seatBottom .logs')
  if (!ledger) return
  if (m.ruling?.overlapLow && ledger.firstElementChild) {
    const { gain, shown, round } = m.ruling
    const shared = sharedPick(...shown)
    const winner = gain[m.seat] ? 'You +1' : gain[1 - m.seat] ? 'Rival +1' : 'Tie'
    const why =
      winner === 'Tie'
        ? 'Equal hands'
        : shared == null
          ? 'High hand'
          : 'Low on ' + card(shared).replace(/^T/, '10')
    const line = ledger.firstElementChild
    line.textContent = 'R' + round + ' · ' + winner + ' · ' + why
    if (m.over) {
      const hand = (i) => shown[i].map((n) => card(n).replace(/^T/, '10')).join(' ')
      line.append(part('div', '', 'You ' + hand(m.seat) + ' · Rival ' + hand(1 - m.seat)))
    }
  }
  if (m.course && m.ruling && ledger.firstElementChild) {
    // Keep the most recent public reveal legible in the short phone rail.
    // A player who sealed early still sees the preceding result here.
    const { gain, shown, at, gold } = m.ruling
    const i = m.seat,
      j = 1 - i
    const amount = (k) => (gold.includes(at[k]) ? shown[k] + '×2' : gain[k])
    const you = 'You ' + shown[i] + ' · Rival ' + shown[j]
    ledger.firstElementChild.textContent =
      at[i] !== at[j]
        ? 'You +' + amount(i) + ' · Rival +' + amount(j)
        : shown[i] === shown[j]
          ? you + ' · Both +' + gain[i]
          : you + ' · ' + (gain[i] ? 'You take ' : 'Rival takes ') + (gain[i] || gain[j])
  }
  if (m.over) {
    // Only a plain scoring finish has a final scoring play. A timeout,
    // concession or special victory has its own reason in the heading.
    if (m.names.length !== 2 || m.summary !== m.score.join(' – ')) return
    const line = ledger.firstElementChild
    const controls = felt.querySelector('[data-do=dismiss]')?.parentElement
    if (!m.cols && line && controls) {
      const closing = part('div', 'last-play')
      if (lastThrow(closing, m, actionFace)) line.remove()
      else closing.append(part('small', '', 'Last play'), line)
      controls.before(closing)
    }
    return
  }

  const { id } = m
  const hint = felt.querySelector('.hint')
  if (hint && id === 'tour' && m.cells.every((c) => !c.text))
    hint.textContent = 'Choose a starting square'
  if (hint && (id === 'relay' || id === 'eclipse')) {
    const left = (id === 'relay' ? 18 : 15) - m.round + 1
    const lit = m.cells.filter((c) => c.text === '☀').length
    hint.textContent = lit + ' lit · ' + left + (left === 1 ? ' press left' : ' presses left')
  }
  if (m.play) {
    if (!ledger.childElementCount && guidance[id]) {
      let tip = guidance[id]
      if (m.overlapLow || (m.id === 'memory' && m.actions[0]?.id === 'turn'))
        tip = 'Same position? Weaker hand wins.'
      if (m.market) tip = 'A warrant on 2 takes all 11 against 9.'
      if (m.course) tip = 'Roll high alone. A dark dot marks a possible meeting. Low takes both.'
      if (id === 'bound' && m.splitLots)
        tip = 'High bid pays the gap. A tie splits the lot at your bid.'
      if (id === 'walls' && m.wallCredit) tip = 'The highest free neighbour scores for your rival.'
      if (id === 'formula' && m.turn !== -1) tip = 'Work left to right. Bank after three digits.'
      if (id === 'stack' && m.stackGuard)
        tip = 'A second layer is safe for one reply. A third locks it.'
      if (id === 'sow' && m.harvestPick)
        tip = 'Take the last pit. Lower score opens next round. Swap starters on ties.'
      const note = part('div', 'dealer-note', tip)
      note.setAttribute('role', 'note')
      note.setAttribute('aria-label', 'Dealer')
      ledger.append(note)
    }
    return
  }

  // A sealed or waiting player has no legal move. Preserve the private
  // information in the first part of the hint, never ask them to play twice.
  if (!hint) return
  if (id === 'veil' || id === 'oracle' || id === 'mill' || id === 'goats') {
    const split = m.hint?.lastIndexOf('·')
    if (split > 0 && hint.lastChild?.nodeType === Node.TEXT_NODE)
      hint.lastChild.data = m.hint.slice(0, split).trim()
  } else if (id === 'formula' && m.turn === -1) hint.textContent = m.hint.split('·')[0].trim()
  else if (id === 'dice') hint.textContent = validThrow(m.kept) ? throwClass(m.kept) : 'Discarded die'
  else if (id === 'stock' && !m.market) hint.textContent = 'Your investment'
  else if (id === 'pact') hint.textContent = 'Your decision'
  else if (id === 'memory') hint.textContent = 'Flop'
  else if (id === 'stairs') hint.textContent = 'Your card'
  else if (id === 'sow' && !m.harvestPick) hint.textContent = 'Clockwise play'
}

function navigate(e) {
  if (
    e.defaultPrevented ||
    e.altKey ||
    e.shiftKey ||
    e.metaKey ||
    e.ctrlKey ||
    !e.key.startsWith('Arrow')
  )
    return
  const moves = ':is([data-do="act"], [data-memory]):not(:disabled)'
  const button = e.target.closest(moves)
  if (!button) return
  const across = ['ArrowRight', 'ArrowLeft'].includes(e.key)
  const sign = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1
  const point = (b) => {
    const r = b.getBoundingClientRect()
    return [r.left + r.width / 2, r.top + r.height / 2]
  }
  const [x, y] = point(button)
  let next,
    nearest = Infinity
  for (const b of e.currentTarget.querySelectorAll(moves)) {
    if (b === button) continue
    const [xx, yy] = point(b)
    const advance = sign * (across ? xx - x : yy - y),
      side = Math.abs(across ? yy - y : xx - x)
    if (advance <= 2 || advance < side * 0.35) continue
    const distance = advance + 3 * side
    if (distance < nearest) {
      next = b
      nearest = distance
    }
  }
  if (next) {
    e.preventDefault()
    next.focus()
  }
}

let last
export function dressTable(root, m, actionFace) {
  if (!root || root.hasAttribute('data-dressed')) return
  root.setAttribute('data-dressed', '')
  // Read the clock on demand. Updating a live turn label once a second
  // would continuously interrupt someone listening to the legal choices.
  const clock = root.querySelector('#timer')
  if (clock) {
    clock.setAttribute('role', 'timer')
    clock.setAttribute('aria-label', 'Time remaining')
    clock.setAttribute('aria-live', 'off')
    clock.closest('[role=status]')?.setAttribute('aria-atomic', 'false')
  }
  root.dataset.game = m.id
  root.dataset.phase = m.over ? 'result' : m.play ? 'turn' : m.sealed != null ? 'sealed' : 'waiting'
  root.querySelector('[data-do=autoplay]')?.setAttribute('aria-pressed', String(!!m.auto))
  const felt = root.querySelector('.felt')
  if (!felt || felt.querySelector('.rules')) return
  const prev = last?.key === m.key && last?.seat === m.seat && last?.id === m.id ? last : null
  if (prev) {
    const order = m.names.length > 2 ? m.names.map((_, i) => i) : [m.seat, 1 - m.seat]
    root.querySelectorAll('.rival strong,.royal-seat strong').forEach((score, k) => {
      const seat = order[k]
      if (m.score[seat] > prev.scores[seat]) score.classList.add('gain')
    })
    if (m.reveal && m.reveal.round !== prev.reveal)
      root.querySelector('.royal-recap')?.classList.add('dealt')
    if (m.round !== prev.round) root.classList.add('advanced')
    if (m.strip?.length > prev.chips)
      felt.querySelector('.strip .chip:last-child')?.classList.add('drawn')
  }
  if (m.id !== 'crown') {
    const grid = felt.querySelector('.grid')
    if (grid) board(grid, m, actionFace, prev)
    strips(felt, m, actionFace)
    hand(felt, m, actionFace)
    dealer(root, felt, m, actionFace)
  }
  root.addEventListener('keydown', navigate)
  last = {
    key: m.key,
    id: m.id,
    seat: m.seat,
    round: m.round,
    reveal: m.reveal?.round,
    scores: [...m.score],
    cells: m.cells?.map((c) => c.text),
    chips: m.strip?.length || 0,
  }
}
