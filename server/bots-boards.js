import { herd } from './bots-herd.js'
import { best, ids, range, sum, tiles, position } from './bots-common.js'
const plans = new Map()
const axes = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]
const stones = ['○', '●']
const inside = (n, x, y) => x >= 0 && x < n && y >= 0 && y < n
function structure(n) {
  if (plans.has(n)) return plans.get(n)
  const slots = range(n * n),
    lines = slots.map(() => []),
    adj = slots.map(() => []),
    goal = n === 5 ? 4 : 5
  for (const k of slots) {
    const x = k % n,
      y = Math.floor(k / n)
    for (const [dx, dy] of axes) {
      if (inside(n, x + (goal - 1) * dx, y + (goal - 1) * dy)) {
        const line = range(goal).map((d) => k + d * (dx + n * dy))
        for (const j of line) lines[j].push(line)
      }
      if (!dx || !dy)
        for (const sign of [1, -1])
          if (inside(n, x + dx * sign, y + dy * sign)) adj[k].push(k + sign * (dx + n * dy))
    }
  }
  const graph = { slots, lines, adj, goal }
  plans.set(n, graph)
  return graph
}

function line(v, { prior, expert, relaxed }) {
  const n = v.cols,
    { lines, goal } = structure(n),
    stack = v.id === 'stack'
  if (stack && expert) return highGround(v, lines)
  const b = tiles(v).map((x) => (x ? stones.indexOf(x[0]) : -1))
  if (v.id === 'blind') {
    // The decorative sigil is not an ownership marker. Only use observed
    // placements. Treat forgotten occupied squares as opaque barriers.
    for (let k = 0; k < b.length; k++) if (v.cells[k].text) b[k] = 2
    for (const [k, i] of prior.slice(expert ? 0 : relaxed ? -8 : -18)) b[k] = i
  }
  const center = (n - 1) / 2
  function estimate(k, seat) {
    let score = 0,
      single = -1,
      double = false
    for (const group of lines[k]) {
      let ours = 0,
        gap = -1,
        blocked = false
      for (const j of group)
        if (j !== k) {
          if (b[j] === seat) ours++
          else if (b[j] === -1) gap = j
          else {
            blocked = true
            break
          }
        }
      if (blocked) continue
      if (ours === goal - 1) return 1e7
      if (ours === goal - 2) {
        if (single >= 0 && single !== gap) double = true
        single = gap
        score += 500
      } else score += ours === goal - 3 ? 34 : ours ? 4 : 0.6
    }
    return score + (double ? 22000 : 0)
  }
  return best(
    ids(v),
    (k) => {
      const attack = estimate(k, v.seat),
        cover = b[k] < 0 ? estimate(k, 1 - v.seat) : 0
      const middle = Math.hypot((k % n) - center, Math.floor(k / n) - center)
      // If a stack already belongs to the rival it cannot be their next
      // destination. Covering it can still remove the base of another threat.
      const removal = stack && b[k] >= 0 ? Math.min(400, estimate(k, 1 - v.seat) * 0.68) : 0
      return attack + cover * (expert ? 0.9 : 0.76) + removal - middle * 0.58
    },
    expert ? 0.95 : 2.6,
  )
}
// A cover at height three locks a cell permanently. An empty fourth
// space and a coverable enemy stone are both immediate winning moves.
// Search four plies with a bounded beam, ordered by the lines affected.
const stackStrength = Int32Array.from(range(625), (n) => {
  const a = n % 5,
    b = Math.floor(n / 5) % 5,
    x = Math.floor(n / 25) % 5,
    y = Math.floor(n / 125)
  const reward = [0, 3, 32, 250, 1e7]
  return (y ? 0 : reward[a] + x * 13) - (x ? 0 : reward[b] + y * 13)
})
function highGround(v, lines) {
  const tops = v.cells.map((c) => (c.text ? stones.indexOf(c.text[0]) : -1))
  const height = v.cells.map((c) => +c.text[1] || 0),
    own = v.seat
  const slots = range(25),
    unique = Array.from(new Set(lines.flat()))
  const byCell = lines.map((group) => group.map((row) => unique.indexOf(row)))
  const weights = (seat, h) => (seat === -1 ? 0 : seat === own ? (h === 3 ? 26 : 1) : h === 3 ? 130 : 5)
  const counts = unique.map((row) => sum(row.map((j) => weights(tops[j], height[j]))))
  // Encode visible counts and locked counts separately as four base-five digits.
  function update(k, delta) {
    const rows = byCell[k]
    for (let j = 0; j < rows.length; j++) counts[rows[j]] += delta
  }
  function order(k, delta) {
    let gain = 0
    const rows = byCell[k]
    for (let j = 0; j < rows.length; j++) {
      const q = counts[rows[j]]
      gain += stackStrength[q + delta] - stackStrength[q]
    }
    return gain
  }
  function search(side, depth, value, low, high) {
    const maximizing = side === own,
      sign = maximizing ? 1 : -1
    const moves = []
    let best = -Infinity,
      action
    for (const k of slots)
      if (tops[k] !== side && height[k] < 3) {
        const delta = weights(side, height[k] + 1) - weights(tops[k], height[k])
        const gain = sign * order(k, delta)
        if (gain > 1e6) return depth === 4 ? k : sign * (1e7 + depth)
        if (depth === 1) best = Math.max(best, gain)
        else moves.push([k, gain, delta])
      }
    if (depth === 1) return best === -Infinity ? 0 : value + sign * best
    if (!moves.length) return 0
    moves.sort((a, b) => b[1] - a[1])
    let tied = 0
    for (let j = 0; j < Math.min(moves.length, depth === 4 ? 8 : 4); j++) {
      const [k, gain, delta] = moves[j],
        old = tops[k]
      update(k, delta)
      tops[k] = side
      height[k]++
      const outcome = sign * search(1 - side, depth - 1, value + sign * gain, low, high)
      update(k, -delta)
      height[k]--
      tops[k] = old
      if (outcome > best) {
        best = outcome
        action = k
        tied = 1
      } else if (depth === 4 && outcome === best && Math.random() * ++tied < 1) action = k
      if (maximizing) low = Math.max(low, best)
      else high = Math.min(high, -best)
      if (high < low) break
    }
    return depth === 4 ? action : sign * best
  }
  const base = sum(counts.map((q) => stackStrength[q]))
  return search(own, 4, base, -Infinity, Infinity)
}
function territory(v, { prior, expert }) {
  const n = v.cols,
    id = v.id,
    { slots, adj } = structure(n),
    start = v.seat,
    head = [-1, -1]
  const trail = id === 'trail',
    garden = id === 'garden',
    walls = id === 'walls',
    orbit = id === 'orbit'
  const board = v.cells.map((c) => (c.text === '×' ? 2 : stones.indexOf(c.text)))
  const values = v.cells.map((c, k) => (board[k] === -1 ? +c.text : 3))
  if (orbit) for (const [k, x] of prior) values[k] = x
  v.cells.forEach((c, k) => {
    if (c.lit && board[k] >= 0) head[board[k]] = k
  })
  const available = (p) => (trail && head[p] !== -1 ? adj[head[p]] : slots)
  const left = (garden ? 17 : trail ? 25 : 100) - v.round
  function score(k, p) {
    let value = values[k]
    if (garden) for (const j of adj[k]) if (board[j] === p) value += 2
    if (orbit)
      for (const j of adj[k]) {
        const target = 2 * j - k
        if (board[j] === 1 - p && board[target] === p && adj[j].includes(target)) value += 2 * values[j]
      }
    return value
  }
  // Replay only public changes and undo them before considering a sibling.
  // A blocked player passes, so recursive values stay in the root seat's
  // perspective rather than negating unconditionally after every action.
  function visit(k, p, depth, alpha, beta) {
    const old = head[p],
      captured = []
    const gain = score(k, p) * (p === start ? 1 : -1)
    head[p] = k
    board[k] = p
    let wall = -1
    if (walls)
      for (const j of adj[k]) if (board[j] < 0 && (wall < 0 || values[j] > values[wall])) wall = j
    if (wall >= 0) board[wall] = 2
    if (orbit)
      for (const j of adj[k]) {
        const t = 2 * j - k
        if (board[j] === 1 - p && board[t] === p && adj[j].includes(t)) {
          board[j] = p
          captured.push(j)
        }
      }
    let extra = 0
    if (depth > 1) extra = search(1 - p, depth - 1, alpha - gain, beta - gain)
    else if (trail) {
      for (const b of [0, 1])
        if (head[b] !== -1) {
          let moves = 0
          for (const j of adj[head[b]]) if (board[j] < 0) moves++
          extra += (b === start ? 1 : -1) * (moves ? 0.33 * moves : -5)
        }
    }
    for (const j of captured) board[j] = 1 - p
    if (wall >= 0) board[wall] = -1
    board[k] = -1
    head[p] = old
    return gain + extra
  }
  function search(p, depth, alpha, beta) {
    let best = p === start ? -Infinity : Infinity,
      played = false
    for (const k of available(p))
      if (board[k] === -1) {
        played = true
        const x = visit(k, p, depth, alpha, beta)
        if (p === start) {
          if (x > best) best = x
          alpha = Math.max(alpha, best)
        } else {
          if (x < best) best = x
          beta = Math.min(beta, best)
        }
        if (alpha >= beta) break
      }
    if (played) return best
    if (trail && available(1 - p).some((k) => board[k] === -1)) return search(1 - p, depth, alpha, beta)
    return 0
  }
  const moves = ids(v)
  const depth = Math.min(
    left,
    trail
      ? expert
        ? v.round > 1
          ? 7
          : 4
        : 4
      : moves.length <= 8
        ? expert
          ? 6
          : 4
        : expert
          ? 3
          : 2,
  )
  return best(
    moves,
    (k) => {
      const utility = visit(k, start, depth, -Infinity, Infinity)
      // Tiebreak towards immediate points and space for the next placement.
      const open = adj[k].filter((j) => board[j] === -1).length
      return utility + score(k, start) * 0.07 + open * (garden ? 0.16 : 0.03)
    },
    expert ? 0.16 : 0.6,
  )
}
const cells5 = range(25)
const rowsAndColumns = cells5.map((k) =>
  cells5.filter((j) => j !== k && (j % 5 === k % 5 || Math.floor(j / 5) === Math.floor(k / 5))),
)
function ledger(v, { expert }) {
  const board = tiles(v).map((x) => +x || 0),
    scores = v.score.slice()
  // Do not compare totals that have already gone bust as if they were ahead.
  function forecast(i, ply) {
    const total = scores[i]
    if (total > 25) return 0
    const remaining = 4 - Math.floor((ply + 1 - i) / 2)
    if (!remaining) return total
    if (total + remaining > 25) return 0
    return Math.min(24, total + 5.7 * remaining) - 0.55 * Math.abs((25 - total) / remaining - 5.5)
  }
  function turn(k, i, ply, depth, alpha, beta) {
    const x = board[k]
    board[k] = 0
    scores[i] += x
    let utility
    if (ply === 8 || depth === 1) {
      utility = forecast(0, ply) - forecast(1, ply)
      if (ply === 8) utility += Math.sign(utility) * 25
    } else {
      let moves = rowsAndColumns[k]
      if (!moves.some((j) => board[j])) moves = cells5
      utility = i === 0 ? Infinity : -Infinity
      for (const j of moves)
        if (board[j]) {
          const z = turn(j, 1 - i, ply + 1, depth - 1, alpha, beta)
          if (i === 0) {
            utility = Math.min(utility, z)
            beta = Math.min(beta, utility)
          } else {
            utility = Math.max(utility, z)
            alpha = Math.max(alpha, utility)
          }
          if (alpha >= beta) break
        }
    }
    scores[i] -= x
    board[k] = x
    return utility
  }
  const depth = expert ? (v.round === 1 ? 4 : 5) : 3
  return best(
    ids(v),
    (k) => (v.seat ? -1 : 1) * turn(k, v.seat, v.round, depth, -Infinity, Infinity),
    expert ? 0 : 0.55,
  )
}
const pits = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4]
function sow(v, { expert }) {
  const b = pits.map((k) => +v.cells[k].text)
  function turn(board, k, depth, alpha, beta) {
    const next = board.slice()
    let seeds = next[k]
    next[k] = 0
    while (seeds--) next[(k = (k + 1) % 12)]++
    const score = next[k]
    next[k] = 0
    if (depth === 1) return score
    let response = -Infinity
    for (let j = 0; j < 12; j++)
      if (next[j]) {
        response = Math.max(response, turn(next, j, depth - 1, score - beta, score - alpha))
        if (score - response <= alpha) break
        beta = Math.min(beta, score - response)
      }
    return response === -Infinity ? score : score - response
  }
  const depth = Math.min(13 - v.round, expert ? 5 : 3)
  return best(ids(v), (k) => turn(b, pits.indexOf(k), depth, -Infinity, Infinity), expert ? 0 : 0.7)
}

const edges = range(24).map((k) => 2 * k + 1)
const boxes = range(9)
  .map((i) => 8 + (i % 3) * 2 + Math.floor(i / 3) * 14)
  .map((k) => sum([k - 1, k + 1, k - 7, k + 7].map((j) => 1 << ((j - 1) / 2))))
const adjacentBox = edges.map((_, i) => boxes.filter((mask) => mask & (1 << i)))
function fence(v, { expert }) {
  const options = ids(v).map((k) => (k - 1) / 2)
  const mask = sum(options.map((k) => 1 << k))
  const endgame = options.length <= (expert ? 13 : 10)
  const memo = new Map()
  function evaluate(state, k) {
    const next = state ^ (1 << k)
    let scored = 0,
      gifts = 0
    for (const box of adjacentBox[k]) {
      const open = box & next
      if (!open) scored++
      else if (!(open & (open - 1))) gifts++
    }
    if (!endgame) return scored ? 10 * scored + gifts : -gifts
    if (!next) return scored
    // A closure leaves the drawing hand with the same player.
    if (!memo.has(next)) {
      let value = -Infinity
      for (let bits = next; bits; bits &= bits - 1)
        value = Math.max(value, evaluate(next, 31 - Math.clz32(bits & -bits)))
      memo.set(next, value)
    }
    return scored ? scored + memo.get(next) : -memo.get(next)
  }
  return edges[best(options, (k) => evaluate(mask, k))]
}

const cubeMemo = new Map()
function cube(v) {
  const pos = v.cells.findIndex((c) => c.lit)
  function advance(k, [u, n, e], j) {
    const faces = j === k + 1 ? [7 - e, n, u] : [n, 7 - u, e]
    const key = j * 1000 + faces[0] * 100 + faces[1] * 10 + faces[2]
    if (cubeMemo.has(key)) return cubeMemo.get(key)
    let more = 0
    if (j % 5 < 4) more = advance(j, faces, j + 1)
    if (j < 20) more = Math.max(more, advance(j, faces, j + 5))
    cubeMemo.set(key, faces[0] + more)
    return faces[0] + more
  }
  return best(ids(v), (k) => advance(pos, v.faces, k))
}
// Undirected vertex geography on a bipartite board. A losing start exists
// when some maximum matching leaves the token unmatched. Then whichever
// neighbour the next player takes, answer with its matched partner.
function path(v) {
  const open = v.cells.map((c) => !c.text),
    { adj } = structure(5)
  function cardinality(skip) {
    const mate = Array(25).fill(-1)
    let total = 0
    function augment(k, visited) {
      for (const j of adj[k])
        if (j !== skip && open[j] && !visited[j]) {
          visited[j] = true
          if (mate[j] < 0 || augment(mate[j], visited)) {
            mate[j] = k
            return true
          }
        }
      return false
    }
    for (let k = 0; k < 25; k += 2) if (k !== skip && open[k] && augment(k, [])) total++
    return total
  }
  const all = cardinality(-1)
  return best(ids(v), (k) => (cardinality(k) === all ? 10 : 0) - adj[k].filter((j) => open[j]).length)
}

function morris(v, { expert, prior }) {
  const values = tiles(v),
    seat = v.seat
  const b = values.map((x) => stones.indexOf(x)),
    from = v.cells.findIndex((c) => c.lit)
  const legal = ids(v)
  const graph = range(b.length).map(() => []),
    triples = []
  for (const [a, z] of v.lines) {
    const middle = (a + z) / 2
    triples.push([a, middle, z])
    graph[a].push(middle)
    graph[z].push(middle)
    graph[middle].push(a, z)
  }
  function moves(k) {
    if (v.score[seat] === 3) return range(b.length).filter((j) => values[j] === '·')
    return graph[k].filter((j) => b[j] === -1)
  }
  function millEdge(k) {
    let edge = 0
    for (const triplet of triples) {
      let own = 0,
        rivals = 0
      for (const j of triplet) {
        if (b[j] === seat) own++
        if (b[j] === 1 - seat) rivals++
      }
      if (!rivals && own === 3 && triplet.includes(k)) edge += 100
      if (!rivals && own === 2) edge += 4
      if (!own && rivals === 2) edge -= 13
    }
    return edge + (graph[k]?.length || 0) * 0.42
  }
  // Recognise a return to a previous board with the same side to act.
  // A close alternative is preferable to oscillating until the move limit.
  // Keep the penalty below the cost of a capture or a forced mill.
  const previous = prior.findLast(([p]) => p === seat)
  function repetition(a, k) {
    if (a < 0 || !prior.length) return 0
    const code = position(b)
    const revisits = prior.filter(([p, , , state]) => p !== seat && state === code).length
    const reverse = previous?.[1] === k && previous[2] === a
    return 8 * Math.min(1, revisits * 0.68) + (reverse ? 0.62 : 0)
  }
  function evaluate(a, k) {
    if (a >= 0) b[a] = -1
    b[k] = seat
    const utility = millEdge(k) - repetition(a, k)
    if (a >= 0) b[a] = seat
    b[k] = -1
    return utility
  }
  if (legal.every((k) => b[k] === 1 - seat))
    return best(legal, (k) => {
      b[k] = -1
      const score = millEdge(k)
      b[k] = 1 - seat
      return score
    })
  if (legal.every((k) => b[k] === seat))
    return best(legal, (k) => Math.max(...moves(k).map((j) => evaluate(k, j))))
  return best(legal, (k) => evaluate(from, k), expert ? 0.2 : 1.4)
}
export function board(v, ctx) {
  switch (v.id) {
    case 'five':
    case 'blind':
    case 'stack':
      return line(v, ctx)
    case 'garden':
    case 'walls':
    case 'trail':
    case 'orbit':
      return territory(v, ctx)
    case 'mill':
      return morris(v, ctx)
    case 'goats':
      return herd(v, ctx)
    case 'ledger':
      return ledger(v, ctx)
    case 'sow':
      return sow(v, ctx)
    case 'cube':
      return cube(v)
    case 'fence':
      return fence(v, ctx)
    case 'path':
      return path(v)
  }
}
