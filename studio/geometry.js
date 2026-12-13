import { writeFileSync, mkdirSync } from 'node:fs'
import * as T from 'three'
import { rooms } from '../public/plan.js'
import { litMeshes } from './lit-meshes.js'

const dir = process.env.STUDIO + '/geometry/'
mkdirSync(dir, { recursive: true })
for (const r of rooms) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(r.id)) continue
  const parts = [],
    finishes = [],
    tableLayout = {},
    corners = []
  for (const child of litMeshes(r)) {
    const { attributes, index } = child.geometry,
      v = attributes.position.array
    const triangles = new Float32Array(index.array.length * 3)
    for (const [i, id] of index.array.entries())
      for (let j = 0; j < 3; j++) triangles[3 * i + j] = v[3 * id + j]
    // Colour and surface type for each Embree primitive, in scene order.
    // The first vertex identifies the homogeneous material of this face.
    const sample = Buffer.alloc((index.array.length / 3) * 4)
    for (let tri = 0; tri < index.array.length / 3; tri++) {
      const id = index.array[tri * 3]
      for (let j = 0; j < 3; j++)
        sample[tri * 4 + j] = Math.round(
          255 * Math.sqrt(Math.min(1, attributes.tint.array[id * 3 + j])),
        )
      sample[tri * 4 + 3] = attributes.finish.array[id]
    }
    if (child.userData.chairs) {
      for (const { transform } of child.userData.chairs) {
        const output = triangles.slice(),
          point = new T.Vector3()
        for (let i = 0; i < output.length; i += 3)
          point.fromArray(output, i).applyMatrix4(transform).toArray(output, i)
        parts.push(Buffer.from(output.buffer))
        finishes.push(sample)
      }
    } else {
      parts.push(Buffer.from(triangles.buffer))
      finishes.push(sample)
      if (child.userData.table) {
        const count = triangles.length / 9
        tableLayout[child.userData.table.id] = {
          batch: corners.length / 2,
          first: parts.reduce((n, part) => n + part.length / 36, 0) - count,
          count,
        }
      }
      corners.push(Buffer.from(v.buffer), Buffer.from(attributes.normal.array.buffer))
    }
  }
  writeFileSync(
    dir + r.id + '.corners',
    Buffer.concat(
      corners.map((data, i) => {
        const header = Buffer.alloc(4)
        header.writeUInt32LE(data.length / 12)
        return i % 2 ? data : Buffer.concat([header, data])
      }),
    ),
  )
  writeFileSync(dir + r.id + '.tables.json', JSON.stringify(tableLayout))
  writeFileSync(dir + r.id + '.surfaces', Buffer.concat(finishes))
  writeFileSync(dir + r.id + '.bin', Buffer.concat(parts))
}
