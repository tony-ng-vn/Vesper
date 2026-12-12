// Run offline with node scripts/code-depth.js [--game=cipher|lock|order].
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { start, play, bot, games } from '../server/games.js'
import { codeOptions, codeGroups } from '../public/patterns.js'
import { clueKey, compareProbes } from '../public/code-probes.js'
import { options } from './bot-tools.js'

export function responseBook(id) {
  assert(['cipher', 'lock', 'order'].includes(id))
  const words = codeOptions(id, [])
  const size = words[0].length
  const order = id === 'order'
  const base = start(id)
  const exact = 10 * size
  const replies = new Set()
  // Fill every pair using the authoritative move handler. Compare each
  // response class with the published clue evaluator, including repeats.
  const matrix = words.map((guess) => {
    const raw = new Uint8Array(words.length)
    const counts = new Uint16Array(55)
    const labels = new Map()
    for (const [i, secret] of words.entries()) {
      const s = { ...base, log: [], score: [0, 0] }
      s[order ? 'seq' : 'secret'] = secret
      s[order ? 'buffer' : 'guess'] = guess.slice(0, -1)
      games[id].move(s, 0, String(guess.at(-1)))
      const clue = s.log[0]
      const mark = order
        ? 10 * Number(clue.match(/(\d+) exact$/)[1])
        : 10 * (clue.match(/●/g)?.length ?? 0) + (clue.match(/○/g)?.length ?? 0)
      assert.equal(mark === exact, s.over)
      raw[i] = mark
      counts[mark]++
      labels.set(mark, clue)
      if (mark !== exact) replies.add(mark)
    }
    assert.deepEqual(counts, codeGroups(guess, words, order))
    for (const [mark, clue] of labels)
      assert.deepEqual(
        codeOptions(id, [clue]),
        words.filter((_, i) => raw[i] === mark),
      )
    return raw
  })
  const indices = words.map((_, i) => i)
  // Relabeling the digits makes every distinct opening equivalent. For a
  // length-three code allowing repeats, also permute positions. This leaves
  // exactly three opening types: all equal, one pair, or three distinct.
  const roots =
    id === 'lock' ? ['111', '112', '123'].map((k) => words.findIndex((row) => row.join('') === k)) : [0]
  return { id, words, matrix, indices, exact, roots, fanout: replies.size }
}

// Among all policies that solve within d attempts, minimize the total
// attempts across the equally likely secrets. One exact leaf at the root
// and at most fanout nonwinning reply groups bound the capacity of a tree.
// Every secret still unsolved after j guesses costs at least one more.
export function bestTree(book, onlyPossible = false) {
  const { matrix, indices, exact, roots, fanout, initial = indices } = book
  const capacity = [0]
  for (let d = 1; d <= 8; d++) capacity.push(1 + fanout * capacity[d - 1])
  const lower = capacity.map((limit, d) =>
    Array.from({ length: indices.length + 1 }, (_, n) =>
      n > limit ? Infinity : capacity.slice(0, d).reduce((v, c) => v + Math.max(0, n - c), 0),
    ),
  )
  const memo = new Map()
  let visited = 0
  function solve(left, d, limit = Infinity, first = false) {
    const n = left.length
    if (lower[d][n] >= limit) return { cost: Infinity }
    if (n === 1) return { cost: 1, guess: left[0] }
    if (n === 2)
      return {
        cost: 3,
        guess: left[0],
        children: new Map([[matrix[left[0]][left[1]], { cost: 1, guess: left[1] }]]),
      }
    const key = d + '/' + left.join(',')
    const cache = memo.get(key)
    // A failed bounded search only excludes solutions below that bound.
    if (cache && (cache.guess != null || cache.cut >= limit)) return cache
    assert(++visited < 1000000, 'State budget exhausted. No depth claim available.')
    const options = first ? roots : onlyPossible ? left : indices
    const candidates = []
    const counts = new Uint16Array(55),
      marks = new Uint8Array(55)
    for (const guess of options) {
      let bound = n,
        max = 0,
        moment = 0,
        k = 0,
        outside = true
      const row = matrix[guess]
      for (const i of left) {
        const mark = row[i]
        if (mark === exact) {
          outside = false
          continue
        }
        const count = ++counts[mark]
        if (count === 1) marks[k++] = mark
        moment += 2 * count - 1
        if (count > max) max = count
      }
      while (k) {
        const mark = marks[--k]
        bound += lower[d - 1][counts[mark]]
        counts[mark] = 0
      }
      if (bound < limit && max < n) candidates.push({ guess, outside, moment, max, bound })
    }
    candidates.sort(
      (a, b) =>
        a.bound - b.bound ||
        a.moment - b.moment ||
        a.max - b.max ||
        Number(a.outside) - Number(b.outside) ||
        a.guess - b.guess,
    )
    let result,
      best = limit
    for (const { guess, outside, bound } of candidates) {
      if (bound >= best) break
      const bins = Map.groupBy(left, (i) => matrix[guess][i])
      bins.delete(exact)
      const children = new Map()
      let cost = bound
      // Replace the lower bound of each child with its actual cost.
      for (const [mark, values] of [...bins].sort((a, b) => b[1].length - a[1].length)) {
        const floor = lower[d - 1][values.length]
        const child = solve(values, d - 1, best - cost + floor)
        cost += child.cost - floor
        if (cost >= best) break
        children.set(mark, child)
      }
      if (cost < best) {
        best = cost
        result = { guess, outside, children, cost }
      }
    }
    result ??= { cost: Infinity, cut: limit }
    memo.set(key, result)
    return result
  }
  for (let depth = 1; depth <= 8; depth++) {
    const root = solve(initial, depth, Infinity, true)
    if (root.cost < Infinity) return { root, depth, visited, onlyPossible }
  }
  assert.fail('No policy solved every secret within the attempt limit')
}

// Traverse every solution through the live game, submitting one digit at
// a time. The unrestricted tree can be checked against the actual partner.
export function checkTree(book, tree, checkPolicy = false) {
  const { id, words, matrix, indices } = book
  const { root, depth, visited, onlyPossible } = tree
  const histogram = Array(depth).fill(0)
  const refinements = {}
  const seen = new Set()
  let probes = 0
  for (const target of indices) {
    const s = start(id)
    s[id === 'order' ? 'seq' : 'secret'] = words[target]
    let node = root,
      attempts = 0
    while (!s.over) {
      assert(node)
      const guess = words[node.guess]
      if (!seen.has(node)) {
        seen.add(node)
        const possible = codeOptions(id, s.log)
        if (node.outside) probes++
        assert.equal(
          possible.some((q) => q.join('') === guess.join('')),
          !node.outside,
        )
        if (!onlyPossible && compareProbes(id, possible).choice.join('') !== guess.join(''))
          refinements[clueKey(s.log)] = guess.join('')
      }
      for (const digit of guess) {
        if (checkPolicy) assert.equal(bot(s, 0), String(digit), id + ' at ' + clueKey(s.log))
        assert(play(s, 0, String(digit)))
      }
      node = node.children?.get(matrix[node.guess][target])
      attempts++
    }
    assert.equal(s.winner, 0)
    assert(attempts <= depth)
    histogram[attempts - 1]++
  }
  assert(histogram.at(-1) > 0)
  assert.equal(
    root.cost,
    histogram.reduce((v, n, i) => v + n * (i + 1), 0),
  )
  return {
    id,
    onlyPossible,
    secrets: words.length,
    depth,
    total: root.cost,
    histogram,
    opening: words[root.guess].join(''),
    visited,
    probes,
    refinements,
  }
}

// After one exact and no displaced marks, a smaller average group
// does not guarantee a shorter continuation. Compare two fixed guesses.
function locksExample(book) {
  const { indices, matrix, words } = book
  const index = (q) => words.findIndex((w) => w.join('') === q)
  const initial = indices.filter((i) => matrix[index('123')][i] === 10)
  assert.equal(initial.length, 48)
  for (const guess of ['145', '245']) {
    const q = index(guess)
    const groups = codeGroups(
      words[q],
      initial.map((i) => words[i]),
      false,
    )
    const sum = groups.reduce((n, k) => n + k * k, 0)
    const { depth, root } = bestTree({ ...book, initial, roots: [q] })
    const result = [sum, Math.max(...groups), depth, root.cost]
    assert.deepEqual(result, guess === '145' ? [438, 14, 4, 151] : [440, 13, 4, 150])
    console.log(guess, { sum, max: result[1], depth, total: root.cost })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = options()
  for (const id of args.game ? [args.game] : ['lock', 'cipher', 'order']) {
    const book = responseBook(id)
    if (id === 'lock') locksExample(book)
    for (const direct of [false, true]) {
      const tree = bestTree(book, direct)
      console.log(checkTree(book, tree, !direct && !args.generate))
    }
  }
}
