// Read a rival drawn from two known, deterministic archive entries. A
// hidden world pairs a private roll with one of those two policies. Each
// raise eliminates incompatible worlds. At a challenge the public log
// reveals both rolls. Only then can we collapse to a posterior over styles.
import { n, hands, trueBid, ways } from './doubt-game.js'

const worlds = Array.from({ length: 2 * n }, (_, k) => k)
const key = (last, hidden) => String.fromCharCode(last, ...hidden)
const die = (h) => h >> 1
const row = () => new Uint8Array(n * 6)
const dot = (a, i, v) =>
  a[i] * v[0] + a[i + 1] * v[1] + a[i + 2] * v[2] + a[i + 3] * v[3] + a[i + 4] * v[4] + a[i + 5] * v[5]
const weighted = (a, v) => ways.reduce((s, w, i) => s + w * dot(a, i * 6, v), 0)
const instant = (p) => [0, p, 0, 1 - p, 0, 1]
const dice = new Map(hands.map(({ dice }, i) => [dice.join(''), i]))
const roll = (strip) => dice.get([...strip].sort().join(''))

export function archivePair(a, b) {
  const move = (h, r) => (h & 1 ? b : a)[37 * die(h) + r]
  const graph = new Map(),
    nodes = []
  // For each private roll store six counts: lose / win with only A,
  // only B, or both still possible. Each slot counts at most 216 rolls.
  function challenge(hidden, last, ours) {
    const out = row()
    for (let j = 0; j < hidden.length;) {
      const h = die(hidden[j])
      let mask = 0
      do mask |= 1 << (hidden[j++] & 1)
      while (j < hidden.length && die(hidden[j]) === h)
      for (let i = 0; i < n; i++)
        out[i * 6 + 2 * (mask - 1) + (ours ^ trueBid[(i * n + h) * 37 + last])] += ways[h]
    }
    return { out }
  }
  function after(hidden, r) {
    const groups = new Map()
    for (const h of hidden) {
      const l = move(h, r)
      if (!groups.has(l)) groups.set(l, [])
      groups.get(l).push(h)
    }
    return Array.from(groups, ([l, set]) => (l ? node(set, l) : challenge(set, r, 0)))
  }
  function node(hidden, last) {
    const id = key(last, hidden)
    if (graph.has(id)) return graph.get(id)
    const options = []
    if (last) options.push([0, [challenge(hidden, last, 1)]])
    // All remaining faces need be considered only once when every
    // compatible world challenges any higher count of the same face.
    let cutoff = last + 1
    if (last)
      for (const h of hidden)
        for (let r = 36; r >= cutoff; r--)
          if (move(h, r)) {
            cutoff = r + 1
            break
          }
    const high = last ? Math.min(36, cutoff + 5) : 36
    for (let r = last + 1; r <= high; r++) options.push([r, after(hidden, r)])
    const result = { index: nodes.length, options, out: row() }
    graph.set(id, result)
    nodes.push(result)
    return result
  }
  const first = node(worlds, 0),
    second = after(worlds, 0)
  const scratch = row()
  function total(parts) {
    if (parts.length === 1) return parts[0].out
    scratch.fill(0)
    for (const { out } of parts) for (let i = 0; i < out.length; i++) scratch[i] += out[i]
    return scratch
  }
  // Propagate the whole distribution of visible outcomes selected by
  // each decision. Utility can change with score and prior belief.
  function fold(utility, open, inspect) {
    const actions = new Uint8Array(nodes.length * n)
    const opening = []
    for (const entry of nodes) {
      const out = entry.out
      let initial = true
      for (const [r, parts] of entry.options) {
        const counts = total(parts)
        if (inspect && entry === first) opening[r] = counts.slice()
        for (let i = 0; i < out.length; i += 6)
          if (initial || dot(counts, i, utility) > dot(out, i, utility) + 1e-10) {
            actions[n * entry.index + i / 6] = r
            for (let j = i; j < i + 6; j++) out[j] = counts[j]
          }
        initial = false
      }
    }
    const counts = (open ? first.out : total(second)).slice()
    return { actions, opening, counts }
  }
  // Between rounds redraw the style from a fair coin with probability
  // refresh. "round" learns but optimizes only this round. "reset"
  // deliberately ignores all previous rounds when choosing an action.
  function train(refresh = 0, goal = 'match') {
    if (!(refresh >= 0 && refresh <= 1) || !['match', 'round', 'reset'].includes(goal))
      throw Error('bad model')
    const cache = new Map()
    const update = (p, mask) => (1 - refresh) * (mask === 1 ? 1 : mask === 2 ? 0 : p) + refresh / 2
    function round(us, them, open, p) {
      const id = [us, them, +open, p].join()
      if (cache.has(id)) return cache.get(id)
      // With a fixed rival, count the remaining worlds as integers. Pad
      // matches ending early with unused rolls. 2 × 46656³ < 2^53.
      const scale = refresh === 0 ? (p === 0.5 ? 2 : 1) * 46656 ** (2 - us - them) : 1
      const utility = []
      for (const [mass, mask] of [
        [p, 1],
        [1 - p, 2],
        [1, 3],
      ]) {
        const belief = update(p, mask)
        function continuation(child) {
          return refresh === 0 ? child.wins : mass * child.score
        }
        const lose = them || !mass ? 0 : continuation(round(us, 1, !open, belief))
        const win = !mass ? 0 : us ? mass * scale : continuation(round(1, them, !open, belief))
        utility.push(lose, win)
      }
      const now = instant(p)
      const target = goal === 'match' ? utility : goal === 'round' ? now : instant(0.5)
      const { actions, opening, counts } = fold(target, open, open && !us && !them)
      const wins = weighted(counts, utility),
        score = wins / (46656 * scale),
        win = weighted(counts, now) / 46656
      function choose(i, last, hidden) {
        const branch = graph.get(key(last, hidden))
        if (!branch || !Number.isInteger(i)) throw Error('history outside the model')
        return actions[n * branch.index + i]
      }
      // Hold behavior through the end of round one fixed. If the two
      // styles remain ambiguous, also value a hypothetical disclosure
      // of the actual style just after that round.
      function inspect(i, r) {
        const seen = opening[r]
        const value = (v) => dot(seen, i * 6, v) / 216
        const reveal = utility.slice()
        reveal[4] = utility[0] + utility[2]
        reveal[5] = utility[1] + utility[3]
        return {
          r,
          score: value(utility) / scale,
          win: value(now),
          identified: 1 - value([0, 0, 0, 0, 1, 1]),
          told: value(reveal) / scale,
          ...(refresh === 0 ? { wins: dot(seen, i * 6, utility), worlds: 216 * scale } : {}),
        }
      }
      const result = { score, wins, win, choose, inspect }
      cache.set(id, result)
      return result
    }
    const opener = round(0, 0, true, 0.5),
      responder = round(0, 0, false, 0.5)
    function seat(force) {
      let p = 0.5,
        previous = 0,
        number = 1,
        hidden = worlds
      return (v) => {
        if (v.round !== number) {
          const shown = /^Revealed ([1-6] [1-6] [1-6]) \/ ([1-6] [1-6] [1-6])/.exec(v.log[0])
          const h = roll(shown[2 - v.seat].split(' '))
          let mask = 0
          for (const k of hidden)
            if (die(k) === h && (!previous || move(k, previous) === 0)) mask |= 1 << (k & 1)
          if (!mask) throw Error('reveal outside the model')
          p = update(p, mask)
          hidden = worlds
          previous = 0
          number = v.round
        }
        const last = 36 - v.actions.filter((a) => a.id !== 'check').length
        if (last) hidden = hidden.filter((k) => move(k, previous) === last)
        const model = round(v.score[v.seat], v.score[1 - v.seat], (v.round - 1) % 2 === v.seat, p)
        const i = roll(v.strip.map((d) => d.text))
        previous = force && !last && number === 1 ? force : model.choose(i, last, hidden)
        return String(previous || 'check')
      }
    }
    return {
      seat,
      opener,
      responder,
      score: (opener.score + responder.score) / 2,
      opening: (i) => opener.choose(i, 0, worlds),
    }
  }
  return { train, nodes: nodes.length }
}
