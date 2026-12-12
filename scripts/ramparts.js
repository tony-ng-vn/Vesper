// A sufficient first-seat proof for the original Ramparts and several
// offline experiments. No persistent game or user is opened.
// node scripts/ramparts.js --count=256 --seed=504071
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, play, view } from '../server/games.js'
import { keyed, options } from './bot-tools.js'

const cells = Array.from({ length: 36 }, (_, i) => i)
const links = cells.map((k) =>
  [k + 1, k - 1, k + 6, k - 6].filter((j) => j >= 0 && j < 36 && Math.abs((k % 6) - (j % 6)) <= 1),
)
const bit = cells.map((k) => 2 ** k) // Arithmetic masks, no truncated 32-bit shifts.
const rules = ['classic', 'snake', 'credit', 'combined']
const double = (rule) => rule === 'snake' || rule === 'combined'
const credit = (rule) => rule === 'credit' || rule === 'combined'
function seat(rule, step) {
  return double(rule) ? [0, 1, 1, 0][step % 4] : step % 2
}

export function dealWalls(seed, trial) {
  const old = Math.random
  try {
    Math.random = keyed([seed, 'walls', trial, 'deal'])
    const s = start('walls')
    delete s.wallCredit
    s.score[1] = 0
    return s
  } finally {
    Math.random = old
  }
}

function position(observation) {
  const values = observation.cells.map((c) => Number(c.text) || 0)
  const open = values.map((v) => v > 0)
  const order = cells.filter((k) => open[k]).sort((a, b) => values[b] - values[a])
  let mask = order.reduce((m, k) => m + bit[k], 0)
  const wallOrder = links.map((adj) => adj.slice().sort((a, b) => values[b] - values[a]))
  function put(k) {
    open[k] = false
    mask -= bit[k]
    for (const j of wallOrder[k])
      if (open[j]) {
        open[j] = false
        mask -= bit[j]
        return j
      }
    return -1
  }
  function undo(k, w) {
    open[k] = true
    mask += bit[k]
    if (w >= 0) {
      open[w] = true
      mask += bit[w]
    }
  }
  return { open, values, order, put, undo, key: () => mask }
}

// Pair turns, starting with A. Taking a maximum on A's turns cannot lose
// a pair: nothing can increase a surviving tile or bring a tile back. Once
// a pair strictly favours A, repeating the policy keeps that lead forever.
// Consequently only *equal* replies need to be explored to certify a win.
// Failure to certify is inconclusive about strategies choosing lower tiles.
export function maximumProof(observation, limit = 100000) {
  assert(!observation.wallCredit && observation.seat === 0 && observation.round === 1)
  const { open, values, order, put, undo, key } = position(observation)
  const policy = new Map()
  let nodes = 0,
    plies = 0
  function force() {
    const here = key()
    if (!here) return false
    if (policy.has(here)) return policy.get(here) !== -1
    if (++nodes > limit) return null
    const high = values[order.find((k) => open[k])]
    const ties = order.filter((k) => open[k] && values[k] === high)
    for (const k of ties) {
      const wall = put(k)
      let success = true
      for (const j of ties)
        if (open[j]) {
          const other = put(j)
          plies++
          success = force()
          undo(j, other)
          if (!success) break
        }
      undo(k, wall)
      if (success === null) return null
      if (success) {
        policy.set(here, k)
        return true
      }
    }
    policy.set(here, -1)
    return false
  }
  const forced = force()
  return { forced, nodes, plies, policy }
}

// Independently play every matching response to the certificate. A lower
// response ends the proof because all subsequent pairs are nonnegative.
export function checkProof(s, proof) {
  assert.equal(proof.forced, true)
  const seen = new Set()
  function visit(node) {
    assert.equal(node.turn, 0)
    assert.equal(node.score[0], node.score[1])
    const v = view(node, 0)
    const key = v.actions.reduce((m, a) => m + bit[a.id], 0)
    if (seen.has(key)) return
    seen.add(key)
    const k = proof.policy.get(key)
    const high = Math.max(...v.actions.map((a) => +v.cells[a.id].text))
    assert.equal(+v.cells[k].text, high)
    assert(play(node, 0, String(k)))
    if (node.over) assert.equal(node.winner, 0)
    const reply = view(node, 1)
    for (const a of reply.actions) {
      const value = +reply.cells[a.id].text
      assert(value <= high)
      if (value < high) continue
      const child = structuredClone(node)
      assert(play(child, 1, a.id))
      assert(!child.over)
      visit(child)
    }
  }
  visit(structuredClone(s))
  return seen.size
}

// Compare identical move searches with each experiment's *actual* order
// and rewards. Keep every tied move at the root for seeded tie breaking.
function searchMoves(board, rule, step, depth) {
  const { values, open, order, put, undo } = board
  const root = seat(rule, step)
  function gain(k, w) {
    return values[k] - (credit(rule) && w >= 0 ? values[w] : 0)
  }
  function visit(t, left, alpha, beta) {
    const own = seat(rule, t) === root
    let best = own ? -Infinity : Infinity
    for (const k of order)
      if (open[k]) {
        const w = put(k)
        const margin = (own ? 1 : -1) * gain(k, w)
        const score = margin + (left > 1 ? visit(t + 1, left - 1, alpha - margin, beta - margin) : 0)
        undo(k, w)
        if (own) {
          best = Math.max(best, score)
          alpha = Math.max(alpha, best)
        } else {
          best = Math.min(best, score)
          beta = Math.min(beta, best)
        }
        if (alpha >= beta) break
      }
    return Number.isFinite(best) ? best : 0
  }
  let max = -Infinity,
    choices = []
  for (const k of order)
    if (open[k]) {
      const w = put(k)
      const score = gain(k, w) + (depth > 1 ? visit(step + 1, depth - 1, -Infinity, Infinity) : 0)
      undo(k, w)
      if (score > max) {
        max = score
        choices = []
      }
      if (score === max) choices.push(k)
    }
  return choices
}

export function playWalls(s, rule, depths, seed, trial) {
  assert(rules.includes(rule))
  assert(depths.length === 2 && depths.every((d) => Number.isInteger(d) && d > 0 && d <= 3))
  assert(!s.wallCredit && s.score[1] === 0, 'Use a fresh classic board')
  const node = structuredClone(s)
  const board = position(view(node, 0))
  const random = keyed([seed, 'walls', trial, 'tie'])
  const bonus = [0, 0]
  const actions = []
  while (!node.over) {
    const step = actions.length
    const actor = seat(rule, step)
    if (double(rule)) node.turn = actor
    assert.equal(node.turn, actor)
    const best = searchMoves(board, rule, step, depths[actor])
    const k = best[Math.floor(random() * best.length)]
    const wall = board.put(k)
    const prior = node.score[actor]
    assert(play(node, actor, String(k)))
    actions.push([actor, k, wall])
    assert.equal(node.score[actor] - prior, board.values[k])
    if (wall >= 0) {
      assert.equal(node.b[wall], 2)
      if (credit(rule)) bonus[1 - actor] += board.values[wall]
    }
    assert(cells.every((j) => board.open[j] === (node.b[j] === -1)))
  }
  const score = node.score.map((x, i) => x + bonus[i])
  if (credit(rule)) assert.equal(score[0] + score[1], 106)
  return { score, result: Math.sign(score[0] - score[1]), actions }
}

export function wallStudy(count, seed) {
  assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(seed))
  const proof = { won: 0, inconclusive: 0, capped: 0, positions: 0, maxNodes: 0 }
  const rows = rules.flatMap((rule) =>
    [
      [1, 1],
      [3, 3],
      [1, 3],
      [3, 1],
    ].map((depths) => ({ rule, depths, results: [0, 0, 0], two: [0, 0, 0], one: [0, 0, 0] })),
  )
  for (let trial = 0; trial < count; trial++) {
    const s = dealWalls(seed, trial)
    const p = maximumProof(view(s, 0))
    proof.maxNodes = Math.max(proof.maxNodes, p.nodes)
    if (p.forced) {
      proof.won++
      proof.positions += checkProof(s, p)
    } else if (p.forced === false) proof.inconclusive++
    else proof.capped++
    for (const row of rows) {
      const { result, score } = playWalls(s, row.rule, row.depths, seed, trial)
      row.results[1 - result]++
      row.one[1 - Math.sign(score[0] - score[1] - 1)]++
      row.two[1 - Math.sign(score[0] - score[1] - 2)]++
    }
  }
  assert.equal(rows[0].results[2], 0)
  return { seed, count, proof, rows }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  console.log(JSON.stringify(wallStudy(Number(args.count ?? 64), Number(args.seed ?? 241213)), null, 2))
}
