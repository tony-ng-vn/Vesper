// Pack the CC0 material channels used by Vesper's GLSL shaders for the GPU.
// Run with STUDIO set to the build cache directory. Downloads are optional.
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const dir = process.env.STUDIO + '/tex/'
mkdirSync(dir, { recursive: true })
mkdirSync('public/materials', { recursive: true })
for (const [id, name, size] of [
  ['ashlar', 'stone_block_wall', 1024],
  ['tiles', 'granite_tile_04', 1024],
  ['oak', 'american_walnut_veneer', 768],
  ['parquet', 'herringbone_parquet', 1024],
  ['velvet', 'velour_velvet', 512],
  ['bronze', 'metal_plate_02', 512],
  ['marble', 'marble_01', 1024],
]) {
  const raw = createCanvas(size, size),
    ctx = raw.getContext('2d')
  const load = async (channel) => {
    const dest = dir + name + '-' + channel + '.jpg'
    if (!existsSync(dest)) {
      const cmd = (url) => execFileSync('curl', ['-fsSL', url], { maxBuffer: 8 * 1024 * 1024 })
      const data = JSON.parse(cmd('https://api.polyhaven.com/files/' + name))
      writeFileSync(dest, cmd(data[channel]['1k'].jpg.url))
    }
    ctx.drawImage(await loadImage(dest), 0, 0, size, size)
    return ctx.getImageData(0, 0, size, size)
  }
  const color = await load('Diffuse')
  if (!['velvet', 'bronze'].includes(id))
    writeFileSync('public/materials/' + id + '.webp', raw.toBuffer('image/webp', 85))
  if (['parquet', 'marble', 'oak'].includes(id)) continue
  const arm = await load('arm'),
    normal = await load('nor_gl')
  for (let i = 0; i < normal.data.length; i += 4) normal.data[i + 2] = arm.data[i + 1]
  ctx.putImageData(normal, 0, 0)
  writeFileSync('public/materials/' + id + 'NR.webp', raw.toBuffer('image/webp', 92))
}
