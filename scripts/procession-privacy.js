// Synthetic in-process dealer audit. Project two human seats separately
// before and after every alternative hidden lock. Do not open a socket.
import assert from 'node:assert/strict'
import { start, play, bot, view } from '../server/games.js'
import { witnessReport } from '../server/accords.js'
const progress = (...v) => {
  if (process.argv.includes('--progress')) console.error(...v)
}
const ranks = [1, 2, 3, 4, 5, 6, 7, 8]
const choices = Array.from({ length: 256 }, (_, mask) => ranks.filter((x) => mask & (1 << (x - 1))))
const summary = { positions: [], streaks: [] }
let roll = 0
const original = Math.random
function counts() {
  return { histories: 0, projections: 0, locks: 0, declined: 0, restored: 0 }
}
function verify(s, m, tag, actors = [0, 1]) {
  m.histories++
  for (const i of actors) {
    const j = 1 - i
    const before = view(s, i)
    const encoded = JSON.stringify(before)
    const earlier = JSON.stringify(s.recalled)
    const report = JSON.stringify(witnessReport('stairs', [1, 2], i, s.recalled))
    const actions = view(s, j).actions
    assert.equal(before.actions.length, s.hands[i].length)
    assert(!('sealed' in before || 'pending' in before || 'recalled' in before || 'prepared' in before))
    assert.equal(actions.length, s.hands[j].length)
    roll = (((Math.imul(tag + 2 * i, 16807) >>> 0) % 997) + 0.5) / 997
    const policy = bot(s, i, 'expert')
    assert(before.actions.some((a) => a.id === policy))
    m.projections++
    for (const { id, label } of actions) {
      const trial = structuredClone(s)
      assert(play(trial, j, id))
      m.locks++
      assert.equal(trial.rev, s.rev)
      assert.equal(JSON.stringify(view(trial, i)), encoded)
      assert.equal(JSON.stringify(trial.recalled), earlier)
      assert.equal(JSON.stringify(witnessReport('stairs', [1, 2], i, trial.recalled)), report)
      const locked = view(trial, j)
      assert.equal(locked.sealed, id)
      assert.equal(locked.sealedLabel, label)
      assert(!locked.play && !locked.actions.length)
      assert.equal(bot(trial, j, 'expert'), undefined)
      assert.equal(bot(trial, i, 'expert'), policy)
      const again = actions.find((a) => a.id !== id)?.id ?? id
      assert.equal(play(trial, j, again), false)
      assert.equal(trial.pending[j], id)
      assert.equal(trial.pending[i], null)
      m.declined++
      const resume = Math.abs(Math.imul(tag + 17 * i + Number(id), 31)) % 97 === 0
      const next = resume ? JSON.parse(JSON.stringify(trial)) : trial
      if (resume) {
        m.restored++
        assert.equal(JSON.stringify(view(next, i)), encoded)
        assert.equal(bot(next, i, 'expert'), policy)
      }
      assert(play(next, i, policy))
      assert.equal(next.rev, s.rev + 1)
      assert.equal(next.ruling.shown[i], Number(policy))
      assert.equal(next.ruling.shown[j], Number(id))
      assert.equal(next.recalled.at(-1)[j], Number(id))
      assert.equal(next.recalled.at(-1)[i], Number(policy))
      assert.equal(next.pending[0], null)
      assert.equal(next.pending[1], null)
    }
  }
}
// An ordered pair of 8-bit masks and both absolute scores. Retain one
// legal script per key, using six bits per pair and at most 42 in total.
function positions() {
  const key = (a, b, x, y) => ((a * 256 + b) * 25 + x) * 25 + y
  let current = new Map([[key(255, 255, 0, 0), 0]])
  const mask = (h) => h.reduce((v, x) => v + 2 ** (x - 1), 0)
  for (let n = 8; n > 0; n--) {
    const layer = counts()
    const next = new Map()
    for (const [id, word] of current) {
      const s = start('stairs', ['Seat 2', 'Seat 2'])
      for (let r = 7 - n; r >= 0; r--) {
        const move = Math.floor(word / 64 ** r) % 64
        assert(play(s, 0, String(1 + (move >> 3))))
        assert(play(s, 1, String(1 + (move % 8))))
      }
      const a = mask(s.hands[0]),
        b = mask(s.hands[1]),
        [x, y] = s.score
      assert.equal(key(a, b, x, y), id)
      verify(s, layer, id)
      if (n > 1)
        for (const u of choices[a])
          for (const v of choices[b]) {
            const single = Math.abs(u - v) === 1
            const value = u === v ? 0 : single ? 3 : 2
            const left = single ? u < v : u > v
            const child = key(
              a - 2 ** (u - 1),
              b - 2 ** (v - 1),
              x + (left ? value : 0),
              y + (left ? 0 : value),
            )
            if (!next.has(child)) next.set(child, word * 64 + (u - 1) * 8 + v - 1)
          }
    }
    summary.positions.push({ remaining: n, ...layer })
    progress('positions', n, layer)
    current = next
  }
}
// Every independent ordering for the acting seat against an unbroken
// public streak, including lines that the resident would never sample.
// Repeat with the two roles interchanged.
function streaks() {
  for (const direction of [1, -1])
    for (const actor of [0, 1]) {
      const layer = counts()
      const other = direction === 1 ? ranks : ranks.slice().reverse()
      function extend(s, word) {
        const r = s.round - 1
        if (r >= 2) verify(s, layer, word, [actor])
        if (r === 6) return
        for (const x of s.hands[actor]) {
          const child = structuredClone(s)
          assert(play(child, 1 - actor, String(other[r])))
          assert(play(child, actor, String(x)))
          extend(child, word * 10 + x)
        }
      }
      extend(start('stairs', ['8', '1']), 0)
      summary.streaks.push({ direction, actor, ...layer })
      progress('streaks', direction, actor, layer)
    }
}
try {
  Math.random = () => roll
  if (!process.argv.includes('--streaks-only')) positions()
  if (!process.argv.includes('--positions-only')) streaks()
  console.log(JSON.stringify(summary, null, 2))
} finally {
  Math.random = original
}
