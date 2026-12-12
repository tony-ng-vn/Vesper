// A visitor's arrival order should never decide who is clickable. Keep
// nearby conversations in view and grant a small margin to existing labels
// so two neighbours do not trade places with every network update.
export function nameplates(entries, width, previous, fits) {
  const limit = Math.max(2, Math.min(6, Math.floor(width / 230)))
  const selected = []
  for (const entry of entries) {
    const { x, d, npc, person } = entry
    const centre = Math.abs(x / width - 0.5)
    entry.rank = d + centre * 6 - (npc ? 6 : 0) - (previous.has(person.id) ? 0.75 : 0)
  }
  entries.sort((a, b) => a.rank - b.rank || a.x - b.x)
  for (const entry of entries) {
    if (selected.length === limit) break
    const { x, y, half } = entry
    if (!fits(x, y, half, 16)) continue
    if (selected.some((q) => Math.abs(q.x - x) < q.half + half + 6 && Math.abs(q.y - y) < 38)) continue
    selected.push(entry)
  }
  return selected
}
