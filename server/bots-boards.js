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
    rows = [],
    lines = slots.map(() => []),
    adj = slots.map(() => []),
    goal = n === 5 ? 4 : 5
  for (const k of slots) {
    const x = k % n,
      y = Math.floor(k / n)
    for (const [dx, dy] of axes) {
      if (inside(n, x + (goal - 1) * dx, y + (goal - 1) * dy)) {
        const line = range(goal).map((d) => k + d * (dx + n * dy))
        for (const j of line) lines[j].push(rows.length)
        rows.push(line)
      }
      if (!dx || !dy)
        for (const sign of [1, -1])
          if (inside(n, x + dx * sign, y + dy * sign)) adj[k].push(k + sign * (dx + n * dy))
    }
  }
  const center = (n - 1) / 2
  const middle = slots.map((k) => Math.hypot((k % n) - center, Math.floor(k / n) - center) * 0.58)
  const graph = { slots, rows, lines, adj, goal, middle }
  plans.set(n, graph)
  return graph
}

function line(v, { prior, expert, relaxed, casual }) {
  const n = v.cols,
    plan = structure(n),
    { rows, goal, middle } = plan,
    stack = v.id === 'stack'
  if (stack && expert) return highGround(v, plan)
  const b = tiles(v).map((x) => (x ? stones.indexOf(x[0]) : -1))
  if (v.id === 'blind') {
    // The decorative sigil is not an ownership marker. Only use observed
    // placements. Treat forgotten occupied squares as opaque barriers.
    for (let k = 0; k < b.length; k++) if (v.cells[k].text) b[k] = 2
    for (const [k, i] of prior.slice(expert ? 0 : relaxed ? -8 : -18)) b[k] = i
  }
  // Read each potential winning line once. Add its contribution in the same
  // order to every candidate that can use it, for either player. For a
  // two-move threat track the other gap to distinguish a fork from an
  // overlap that can be blocked with a single reply.
  const stride = b.length
  const scores = new Float64Array(stride * 2)
  const gaps = new Int16Array(stride * 2).fill(-1)
  const gomoku = expert && v.id === 'five'
  // In Gomoku, value crossing three-in-a-row threats over a single easily
  // blocked four. An immediate win or forced defence still comes first.
  function add(index, owned, gap) {
    if (scores[index] === 1e7) return
    if (owned === goal - 1) scores[index] = 1e7
    else if (owned === goal - 2) {
      if (gaps[index] === -1) gaps[index] = gap
      else if (gaps[index] !== gap) gaps[index] = -2
      scores[index] += gomoku ? 290 : 500
    } else scores[index] += owned === goal - 3 ? (gomoku ? 70 : 34) : owned ? 4 : 0.6
  }
  rows: for (const row of rows) {
    let own = 0,
      other = 0,
      spaces = 0
    for (let i = 0; i < goal; i++) {
      const k = row[i],
        x = b[k]
      if (x < 0) spaces += k
      else if (x === 2) continue rows
      else if (x === v.seat) own++
      else other++
    }
    if (own && other && (!stack || other > 1)) continue
    for (let i = 0; i < goal; i++) {
      const k = row[i],
        empty = b[k] === -1
      if (!empty && (!stack || b[k] === v.seat)) continue
      const rivals = other - Number(!empty)
      const gap = spaces - (empty ? k : 0)
      if (!rivals) add(k, own, gap)
      if (!own) add(k + stride, rivals, gap)
    }
  }
  if (casual !== undefined && !scores.includes(1e7)) return casual
  const threat = (i) => scores[i] + (gaps[i] === -2 && scores[i] !== 1e7 ? 22000 : 0)
  return best(
    ids(v),
    (k) => {
      const defense = threat(k + stride)
      // A rival cannot cover its own stone, but removing it can stop a line.
      const cover =
        stack && b[k] >= 0
          ? Math.min(400, defense * 0.68)
          : defense * (gomoku ? 0.44 : expert ? 0.9 : 0.76)
      return threat(k) + cover - middle[k]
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
function highGround(v, { slots, rows: unique, lines: byCell }) {
  const tops = v.cells.map((c) => (c.text ? stones.indexOf(c.text[0]) : -1))
  const height = v.cells.map((c) => +c.text[1] || 0),
    own = v.seat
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
    let seeds = board[k]
    // Only the landing pit contributes at the leaf. Account for a complete
    // lap landing back in the newly emptied pit, without copying the board.
    if (depth === 1) {
      const last = (k + seeds) % 12
      return (last === k ? 0 : board[last]) + Math.ceil(seeds / 12)
    }
    const next = board.slice()
    next[k] = 0
    while (seeds--) next[(k = (k + 1) % 12)]++
    const score = next[k]
    next[k] = 0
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
  if (options.length > (expert ? 13 : 10)) {
    const mask = sum(options.map((k) => 1 << k))
    return edges[
      best(options, (k) => {
        const next = mask ^ (1 << k)
        let scored = 0,
          gifts = 0
        for (const box of adjacentBox[k]) {
          const open = box & next
          if (!open) scored++
          else if (!(open & (open - 1))) gifts++
        }
        return scored ? 10 * scored + gifts : -gifts
      })
    ]
  }

  // Only open edges matter. Renumber them in action order so all at most
  // 8192 endgames fit in a small contiguous table. Removing a bit always
  // leaves a smaller index, so the continuation is already solved.
  const local = options.map((k) =>
    adjacentBox[k].map((box) =>
      options.reduce((mask, j, i) => (box & (1 << j) ? mask | (1 << i) : mask), 0),
    ),
  )
  const full = (1 << options.length) - 1
  const value = new Int8Array(full + 1)
  function evaluate(state, k) {
    const next = state ^ (1 << k)
    const sides = local[k]
    const scored = Number(!(sides[0] & next)) + Number(sides.length === 2 && !(sides[1] & next))
    // Completing a box keeps the turn, even on a double closure.
    return scored ? scored + value[next] : -value[next]
  }
  for (let state = 1; state < full; state++) {
    let score = -10
    for (let bits = state; bits; bits &= bits - 1) {
      const k = 31 - Math.clz32(bits & -bits)
      score = Math.max(score, evaluate(state, k))
    }
    value[state] = score
  }
  return edges[options[best(range(options.length), (k) => evaluate(full, k))]]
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
  // A pair in a row matters immediately only if another counter can
  // complete it without breaking up the pair. Account for both reserve
  // placement and the freedom to fly once only three stones remain.
  function strategy(k) {
    let value = 0,
      mobility = 0,
      theirs = 0
    const rival = 1 - seat
    const removing = b[k] === -1
    const canFly = [v.score[0] === 3, v.score[1] === 3]
    if (removing) canFly[rival] = v.score[rival] === 4
    else if (v.round <= 18) canFly[seat] = v.score[seat] === 2
    for (const row of triples) {
      let own = 0,
        enemy = 0,
        gap
      for (const cell of row) {
        if (b[cell] === seat) own++
        else if (b[cell] === rival) enemy++
        else gap = cell
      }
      if (own && enemy) continue
      if (own === 3 && row.includes(k)) value += 125
      if (own + enemy !== 2) continue
      const p = own ? seat : rival
      const placement = v.round + (own ? 2 : 1) <= 18
      const close = placement || canFly[p] || graph[gap].some((j) => b[j] === p && !row.includes(j))
      value += own ? (close ? 12 : 2) : close ? -37 : -2
    }
    for (let a = 0; a < b.length; a++)
      if (b[a] >= 0) {
        for (const j of graph[a])
          if (b[j] === -1) {
            if (b[a] === seat) mobility++
            else theirs++
          }
      }
    if (v.round >= 18 && !theirs && !canFly[rival]) return 1000
    return value + 0.54 * (mobility - theirs) + graph[k].length * 0.32
  }
  function millEdge(k) {
    if (expert) return strategy(k)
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
  // A side with only three stones can fly and vary the exact board
  // without forcing a meaningful change in the opponent's formation.
  const own = (code) => code.replaceAll(String(1 - seat), '.')
  let formations
  if (expert && v.score[1 - seat] === 3 && v.score[seat] > 5) {
    formations = new Set()
    for (const [p, , , code] of prior)
      if (p !== seat && typeof code === 'string') formations.add(own(code))
  }
  function repetition(a, k) {
    if (a < 0 || !prior.length) return 0
    const code = position(b)
    const revisits = prior.filter(([p, , , state]) => p !== seat && state === code).length
    const reverse = previous?.[1] === k && previous[2] === a
    const repeat = formations?.has(own(code)) ? 4 : 0
    return repeat + 8 * Math.min(1, revisits * 0.68) + (reverse ? 0.62 : 0)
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
