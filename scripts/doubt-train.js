// Regenerate the small server table using only synthetic opponents.
// node scripts/doubt-train.js --verify checks rather than replacing it.
import { readFileSync, writeFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { hands, n } from './doubt-game.js'
import { compile, evolve, seeds } from './doubt-evolve.js'
import { run, normalize, rank, next, num, count, flat, oneHot, experts, house } from './doubt-model.js'

const k = 37,
  f = (r) => ((r - 1) % 6) + 1,
  q = (r) => Math.ceil(r / 6)
// Keep the established supported-pair opening when the single is lower.
// A challenge to a count proved by our own dice can never pay. Likewise
// challenge any count that is impossible even with three opposing matches.
function tactics(p) {
  for (let i = 0; i < n; i++) {
    const hand = hands[i],
      dice = hand.count
    const face = dice.indexOf(2),
      single = dice.indexOf(1)
    const fixed = face >= 1 && face > single
    if (fixed) {
      const off = i * count * k
      p.fill(0, off, off + k)
      p[off + 6 + face] = 1
    }
    for (let s = 1; s < count; s++) {
      const l = rank[s],
        off = (i * count + s) * k
      if (q(l) > 3 + dice[f(l)]) {
        p.fill(0, off, off + k)
        p[off] = 1
      } else if (q(l) <= dice[f(l)] && p[off] > 0) {
        const x = 1 - p[off]
        p[off] = 0
        if (x < 1e-12) p[off + l + 1] = 1
        else for (let r = l + 1; r < k; r++) p[off + r] /= x
      }
    }
  }
  return p
}

// Keep rows compact. Remove low-probability choices and raises past
// four of a face, then normalize to relative bytes. At least one legal
// action must remain in every row, including rarely reached contexts.
function prune(p, t = 0.04, cap = 24) {
  const raw = p
  p = p.slice()
  for (let i = 0; i < n; i++)
    for (let s = 0; s < count; s++) {
      const h = (i * count + s) * k
      let total = 0
      for (let r = 0; r < k; r++) {
        if (p[h + r] < t || r > cap) p[h + r] = 0
        total += p[h + r]
      }
      if (!total) {
        let a = s && raw[h] > 0 ? 0 : rank[s] + 1
        for (let r = rank[s] + 1; r <= cap; r++) if (raw[h + r] > raw[h + a]) a = r
        p[h + a] = 1
      } else for (let r = 0; r < k; r++) p[h + r] /= total
    }
  return p
}

// Seven self-play batches per twelve. The others face the previous Expert,
// House, a greedy opener, a cycling historical champion and a reader who
// optimizes replies to our opening distribution. The two greedy rivals
// are recomputed from recent self-play without seeing the other dice.
function optimize(evolved) {
  const iterations = 576,
    schedule = '000100305024'
  const p = new Float64Array(num),
    d = p.slice(),
    reg = p.slice(),
    tot = p.slice(),
    result = p.slice()
  let used = 0
  const responses = p.slice(),
    probe = p.slice(),
    read = p.slice()
  function force(arr, adv, off, l) {
    let pick = l ? 0 : 1
    for (let r = l + 1; r < k; r++) if (adv[off + r] > adv[off + pick]) pick = r
    if (l && adv[off + pick] < 1e-8) return
    arr.fill(0, off, off + k)
    arr[off + pick] = 1
  }
  for (let t = 1; t <= iterations; t++) {
    normalize(reg, p)
    tactics(p)
    const idx = +schedule[(t - 1) % schedule.length]
    const rival = idx === 4 ? evolved[used++ % evolved.length] : [p, experts, house, probe, , read][idx]
    run(p, rival, d, tot, t, idx === 0 ? responses : null)
    if (idx === 0) {
      probe.set(p)
      read.set(p)
      for (let i = 0; i < n; i++) {
        force(probe, d, i * count * k, 0)
        for (let l = 1; l < k; l++) force(read, responses, (i * count + next[l]) * k, l)
      }
    }
    for (let i = 0; i < d.length; i++) reg[i] = Math.max(0, reg[i] + d[i])
  }
  normalize(tot, result)
  return tactics(result)
}
function emit(weights) {
  const data = deflateRawSync(weights, { level: 9 }).toString('base64')
  const chunks = data
    .match(/.{1,96}/g)
    .map((x) => "  '" + x + "',")
    .join('\n')
  return `// Generated offline by node scripts/doubt-train.js. Each row gives relative
// weights for challenge, then bids 1…36. No opposing hand is indexed.
import { inflateRawSync } from 'node:zlib'
const weights = inflateRawSync(Buffer.from([
${chunks}
].join(''), 'base64'))

const hands = []
for (let a = 1; a <= 6; a++)
  for (let b = a; b <= 6; b++)
    for (let c = b; c <= 6; c++) hands.push('' + a + b + c)

export function raisePolicy(dice, last, previous) {
  // Distinguish a first response and a repeated face from an ordinary
  // raise. A legacy position without the earlier rank uses the latter.
  const repeat = previous > 0 && previous < last && (last - previous) % 6 === 0
  const row = last + (last && previous === 0 ? 66 : repeat ? 30 : 0)
  const hand = hands.indexOf([...dice].sort().join(''))
  const start = (hand * 103 + row) * 37
  return weights.subarray(start, start + 37)
}
`
}

const league = seeds.map((seed) => {
  const population = evolve(seed)
  return flat(oneHot(compile(population.archive[population.champion])))
})
const trained = prune(optimize(league))
const weights = new Uint8Array(num)
for (let i = 0; i < num; i += k) {
  const top = Math.max(...trained.subarray(i, i + k))
  for (let j = i; j < i + k; j++)
    if (trained[j]) weights[j] = Math.max(1, Math.round((15 * trained[j]) / top))
}
const url = new URL('../server/bots-doubt.js', import.meta.url)
const source = emit(weights)
if (process.argv.includes('--verify')) assert.equal(readFileSync(url, 'utf8'), source)
else writeFileSync(url, source)
console.log('Bytes', Buffer.byteLength(source), 'policies', league.length, 'rows', num / k)
