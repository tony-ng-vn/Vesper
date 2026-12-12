// Preserve the linear RGB baked light channels and all 640 x 640 samples.
// Keep the original PNG as the offline reference for future bakes.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'

const file = 'public/materials/felt'
const raw = await loadImage(file + '.png')
const canvas = createCanvas(raw.width, raw.height)
canvas.getContext('2d').drawImage(raw, 0, 0)
writeFileSync(file + '.webp', canvas.toBuffer('image/webp', 96))
