// Every label on a shelf must lead to a game in the room through that door.
// Inspect the actual paint under each physical UV rectangle. A fresh catalog
// can arrive after the first visit, without rebaking the bindings or geometry.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import * as T from 'three'
import { furnish } from '../public/furnish.js'
import { cases, collections } from '../public/cases.js'
import { roomAt } from '../public/plan.js'
import { catalog } from '../server/games.js'

function archive(games) {
  const source = readFileSync('public/art.js', 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '')
  const paint = new Function('T', 'document', source + '\nreturn bookTooling')
  return paint(T, { createElement: () => createCanvas(1, 1) })(collections, games)
}

test('every engraved game resolves into its own cabinet after a late welcome', () => {
  const titles = Object.fromEntries(catalog().map((g) => [g.id, g]))
  const games = {}
  const atlas = archive(games)
  const { width: w, height: h } = atlas.image
  const ctx = atlas.image.getContext('2d')
  const prints = []
  const entries = []
  const kit = {
    T,
    box() {},
    add() {},
    cyl() {},
    tex: { bindings: atlas },
    decal(tex, x, y, z, width, height, rotation, tint, opacity, halo, uv) {
      if (tex !== atlas) return
      const [l, t, a, b] = uv
      assert.ok(l >= 0 && t >= 0 && a > 0 && b > 0 && l + a <= 1 && t + b <= 1, 'outside the atlas')
      const pixels = () => Buffer.from(ctx.getImageData(l * w, t * h, a * w, b * h).data)
      const pos = new T.Vector3(x, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), (Math.PI * wall) / 2)
      const item = cases.find((p) => Math.hypot(pos.x - p.x, pos.z - p.z) < 1.1)
      assert.ok(item, 'ink has no cabinet')
      assert.equal(roomAt(item.x * 1.1, item.z * 1.1).id, item.target)
      const row = { item, pixels, initial: pixels(), y }
      if (width > height) entries.push(row)
      else prints.push(row)
    },
  }
  let wall = 0
  for (const r of collections) {
    for (const side of [-1, 1]) furnish('cabinets', kit, side, wall)
    for (const p of cases.filter((p) => p.target === r.id)) {
      const local = entries.filter((e) => e.item === p).sort((a, b) => a.y - b.y)
      assert.equal(local.length, r.games.length, p.id)
      for (const [j, e] of local.entries()) e.game = r.games[j]
    }
    wall++
  }
  assert.ok(prints.length > 0)
  assert.equal(entries.length, 4 * collections.reduce((n, r) => n + r.games.length, 0))
  // Relabel one title at a time. Detect stale titles, side swaps, or ink
  // bleeding onto the next game's plate in the shared texture.
  for (const id of new Set(entries.map((e) => e.game))) {
    assert.ok(titles[id], id)
    games[id] = titles[id]
    atlas.relabel()
    for (const e of entries) {
      assert.equal(
        !e.initial.equals(e.pixels()),
        e.game === id,
        e.item.id + ' / ' + id + ' / ' + e.game,
      )
    }
    delete games[id]
  }
  for (const e of prints) assert.ok(e.initial.equals(e.pixels()), 'title overwrote a binding')
})
