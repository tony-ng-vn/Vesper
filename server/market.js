// Buying the two spends a warrant before the result. Only a nine
// opposite a backed two changes hands. An old save has no warrants.
export const quote = [2, 5, 9]
export function income(mine, theirs, left, right) {
  if (mine === theirs) return mine >> 1
  if (mine === 2 && left && theirs === 9) return 11
  if (theirs === 2 && right && mine === 9) return 0
  return mine
}
export function balance(price, left) {
  return price === 2 && left ? left - 1 : left
}
