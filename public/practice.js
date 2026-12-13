// Alternating games and games with distinct roles offer a second
// opening to practise. Both the seat dialog and the house use this list.
const alternating = new Set([
  'five',
  'blind',
  'stack',
  'garden',
  'walls',
  'trail',
  'orbit',
  'mill',
  'twenty',
  'draw',
  'race',
  'risk',
  'doubt',
  'pairs',
  'sow',
  'hunt',
  'path',
  'oracle',
  'ledger',
  'cube',
  'fence',
])

export function practiceRoles(id) {
  if (id === 'constellation') return ['Your path', 'Suns', 'Moons']
  if (id === 'goats') return ['Practice side', 'Goats', 'Tigers']
  if (id === 'formula') return ['Build order', 'First', 'Second']
  if (id === 'claim') return ['Opening role', 'Witness', 'Challenger']
  if (id === 'veil') return ['Opening role', 'Keeper', 'Spy']
  if (alternating.has(id)) return ['Practice order', 'First', 'Second']
  return null
}
