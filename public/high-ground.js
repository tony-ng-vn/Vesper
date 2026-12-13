// A stack uses a single bit in each of four 25-bit masks. The visible
// colour can change until the third layer, which locks the square.
const all = (1 << 25) - 1
const windows = []
for (let k = 0; k < 25; k++)
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
  ]) {
    const x = (k % 5) + 3 * dx,
      y = Math.floor(k / 5) + 3 * dy
    if (x < 0 || x > 4 || y > 4) continue
    const d = dx + 5 * dy
    windows.push((1 << k) | (1 << (k + d)) | (1 << (k + 2 * d)) | (1 << (k + 3 * d)))
  }

export function stackPosition(cells, seat) {
  let ours = 0,
    theirs = 0,
    twos = 0,
    locked = 0
  for (let j = 0; j < 25; j++) {
    const text = cells[j]
    if (!text) continue
    const bit = 1 << j
    if ((text[0] === '○') === (seat === 0)) ours |= bit
    else theirs |= bit
    if (text[1] === '2') twos |= bit
    if (text[1] === '3') locked |= bit
  }
  return { ours, theirs, twos, locked }
}

export function stackAfter({ ours, theirs, twos, locked }, bit) {
  return {
    ours: theirs & ~bit,
    theirs: ours | bit,
    twos: twos ^ (bit & theirs),
    locked: locked | (bit & twos),
  }
}

// An enemy with three tops needs only one more square. A fresh stone
// in that gap would be immediately coverable. To stop every attack we
// must cover one of their three in EACH threatened window. The study
// also tries a version protecting all new stones, including gap blocks.
export function stackThreats(ours, theirs, locked, legal, guard) {
  let wins = 0,
    defend = all
  for (let j = 0; j < windows.length; j++) {
    const row = windows[j]
    const need = row & ~ours
    if (!(need & (need - 1))) wins |= need
    const gap = row & ~theirs
    if (!(gap & locked) && !(gap & (gap - 1))) defend &= guard === 1 ? row : theirs & row
  }
  return { win: wins & legal, safe: defend & legal, forced: defend !== all }
}

export const bitIndex = (bit) => 31 - Math.clz32(bit)
export function stackReplies({ ours, twos, locked }, bit, guard) {
  const protectedTop = guard === 1 || (guard === 2 && bit & twos) ? bit : 0
  return all & ~(ours | locked | protectedTop)
}

export function stackOptions(cells, seat, legal, guard) {
  const p = stackPosition(cells, seat)
  const mask = legal.reduce((m, k) => m | (1 << k), 0)
  const { win } = stackThreats(p.ours, p.theirs, p.locked, mask, guard)
  return legal.map((k) => {
    const bit = 1 << k
    if (bit & win) return { k, win: true }
    const q = stackAfter(p, bit)
    const replies = stackReplies(q, bit, guard)
    const { win: response, safe } = stackThreats(q.ours, q.theirs, q.locked, replies, guard)
    if (response) return { k, loss: bitIndex(response & -response) }
    if (!replies || safe) return { k }
    let count = 0
    for (let moves = replies; moves; moves &= moves - 1) count++
    return { k, forced: count }
  })
}
