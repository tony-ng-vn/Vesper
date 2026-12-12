import { catalog } from '../server/games.js'
import { rooms, table, address } from '../public/plan.js'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const list = catalog(),
  solo = list.filter((g) => g.solo).length,
  coop = list.filter((g) => g.coop).length
let output = `# The Vesper game register

This file is generated from the server's public rule descriptions and the shared floor plan. Run \`npm run registry\` after a change. The rule handlers and the tests are the authoritative implementation. See [source coverage](RESEARCH.md) for the separate television research.

The house has **${rooms.length} spaces and ${list.length} playable entries**, comprising ${list.length - solo - coop} competitive games, ${coop} cooperative games and ${solo} solo challenges. Several are variations on related mechanics. All have a seat, a rule description, a result and a legal-play simulation. Simulation exercises termination and legal actions. It does not prove strategic balance or show-rule fidelity. Tests also check selected scoring and privacy properties. Browser checks include one match and private review per game. See [STATUS.md](STATUS.md).

In human duels and cooperative pairs the server limits a decision to 90 seconds. Bot practice has no per-action clock. The Great Square has its own hour limit. A lost connection can resume by guest token. Human clocks continue running. A draw in a survival elimination round is resolved by the tournament rules.
`
const placed = new Set()
for (let r of rooms) {
  output += '\n## ' + r.roman + ' · ' + r.name + ' · ' + address(r.id, true) + '\n\n'
  if (r.id === 'promenade')
    output += 'Walk the gardens and enter the Orangery through the central arch.\n\n'
  for (let id of r.games) {
    if (id === 'seal') {
      output +=
        'The gate is an environmental puzzle. Look for the three brass clues and speak with nearby residents.\n\n'
      continue
    }
    const g = list.find((g) => g.id === id)
    assert.ok(g && table(id) && !placed.has(id), id)
    placed.add(id)
    let kind = g.solo
      ? 'Solo'
      : g.coop
        ? 'Cooperative pair'
        : id === 'crown'
          ? 'Duel or 3–8 player tournament table'
          : 'Duel'
    output +=
      '### ' +
      g.name +
      '\n\n' +
      [kind, g.genre, '\`' + id + '\`'].join(' · ') +
      '\n\n' +
      g.rules +
      '\n\n'
  }
}
assert.equal(placed.size, list.length)
writeFileSync(new URL('../docs/GAMES.md', import.meta.url), output)
console.log(placed.size + ' games in ' + rooms.length + ' rooms')
