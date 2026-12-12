// Build map-sized copies of the actual captured rooms. Journal banners,
// journeys and the no-WebGL backdrop always keep the original view.
import { writeFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { rooms } from '../public/plan.js'

// A new opaque sRGB canvas contains no source colour metadata to preserve.
// Its lossless RIFF wrapper can omit Skia's redundant embedded sRGB profile.
// Only convert this exact opaque layout. Leave other encodings untouched.
function compact(bytes) {
  if (
    bytes.toString('ascii', 12, 16) !== 'VP8X' ||
    bytes[20] !== 0x20 ||
    bytes.toString('ascii', 30, 34) !== 'ICCP'
  )
    return bytes
  const start = 38 + bytes.readUInt32LE(34)
  if (bytes.toString('ascii', start, start + 4) !== 'VP8 ') return bytes
  const picture = Buffer.concat([bytes.subarray(0, 12), bytes.subarray(start)])
  picture.writeUInt32LE(picture.length - 8, 4)
  return picture
}

export async function mapThumbnails(id) {
  const path = 'public/materials/rooms/' + id
  const image = await loadImage(path + '.webp')
  // Exactly half size preserves the cover crop on small screens.
  for (const width of [208, 368]) {
    const height = Math.round((width * image.height) / image.width)
    const canvas = createCanvas(width, height)
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, width, height)
    writeFileSync(path + '-' + width + '.webp', compact(canvas.toBuffer('image/webp', 84)))
  }
}

if (import.meta.main) {
  for (const { id } of rooms) await mapThumbnails(id)
}
