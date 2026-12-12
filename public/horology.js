// The two arena faces, the gallery clocks and the map share one civil time.
// The input is server-corrected epoch time. Round only at the escapement.
const zone = 'America/Chicago'
let formatter, previous
export function houseTime(now) {
  const minute = Math.floor(now / 60000)
  if (previous?.minute === minute) return previous
  formatter ??= new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  })
  const [h, m] = formatter
    .format(minute * 60000)
    .split(':')
    .map(Number)
  previous = {
    minute,
    hour: (((h % 12) + m / 60) * Math.PI) / 6,
    hand: (m * Math.PI) / 30,
    label: (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM') + ' CT',
  }
  return previous
}

// Restore the turned vertices from the original bind pose every minute.
// Integrating incremental angles would compound normal/position error and
// give the wrong result after a suspended tab or a clock correction.
export function setHands(mesh, time) {
  const dial = mesh.userData.dial
  const { position, normal } = mesh.geometry.attributes
  const { start, face, count } = dial
  const first = start * 3,
    length = count * 6
  dial.points ??= position.array.slice(first, first + length)
  dial.normals ??= normal.array.slice(first, first + length)
  for (let hand = 0; hand < 2; hand++) {
    const a = hand ? time.hand : time.hour
    const cs = Math.cos(a),
      sn = face * Math.sin(a)
    for (let i = hand * count * 3; i < (hand + 1) * count * 3; i += 3) {
      const x = dial.points[i],
        y = dial.points[i + 1] - dial.y
      const u = dial.normals[i],
        v = dial.normals[i + 1]
      position.array[first + i] = cs * x + sn * y
      position.array[first + i + 1] = dial.y + cs * y - sn * x
      const nx = cs * u + sn * v,
        ny = cs * v - sn * u
      normal.array[first + i] = normal.normalized ? Math.round(nx) : nx
      normal.array[first + i + 1] = normal.normalized ? Math.round(ny) : ny
    }
  }
  for (const attribute of [position, normal]) {
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(first, length)
    attribute.needsUpdate = true
  }
}

// A dark enamel silhouette beneath the two raised brass ribs gives a
// readable edge over both the bright inner sun and the dark chapter ring.
// The same printable face doubles as the inexpensive distant view.
export function printFace(ctx, blank, time) {
  ctx.clearRect(0, 0, 1024, 1024)
  ctx.drawImage(blank, 0, 0)
  ctx.save()
  ctx.translate(512, 512)
  for (const [a, len, r] of [
    [time.hour, 289, 21],
    [time.hand, 435, 13],
  ]) {
    ctx.save()
    ctx.rotate(a)
    ctx.beginPath()
    ctx.moveTo(0, -len)
    for (const side of [1, -1]) {
      const outline = [
        [r, -len * 0.87],
        [r * 0.45, -len * 0.77],
        [r * 0.94, -len * 0.23],
        [r * 0.68, 48],
        [r * 1.08, 68],
        [0, 91],
      ]
      if (side < 0) outline.reverse()
      for (const [x, y] of outline) ctx.lineTo(side * x, y)
    }
    ctx.closePath()
    ctx.fillStyle = '#101621'
    ctx.lineJoin = 'round'
    ctx.shadowBlur = 12
    ctx.shadowColor = '#120800e8'
    ctx.shadowOffsetX = 4
    ctx.shadowOffsetY = 8
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.strokeStyle = '#ffda8d'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, 62)
    ctx.lineTo(0, -len * 0.94)
    ctx.strokeStyle = '#e6b45f'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.restore()
  }
  const pivot = ctx.createRadialGradient(-9, -11, 1, 0, 0, 32)
  pivot.addColorStop(0, '#fff8ba')
  pivot.addColorStop(0.42, '#d39137')
  pivot.addColorStop(0.68, '#75401a')
  pivot.addColorStop(0.78, '#fde8a2')
  pivot.addColorStop(1, '#302014')
  ctx.beginPath()
  ctx.arc(0, 0, 32, 0, Math.PI * 2)
  ctx.fillStyle = pivot
  ctx.fill()
  ctx.restore()
}
