// Changing the names of all three colors cannot affect an auction.
// Encode the first new color as 0, the second as 1 and the last as 2.
export const orders = [
  '001122',
  '001212',
  '001221',
  '010122',
  '010212',
  '010221',
  '011022',
  '011202',
  '011220',
  '012012',
  '012021',
  '012102',
  '012120',
  '012201',
  '012210',
]
export const count = orders.length * 729

export function key(lots) {
  const names = []
  let order = '',
    amounts = 0
  for (const [color, amount] of lots) {
    if (!names.includes(color)) names.push(color)
    order += names.indexOf(color)
    amounts = amounts * 3 + amount / 2 - 2
  }
  return orders.indexOf(order) * 729 + amounts
}
export function deal(index) {
  const order = orders[Math.floor(index / 729)]
  return Array.from(order, (color, i) => [+color, 4 + 2 * (Math.floor(index / 3 ** (5 - i)) % 3)])
}
