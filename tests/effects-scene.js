// Original die-cast toys. The basic and pooled variants share the geometry,
// shading, points, lights, depth test, camera and physical trajectories.
import * as T from 'three'
import { pitch, pieces, motes } from './effects-physics.js'

function dieCast(kind) {
  const pos = [],
    tint = [],
    indices = []
  const paint = 0,
    metal = 0xce9950,
    iron = 0x26313e,
    rubber = 0x171a22,
    chrome = 0xc6d0d7,
    glass = 0x214263
  function point([x, y, z], material) {
    const rgb = new T.Color(material || 0xffffff)
    pos.push(x, y, z)
    tint.push(
      rgb.r,
      rgb.g,
      rgb.b,
      material === paint ? 1 : material === glass ? 2 : material === 0xffde93 ? 3 : 0,
    )
  }
  function face(a, b, c, m) {
    const first = pos.length / 3
    point(a, m)
    point(b, m)
    point(c, m)
    indices.push(first, first + 1, first + 2)
  }
  function solid(x, y, z, w, h, d, r, m, slope = 1) {
    const row = (height, s) => {
      const a = w * s * 0.5,
        b = d * s * 0.5,
        k = r * s
      return [
        [a, -b + k],
        [a, b - k],
        [a - k, b],
        [-a + k, b],
        [-a, b - k],
        [-a, -b + k],
        [-a + k, -b],
        [a - k, -b],
      ].map(([u, v]) => [u + x, height + y, v + z])
    }
    const b = row(-h * 0.5, 1),
      t = row(h * 0.5, slope)
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8
      face(b[j], t[j], b[k], m)
      face(t[j], t[k], b[k], m)
      if (j > 0 && j < 7) {
        face(b[0], b[j], b[k], m)
        face(t[0], t[k], t[j], m)
      }
    }
  }
  function box(x, y, z, w, h, d, m, buried = null) {
    const a = w * 0.5,
      b = h * 0.5,
      c = d * 0.5
    const corners = Array.from({ length: 8 }, (_, i) => [
      x + (i & 1 ? a : -a),
      y + (i & 2 ? b : -b),
      z + (i & 4 ? c : -c),
    ])
    for (const [side, a, b, c, d] of [
      ['-z', 0, 1, 3, 2],
      ['+z', 4, 6, 7, 5],
      ['-x', 0, 2, 6, 4],
      ['+x', 1, 5, 7, 3],
      ['-y', 0, 4, 5, 1],
      ['+y', 2, 3, 7, 6],
    ]) {
      // Omit a face only when all its corners lie inside a convex
      // solid of this same rigid piece. No exposed edges are removed.
      if (side === buried) continue
      face(corners[a], corners[c], corners[b], m)
      face(corners[a], corners[d], corners[c], m)
    }
  }
  function wheel(x, r, w, m, detail) {
    const ring = (a, i) => [
      a,
      Math.cos((Math.PI * 2 * i) / detail) * r,
      Math.sin((Math.PI * 2 * i) / detail) * r,
    ]
    const l = x - w * 0.5,
      b = x + w * 0.5
    for (let j = 0; j < detail; j++) {
      const a = ring(l, j),
        c = ring(b, j),
        d = ring(b, j + 1),
        e = ring(l, j + 1)
      face(a, e, c, m)
      face(e, d, c, m)
      // The small concentric hub cylinders overlap. The inward disk of
      // each sits completely inside the larger cylinder. They move as
      // one rigid piece, so neither disk can be exposed during the test.
      if (x <= 0) face([l, 0, 0], e, a, m)
      if (x >= 0) face([b, 0, 0], c, d, m)
    }
  }
  if (kind === 0) {
    solid(0, 0, 0, 1.468, 0.29, 2.95, 0.145, paint, 0.984)
    solid(0, -0.102, 0, 1.508, 0.068, 3.008, 0.172, chrome)
    for (const side of [-1, 1]) {
      box(0.745 * side, 0.041, 0, 0.038, 0.037, 1.31, metal)
      box(0.75 * side, 0.063, -0.27, 0.044, 0.041, 0.215, chrome)
    }
    box(0, 0.037, 1.474, 0.82, 0.123, 0.045, iron, '-z')
    // The exposed interior under the detachable cabin remains a single
    // rigid chassis. Inlaid seats and brass ribs break up its flat plate.
    function inlay(x, y, z, w, d, m) {
      const a = [x - w, y, z - d],
        b = [x + w, y, z - d],
        c = [x + w, y, z + d],
        e = [x - w, y, z + d]
      face(a, c, b, m)
      face(a, e, c, m)
    }
    inlay(0, 0.148, 0, 0.58, 1.29, iron)
    for (const side of [-1, 1]) {
      inlay(side * 0.285, 0.157, -0.07, 0.235, 0.432, 0x804335)
      inlay(side * 0.285, 0.166, -0.344, 0.231, 0.019, metal)
    }
    for (let j = 0; j < 5; j++) inlay(0, 0.16, 0.67 + 0.114 * j, 0.359, 0.018, chrome)
    inlay(0, 0.162, -0.941, 0.31, 0.107, metal)
  } else if (kind === 1) {
    solid(0, -0.041, 0, 1.389, 0.485, 1.504, 0.122, glass, 0.795)
    solid(0, 0.235, 0, 1.202, 0.11, 1.309, 0.132, paint, 0.921)
    for (const side of [-1, 1]) {
      box(0.094 * side, 0.295, 0, 0.099, 0.009, 1.168, 0xf8e6c3)
      box(0.628 * side, -0.052, -0.121, 0.129, 0.434, 0.066, metal)
    }
  } else if (kind < 4) {
    const front = kind === 2,
      depth = front ? 0.799 : 0.649
    solid(0, 0, 0, 1.426, 0.202, depth, 0.09, paint, 0.94)
    for (const side of [-1, 1]) {
      box(0.094 * side, 0.104, 0, 0.099, 0.013, depth * 0.915, 0xf8e6c3, '-y')
      box(
        0.515 * side,
        0.004,
        (front ? 1 : -1) * depth * 0.5,
        0.26,
        0.123,
        0.086,
        front ? 0xffde93 : 0xad241c,
      )
    }
    if (!front) box(0, 0.056, -0.331, 0.681, 0.064, 0.059, metal, '+z')
  } else {
    wheel(0, 0.313, 0.227, rubber, 12)
    wheel((kind < 6 ? -1 : 1) * 0.11, 0.198, 0.047, metal, 10)
    wheel((kind < 6 ? -1 : 1) * 0.138, 0.11, 0.038, iron, 8)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('enamel', new T.Float32BufferAttribute(tint, 4))
  g.setIndex(indices)
  g.computeVertexNormals()
  // Index only matching flat normals. Retain a crease at every hard edge.
  const lookup = new Map(),
    normal = g.attributes.normal.array
  const positions = [],
    normals = [],
    colors = [],
    index = []
  for (let j = 0; j < indices.length; j++) {
    const p = pos.slice(j * 3, j * 3 + 3),
      n = normal.subarray(j * 3, j * 3 + 3),
      c = tint.slice(j * 4, j * 4 + 4)
    const key = p.join(',') + '/' + n.join(',') + '/' + c.join(',')
    let id = lookup.get(key)
    if (id === undefined) {
      id = positions.length / 3
      positions.push(...p)
      normals.push(...n)
      colors.push(...c)
      lookup.set(key, id)
    }
    index.push(id)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('enamel', new T.Float32BufferAttribute(colors, 4))
  g.setIndex(index)
  return g
}

const common = `
uniform vec2 grid;
uniform float age;
const float pitch=${pitch.toFixed(3)};
vec2 origin(float id){
 return (vec2(mod(id,grid.x),floor(id/grid.x))-.5*(grid-1.))*pitch;
}
vec4 lamp(float id){
 vec2 q=origin(id)+vec2(.25*sin(id+8.*age),.26*cos(id*.7+6.*age));
 float energy=age<0.?0.:(.4+1.35*exp(-age*3.8))*(1.+.22*sin(id+age*23.));
 return vec4(q.x,1.04+.42*sin(id*1.3+age*7.),q.y,energy);
}
vec3 palette(float id){
 float k=mod(id+floor(id/grid.x)*3.,5.);
 return k<.5?vec3(.014,.34,.33):k<1.5?vec3(.75,.059,.06):k<2.5?vec3(.93,.49,.042):
 k<3.5?vec3(.032,.188,.527):vec3(.8,.747,.625);
}
`
const finish = `
vec3 film(vec3 c){return c/(1.+.43*c);}
`
const bodyVertex = `
${common}
attribute vec4 enamel;
#ifdef POOLED
 attribute vec4 offset;
 attribute vec4 turn;
#else
 uniform vec4 offset;
 uniform vec4 turn;
#endif
varying vec3 color;
vec3 spin(vec3 p){return p+2.*cross(turn.xyz,cross(turn.xyz,p)+turn.w*p);}
void main(){
 vec3 p=spin(position)+offset.xyz,n=spin(normal);
 vec3 view=normalize(cameraPosition-p);
 vec3 sun=normalize(vec3(-.84,1.,.46));
 vec3 c=enamel.w==1.?palette(offset.w):enamel.rgb;
 vec4 glow=lamp(offset.w);
 vec3 d=glow.xyz-p;
 float dist=dot(d,d);
 // Every light is local to its own toy and receiving floor tile.
 vec3 local=vec3(1.55,.52,.11)*glow.w*(.21+.95*max(dot(n,normalize(d)),0.))/(.32+dist);
 float gloss=pow(max(dot(n,normalize(view+sun)),0.),43.);
 vec3 refl=reflect(-view,n);
 float strip=smoothstep(.6,.92,refl.y)*smoothstep(.012,.1,abs(refl.x+.08));
 vec3 base=c*(vec3(.22,.26,.34)+.33*max(0.,n.y)+vec3(1.24,1.,.71)*max(dot(n,sun),0.)+local);
 color=base+vec3(1.,.8,.6)*(.63*gloss)+vec3(.8,.96,1.)*strip*(enamel.w==2.?.46:.12);
 if(enamel.w==3.)color+=vec3(1.64,.68,.15);
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`
const bodyFragment = `
${finish}
varying vec3 color;
void main(){
 gl_FragColor=vec4(film(color),1.);
 #include <colorspace_fragment>
}`
const groundVertex = `
uniform vec2 extent;
varying vec2 p;
void main(){
 p=position.xy*extent;
 gl_Position=projectionMatrix*viewMatrix*vec4(p.x,0.,p.y,1.);
}`
const groundFragment = `
${common}
${finish}
varying vec2 p;
uniform float cars;
void main(){
 vec2 border=grid*pitch*.5-abs(p);
 float edge=min(border.x,border.y);
 float aa=length(fwidth(p))*.48;
 vec3 c;
 if(edge>=0.){
   vec2 board=p/pitch+.5*grid;
   vec2 cell=floor(board),q=(fract(board)-.5)*pitch;
   float id=cell.x+grid.x*cell.y;
   c=vec3(.018,.037,.051)*(1.+.095*cos(p.x*2.2)+.041*sin(p.y*3.));
   float line=max(abs(q.x),abs(q.y));
   float seam=1.-smoothstep(.023,.026+aa,pitch*.5-line);
   c*=1.-.52*seam;
   float lane=1.-smoothstep(.017,.029+aa,abs(abs(q.x)-1.77));
   c+=vec3(.12,.09,.047)*lane*(1.-smoothstep(1.69,1.82,abs(q.y)));
   float dash=1.-smoothstep(.1,.15+aa,abs(abs(q.x)-1.58));
   c+=vec3(.49,.29,.09)*dash*(1.-smoothstep(.018,.028+aa,abs(abs(q.y)-1.772)));
   if(id<cars){
     vec4 glow=lamp(id);
     vec3 d=glow.xyz-vec3(p.x,0.,p.y);
     float power=glow.y*glow.w/(.18+dot(d,d));
     c+=vec3(.76,.184,.016)*power*(1.-smoothstep(1.57,pitch*.5,line));
   }
 }else{
   float gold=1.-smoothstep(.082,.105+aa,abs(edge+.27));
   float rim=1.-smoothstep(.043,.068+aa,abs(edge+.59));
   c=mix(vec3(.007,.011,.018),vec3(.065,.032,.019),smoothstep(-.93,-.72,edge));
   c+=vec3(.63,.34,.104)*(gold+.44*rim);
 }
 gl_FragColor=vec4(film(c),1.);
 #include <colorspace_fragment>
}`

function instanced(source, count) {
  const g = new T.InstancedBufferGeometry()
  g.index = source.index
  for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr)
  g.instanceCount = count
  return g
}
export function effects(renderer, sim, pooled) {
  const scene = new T.Scene()
  const { width, depth, columns, rows, count, total, sparks, bodies, points, charge } = sim
  const buffer = renderer.getDrawingBufferSize(new T.Vector2())
  const aspect = buffer.x / buffer.y
  const span = Math.max(
    width * 0.995 + depth * 0.153 + 2.57,
    (0.825 * (depth * 0.995 + width * 0.153) + 3.97) * aspect,
  )
  const cam = new T.OrthographicCamera(
    -span / 2,
    span / 2,
    (span / aspect) * 0.5,
    (-span / aspect) * 0.5,
    0.05,
    420,
  )
  cam.position.set(3.4, 29, 22).normalize().multiplyScalar(191)
  cam.lookAt(0, 0, 0)
  const uniforms = {
    grid: { value: new T.Vector2(columns, rows) },
    age: { value: -1 },
    cars: { value: count },
    extent: { value: new T.Vector2(span * 3, span * 3) },
    pixelScale: { value: buffer.x / span },
  }
  const pool = []
  function upload(a) {
    a.setUsage(T.DynamicDrawUsage)
    pool.push(a)
    return a
  }
  function add(o, priority) {
    o.frustumCulled = false
    o.matrixAutoUpdate = false
    o.renderOrder = priority
    scene.add(o)
    return o
  }
  const plane = new T.PlaneGeometry(1, 1)
  const ground = new T.ShaderMaterial({
    uniforms,
    vertexShader: groundVertex,
    fragmentShader: groundFragment,
    side: T.DoubleSide,
  })
  add(new T.Mesh(plane, ground), -2)
  const shadow = instanced(plane, total)
  const poses = upload(new T.InstancedInterleavedBuffer(bodies, 8))
  shadow.setAttribute('offset', new T.InterleavedBufferAttribute(poses, 4, 0))
  add(
    new T.Mesh(
      shadow,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        vertexShader: `
   attribute vec4 offset;
   uniform float cars;
   varying vec2 q;
   varying float strength;
   void main(){
    q=position.xy*2.;
    float h=offset.y;
    float k=floor(float(gl_InstanceID)/cars);
    vec2 size=k<1.?vec2(1.3,2.1):k<4.?vec2(1.12,1.08):vec2(.61);
    vec2 p=offset.xz+vec2(.21,-.15)*h+q*(size+.13*h);
    strength=.71/(.64+h);
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,.01,p.y,1.);
   }`,
        fragmentShader: `varying float strength;varying vec2 q;
  void main(){gl_FragColor=vec4(.015,.009,.006,strength*(1.-smoothstep(.018,1.,dot(q,q))));}`,
      }),
    ),
    1,
  )
  const bodyUniforms = {
    ...uniforms,
    offset: { value: new T.Vector4() },
    turn: { value: new T.Vector4() },
  }
  const body = new T.ShaderMaterial({
    uniforms: bodyUniforms,
    defines: pooled ? { POOLED: 1 } : {},
    vertexShader: bodyVertex,
    fragmentShader: bodyFragment,
  })
  // The comparison intentionally retains shared geometry even in the basic
  // renderer. It changes submission granularity and buffer reuse only.
  // The two wheels on each side share their casting and hub direction.
  for (let k = 0; k < pieces; k += k >= 4 ? 2 : 1) {
    const g = dieCast(k),
      amount = k >= 4 ? 2 * count : count
    if (pooled) {
      const batch = instanced(g, amount)
      // The shadow pass and all six castings read the same pose buffer.
      // InstanceCount bounds each draw. Attribute offsets are in floats.
      const base = k * count * poses.stride
      batch.setAttribute('offset', new T.InterleavedBufferAttribute(poses, 4, base))
      batch.setAttribute('turn', new T.InterleavedBufferAttribute(poses, 4, base + 4))
      add(new T.Mesh(batch, body), 0)
    } else {
      for (let i = 0; i < amount; i++) {
        const slot = 8 * (k * count + i)
        const mesh = add(new T.Mesh(g, body), 0)
        mesh.onBeforeRender = () => {
          bodyUniforms.offset.value.fromArray(bodies, slot)
          bodyUniforms.turn.value.fromArray(bodies, slot + 4)
          body.uniformsNeedUpdate = true
        }
      }
    }
  }
  const confetti = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
    uniform float age,pixelScale;
    attribute float charge;
    varying vec3 hue;
    void main(){
      float progress=age/(.79+.62*charge);
      float focus=max(0.,1.-progress);
      hue=mix(vec3(.98,.36,.092),vec3(.99,.95,.58),charge)*focus;
      if(charge<.18)hue=vec3(.14,.84,1.)*focus;
      gl_PointSize=clamp(pixelScale*(.117+.154*charge),2.,21.);
      gl_Position=age<0.?vec4(0.,0.,2.,1.):projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec3 hue;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        gl_FragColor=vec4(hue,1.-smoothstep(.015,.97,d));
      }`,
  })
  for (let i = 0; i < count; i += pooled ? count : 1) {
    const g = new T.BufferGeometry()
    const first = i * motes,
      n = pooled ? sparks : motes
    const a = upload(new T.BufferAttribute(points.subarray(3 * first, 3 * (first + n)), 3))
    g.setAttribute('position', a)
    g.setAttribute('charge', new T.BufferAttribute(charge.subarray(first, first + n), 1))
    add(new T.Points(g, confetti), 2)
  }
  function render(time) {
    uniforms.age.value = time
    for (let i = 0; i < pool.length; i++) pool[i].needsUpdate = true
    renderer.render(scene, cam)
  }
  function dispose() {
    const geometry = new Set(),
      shaders = new Set()
    for (const m of scene.children) {
      geometry.add(m.geometry)
      shaders.add(m.material)
    }
    for (const g of geometry) g.dispose()
    for (const m of shaders) m.dispose()
    scene.clear()
    renderer.renderLists.dispose()
  }
  // Account for unique GL attributes. Several wheels share one mould,
  // and interleaved vector pairs occupy a single dynamic buffer.
  const buffers = new Set()
  for (const { geometry: g } of scene.children) {
    if (g.index) buffers.add(g.index)
    for (const a of Object.values(g.attributes))
      buffers.add(a.isInterleavedBufferAttribute ? a.data : a)
  }
  let bytesStored = 0
  for (const a of buffers) bytesStored += a.array.byteLength
  return {
    render,
    dispose,
    bytesStored,
    objects: scene.children.length,
    uploads: pool.length,
    bytesUploaded: pool.reduce((sum, a) => sum + (a.array.byteLength || 0), 0),
  }
}
