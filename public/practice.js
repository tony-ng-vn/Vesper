// Only alternating games and duels with distinct roles have a second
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
  'formula',
  'oracle',
  'ledger',
  'cube',
  'fence',
])

export function practiceRoles(id) {
  if (id === 'goats') return ['Practice side', 'Goats', 'Tigers']
  if (id === 'claim') return ['Opening role', 'Witness', 'Challenger']
  if (id === 'veil') return ['Opening role', 'Keeper', 'Spy']
  if (alternating.has(id)) return ['Practice order', 'First', 'Second']
  return null
}
