// A fresh CPU-only room builder for surface and fit checks. Keep real kit
// meshes and dimensions, but never ask the browser to load textures or lights.
import { readFileSync } from 'node:fs'
import * as T from 'three'
import * as plan from '../public/plan.js'
import { seatsAt } from '../public/life.js'
import { furnish } from '../public/furnish.js'
import * as palace from '../public/palace.js'
import { worldSource } from '../studio/world-source.js'

export function makeRoomModel({ coverTables, sign = () => new T.Texture(), palaceKit = palace }) {
  const source = worldSource(process.env.WORLD || 'public/world.js')
  const files = ['atelier', 'watch'].map(
    (name) => Uint8Array.from(readFileSync('public/materials/' + name + '.bin')).buffer,
  )
  return new Function(
    'T',
    'plan',
    'seatsAt',
    'furnish',
    'coverTables',
    'palaceKit',
    'files',
    'sign',
    `
    const { roomAt, rooms, tables, level, distance } = plan
    const { palace, envelope, fountains } = palaceKit
    const matchMedia=()=>({matches:true})
    ${source}
    for (const file of files) decodeKit(file)
    scene = new T.Scene()
    cast = new T.Scene()
    tex = new Proxy({}, {get:(textures,name)=>textures[name]??=new T.Texture()})
    sampler = {load:()=>new T.Texture()}
    bouncedLight=async()=>{}
    illuminate=async()=>{}
    return r=>{
      build(r)
      return built[r.id]
    }
    `,
  )(T, plan, seatsAt, furnish, coverTables, palaceKit, files, sign)
}
