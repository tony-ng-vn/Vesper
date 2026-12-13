// Every opening of the original High Ground wins with a fixed continuation.
// The state here is always just before the second seat's reply. A first-seat
// recapture follows every cover, so only bare and locked tops survive.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, play, view } from '../server/games.js'

const all = (1 << 25) - 1
const position = (bit) => 31 - Math.clz32(bit)
const rows = []
for (let i = 0; i < 5; i++)
  for (const j of [0, 1]) {
    rows.push(15 << (5 * i + j))
    rows.push(((1 << 15) + (1 << 10) + (1 << 5) + 1) << (i + 5 * j))
  }

// Once the rival places a stone elsewhere, either our starting row
// or our starting column is free. Stay in the chosen four slots.
function oldAttack(own) {
  const out = [0, 0, 0, 0]
  function visit(a, sealed, b, line, stones, covers) {
    if (stones === 4) {
      assert.equal(a, line)
      out[covers]++
      return
    }
    // Before moving, the opponent owns one fewer visible stone. A
    // fresh stone or cover leaves them with at most three. They cannot
    // possibly win on their turn. Every possible reply is tried here.
    let choices = all & ~(sealed | b)
    while (choices) {
      const bit = choices & -choices
      choices ^= bit
      if (bit & a) {
        // Reclaim at height three. This square cannot be covered again.
        visit(a, sealed | bit, b, line, stones, covers + 1)
      } else {
        const theirs = b | bit
        const fixed = line || rows.find((r) => a & r && !(r & theirs))
        assert(fixed)
        const missing = fixed & ~a
        // With two of our stones in place there are still two missing
        // slots. At most one contains a rival. On the final turn a
        // single rival stone is as good as an empty square.
        const spaces = stones === 3 ? missing : missing & ~theirs
        assert(spaces)
        visit(a | (spaces & -spaces), sealed, theirs, fixed, stones + 1, covers)
      }
    }
  }
  visit(own, 0, 0, 0, 1, 0)
  return out
}

export function proof() {
  const totals = [0, 0, 0, 0]
  for (let k = 0; k < 25; k++) {
    const row = oldAttack(1 << k)
    assert(row.every((x) => x > 0))
    for (let j = 0; j < 4; j++) totals[j] += row[j]
  }
  return {
    openings: 25,
    winByPly: Object.fromEntries(totals.map((n, j) => [7 + 2 * j, n])),
    games: totals.reduce((a, b) => a + b),
  }
}

// Replay every reply in one fresh game with the old saved rules.
// For a quick run use the shorter coverage of proof() and unit tests.
export function replay(opening) {
  const s = start('stack')
  delete s.stackGuard
  let count = 0
  function move(k, continuation) {
    const old = s.b[k],
      score = s.score.slice(),
      last = s.last,
      log = s.log.slice(),
      turn = s.turn,
      round = s.round
    assert(play(s, turn, String(k)))
    if (s.over) {
      assert.equal(s.winner, 0)
      assert(round <= 13)
      count++
    } else continuation()
    s.over = false
    delete s.winner
    delete s.summary
    s.turn = turn
    s.rev--
    s.round = round
    s.b[k] = old
    s.stack[k].pop()
    s.last = last
    s.score = score
    s.log = log
  }
  function respond(line) {
    for (const { id } of view(s, 1).actions) {
      const k = Number(id),
        capture = s.b[k] === 0
      move(k, () => {
        if (capture) {
          move(k, () => respond(line))
          return
        }
        const fixed = line || rows.find((r) => r & (1 << opening) && !(r & (1 << k)))
        let missing = fixed,
          spaces = 0
        for (let q = fixed; q; q &= q - 1) {
          const bit = q & -q,
            occupant = s.b[position(bit)]
          if (occupant === -1) spaces |= bit
          if (occupant === 0) missing ^= bit
        }
        const next = spaces || missing
        assert(next)
        move(position(next & -next), () => respond(fixed))
      })
    }
  }
  move(opening, () => respond(0))
  assert.equal(
    count,
    oldAttack(1 << opening).reduce((a, b) => a + b),
  )
  return count
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(proof())
  if (process.argv.includes('--dealer')) for (let k = 0; k < 25; k++) console.log(k, replay(k))
}
