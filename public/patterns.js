// Legal moves stay zero-based. Spoken hints, grid labels and reviews use A1.
export const cellName = (index, cols) =>
  String.fromCharCode(65 + (index % cols)) + (1 + Math.floor(index / cols))

// Twins publishes a coordinate and symbol for both flips after each pair.
// Remember only these public entries. Earlier saves can have a partial log.
export function seenTiles(lines, earlier = []) {
  const seen = new Map(earlier)
  for (const line of lines)
    for (const [, x, y, glyph] of line.matchAll(/([A-D])([1-4]) (\S+)/gu))
      seen.set(x.charCodeAt(0) - 65 + 4 * (y - 1), glyph)
  return seen
}

// The dealer, opponent and private review partition the same candidates.
export function oracleTests(n) {
  const x = n[Math.floor((n.length - 1) / 2)]
  return [
    ['At most ' + x, (k) => k <= x],
    ['Even', (k) => k % 2 === 0],
    ['Multiple of 3', (k) => k % 3 === 0],
    ['Prime', (k) => [2, 3, 5, 7, 11, 13, 17, 19, 23].includes(k)],
  ]
}

// A clue partitions possible codes using only the guess and its public marks.
// The partner policy and private review must agree even with repeated digits.
function* sequences(length, range, repeat, chosen = []) {
  if (chosen.length === length) {
    yield chosen
    return
  }
  for (const digit of range)
    if (repeat || !chosen.includes(digit)) yield* sequences(length, range, repeat, [...chosen, digit])
}
const codeBooks = new Map()
function codeFeedback(a, b, strict) {
  let exact = 0,
    matches = 0,
    used = 0
  for (let k = 0; k < a.length; k++) {
    if (a[k] === b[k]) exact++
    if (strict) continue
    // Match each target digit at most once, including repeated digits in
    // Three Locks. Subtract the exact matches to get the displaced count.
    for (let j = 0; j < b.length; j++) {
      if (a[k] !== b[j] || used & (1 << j)) continue
      used |= 1 << j
      matches++
      break
    }
  }
  return 10 * exact + (strict ? 0 : matches - exact)
}
export function codeGroups(guess, possible, order) {
  const groups = new Uint16Array(55)
  for (const code of possible) groups[codeFeedback(guess, code, order)]++
  return groups
}
export function codeOptions(id, lines) {
  if (!['order', 'lock', 'cipher'].includes(id)) return []
  const order = id === 'order'
  const size = order ? 5 : id === 'lock' ? 3 : 4
  if (!codeBooks.has(id)) {
    const digits = order ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6]
    codeBooks.set(id, [...sequences(size, digits, id === 'lock')])
  }
  const clues = []
  for (const line of lines) {
    if (typeof line !== 'string') return []
    const guess = line.match(/\d+/g)?.map(Number) || []
    const result = order
      ? 10 * guess.pop()
      : 10 * (line.match(/●/g)?.length || 0) + (line.match(/○/g)?.length || 0)
    if (guess.length !== size || (!order && !/[●○—]/.test(line))) return []
    clues.push([guess, result])
  }
  return codeBooks
    .get(id)
    .filter((code) => clues.every(([guess, result]) => codeFeedback(guess, code, order) === result))
    .map((code) => code.slice())
}

// Four forward directions count every undirected segment once. Check x and
// y before flattening. A numeric stride alone can jump a left or right edge.
export const triples = []
for (let row = 0; row < 4; row++)
  for (let col = 0; col < 4; col++) {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 1],
      [1, 1],
    ]) {
      if (col + dx * 2 < 0 || col + dx * 2 > 3 || row + dy * 2 > 3) continue
      triples.push([0, 1, 2].map((d) => 4 * (row + d * dy) + col + d * dx))
    }
  }
export const lineTotals = (cells) =>
  triples.map((line) => line.reduce((n, k) => n + Number(cells[k]), 0))

// Descriptive alternatives preserve the visual question without naming the country.
const signals = {
  kr: 'White with a red and blue circle and four black trigrams',
  gh: 'Red, yellow and green bands with a black star',
  lv: 'Deep red with a thin white horizontal band',
  np: 'Two red pennants with blue edges and white celestial symbols',
  th: 'Red, white, wide blue, white and red horizontal bands',
  ee: 'Blue, black and white horizontal bands',
  dk: 'White offset cross on red',
  lr: 'Red and white stripes and one white star on blue',
  si: 'White, blue and red with a shield showing a white mountain',
  sk: 'White, blue and red with a shield bearing a double cross',
  id: 'Red above white',
  pl: 'White above red',
  sg: 'Red above white with a crescent and five stars',
  be: 'Black, yellow and red vertical bands',
  ie: 'Green, white and orange vertical bands',
  it: 'Green, white and red vertical bands',
  ca: 'Red maple leaf on white between red bands',
  pe: 'Red, white and red vertical bands',
}
export function signal(value) {
  const code = Array.from(String(value), (c) =>
    String.fromCharCode(c.codePointAt(0) - 0x1f1e6 + 97),
  ).join('')
  return Object.hasOwn(signals, code)
    ? { file: '/materials/flags/' + code + '.svg', description: signals[code] }
    : null
}
export function lesson(game, event) {
  const { cells: b, hint } = event?.before || {}
  const answer = event?.after?.answer
  if (answer === undefined || !Array.isArray(b) || typeof hint !== 'string') return ''
  switch (game) {
    case 'scale':
      return (
        'The first and third readings contain a star. Subtract the second reading to cancel the other weights. (' +
        b[2] +
        ' + ' +
        b[8] +
        ' − ' +
        b[5] +
        ') ÷ 2 = ' +
        answer +
        '.'
      )
    case 'sum': {
      const target = Number(hint.match(/(\d+)\?$/)?.[1])
      const totals = lineTotals(b)
      const lines = triples.filter((_, i) => totals[i] === target)
      if (lines.length !== Number(answer)) return ''
      return (
        'Lines totalling ' +
        target +
        ' · ' +
        lines.map((line) => cellName(line[0], 4) + '–' + cellName(line[2], 4)).join(', ')
      )
    }
    case 'cubes':
      return (
        'Count each layer once. The four rows add up to ' +
        [0, 4, 8, 12].map((i) => b.slice(i, i + 4).reduce((a, n) => a + Number(n), 0)).join(' + ') +
        ' = ' +
        answer +
        '.'
      )
    case 'difference':
      return (
        'Count from the top left. Positions ' +
        b.flatMap((x, i) => (x === answer ? [i + 1] : [])).join(' and ') +
        ' share the same mark.'
      )
    case 'mirror': {
      const row = b.slice((Number(answer) - 1) * 6, Number(answer) * 6)
      const j = row.findIndex((x, i) => x !== row[5 - i])
      return (
        'In row ' +
        answer +
        ', columns ' +
        (j + 1) +
        ' and ' +
        (6 - j) +
        ' show ' +
        row[j] +
        ' and ' +
        row[5 - j] +
        '. They should match.'
      )
    }
    case 'tower':
      return 'Work upwards. (' + b[3] + ' ' + b[2] + ') ' + b[1] + ' ' + b[0] + ' = ' + answer + '.'
    case 'magic': {
      const k = b.indexOf('?')
      const dots = b.flatMap((v, j) => (v === '·' ? [j] : []))
      if (b.length !== 9 || k < 0 || dots.length !== 2 || b.lastIndexOf('?') !== k) return ''
      const lines = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6],
      ]
      function fill(board, target) {
        const line = lines.find(
          (cells) =>
            cells.includes(target) && cells.every((j) => j === target || /^[1-9]$/.test(board[j])),
        )
        if (!line) return
        const [a, c] = line.filter((j) => j !== target).map((j) => Number(board[j]))
        const n = 15 - a - c
        if (n < 1 || n > 9) return
        return { n, text: cellName(target, 3) + ' = 15 − ' + a + ' − ' + c + ' = ' + n + '.' }
      }
      const direct = fill(b, k)
      if (direct)
        return direct.n === Number(answer) ? 'Complete the line through the gap. ' + direct.text : ''
      for (const j of dots) {
        const first = fill(b, j)
        if (!first) continue
        const other = [...b]
        other[j] = first.n
        const second = fill(other, k)
        if (second && second.n === Number(answer))
          return 'Find one covered tile first. ' + first.text + ' Then ' + second.text
      }
      return ''
    }
  }
  return ''
}
