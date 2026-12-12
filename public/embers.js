// Local, metre-scale emitters for the moving actor pass. The opaque fittings
// and their static lighting are complete even when this layer is absent.
export function createEmbers(T, cast) {
  const centers = [],
    shapes = [],
    sources = [],
    indices = []
  const vertex = (center, shape, source) => {
    centers.push(...center)
    shapes.push(...shape)
    sources.push(...source)
  }
  // A tapered flame has volume from every angle. Each ring carries a travel
  // coordinate so a disturbance reaches the tip after it leaves the wick.
  function tongue(center, radius, rise, phase, kind) {
    const start = centers.length / 3,
      rings = 7,
      sectors = 8
    const source = [kind, radius, rise, phase]
    for (let row = 0; row <= rings; row++) {
      for (let side = 0; side < sectors; side++) {
        const angle = (side * Math.PI * 2) / sectors
        vertex(center, [Math.cos(angle), Math.sin(angle), row / rings], source)
        if (row === rings) continue
        const i = start + row * sectors + side,
          j = start + row * sectors + ((side + 1) % sectors)
        indices.push(i, i + sectors, j, j, i + sectors, j + sectors)
      }
    }
  }
  // A halo and a spark are soft discs at a physical point, depth tested
  // against the grate, wax, table, furniture and visitors.
  function disc(center, radius, rise, phase, kind) {
    const start = centers.length / 3
    for (const y of [-1, 1])
      for (const x of [-1, 1]) vertex(center, [x, y, 0], [kind, radius, rise, phase])
    for (const i of [0, 1, 2, 2, 1, 3]) indices.push(start + i)
  }
  function wick(x, y, z, radius, height, phase) {
    tongue([x, y, z], radius, height, phase, 1)
    disc([x, y + height * 0.44, z], radius * 5.8, 0, phase, 2)
  }
  const axis = 1.916 / Math.SQRT2
  for (const x of [-axis, axis])
    for (const z of [-axis, axis]) wick(x, 1.136 + 0.6, z, 0.046, 0.204, 5.83 + x * 1.37 + z * 0.71)
  const split = indices.length
  // Home's stove faces east. Map its local abscissa to minus Z after the
  // quarter turn in the room builder. Stay inside the brass grate at -10.056.
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++) {
      const h = 0.281 + ((s + j + 3) % 3) * 0.153
      wick(-10.345, 2.243 + h, 5.606 - s * (1.142 + j * 0.245), 0.038, 0.136, 8.11 + s * 2.7 + j * 1.59)
    }
  for (let j = -5; j <= 5; j++) {
    const phase = 11 + j * 2.72
    const z = 5.606 - j * 0.162
    tongue([-10.312, 0.445, z], 0.106, 0.543 + 0.083 * Math.cos(phase), phase, 0)
    disc([-10.232, 0.554, z], 0.196, 0, phase, 2)
    disc([-10.283, 0.615, z], 0.016, 0.778 + 0.143 * Math.sin(phase), phase, 3)
  }
  const geometry = new T.BufferGeometry()
  for (const [name, data, n] of [
    ['position', centers, 3],
    ['shape', shapes, 3],
    ['source', sources, 4],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(data, n))
  geometry.setIndex(indices)
  // The two ranges are separated by more than ten metres. Cull against
  // only the live one and include the maximum extent of its rising sparks.
  const tapers = new T.Sphere(new T.Vector3(0, 1.834, 0), 2.32)
  const stove = new T.Sphere(new T.Vector3(-10.3, 1.72, 5.606), 2.46)
  const rest = indices.length - split
  const clock = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { seconds: clock },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float seconds;
      attribute vec3 shape;
      attribute vec4 source;
      varying vec2 soft;
      varying vec4 energy;
      void main(){
        float kind=source.x, radius=source.y, height=source.z, seed=source.w;
        float t=seconds*(.89+.12*sin(2.43*seed));
        float flutter=.55*sin(5.12*t+seed)+.28*sin(8.72*t-seed)+.17*sin(2.73*t+2.*seed);
        vec3 p=position;
        vec4 eye;
        soft=vec2(0.);
        if(kind<1.5){
          bool fire=kind<.5;
          float f=shape.z;
          float rise=height*(1.+flutter*(fire?.35:.088));
          float bend=.7*sin(t*5.9-3.1*f+seed)+.3*sin(9.3*t-4.*f-seed);
          float profile=pow(max(.0001,sin(f*3.141593)),.67)*(1.46-f);
          vec2 lean=vec2(bend*.41,bend)*(fire?.184:.021)*f*f;
          p.xz+=shape.xy*radius*profile+lean;
          p.y+=f*rise;
          eye=modelViewMatrix*vec4(p,1.);
          vec3 towards=normalize(cameraPosition-(modelMatrix*vec4(p,1.)).xyz);
          float face=max(0.,dot(towards.xz,shape.xy));
          float fade=smoothstep(.0,.24,f)*(1.-smoothstep(.52,1.,f));
          vec3 tint=mix(vec3(1.,.50,.061),vec3(1.,.083,.005),f);
          float alpha=(fire?.72:.46)*fade*(.34+.66*face)*(.85+.15*flutter);
          energy=vec4(tint,alpha);
        }else{
          soft=shape.xy;
          float alpha=.054+.039*flutter;
          vec3 tint=vec3(1.,.228,.023);
          if(kind>2.5){
            float age=fract(t*.49+seed);
            p.y+=height*age*(1.62-.62*age);
            p.z+=age*.096*sin(seed+age*5.7);
            float heat=max(0.,sin(seed*2.58+floor(t*.49+seed)*2.41));
            alpha=heat*smoothstep(.0,.16,age)*(1.-smoothstep(.28,.88,age))*.92;
            tint=vec3(1.,.36,.054);
          }
          eye=modelViewMatrix*vec4(p,1.);
          eye.xy+=soft*radius;
          energy=vec4(tint,alpha);
        }
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 soft;
      varying vec4 energy;
      void main(){
        float d=max(0.,1.-dot(soft,soft));
        gl_FragColor=vec4(energy.rgb,energy.a*d*d*d);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Hearth and taper light'
  mesh.visible = false
  mesh.renderOrder = 14
  cast.add(mesh)
  return function update(r, seconds, active) {
    mesh.visible = !!active && (r?.id === 'arena' || r?.id === 'home')
    if (!mesh.visible) return
    mesh.position.set(r.x, 0, r.z)
    const arena = r.id === 'arena'
    geometry.boundingSphere = arena ? tapers : stove
    geometry.setDrawRange(arena ? 0 : split, arena ? split : rest)
    clock.value = seconds
  }
}
