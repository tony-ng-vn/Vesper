import { seatBlend } from './locomotion.js'
import { me, resting, stop, bindNavigation, configure, advance } from './navigation.js'
export * from './navigation.js'
import { unpackModel, unpackVista, unpackLight } from './asset-wire.js'
import { houseTime, setHands, printFace } from './horology.js'
import { coverTables } from './baize.js'
import { lightRooms, loadProbes, probe as sampleRoomLight, probeDirection } from './probes.js'
import { viewpoints } from './lens.js'
import { guestStyles } from './wardrobe.js'
import { createHands } from './hands.js'
import { placeById, seatsAt } from './life.js'
import { createEmbers } from './embers.js'
import { furnish } from './furnish.js'
import { createCompany, strolls } from './cast.js'
import { palace, envelope, fountains } from './palace.js'
import * as T from '/lib/three.module.min.js'
import { residents, rooms, roomAt, tables, level, distance } from './plan.js'
import { textures, sign } from './art.js'
const deviceMotion = matchMedia('(prefers-reduced-motion: reduce)')
let still = false
const reduced = {
  get matches() {
    return still || deviceMotion.matches
  },
}
const pi = Math.PI,
  tau = 2 * pi
const brass = 0xb17c3b,
  gold = 0xf2be6b,
  dark = 0x232127,
  walnut = 0x522d20,
  stone = 0x726151,
  iron = 0x363134,
  pale = 0xd1bd96,
  red = 0x702329,
  green = 0x18524c
let domestic, scene, cast, cam, renderer, tex, root, batch, matrix, offset, angle, room, cold, high
const V = T.Vector3,
  M = T.Matrix4,
  geoCache = {},
  built = {},
  names = {},
  figures = new Map()
const boxG = new T.BoxGeometry(),
  sphereG = new T.SphereGeometry(1, 8, 5),
  planeG = new T.PlaneGeometry()
const kit = {}
function decodeKit(buffer) {
  const data = new DataView(buffer)
  let i = 0
  while (i < data.byteLength) {
    const name = new TextDecoder().decode(new Uint8Array(buffer, i, 12)).replaceAll('\0', '')
    const tint = data.getUint32(i + 12, true),
      kind = data.getUint32(i + 16, true),
      count = data.getUint32(i + 20, true),
      indices = data.getUint32(i + 24, true)
    i += 28
    const positions = new Float32Array(count * 3),
      normals = new Float32Array(count * 3)
    for (let j = 0; j < count; j++, i += 12)
      for (let k = 0; k < 3; k++) {
        positions[j * 3 + k] = data.getInt16(i + k * 2, true) / 12500
        normals[j * 3 + k] = data.getInt16(i + 6 + k * 2, true) / 32767
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(positions, 3))
    g.setAttribute('normal', new T.BufferAttribute(normals, 3))
    g.setIndex(new T.BufferAttribute(new Uint16Array(buffer, i, indices), 1))
    i += indices * 2
    ;(kit[name] ??= []).push({ g, kind, tint })
  }
}
function model(name, scale = 1, y = 0, cloth, z = 0) {
  for (const { g, tint, kind } of kit[name] || [])
    add(g, 0, y, z, scale, scale, scale, tint === 0x123456 || tint === 0x9d2633 ? cloth : tint, kind)
}
// Keep the deadline alive through body consumption on browsers without
// AbortSignal.timeout. Only a speculative lighting request gets a second
// chance when its owner becomes an active room.
async function readAsset(url, ms, { gzip = false, owner, ...options } = {}) {
  const controller = new AbortController()
  const warm = owner?.warm
  if (owner) owner.pendingBounce = controller
  const timer = setTimeout(() => {
    if (warm && !owner.closed) owner.retryBounce = true
    controller.abort()
  }, ms)
  try {
    const response = await fetch(url, { ...options, signal: controller.signal })
    if (!response.ok || owner?.closed) return
    const payload = gzip
      ? new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
      : response
    let bytes = await payload.arrayBuffer()
    // Server-side HTTP compression is transparent. A static host can also
    // serve an explicitly wrapped kit under exactly the same preload URL.
    if (!gzip && bytes.byteLength >= 4) {
      if (new DataView(bytes).getUint16(0) === 0x1f8b)
        bytes = await new Response(
          new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
      if (new DataView(bytes).getUint32(0) === 0x56415432) return unpackModel(bytes)
    }
    return bytes
  } finally {
    clearTimeout(timer)
    if (owner) owner.pendingBounce = null
  }
}
async function loadWorkshop() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await readAsset('/materials/atelier.bin', 8500, {
        cache: attempt ? 'reload' : 'default',
      })
      if (!result) continue
      decodeKit(result)
      return
    } catch {
      for (const name of Object.keys(kit)) if (name !== 'watch') delete kit[name]
    }
  }
  console.warn('Atelier unavailable. Using the built-in furniture.')
}
export const workshopReady = loadWorkshop()

// Only the Bells table uses this mesh. Beyond a shared doorway we draw
// the prebuilt vista, so the rest of the house never waits for its model.
let timekeeper,
  watchSettled = false
function watchFor(r) {
  if (watchSettled || kit.watch || !r) return
  const court = rooms.find((room) => room.id === 'horology')
  if (Math.abs(r.u - court.u) + Math.abs(r.v - court.v) > 1) return
  timekeeper ??= readAsset('/materials/watch.bin', 4100)
    .then((bytes) => {
      if (bytes) decodeKit(bytes)
    })
    .catch(() => {
      delete kit.watch
    })
    .finally(() => {
      watchSettled = true
    })
  return timekeeper
}

let inMotion = false,
  quick = false
let pendingMaps = 0,
  scans = {},
  renderVersion = 0,
  sampler
const mirror = { value: null },
  mirrorPass = { value: 0 },
  clarity = { value: 0 },
  viewport = { value: new T.Vector2() }
let reflector, reflectionCam, gardenSky, gardenLeaves, waterFeature
const sunlight = { value: null }
function scan(name, baked = false, owner = null) {
  // Keep the same sampler binding if a CDN request needs a retry.
  if (owner) owner.pendingImages++
  if (!owner?.warm) pendingMaps++
  const done = () => {
    if (owner) owner.pendingImages--
    if (!owner?.warm && !owner?.closed) pendingMaps--
    if (!owner || (!owner.closed && !owner.warm && built[owner.id]?.visible)) renderVersion++
  }
  const texture = sampler.load('/materials/' + name, done, undefined, () => {
    if (owner?.closed) return done()
    new T.ImageLoader().load(
      '/materials/' + name + '?retry=1',
      (image) => {
        texture.image = image
        texture.needsUpdate = true
        done()
      },
      undefined,
      done,
    )
  })
  if (!baked) texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = software ? 1 : 4
  return texture
}
function materials() {
  sampler = new T.TextureLoader()
  scans.feltLight = { value: scan('felt.webp', true) }
  for (const name of [
    'ashlar',
    'ashlarNR',
    'bronzeNR',
    'tiles',
    'tilesNR',
    'marble',
    'oak',
    'velvetNR',
  ])
    scans[name] = { value: scan(name === 'ashlarNR' ? 'ashlarNR2.webp' : name + '.webp') }
}
function reflectedWorld(detailed) {
  clarity.value = 0
  mirror.value = null
  if (!detailed || oldRoom.v === -2) return
  if (!reflector) {
    reflector = new T.WebGLRenderTarget(2, 2, {
      // Preserve coverage of bright arches in the low-resolution reflection.
      // A narrow line skipped here spreads across many polished floor pixels.
      samples: globalThis.navigator?.deviceMemory <= 2 ? 0 : 4,
      minFilter: T.LinearMipmapLinearFilter,
      generateMipmaps: true,
    })
    reflectionCam = new T.PerspectiveCamera()
  }
  renderer.getDrawingBufferSize(viewport.value)
  const scale = Math.min(0.47, 740 / viewport.value.x)
  reflector.setSize(Math.round(viewport.value.x * scale), Math.round(viewport.value.y * scale))
  reflectionCam.copy(cam)
  reflectionCam.position.y = 2 * built[oldRoom.id].position.y - cam.position.y
  reflectionCam.rotation.set(-cam.rotation.x, cam.rotation.y, 0, 'YXZ')
  reflectionCam.updateMatrixWorld()
  // Sub-pixel trim in the half-resolution reflection adds shimmer and
  // doubles the cost of the glass trusses. Keep structural profiles.
  const reflected = []
  scene.traverseVisible((obj) => {
    const primary = obj.userData.reflectedCount ?? (obj.geometry?.userData.primary || null)
    if (primary == null || obj.geometry.drawRange.count <= primary) return
    reflected.push([obj.geometry, obj.geometry.drawRange.count])
    obj.geometry.setDrawRange(0, primary)
  })
  try {
    mirrorPass.value = 1
    renderer.setRenderTarget(reflector)
    renderer.render(scene, reflectionCam)
    if (oldRoom.id === 'promenade') waterFeature?.reflect?.(renderer, scene, cam, software)
  } finally {
    for (const [geometry, count] of reflected) geometry.setDrawRange(0, count)
    mirrorPass.value = 0
    renderer.setRenderTarget(null)
  }
  mirror.value = reflector.texture
  clarity.value = 1
}
// Fast motion path for integrated GPUs and software WebGL. Keep the same
// directional lighting, room tint and baked shadows as the full shader.
// Three's empty RGBA texture is transparent black. While the room RGB
// shadow atlas streams, keep the directional light and floor reflections.
const floorLight = `
 vec3 floorLight(vec2 uv){
   vec4 sampleLight=texture2D(baked,uv);
   return mix(vec3(199.,150.,105.)/255.,sampleLight.rgb,sampleLight.a);
 }`
// Use the same horizon, direct visibility and flagstone joints when a
// Performance turn hands the scene back to the full material pass.
const glassLighting = `
 const vec3 glassSun=normalize(vec3(-.53,.83,-.84));
 float forwardScatter(float mu,float g){
    return (1.-g*g)/pow(max(.08,1.+g*g-2.*g*mu),1.5);
 }
 // Project onto the ground along the sun. Compare elevation with the
 // first opaque silhouette on that ray. Atlas spans both station squares.
 float litAt(vec3 point,bool filterEdge){
   vec2 footprint=point.xz+point.y*vec2(53.,84.)/83.;
   vec2 uv=(footprint-vec2(-18.,34.))/vec2(48.,64.);
   if(max(abs(uv.x-.5),abs(uv.y-.5))>.5){
     // Both wing decks extend past the atlas. Continue their shadows
     // over the lawn to the actual eaves, 36.18 m off the centre line.
     vec2 roof=footprint-8.237*vec2(53.,84.)/83.;
     vec2 edge=abs(vec2(abs(roof.x)-23.99,roof.y-53.5))-vec2(12.19,6.655);
     return point.y>8.237?1.:smoothstep(-.07,.07,max(edge.x,edge.y));
   }
   uv.y=1.-uv.y;
   const vec2 meters=vec2(31.875,.12451172);
   // Zero is a clear ray. The lawn and the bases of the hedges sit
   // below the paving datum, outside the sun map's height range.
   float height=max(0.,point.y);
   if(!filterEdge)
     return smoothstep(-.095,-.032,height-dot(texture2D(sunlight,uv).rg,meters));
   // Compare depths at the four texel centres before interpolating
   // coverage. A receiver can cross a 31.25 mm cell without a hard step.
   const vec2 size=vec2(1536.,2048.);
   vec2 f=fract(uv*size-.5);
   uv-=f/size;
   vec4 h=vec4(dot(texture2D(sunlight,uv).rg,meters),
               dot(textureOffset(sunlight,uv,ivec2(1,0)).rg,meters),
               dot(textureOffset(sunlight,uv,ivec2(0,1)).rg,meters),
               dot(textureOffset(sunlight,uv,ivec2(1,1)).rg,meters));
   vec4 clear=smoothstep(-.095,-.032,height-h);
   return mix(mix(clear.x,clear.y,f.x),mix(clear.z,clear.w,f.x),f.y);
 }
 vec3 stationLight(vec3 n,float lit,float lantern){
   // Cool skylight from above, amber return from the paving.
   float exterior=step(1.5,station);
   float skylight=.315+.197*n.y+exterior*.061;
   float incident=max(0.,dot(n,glassSun))*lit;
   vec3 light=vec3(.677,.817,1.)*skylight+vec3(1.,.796,.554)*(incident*(2.85+exterior*.33)+lantern*.23);
   return light+vec3(1.,.69,.44)*(.095+.088*max(0.,dot(n,-glassSun)));
 }
 float outdoorPath(vec3 world){
   // Include the open-air section before the door, whichever room owns
   // the far surface.
   return clamp((max(world.z,cameraPosition.z)-60.)/max(.001,abs(world.z-cameraPosition.z)),0.,1.);
 }
 vec3 stationAir(vec3 color,float distanceToEye,float mu,float clear){
   // One extinction term for sky and sunlight. No independent glow
   // toward the sun in front of the room's shadowed joinery.
   vec3 air=vec3(.104,.151,.207)+vec3(1.,.773,.505)*(.32*forwardScatter(mu,.56)*clear);
   return mix(color,air,1.-exp(-.0038*distanceToEye));
 }
 vec2 paving(vec2 uv,out vec2 course,out vec2 offset){
   // The scan spans five courses, with the first vertical joint 98 px
   // into 1024. Three flags fit between the brass strips outside. The
   // interior uses metre squares starting at the threshold.
   course=uv*(station>1.5?vec2(.75,1.5):vec2(1.));
   offset=vec2(station>1.5?.5*step(.5,fract(course.y*.5)):0.,0.);
   return station>.5?(course+vec2(.48,0.))*.2:uv/5.95;
 }
`
const motionShader = `
 uniform sampler2D baked,ashlar,tiles,oak,parquet,ground,sunlight;
 ${floorLight}
 uniform float wooden,hall,chill,station;
 ${glassLighting}
 uniform mat4 modelMatrix;
 varying vec3 p,normalLocal,base;
 varying float kind;
 void main(){
  vec3 n=normalize(normalLocal);
  vec3 world=(modelMatrix*vec4(p,1.)).xyz;
  vec3 axis=abs(n);
  vec2 uv=axis.y>=max(axis.x,axis.z)?world.xz:vec2(axis.x>axis.z?world.z:world.x,world.y);
  vec2 a=abs(p.xz);
  float d=max(a.x,a.y),u=min(a.x,a.y);
  float lamp=min(abs(u-3.15),abs(u-9.35));
  float dist=(d-10.74)*(d-10.74)+lamp*lamp;
  float dy=p.y-(2.75+hall*.5);
  float light=3.65/(.64+dist+dy*dy)+hall*4.15/(1.1+dist+(p.y-8.15)*(p.y-8.15));
  float focus=max(0.,dot(n,normalize(vec3(-1.6,5.1,1.3)-p)));
  vec3 warm=mix(vec3(1.,.571,.27),vec3(.44,.73,1.),chill);
  vec3 sky=mix(vec3(.48,.65,.91),vec3(.28,.51,.89),chill);
  vec3 col=base;
  vec2 st=vec2(.5+p.x/24.,.5-p.z/24.);
  float ao=.54+.46*smoothstep(0.,1.44,p.y);
  float direct=0.;
  if(kind<.5){
    col*=texture2D(ashlar,uv/4.85).rgb*5.9;
  }else if(kind<1.5){
    col*=station>.5?.91:1.28+.63*abs(n.x);
  }else if(kind<2.5){
    col*=texture2D(oak,uv*vec2(.66,1.35)).g*2.86;
  }else if(kind>4.5){
    vec3 bake=floorLight(st);
    if(wooden>.5)col=pow(texture2D(parquet,uv/5.1).rgb,vec3(2.12));
    else {
      vec3 art=texture2D(ground,st).rgb;
      vec2 course,offset;
      vec2 baseUV=paving(uv,course,offset);
      vec3 tile=textureGrad(tiles,baseUV+offset*.2,dFdx(baseUV),dFdy(baseUV)).rgb;
      float inlay=smoothstep(.04,.26,art.r-art.b);
      col=mix(tile*.39,art,inlay);
      if(station>.5){
        // Match the slab and brass levels with an average vein colour.
        float lum=dot(tile,vec3(.31,.51,.18));
        col=station>1.5?tile*vec3(.254,.217,.191)
             :mix(vec3(.68,.62,.62)*lum*lum,art*1.45,inlay);
      }
      direct=bake.b;
    }
    ao=bake.r;
    focus*=bake.g;
  }
  vec3 rgb=col*ao*(sky*(.23+.23*max(n.y,0.))+warm*(light+.114+exp(-dot(p.xz,p.xz)*.04)*(.17+focus*1.25)));
  if(station>.5){
     vec3 delta=world-cameraPosition;
     float depth=max(.001,length(delta));
     if(kind<4.5)direct=litAt(world+.036*n,false);
     rgb=col*ao*stationLight(n,direct,0.);
     if(kind>.5&&kind<1.5){
       // Even in motion, separate varnished iron from the bare metal.
       // Approximate the gables by a single rough horizon.
       float paint=smoothstep(.003,.018,min(base.g,base.b)-base.r);
       vec3 f0=mix(min(vec3(.935),col*.83+.056),vec3(.038),paint);
       vec3 ray=delta/depth;
       float edge=1.-clamp(dot(n,-ray),0.,1.);
       vec3 tint=mix(f0,vec3(.97),.74*edge*edge*edge);
       float open=smoothstep(-.18,.32,reflect(ray,n).y);
       if(station<1.5)open*=.44;
       vec3 env=mix(vec3(.316,.228,.156),vec3(.793,.91,1.084),open);
       rgb=rgb*mix(.41,.87,paint)+tint*env*(.42+.64*ao);
     }
     rgb=stationAir(rgb,depth,dot(delta,glassSun)/depth,mix(.31,.58,outdoorPath(world)));
  }
  if(abs(kind-3.)<.5)rgb=col;
  rgb=rgb/(vec3(1.)+.6*rgb);
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
 }`

// Keep bright surface values through filtration and glare. Only the final
// output needs a display curve. Motion and reflection views remain compact.
const rawLight = { value: 0 }
const wearMaps = new Set(rooms.map((r) => r.id))
const finishCurve = `
  vec3 displayLight(vec3 value) {
    value=max(vec3(.0),value);
    vec3 v=value*(1.+value*.156)/(1.+value*.762);
    float peak=max(v.r,max(v.g,v.b));
    float hot=max(peak-.72,0.);
    v*=hot>0.?(.72+.277*hot/(hot+.277))/max(.001,peak):1.;
    // A very bright emitter loses saturation gradually. Avoid changing
    // the hue of the midtones on the ends of the teal and red card suits.
    float white=.23*smoothstep(2.2,9.,peak);
    return pow(mix(v,vec3(max(v.r,max(v.g,v.b))),white),vec3(1.047));
  }
`
const worldShader = {
  vertexShader: `
 attribute vec3 tint;
 attribute float finish;
 varying vec2 contactUV;
 varying vec3 p,normalLocal,base;
 varying float kind;
 void main(){
   // Unmapped surfaces use ShaderMaterial's default UV of (0,0).
   contactUV=uv;
   p=position;normalLocal=normal;base=tint*1.125;kind=finish;
   #ifdef USE_INSTANCING
   p=(instanceMatrix*vec4(position,1.)).xyz;
   normalLocal=mat3(instanceMatrix)*normal;
   #endif
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
  fragmentShader: `
 uniform mat4 modelMatrix;
 uniform sampler2D noiseTex,ground,ashlar,ashlarNR,bronzeNR,oak,tiles,tilesNR,marble,velvetNR,parquet,baked,mirror,feltLight,sunlight,traffic;
 ${floorLight}
 ${glassLighting}
 uniform float mirrorPass,clarity,rawLight;
 uniform mat4 projectionMatrix;
 ${finishCurve}
 // Isotropic GGX with height-correlated Smith masking and Schlick Fresnel.
 // Broaden very sharp lobes to match the angular size of a fixture.
 vec3 gloss(vec3 N,vec3 V,vec3 L,float rough,vec3 f0,float extent){
    float a=max(dot(N,L),0.);
    float b=max(dot(N,V),.035);
    vec3 H=normalize(L+V);
    float h=clamp(dot(N,H),.0,1.);
    float v=clamp(dot(V,H),.0,1.);
    float alpha=rough*rough;
    float a2=clamp(alpha*alpha+extent,.008,.99);
    float t=h*h*(a2-1.)+1.;
    float D=a2/(3.14159265*t*t);
    float G=.5/max(.0001,a*sqrt(b*b*(1.-a2)+a2)+b*sqrt(a*a*(1.-a2)+a2));
    vec3 F=f0+(1.-f0)*pow(1.-v,5.);
    return min(vec3(4.2),F*(a*D*G));
 }
 uniform vec2 viewport;
 varying vec2 contactUV;
 varying vec3 p,normalLocal,base;
 varying float kind;
 // The hall's prefiltered sun field leaves direct shadows sharp.
 // Each tile contains three heights at 1 m intervals. Adjacent
 // tiles share an endpoint for continuous interpolation.
 float airVisibility(vec3 samplePoint){
   float h=clamp(samplePoint.z,0.,7.99999);
   vec2 tile=vec2(mod(floor(h),4.),floor(h*.25));
   vec2 inset=vec2(.5/96.,.5/112.);
   vec2 uv=(tile+clamp(samplePoint.xy,inset,1.-inset))*vec2(.25,.5);
   vec3 cover=texture2D(parquet,vec2(uv.x,1.-uv.y)).rgb;
   return dot(cover,max(vec3(0.),1.-abs(2.*fract(h)-vec3(0.,1.,2.))));
 }
 vec3 airPoint(vec3 p){
   vec2 shadow=p.xz+p.y*vec2(53.,84.)/83.;
   return vec3((shadow-vec2(-13.,35.))/vec2(36.,42.),(p.y-.08)*.5);
 }
 // Project the actual U direction onto the tangent plane. Preserve V
 // handedness on opposite faces, including the undersides of projecting trim.
 vec3 surfaceNormal(vec3 n, vec2 delta, vec3 U, vec3 V) {
   vec3 T=normalize(U-n*dot(n,U));
   vec3 B=cross(n,T);
   B*=sign(dot(B,V));
   return normalize(n+T*delta.x+B*delta.y);
 }
 // Each oil lamp sees the room through both ends of the south
 // soffit. The semicircle starts at 2.43 m with a 2.45 m clear radius.
 vec4 porchLamp(vec3 world,vec3 n,vec3 view,float rough,vec3 f0,float x){
   vec3 delta=vec3(x,3.19,60.532)-world;
   float distance2=dot(delta,delta);
   if(distance2>144.)return vec4(0.);
   float open=1.;
   if(world.z<59.17){
     vec2 t=max(vec2(0.),vec2(58.735,59.886)-world.z)/delta.z;
     vec2 u=world.x+t*delta.x;
     vec2 h=max(vec2(0.),world.y-2.43+t*delta.y);
     vec2 r=u*u+h*h;
     float blocked=smoothstep(2.28,2.62,sqrt(max(r.x,r.y)));
     open=max(1.-blocked,smoothstep(59.03,59.17,world.z));
   }
   vec3 direction=normalize(delta);
   float amount=open*(1.-smoothstep(64.,144.,distance2))*5.6/(.5+distance2);
   vec3 sheen=vec3(0.);
   if(clarity>.5&&mirrorPass<.5)
     sheen=gloss(n,view,direction,rough,f0,.032)*min(2.4,amount);
   return vec4(sheen,amount*max(0.,dot(direction,n)));
 }
 // Project a metal reflection to the two gables and gallery eaves.
 // A rougher finish averages more of the wall below each opening.
 vec3 galleryReturn(vec3 point,vec3 ray,float rough){
   float glass=smoothstep(-.18,.32,ray.y);
   float windows=0.;
   if(station<1.5){
     vec2 side=2.*step(vec2(0.),ray.xz)-1.;
     vec2 t=(vec2(11.63,11.84)-point.xz*side)/max(abs(ray.xz),vec2(.0001));
     float distanceToWall=min(t.x,t.y);
     if(distanceToWall>0.){
       vec3 hit=point+ray*distanceToWall;
       float blur=.18+min(distanceToWall,18.)*rough*rough;
       float end=smoothstep(-blur,blur,t.x-t.y);
       // The sheltered organ case faces the open southern fanlight.
       float gable=ray.z>0.?mix(5.36,4.4,smoothstep(2.2,3.,abs(hit.x))):12.6;
       float sill=mix(7.8,gable,end);
       glass=smoothstep(sill-blur,sill+blur,hit.y);
       float low=smoothstep(.57-blur,.57+blur,hit.y)*
                 (1.-smoothstep(3.29-blur,3.29+blur,hit.y));
       float high=smoothstep(4.5-blur,4.5+blur,hit.y)*
                  (1.-smoothstep(7.56-blur,7.56+blur,hit.y));
       float aisle=smoothstep(2.57-blur,3.03+blur,abs(hit.z));
       windows=(1.-end)*(high+.84*low*aisle);
     }
   }
   vec3 room=vec3(.316,.228,.156)+vec3(.744,.406,.195)*windows;
   return mix(room,vec3(.793,.91,1.084),glass);
 }
 // Select actual apertures. No sun leaks through the book stacks, prison
 // cells or the west fireplace in the Living Quarters.
 float aperture(vec2 q,float feather){
   if(windowPlan<.5)return 0.;
   if(windowPlan>1.5){
     // The domestic panes have one transom and paired timber mullions.
     float x=abs(abs(q.x)-6.36);
     float mask=1.-smoothstep(2.-feather,2.04+feather,x);
     mask*=1.-smoothstep(1.42-feather,1.49+feather,abs(q.y-2.814));
     float u=abs(abs(x-1.299)-.279);
     float v=abs(q.y-3.932);
     return mask*(.22+.78*smoothstep(.009,.054+feather,min(u,v)));
   }
   // Centres and dimensions match the glass at the two wall heights.
   vec2 size=mix(vec2(1.93,5.34),vec2(2.1,6.32),hall);
   float x=abs(abs(q.x)-mix(6.305,6.235,hall))-mix(1.415,1.545,hall);
   vec2 uv=.5+vec2(x,mix(4.35,9.66,hall)-q.y)/size;
   float side=abs(uv.x-.5);
   float rise=(.28+.272*side)*side;
   float mask=min((.48-side)*size.x,min(.99-uv.y,uv.y-rise)*size.y);
   float web=min(abs(side-.168)*size.x,
                 abs(abs(uv.y-.489)-.2025)*size.y);
   return smoothstep(-feather,feather,mask)*(.18+.82*smoothstep(.016,.085+feather,web));
 }
 // Clip the projected viewing line against each window on the sun wall.
 // Crossing a narrow pane cannot skip it, even from the next room. Two
 // fixed samples inside the illuminated interval replace a jittered march.
 float paneAir(vec2 centre, vec2 radius, vec2 origin, vec2 slope, vec2 inv,
               vec2 clip, vec2 horizontal){
   vec2 a=(centre-radius-origin)*inv;
   vec2 b=(centre+radius-origin)*inv;
   vec2 lo=min(a,b),hi=max(a,b);
   float start=max(clip.x,max(lo.x,lo.y));
   float stop=min(clip.y,min(hi.x,hi.y));
   if(stop<=start)return 0.;
   float d=stop-start;
   float t=.5*(start+stop);
   vec2 mid=origin+t*slope;
   vec2 offset=(.288675*d)*slope;
   float softness=.105+.095*min(1.,.83*length(offset));
   float coverage=.5*(aperture(mid+offset,softness)+aperture(mid-offset,softness));
   float x=horizontal.x+horizontal.y*t;
   float fade=1.-smoothstep(-10.,mix(-4.,4.,hall),x);
   return d*coverage*fade;
 }
 float shafts(vec3 eye,vec3 ray,float start,float stop){
   vec2 steer=vec2(-.37,.76);
   vec2 origin=eye.zy+steer*(eye.x+mix(11.022,11.61,hall));
   vec2 slope=ray.zy+steer*ray.x;
   vec2 inv=(2.*step(vec2(0.),slope)-1.)/max(abs(slope),vec2(.00001));
   vec2 clip=vec2(start,stop);
   vec2 horizontal=vec2(eye.x,ray.x);
   float sum=0.;
   if(hall>.5){
     for(int i=0;i<4;i++){
       float centre=(i<2?-1.:1.)*(i==0||i==3?7.78:4.69);
       sum+=paneAir(vec2(centre,9.66),vec2(1.105,3.201),origin,slope,inv,clip,horizontal);
     }
   }else{
     sum=paneAir(vec2(-6.36,2.814),vec2(2.091,1.526),origin,slope,inv,clip,horizontal);
     if(windowPlan<2.5||windowPlan>3.5)
       sum+=paneAir(vec2(6.36,2.814),vec2(2.091,1.526),origin,slope,inv,clip,horizontal);
   }
   return sum;
 }
 float mullions(vec3 pos){
   float wallDistance=pos.x+(windowPlan>1.5?11.022:mix(11.69,11.61,hall));
   vec2 q=pos.zy+vec2(-.37,.76)*wallDistance;
   if(windowPlan>2.5&&windowPlan<3.5&&q.x>0.)return 0.;
   return aperture(q,.025+.011*clamp(wallDistance,0.,18.));
 }
 void main(){
   #ifdef ABOVE_FLOOR
   const bool floorFinish=false;
   #else
   bool floorFinish=kind>4.5;
   #endif
   if(mirrorPass>.5&&(floorFinish||p.y<.009)) discard;
   vec3 n=normalize(normalLocal);
   vec3 world=(modelMatrix*vec4(p,1.)).xyz;
   vec3 view=normalize(cameraPosition-world);
   float pixelsPerMetre=.5*projectionMatrix[1][1]*viewport.y/max(.1,length(cameraPosition-world));
   // Stone and wood run continuously across the 24 m room grid.
   // Lighting, foot traffic and inlay UVs remain room-local.
   vec3 axis=abs(n);
   bool top=axis.y>=max(axis.x,axis.z);
   vec3 U=!top&&axis.x>axis.z?vec3(0.,0.,1.):vec3(1.,0.,0.);
   vec3 V=top?vec3(0.,0.,1.):vec3(0.,1.,0.);
   vec2 uv=vec2(dot(world,U),dot(world,V));
   vec2 a=abs(p.xz);
   float d=max(a.x,a.y),u=min(a.x,a.y);
   float noise=texture2D(noiseTex,uv*.31).r-.5;
   vec3 col=base;
   float rough=.65,metal=0.,paint=0.,through=0.,thin=0.;
   vec3 warm=mix(vec3(1.,.566,.266),vec3(.39,.68,1.),chill);
   vec3 sky=mix(vec3(.48,.65,.97),vec3(.28,.51,.89),chill);
   vec2 floorUV=vec2(.5+p.x/24.,.5-p.z/24.);
   vec3 bake=vec3(.95,1.,1.);
   vec2 slope=vec2(0.);
   if(kind<.5){
      vec2 masonry=uv/4.85;
      vec3 relief=texture2D(ashlarNR,masonry).rgb;
      vec3 blocks=texture2D(ashlar,masonry).rgb;
      float stoneValue=dot(blocks,vec3(.37,.49,.14));
      col*=pow(mix(vec3(stoneValue),blocks,.35)*3.69,vec3(1.77))*1.72;
      if(abs(n.y)<.7&&d<11.5)col*=vec3(1.16,1.235,1.37);
      slope=(relief.xy-.5)*1.58;
      // WebP's chroma planes are shared over a 2x2 footprint. Subtract
      // the normal contribution to recover the scan's narrow gloss range.
      rough=.32+.54*(225./255.+dot(relief,vec3(-.1685,-.3315,.5)));
      col*=.82+noise*.38;
      if(station>1.5){
        // The pool stands at 576 mm. Follow the turned lip around each
        // basin, including its underside, with a darker damp band.
        float r=length(vec2(abs(p.x)-5.85,p.z+.6));
        float waterline=1.-smoothstep(.576,.67,p.y+.095*noise);
        float wet=(1.-smoothstep(2.04,2.21,r))*waterline;
        rough=mix(rough,.23,wet);
        col*=1.-wet*vec3(.47,.4,.31);
        slope*=1.-.62*wet;
      }
   }else if(kind<1.5){
      vec3 patina=texture2D(bronzeNR,uv*.78).rgb;
      slope=(patina.xy-.5)*.39;
      metal=1.;
      rough=.16+patina.z*.34;
      // Sweat burnishes raised bands. Oxide remains in the recesses.
      float contact=1.-smoothstep(.27,.78,abs(p.y-1.085));
      float touched=contact*smoothstep(.14,.62,abs(n.y)+.19*noise);
      rough=max(.12,rough-.103*touched+.071*noise);
      col*=.9+noise*.38+.108*touched;
      col=mix(col,col*vec3(.53,.96,.79),smoothstep(.66,.95,patina.z+.48*noise)*.42);
      if(station>.5){
        // Turquoise painted iron has a dielectric finish. Bare brass
        // fittings and tin pipework colour their own reflections.
        paint=smoothstep(.003,.018,min(base.g,base.b)-base.r);
        // Average the lobe as the 48–66 mm ribs fall below two pixels.
        // Keep the wider pipework and fittings at full resolution.
        float width=.055*pixelsPerMetre;
        thin=(1.-smoothstep(.63,2.38,width))*smoothstep(6.2,8.25,p.y);
        if(station<1.5&&p.z<-9.19&&p.z>-9.76&&abs(p.x)<7.3)thin=0.;
        rough+=.116*paint+.235*thin;
        slope*=1.-.47*thin;
      }
   }else if(kind<2.5){
      // Long boards stand upright on the organ case. Horizontal
      // edges and the two manuals keep their grain along the rail.
      bool upright=station>.5&&station<1.5&&!top&&p.z<-9.73;
      vec2 grainUV=upright?uv.yx*vec2(.44,1.08):uv*vec2(.66,1.35);
      vec3 veneer=texture2D(oak,grainUV).rgb;
      float grain=dot(veneer,vec3(.333));
      col*=pow(grain*2.6,2.3)*1.1;
      rough=.26+(1.-grain)*.33;
      slope=vec2(.018,grain*.27-.105);
      if(upright){
        col*=pow(grain*2.32,1.78);
        rough-=.123*smoothstep(.36,.48,grain);
        slope=vec2(grain*.57-.246,.004);
      }
   }else if(kind<3.5){
      col*=1.45;
   }else if(!floorFinish){
      vec3 nap=texture2D(velvetNR,uv*1.73).rgb;
      slope=(nap.xy-.5)*.84;
      col*=.97+noise*.39;
      rough=.54+nap.z*.41;
      if(station>1.5){
        // In the garden the pile finish identifies grass and clipped
        // hedges. Vary growth across the bank without a velvet rim.
        float tuft=texture2D(noiseTex,uv*vec2(.024,.037)).r;
        col*=vec3(.87,.96,.74)*(.68+.6*tuft+.82*noise);
        slope*=.31;
        rough=.95;
      }
      if(station>.5&&station<1.5&&p.y>9.6&&p.z<-8.){
        // The south face of the pleated organ canopy receives light
        // through the silk from the fanlight behind it. Blend unresolved
        // folds into the slope of the gathered drape.
        float drop=clamp((14.763-p.y)/4.73,0.,1.);
        float t=drop-.15*sin(3.14159*drop);
        float wave=cos(3.14159*t);
        vec3 drape=normalize(vec3(0.,-2.705+1.938*wave,4.73+2.495*wave));
        float pitch=(13.352/36.)*(.048+.952*t);
        float detail=smoothstep(1.75,5.5,pitch*pixelsPerMetre);
        n=normalize(mix(drape,n,detail));
        slope*=.48+.52*detail;
        vec3 back=world-n*.045;
        float direct=litAt(back,clarity>.5);
        if(textureSize(parquet,0).x>1)
          direct=mix(airVisibility(airPoint(back)),direct,.47*detail);
        through=direct*(.17+.62*max(0.,dot(-n,glassSun)));
      }
   }else{
      // Break the repeated material grid at low frequencies. Tile edges
      // stay registered between the colour map and the normal map.
      float wear=texture2D(noiseTex,vec2(.061*uv.x+.019*uv.y,.074*uv.y)).r;
      float polish=(1.-smoothstep(1.3,3.8,u))*(1.-wooden*.47);
      bake=floorLight(floorUV);
      vec3 map;
      if(wooden>.5){
        // Herringbone relief follows its own joints instead of the granite grid.
        vec2 board=uv/5.1;
        vec3 wood=texture2D(parquet,board).rgb;
        vec2 edge=vec2(textureOffset(parquet,board,ivec2(1,0)).g,
                       textureOffset(parquet,board,ivec2(0,1)).g);
        map.xy=.5+clamp((wood.g-edge)*1.65,-.24,.24);
        map.z=clamp(.89-.48*wood.g,.52,.93);
        col=pow(wood,vec3(2.12))*.89;
      }else{
        vec2 course,offset;
        vec2 st=paving(uv,course,offset);
        // Differentiate the continuous coordinates. A half-brick shift
        // must not send the seam and its normal to the coarsest mip.
        vec2 stone=st+offset*.2;
        vec3 tile=textureGrad(tiles,stone,dFdx(st),dFdy(st)).rgb;
        map=textureGrad(tilesNR,stone,dFdx(st),dFdy(st)).rgb;
        vec3 vein=texture2D(marble,uv/6.4).rgb;
        vec3 art=texture2D(ground,floorUV).rgb;
        float inlay=smoothstep(.04,.26,art.r-art.b);
        float lum=dot(tile,vec3(.31,.51,.18));
        vec3 granite=vec3(.102,.092,.092)*pow(lum*2.99,2.1)*vein.g*1.47;
        col=mix(granite,art*1.45,inlay);
        if(station>1.5){
          col=vec3(.135,.104,.078)*pow(lum*2.5,1.72)*(.714+.47*vein.g);
          map.xy=.5+(map.xy-.5)*vec2(.89,1.48);
        }
        if(station>.5){
          // One tint per slab, fading below a few pixels. The worn
          // stone takes a better polish than the recessed mortar.
          float cut=textureLod(noiseTex,(floor(course+offset)+.5)/512.,0.).r-.5;
          cut*=1.-smoothstep(.09,.46,length(fwidth(course)));
          float grout=1.-smoothstep(.22,.355,lum);
          float stoneArea=station>1.5?1.:1.-inlay;
          col*=1.+stoneArea*(.5*cut-.18*grout);
          map.z+=stoneArea*(.52*grout-.23*cut);
        }
      }
      slope=(map.xy-.5)*mix(.72,.31,wooden);
      float aged=smoothstep(.26,.7,wear+.18*noise);
      rough=clamp(.115+.32*map.z+.17*wooden+.24*aged-.068*polish,.13,.76);
      col*=(.934+noise*.32)*(.925+.139*aged);
      slope*=.8+.57*aged;
      // Footpaths and chair scuffs come from the navigation graph. A
      // missing optional map has a neutral black texture in Three.js.
      float foot=texture2D(traffic,floorUV).r;
      rough=clamp(rough+.042*(1.-foot)-foot*.136,.12,.87);
      col*=1.-foot*.091;
      slope*=1.-.32*foot;
      if(station>1.5){
        // Wind-blown spray darkens the paving by each basin. Keep breaks
        // in the sheen where the mortar and softer, porous blocks dry out.
        float radius=length(vec2(abs(p.x)-5.85,p.z+.6));
        float spray=1.-smoothstep(2.17,3.66,radius-.43*noise);
        float wet=clamp(spray*(.23+wear),0.,1.);
        rough=mix(rough,.062,wet);
        slope*=1.-.75*wet;
        col*=1.-.41*wet;
      }
   }
   n=surfaceNormal(n,slope,U,V);
   vec3 r=reflect(-view,n);
   float fresnel=pow(1.-clamp(dot(n,view),0.,1.),3.);
   float row=abs(u-3.15)<abs(u-9.35)?3.15:9.35;
   float wall=10.72;
   vec2 anchor=(a.x>a.y?vec2(wall,row):vec2(row,wall))*sign(p.xz+.0001);
   vec3 lamp=vec3(anchor.x,2.75+hall*.5,anchor.y)-p;
   vec3 upper=vec3(lamp.x,8.15-p.y,lamp.z);
   float L=5.6/(.5+dot(lamp,lamp))*(.29+.71*max(0.,dot(n,normalize(lamp))));
   L+=hall*4.4/(.64+dot(upper,upper))*(.32+.68*max(0.,dot(n,normalize(upper))));
   vec3 key=normalize(vec3(-1.6,5.1,1.3)-p);
   // Wide ceiling fixtures remain visible from the side tables.
   float radius2=dot(p.xz,p.xz);
   float pool=1./(1.+.028*radius2);
   float center=max(exp(-radius2*.04),pool*(.41+.59*pool));
   float focus=1.46*max(dot(n,key),0.)+.17;
   float bounce=.48+.52*smoothstep(-.35,1.47,p.y);
   float hemi=.217+.23*max(0.,dot(n,normalize(vec3(-.62,.74,.4))));
   float beam=daylight>.001&&station<.5?mullions(p)*daylight:0.;
   float sun=beam*max(dot(n,normalize(vec3(-1.,.76,-.37))),0.);
   vec3 sunTint=mix(vec3(1.,.813,.589),vec3(.53,.79,1.),chill);
   vec3 light=sky*hemi+warm*(.095+L+center*focus*bake.g);
   light+=sky*daylight*.22*max(0.,dot(n,normalize(vec3(-1.,.62,.14))));
   light+=sunTint*sun*2.58;
   if(floorFinish){
      light=sky*.41+warm*(.14+L+center*.94*bake.g)+sunTint*daylight*bake.b*.23+sunTint*sun*2.85*bake.b;
      bounce=mix(.17,1.,smoothstep(.0,1.,bake.r))*smoothstep(0.,.93,12.3-d);
   }
   float lit=0.;
   vec3 f0=mix(vec3(.038),min(vec3(.935),col*.83+.056),metal*(1.-paint));
   vec4 lamps=vec4(0.);
   if(station>.5) {
     lamps=porchLamp(world,n,view,rough,f0,-2.56)+porchLamp(world,n,view,rough,f0,2.56);
     // Share the same visibility between diffuse colour and specular return.
     if(dot(n,glassSun)>0.)lit=floorFinish?bake.b:litAt(world+.036*n,clarity>.5);
     light=stationLight(n,lit,lamps.a)+vec3(1.,.776,.503)*through;
     if(floorFinish)bounce=mix(.24,1.,bake.r);
   }
   float ceiling=station>.5?24.:mix(8.,14.,hall);
   float ao=bounce*(1.-.68*smoothstep(ceiling-2.8,ceiling+.55,p.y));
   float highlight=pow(max(0.,dot(r,key)),mix(96.,5.,rough));
   float spec=pow(max(0.,dot(r,normalize(lamp))),mix(96.,5.,rough))*L;
   vec3 reflection=vec3(0.);
   if(station>.5){spec=0.;highlight=0.;}
   if(clarity>.5&&mirrorPass<.5&&abs(kind-3.)>.45){
     if(station>.5){
       reflection=warm*lamps.rgb+gloss(n,view,glassSun,rough,f0,.009)*vec3(2.1,1.65,1.03)*lit;
     }else{
       vec3 local=gloss(n,view,normalize(lamp),rough,f0,.032);
       reflection=local*warm*min(2.4,5.6/(.65+dot(lamp,lamp)));
       reflection+=gloss(n,view,key,rough,f0,.043)*warm*(center*1.37);
       if(beam>.01)reflection+=gloss(n,view,normalize(vec3(-1.,.76,-.37)),rough,f0,.027)*sunTint*(beam*1.43);
     }
     reflection*=mix(.67,1.,metal)*ao;
   }
   if(metal>.5&&station>.5){
     vec3 F=mix(f0,vec3(.97),fresnel*(1.-.58*rough));
     vec3 returned=galleryReturn(p,r,rough);
     if(station<1.5&&p.y>4.87&&p.z<-9.19&&p.z>-9.76&&abs(p.x)<7.3){
       // The neighbouring pipes screen most of the wall from the
       // turned tin. Resolve the bright southern fanlight across each
       // barrel only while its diameter covers several pixels.
       float resolution=.12*pixelsPerMetre;
       float detail=smoothstep(2.1,6.7,resolution);
       vec2 gable=normalize(vec2(-p.x,11.84-p.z));
       vec2 direction=r.xz/max(.01,length(r.xz));
       float exitRay=smoothstep(-.18,.44,direction.y);
       float arc=smoothstep(.86,.995,dot(direction,gable));
       vec3 radial=mix(vec3(.102,.068,.045),returned*.61,exitRay);
       radial+=vec3(.92,.81,.69)*arc;
       returned=mix(returned*.59,radial,detail);
     }
     reflection+=F*returned*(.42+.64*ao);
     light*=mix(.41,.87,paint);
     // Narrow bars share a pixel with the glazing. Integrate some of
     // its radiance over each distant rib to limit silhouette sparkle.
     float coverage=thin*(.30-.106*paint);
     vec3 pane=mix(vec3(.164,.152,.137),vec3(.479,.528,.576),smoothstep(.13,.51,-view.y));
     light*=1.-coverage;
     reflection=mix(reflection,pane,coverage);
   }else if(metal>.5){
     // Box projected bands of clerestory glazing and the central candelabrum.
     // Intersection in the horizontal slab. A vertical reflection has
     // no wall hit and cannot pick up a fictitious bright window.
     vec2 toward=2.*step(vec2(0.),r.xz)-1.;
     float span=windowPlan>1.5?11.022:mix(11.69,11.61,hall);
     vec2 t=(span-toward*p.xz)/max(abs(r.xz),vec2(.0001));
     float travel=min(t.x,t.y);
     float pane=0.;
     if(windowPlan>.5&&travel>.001&&travel<60.){
       vec3 hit=p+r*travel;
       float side=t.x<t.y?hit.z:hit.x;
       bool closed=windowPlan>3.5?t.y<t.x:
         (windowPlan>2.5&&hit.x<0.&&hit.z>0.&&t.x<t.y);
       if(!closed)pane=aperture(vec2(side,hit.y),.08+.94*rough);
     }
     float rail=pow(max(0.,1.-abs(r.y-.28)*5.),2.)*(.18+.82*abs(sin(4.*r.x+3.*r.z)));
     vec3 glazing=mix(warm,sky,.25+.36*hall);
     float rubbed=1.-smoothstep(.29,.67,rough);
     vec3 reflectedRoom=sky*max(r.y,0.)*.38+warm*(rail*1.15+1.01*fresnel);
     reflectedRoom+=glazing*pane*(1.14+1.61*rubbed);
     reflection+=col*(vec3(.085,.084,.09)+reflectedRoom*(.42+.58*ao));
     reflection+=col*(highlight*(1.06+.46*rubbed)+spec*1.12)*warm;
     // A broad grazing band and a narrower rim catch different angles
     // on turned surfaces, modulated by the measured surface roughness.
     float sheen=pow(max(dot(r,normalize(vec3(-.67,.63,-.32))),0.),19.);
     reflection+=col*sky*(sheen*.85+fresnel*.14)*(1.22-rough);
     float reflectedKey=pow(max(0.,dot(r,normalize(vec3(-.48,.32,.58)))),12.);
     reflection+=vec3(1.,.98,.78)*reflectedKey*(.32+.51*rubbed)*min(1.,col.r*2.5);
     light*=.55;
   }else if(floorFinish){
     if(clarity>.5){
        vec2 coord=gl_FragCoord.xy/viewport;
        coord.y=1.-coord.y;
        coord+=slope*.14+noise*.012;
        // Roughness sets the blur, independent of divergent neighbouring UVs.
        vec3 reflected=textureLod(mirror,clamp(coord,.002,.998),.22+rough*1.9+min(1.,viewport.x*(.47/740.))).rgb;
        reflection+=reflected*(.23+.74*fresnel)*(.95-.66*rough)*mix(1.,.53,wooden)*bake.r;
     }
     if(station>1.5)reflection*=.25+.76*(1.-smoothstep(.06,.34,rough));
     reflection+=warm*spec*.14+sky*fresnel*.017;
   }else{
     reflection+=warm*(spec*.087+highlight*.037)*(1.-rough);
     if(kind>3.5&&station<1.5)reflection+=fresnel*(.022+col*.27);
     if(abs(kind-2.)<.25)reflection+=col*warm*(.05+fresnel*.34)*(.82+noise*.24);
   }
   vec3 rgb=kind>2.5&&kind<3.5?col:(col*light*ao+reflection);
   if(kind<.5)rgb*=1.02;
   if(kind>3.5&&!floorFinish&&station<1.5){
     float weave=texture2D(noiseTex,uv*vec2(4.1,6.7)).r;
     rgb*=.83+.36*weave;
      // Grazing light lifts the directional pile on dressed surfaces.
      float nap=abs(dot(n,view));
      float edge=1.-smoothstep(.05,.72,nap);
      rgb+=edge*edge*(.29+.71*weave)*(.014*sky+.081*sqrt(max(col,vec3(.0))))*(.4+.6*ao);
   }
   if(contactUV.y>.001){
     // Receive soft shadows from the table's own pieces. Missing maps
     // sample black. Never darken an unbuilt or blocked table surface.
     vec2 chart=vec2(contactUV.x,fract(2.*contactUV.y));
     float cover=hall>.5?texture2D(parquet,chart).r:texture2D(feltLight,chart).r;
     // Preserve ink density as the marks recede into the mip chain.
     float clear=1.-cover;
     rgb*=contactUV.y>.5?.023+.977*clear*clear*clear:1.-.82*cover;
   }
   if(hall>.5&&kind>3.5&&!floorFinish&&abs(p.y-1.13)<.05){
     if (length(p.xz)<2.2){
       vec3 illumination=texture2D(feltLight,vec2(.5)+p.xz*vec2(1.,-1.)/4.68).rgb;
       float candle=length(abs(p.xz)-vec2(1.355));
       rgb*=.53+.47*illumination.g;
       rgb+=vec3(1.,.59,.22)*(.009/(.057+candle*candle)+.085*illumination.b);
       rgb*=.2+.8*illumination.r;
     }
   }
   if(hall>.5&&p.y<1.08&&length(p.xz)<4.05)rgb*=.55+.29*smoothstep(.40,1.15,p.y);
   if(hall>.5&&p.y>1.1&&p.y<1.96&&length(p.xz)<2.45)rgb*=1.15;
   float dist=length(cameraPosition-world);
   if(station>.5){
     float outdoors=outdoorPath(world);
     float clear=mix(.31,.58,outdoors);
     if(clarity>.5&&station<1.5&&mirrorPass<.5){
       // Clip at floor height and the doorway before integration. Each
       // step samples the fraction of sunlit air, not a binary shadow.
       vec2 rate=vec2(view.y,-view.z);
       vec2 cut=vec2(.08-world.y,world.z-60.)*(2.*step(vec2(0.),rate)-1.)
                /max(abs(rate),.000001);
       float start=max(0.,max(rate.x>=0.?cut.x:0.,rate.y>=0.?cut.y:0.));
       float stop=min(min(dist,23.),min(rate.x<0.?cut.x:23.,rate.y<0.?cut.y:23.));
       float gap=max(0.,stop-start)/8.;
       vec3 a=airPoint(world+view*start);
       vec3 delta=(airPoint(world+view*stop)-a)/8.;
       float total=0.;
       if(textureSize(parquet,0).x>1){
         for(int j=0;j<8;j++)total+=airVisibility(a+(float(j)+.5)*delta);
       }else{
         // Use direct occluders if the field is still loading or unavailable.
         for(int j=0;j<8;j++)total+=litAt(world+view*(start+(float(j)+.5)*gap),false);
       }
       clear=.58*outdoors+gap*total/max(.001,dist);
     }
     rgb=stationAir(rgb,dist,dot(-view,glassSun),clear);
   }
   float fog=station>.5?0.:1.-exp(-dist*dist*.00066);
   rgb=mix(rgb,mix(vec3(.066,.061,.068),vec3(.021,.057,.095),chill),fog);
   // Intersect only the lit part of the room. The sample interval no
   // longer stretches across neighbouring rooms when viewed through a door.
   if((hall>.5||wooden>.5)&&daylight>.02&&clarity>.5){
      vec3 eye=cameraPosition-world+p;
      vec3 ray=-view;
      vec2 inv=(2.*step(vec2(0.),ray.xz)-1.)/max(abs(ray.xz),vec2(.00001));
      vec2 a=(vec2(-11.53,-11.53)-eye.xz)*inv;
      vec2 b=(vec2(mix(-4.,4.,hall),11.53)-eye.xz)*inv;
      vec2 lo=min(a,b),hi=max(a,b);
      float start=max(0.,max(lo.x,lo.y));
      float stop=min(dist,min(hi.x,hi.y));
      if(stop>start){
        float haze=shafts(eye,ray,start,stop);
        float phase=forwardScatter(dot(ray,normalize(vec3(-1.,.76,-.37))),.45);
        float medium=(1.-exp(-.038*haze))/.038;
        rgb+=vec3(.92,.756,.525)*medium*daylight*mix(.015,.024,hall)*(.64+.48*phase);
      }
   }
   gl_FragColor=vec4(rawLight>.5?clamp(rgb,vec3(.0),vec3(38.)):displayLight(rgb),1.);
   #include <colorspace_fragment>
 }`,
}
function reset() {
  offset = new V()
  angle = 0
  matrix = new M()
}
function place(x, z, a = 0, y = 0) {
  offset.set(x, y, z)
  angle = a
  matrix.makeRotationY(a).setPosition(offset)
}
let normalMatrix = new T.Matrix3(),
  work = new M(),
  pt = new V(),
  norm = new V(),
  color = new T.Color()
// Keep one growable staging block for procedural room uploads. Only the
// finished, tightly packed ranges belong to each mesh. Scratch is reused
// across batches and can be released after an exceptionally large build.
let staging
const partRotation = new T.Euler(0, 0, 0, 'YXZ')
function capacity(size) {
  return 2 ** Math.ceil(Math.log2(Math.max(2048, size)))
}
function expand(values, length, Type) {
  const result = new Type(length)
  if (values) result.set(values)
  return result
}
function reserve(vertices) {
  if (vertices <= batch.capacity) return
  const n = (batch.capacity = capacity(vertices))
  batch.p = expand(batch.p, n * 3, Float32Array)
  batch.n = expand(batch.n, n * 3, sampler ? Int16Array : Float32Array)
  batch.c = expand(batch.c, n * 3, sampler ? Uint16Array : Float32Array)
  batch.f = expand(batch.f, n, Int8Array)
}
function add(g, x, y, z, w, h, d, c, type = 0, rx = 0, ry = 0, rz = 0) {
  if (compact && !heroDetail && Math.max(w, h, d) < 0.285) return
  work
    .makeRotationFromEuler(partRotation.set(rx, ry, rz))
    .scale(pt.set(w, h, d))
    .setPosition(x, y, z)
    .premultiply(matrix)
  const attr = g.attributes,
    start = batch.used,
    end = start + attr.position.count
  reserve(end)
  batch.used = end
  normalMatrix.getNormalMatrix(work)
  color.set(c)
  const { p, n, f } = batch,
    tint = batch.c
  const red = sampler ? Math.round((65535 / 1.125) * color.r) : color.r
  const green = sampler ? Math.round((65535 / 1.125) * color.g) : color.g
  const blue = sampler ? Math.round((65535 / 1.125) * color.b) : color.b
  for (let j = 0, k = 3 * start; j < attr.position.count; j++, k += 3) {
    // All house primitives and kit pieces provide dense Float32 triples.
    pt.fromArray(attr.position.array, 3 * j).applyMatrix4(work)
    // BoxGeometry has four consecutive corners per flat face.
    if (g !== boxG || (j & 3) === 0)
      norm.fromArray(attr.normal.array, 3 * j).applyNormalMatrix(normalMatrix)
    p[k] = pt.x
    p[k + 1] = pt.y
    p[k + 2] = pt.z
    n[k] = sampler ? Math.round(norm.x * 32767) : norm.x
    n[k + 1] = sampler ? Math.round(norm.y * 32767) : norm.y
    n[k + 2] = sampler ? Math.round(norm.z * 32767) : norm.z
    tint[k] = red
    tint[k + 1] = green
    tint[k + 2] = blue
    f[start + j] = type
  }
  // Keep identical primitive order for the baked visibility and the
  // structural prefix drawn during movement.
  const detail =
    batch.trim && type !== 3 && (Math.max(w, h, d) < 0.36 || Math.max(w * h, w * d, h * d) < 0.16)
  const src = g.index.array
  let indices, offset
  if (detail) {
    offset = batch.trimmed
    batch.trimmed += src.length
    if (batch.trimmed > batch.extra.length)
      batch.extra = expand(batch.extra, capacity(batch.trimmed), Uint32Array)
    indices = batch.extra
  } else {
    offset = batch.count
    batch.count += src.length
    if (batch.count > batch.i.length) batch.i = expand(batch.i, capacity(batch.count), Uint32Array)
    indices = batch.i
  }
  for (let i = 0; i < src.length; i++) indices[offset + i] = start + src[i]
}
function box(x, y, z, w, h, d, c = stone, t = 0, rz = 0, ry = 0) {
  add(boxG, x, y, z, w, h, d, c, t, 0, ry, rz)
}
function cyl(x, y, z, r, h, c = brass, t = 1, k = 10, r2 = 1, rx = 0, rz = 0) {
  let key = k + '-' + r2
  add((geoCache[key] ??= new T.CylinderGeometry(r2, 1, 1, k)), x, y, z, r, h, r, c, t, rx, 0, rz)
}
function ball(x, y, z, r, c, t = 1, sy = 1) {
  add(sphereG, x, y, z, r, r * sy, r, c, t)
}
// Static artwork, contact shadows and camera-facing light halos share buffers by texture.
let heroDetail = false,
  layers,
  compact = false,
  software = false,
  quality = 'auto'
function decal(
  texture,
  x,
  y,
  z,
  w,
  h,
  rot = 0,
  shade = 0xffffff,
  opacity = 1,
  halo = false,
  clip = null,
) {
  if (compact) return
  const dst = (layers[texture.uuid + halo] ??= {
    texture,
    halo,
    p: [],
    uv: [],
    rgba: [],
    shift: [],
    i: [],
  })
  let start = dst.p.length / 3
  color.set(shade)
  for (let j = 0; j < 4; j++) {
    let dx = ((j % 2) - 0.5) * w,
      dy = (0.5 - Math.floor(j / 2)) * h
    if (halo) pt.set(x, y, z)
    else pt.set(x + dx, y + dy * Math.cos(rot), z + dy * Math.sin(rot))
    pt.applyMatrix4(matrix)
    dst.p.push(pt.x, pt.y, pt.z)
    dst.shift.push(halo ? dx : 0, halo ? dy : 0)
    dst.rgba.push(color.r, color.g, color.b, opacity)
    if (clip) dst.uv.push(clip[0] + (j % 2) * clip[2], 1 - clip[1] - Math.floor(j / 2) * clip[3])
    else dst.uv.push(j % 2, 1 - Math.floor(j / 2))
  }
  for (let j of [0, 2, 1, 2, 3, 1]) dst.i.push(start + j)
  if (texture.userData?.enamel) mountPlate(dst, x, y, z, w, h)
}
// Bronze frame, recessed back and wall brackets. The plate's outer stripe
// supplies the metal sample for the whole profile in this same draw call.
function mountPlate(dst, x, y, z, w, h) {
  const point = (px, py, pz, tint, alpha = 1, u = 0.5, v = 0.988) => {
    const j = dst.p.length / 3
    pt.set(x + px, y + py, z + pz).applyMatrix4(matrix)
    dst.p.push(pt.x, pt.y, pt.z)
    dst.shift.push(0, 0)
    dst.uv.push(u, v)
    dst.rgba.push(tint, tint, tint, alpha)
    return j
  }
  const band = (cx, depth, width, height, tint) => {
    // In the kitchen the sign is hung lower to clear the hammer beam.
    const lift = cx && room.id === 'kitchen' ? 0.24 : 0
    const a = point(cx - width, height + lift, -depth, tint)
    point(cx - width, -height + lift, -depth, tint)
    point(cx + width, -height + lift, -depth, tint)
    point(cx + width, height + lift, -depth, tint)
    return a
  }
  const sleeve = (a, b) => {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      dst.i.push(a + i, b + i, a + j, a + j, b + i, b + j)
    }
  }
  const frame = band(0, 0, w / 2, h / 2, 0.99)
  const lip = band(0, 0.021, w / 2 + 0.019, h / 2 + 0.019, 0.39)
  const edge = band(0, 0.098, w / 2 + 0.019, h / 2 + 0.019, 0.17)
  const back = band(0, 0.112, w / 2, h / 2, 0.074)
  sleeve(frame, lip)
  sleeve(lip, edge)
  sleeve(edge, back)
  dst.i.push(back, back + 2, back + 1, back, back + 3, back + 2)
  // The organ plaque sits directly on the projecting cornice.
  // The other glass galleries take shallow brackets.
  const glass = room.id === 'orangery'
  if (glass && z < 0 && z > -10) return
  const small = w < 2
  const reach = glass ? 0.28 : small ? 0.29 : 0.838
  for (const side of [-1, 1]) {
    const post = side * (small ? 0.31 : w / 2 - 0.224)
    sleeve(band(post, 0.106, 0.068, 0.053, 0.345), band(post, reach, 0.073, 0.068, 0.094))
  }
}

function flushLayers(leaded) {
  for (let dst of Object.values(layers)) {
    let geo = new T.BufferGeometry()
    for (let [name, attr, n] of [
      ['position', 'p', 3],
      ['tint', 'rgba', 4],
      ['uv', 'uv', 2],
      ['shift', 'shift', 2],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(dst[attr], n))
    geo.setIndex(dst.i)
    const soft = dst.texture === tex.spot
    const sash = leaded && (dst.texture === tex.window || dst.texture === tex.ice)
    const decalShader = {
      uniforms: { surface: { value: dst.texture } },
      vertexShader: `attribute vec4 tint;attribute vec2 shift;varying vec4 col;varying vec2 v;
   void main(){vec4 mv=modelViewMatrix*vec4(position,1.);mv.xy+=shift;
    gl_Position=projectionMatrix*mv;col=tint;v=uv;}`,
      fragmentShader: `uniform sampler2D surface;varying vec4 col;varying vec2 v;
   void main(){vec4 c=texture2D(surface,v)*col;
    if(c.a<.002)discard;
    gl_FragColor=c;
    #include <colorspace_fragment>
   }`,
      depthWrite: !soft && !dst.halo,
      transparent: true,
      blending: dst.halo ? T.AdditiveBlending : T.NormalBlending,
    }
    const material = new T.ShaderMaterial(sash ? leaded(dst.texture) : decalShader)
    let mesh = new T.Mesh(geo, material)
    mesh.renderOrder = dst.halo ? 4 : soft ? 3 : 2
    mesh.frustumCulled = !dst.halo
    if (room.id === 'arena' && (dst.texture === tex.hearts || dst.texture === tex.spades))
      (root.userData.cardFaces ??= []).push(mesh)
    root.add(mesh)
  }
  layers = null
}
function glow(x, y, z, size, col = cold ? 0x9bd9ff : 0xff9d42, alpha = 0.5) {
  decal(tex.spot, x, y, z, size, size, 0, col, alpha, true)
}
function shadow(x, y, z, w, d, a = 0.95) {
  decal(tex.spot, x, y, z, w, d, -pi / 2, 0x000000, a)
}
function lamp(x, y, z, s = 1) {
  let lit = cold ? 0xd2f5ff : 0xffe1a1
  cyl(x, y, z, 0.132 * s, 1.1 * s, lit, 3, 8)
  for (let d of [-1, 1]) {
    cyl(x, y + d * 0.58 * s, z, 0.2 * s, 0.12 * s)
    cyl(x, y + d * 0.72 * s, z, 0.12 * s, 0.23 * s, iron)
  }
  for (let a of [-1, 1])
    box(x + a * 0.113 * s, y, z + 0.065 * s, 0.022 * s, 1.06 * s, 0.023 * s, brass, 1)
  glow(x, y, z + 0.18 * s, 3.9 * s, undefined, 0.56)
  glow(x, y, z + 0.18 * s, 1.1 * s, undefined, 0.72)
}
function arch(x, y, z, r, width, depth, c, n = 20, shared = false) {
  // Paired vaults have the same soffit. End the arch and its raised stone
  // band at the wall centre while leaving the visible faces in place.
  for (let i = 0; i < n; i++) {
    let a = (pi * (i + 0.5)) / n
    if (!quick && !domestic && r > 1.8) {
      const u = r + 0.23
      box(
        x + Math.cos(a) * u,
        y + Math.sin(a) * u,
        z + (shared ? 0.1175 : 0.112),
        0.125,
        (u * pi) / n + 0.008,
        depth + (shared ? 0.075 : 0.086),
        i % 2 ? 0x9b7f5a : 0x88745c,
        0,
        a,
      )
      box(
        x + Math.cos(a) * (r - 0.13),
        y + Math.sin(a) * (r - 0.13),
        z + 0.18,
        0.058,
        ((r - 0.07) * pi) / n,
        0.722,
        brass,
        1,
        a,
      )
    }
    box(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      shared ? z + 0.04 : z,
      width,
      2 * (r + width * 0.5) * Math.tan((pi / n) * 0.5),
      shared ? depth - 0.08 : depth,
      i === n / 2 ? 0x997f5a : c,
      0,
      a,
    )
  }
}
// Mouldings, voussoirs, clockwork and table furniture are part of the room
// batches, so they do not need an individual draw per ornament.
function ring(x, y, z, r, t, c, axis = 0, k = 36) {
  const g = (geoCache['ring' + k] ??= new T.TorusGeometry(1, 0.021, 6, k))
  add(g, x, y, z, r, r, t / 0.021, c, 1, axis)
}
let clockReading, blankDial
function syncTime(now) {
  if (clockReading?.minute === Math.floor(now / 60000)) return
  clockReading = houseTime(now)
  const face = tex.clock
  const canvas = face.image
  if (!blankDial) {
    blankDial = canvas.cloneNode()
    blankDial.getContext('2d').drawImage(canvas, 0, 0)
  }
  printFace(canvas.getContext('2d'), blankDial, clockReading)
  face.needsUpdate = true
  const hall = built.arena
  if (hall) for (const mesh of hall.children) if (mesh.userData.dial) setHands(mesh, clockReading)
  if (hall?.visible || built.scribe?.visible || built.horology?.visible) renderVersion++
}
function dial() {
  if (quick) return
  for (const [r, col, z] of [
    [3.16, gold, -9.631],
    [3.37, brass, -9.87],
    [2.405, gold, -9.607],
  ])
    ring(0, 9.38, z, r, 0.074, col, 0, 68)
  for (let j = 0; j < 60; j++) {
    const a = (j * tau) / 60
    box(
      3.244 * Math.sin(a),
      9.38 + 3.244 * Math.cos(a),
      -9.64,
      0.048,
      j % 5 ? 0.099 : 0.191,
      0.201,
      j % 5 ? gold : pale,
      1,
      -a,
    )
  }
  // These four solids replace the four fixed pieces in the visibility
  // stream. The face and its reflection have the same handedness locally.
  const start = batch.used
  const y = 9.38
  for (const [r, w, z] of [
    [1.6, 0.097, -9.613],
    [2.41, 0.056, -9.571],
  ]) {
    box(0, y + r * 0.36, z, w, r * 1.15, 0.024, 0xffdf82, 1)
    box(0, y + r * 0.86, z + 0.006, w * 1.79, w * 1.79, 0.034, 0xf4bd6b, 1, pi / 4)
  }
  batch.dial = { start, face: Math.sign(matrix.elements[10]), y, count: (batch.used - start) / 2 }
  cyl(0, 9.38, -9.39, 0.278, 0.33, brass, 1, 24, 1, pi / 2)
  cyl(0, 9.38, -9.16, 0.199, 0.165, gold, 1, 24, 1, pi / 2)
}
function balcony(side) {
  if (quick) return
  for (let j = 0; j < 8; j++) {
    let x = (0.97 + j * 1.462) * side
    box(x, 5.45, -9.287, 1.36, 0.346, 0.15, walnut, 2)
    box(x, 5.45, -9.194, 1.18, 0.228, 0.063, dark, 2)
    box(x, 5.45, -9.146, 0.151, 0.151, 0.066, brass, 1, pi * 0.25)
    for (let b of [-1, 1]) box(x + b * 0.311, 5.45, -9.151, 0.393, 0.034, 0.05, brass, 1)
    cyl(x, 6.055, -9.36, 0.091, 0.91, brass, 1, 8, 0.59)
    ball(x, 6.58, -9.36, 0.112, gold)
  }
  for (const j of [4.69, 7.78]) {
    const x = j * side
    for (const dx of [-1, 1]) {
      cyl(x + dx * 0.88, 9.037, -11.26, 0.069, 5.03, iron, 1, 8)
      cyl(x + dx * 0.33, 8.65, -11.23, 0.044, 4.33, brass, 1, 8)
      ring(x + dx * 0.41, 10.796, -11.237, 0.419, 0.037, brass)
    }
    ring(x, 11.496, -11.236, 0.526, 0.048, gold)
    for (let i = 0; i < 4; i++)
      ring(
        x + 0.251 * Math.cos((i * pi) / 2),
        11.496 + 0.251 * Math.sin((i * pi) / 2),
        -11.23,
        0.206,
        0.025,
        brass,
        0,
        12,
      )
  }
}
function pier(x, z) {
  if (quick) return post(x, z, 13.9)
  // Bundled shafts around a central pier, with contrasting imposts.
  cyl(x, 6.913, z, 0.528, 13.8, 0x9c8673, 0, 20)
  for (let j = 0; j < 8; j++) {
    let a = (tau * j) / 8
    const px = x + Math.sin(a) * 0.535,
      pz = z + Math.cos(a) * 0.535
    cyl(px, 5.12, pz, 0.132, 9.37, 0xb39b7e, 0, 10, 0.81)
    for (const h of [1.08, 4.736, 5.2, 6.22, 9.41]) {
      cyl(px, h, pz, 0.16, 0.189, brass, 1, 8, 1.12)
      cyl(px, h + 0.112, pz, 0.193, 0.049, gold, 1, 8)
    }
  }
  for (const [h, r, w, c] of [
    [0.266, 0.858, 0.532, iron],
    [0.696, 0.759, 0.318, stone],
    [0.975, 0.738, 0.18, brass],
    [4.81, 0.722, 0.154, brass],
    [5.07, 0.845, 0.29, 0x886e58],
    [5.31, 0.89, 0.088, gold],
    [5.725, 0.865, 0.71, walnut],
    [6.115, 0.869, 0.122, gold],
    [9.553, 0.827, 0.252, brass],
    [9.76, 0.968, 0.212, stone],
    [9.945, 1.087, 0.089, gold],
  ]) {
    cyl(x, h, z, r, w, c, c === gold || c === brass ? 1 : c === walnut ? 2 : 0, 12)
  }
}
function rimwork(r) {
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    place(0, 0, a)
    cyl(0, 0.508, r * 0.521, 0.051, 0.427, 0x7c4934, 2, 7, 1.16)
    box(0, 0.928, r * 1.004, 0.053, 0.053, 0.023, brass, 1, pi / 4)
    if (!(i % 4)) {
      box(0, 0.925, r * 1.014, 0.091, 0.091, 0.04, gold, 1, pi / 4)
      box(0, 0.925, r * 1.03, 0.066, 0.066, 0.035, 0x0a6c5e, 1, pi / 4)
    }
  }
  reset()
  for (const [y, rad, c] of [
    [0.326, 0.55, gold],
    [0.676, 0.55, brass],
    [0.845, 1.004, brass],
    [1.013, 1.004, gold],
  ])
    ring(0, y, 0, r * rad, 0.018, c, pi / 2, 64)
  model('regalia', 1, 1.148)
}

// Set the leaded lights in a stepped bronze reveal. The extrusion runs
// into the masonry, the curved head follows the cut-out in windowTex,
// and all these surfaces use the pane's existing texture and draw call.
function glazing(texture, x, y, z, w, h) {
  if (compact) return
  decal(texture, x, y, z, w, h)
  const dst = layers[texture.uuid + false]
  const point = (u, v, depth, light) => {
    const i = dst.p.length / 3
    pt.set(x + u, y + v, z + depth).applyMatrix4(matrix)
    dst.p.push(pt.x, pt.y, pt.z)
    dst.shift.push(0, 0)
    dst.uv.push(0.5, 0.39)
    dst.rgba.push(light, light * 0.81, light * 0.69, 1)
    return i
  }
  const edge = [
    [-0.5, -0.5],
    [-0.5, 0.5 - 160 / 768],
  ]
  for (let i = 1; i <= 5; i++) {
    const t = i / 5,
      b = 1 - t
    edge.push([(8 * t * b + 128 * t * t) / 256 - 0.5, 0.5 - (160 * b * b + 140 * t * b) / 768])
  }
  for (let i = 5; i >= 0; i--) edge.push([-edge[i][0], edge[i][1]])
  let previous
  for (const [extra, depth, shade] of [
    [0.093, -11.775 - z, 0.036],
    [0.093, 0.038, 0.17],
    [0.064, 0.067, 0.54],
    [0.012, 0.067, 0.2],
    [-0.011, 0.012, 0.053],
  ]) {
    const rim = edge.map(([u, v]) => point(u * (w + extra * 2), v * (h + extra * 2), depth, shade))
    if (previous)
      for (let i = 0; i < rim.length; i++) {
        const j = (i + 1) % rim.length
        dst.i.push(previous[i], rim[i], previous[j], previous[j], rim[i], rim[j])
      }
    previous = rim
  }
  // The transoms are lapped in front of the two vertical channels.
  const bead = (a, b, c, d, depth) => {
    const len = Math.hypot(c - a, d - b)
    const nx = (d - b) / len,
      nz = (a - c) / len
    let last
    for (const [offset, z, tint] of [
      [-0.039, 0.002, 0.058],
      [-0.021, depth, 0.54],
      [0.019, depth, 0.165],
      [0.039, 0.002, 0.054],
    ]) {
      const i = point(a + offset * nx, b + offset * nz, z, tint)
      point(c + offset * nx, d + offset * nz, z, tint)
      if (last !== undefined) dst.i.push(last, i, last + 1, last + 1, i, i + 1)
      last = i
    }
  }
  for (const u of [85, 171]) bead((u / 256 - 0.5) * w, -h / 2, (u / 256 - 0.5) * w, h * 0.456, 0.035)
  for (const v of [220, 531]) bead(-w / 2, (0.5 - v / 768) * h, w / 2, (0.5 - v / 768) * h, 0.051)
}

function post(x, z, h) {
  box(x, h / 2, z, 0.68, h, 0.75, 0x51473f)
  for (let b of [-0.32, 0.32]) cyl(x + b, h / 2, z + 0.37, 0.135, h, 0x544736, 0, 8)
  for (let [y, w, a, c] of [
    [0.21, 1.28, 0.42, dark],
    [0.52, 1.12, 0.21, stone],
    [0.7, 0.92, 0.1, brass],
    [h - 0.44, 0.93, 0.14, brass],
    [h - 0.26, 1.07, 0.22, iron],
    [h - 0.075, 1.23, 0.16, stone],
  ])
    box(x, y, z, w, a, w, c, c === brass ? 1 : 0)
}
function wall(k) {
  place(0, 0, (k * pi) / 2)
  let r = roomAt(room.x - Math.round(Math.sin(angle)) * 24, room.z - Math.round(Math.cos(angle)) * 24)
  let H = high ? 14 : domestic ? 5.6 : 8
  // Two adjacent rooms own opposite halves of a shared wall. Keep each
  // interior face at 11.76 m and meet on the grid line. Outer facades and
  // the glazed nave have no matching shell, so retain their full depth.
  const shared = r && r.id !== 'orangery' && r.id !== 'promenade'
  const center = shared ? -11.88 : -12
  const thickness = shared ? 0.24 : 0.48
  const halfDoor = 2.48,
    wallSpan = 11.98 - halfDoor
  for (let side of [-1, 1]) {
    box(
      (halfDoor + wallSpan / 2) * side,
      H / 2,
      center,
      wallSpan,
      H,
      thickness,
      cold ? 0x515866 : 0x756962,
    )
    if (domestic) {
      residenceWall(side, k)
      continue
    }
    // Run the mouldings from the face of the masonry to the existing
    // nose. The side walls butt into the end walls. Every course owns
    // its own height interval, including at the foot of each jamb.
    const back = 11.76,
      front = 11.425,
      end = k % 2 ? front : back
    for (const [low, upper, finish] of [
      [0, 0.34, iron],
      [0.34, 0.5, brass],
      [4.78, 4.94, iron],
      [5.04, 5.2, brass],
      [H - 0.58, H - 0.42, iron],
    ])
      box(
        (side * (halfDoor + end)) / 2,
        (low + upper) / 2,
        -(front + back) / 2,
        end - halfDoor,
        upper - low,
        back - front,
        finish,
        1,
      )
    for (let i of [3.15, 9.35]) {
      post(i * side, -11.32, high ? 5.5 : 7.5)
      lamp(i * side, high ? 3.25 : 2.75, -10.72)
      if (high) {
        for (let x of [-0.33, 0, 0.33]) cyl(i * side + x, 9.66, -11.36, 0.26, 8.5, 0x554c42, 0, 9)
        lamp(i * side, 8.15, -10.85, 0.85)
      }
    }
    if (high) {
      balcony(side)
      for (let j of [4.69, 7.78]) {
        glazing(k === 1 ? tex.ice : tex.window, j * side, 9.66, -11.61, 2.1, 6.32)
        glow(j * side, 9, -11.05, k === 1 ? 8 : 5, k === 1 ? 0xcde7ff : 0xffb862, k === 1 ? 0.52 : 0.33)
        arch(j * side, 11.64, -11.43, 1.28, 0.29, 0.32, 0x56493e, 12)
        for (let b of [-1, 1]) box(j * side + b * 1.28, 8.86, -11.46, 0.26, 5.55, 0.36, iron)
      }
      box(6.26 * side, 5.52, -10.68, 11.9, 0.38, 2.58, dark)
      for (let h of [5.3, 5.75, 6.51]) box(6.26 * side, h, -9.37, 11.86, 0.088, 0.14, brass, 1)
      for (let j = 0; j < 32; j++)
        box((0.28 + j * 0.374) * side, 6.12, -9.43, 0.061, 0.8, 0.076, iron, 1)
      for (let j of [4.82, 7.78]) {
        box(j * side, 2.27, -11.65, 2.54, 4.36, 0.18, 0x282226)
        arch(j * side, 2.91, -11.46, 1.31, 0.18, 0.32, stone, 12)
        for (let b of [-1, 1]) box(j * side + b * 1.31, 1.51, -11.46, 0.17, 2.85, 0.32, stone)
      }
      if (!quick) furnish('cabinets', interiorKit(), side, k)
      decal(tex.banner, side * 6.28, 8.98, -9.22, 2.14, 6.78)
      for (let dx of [-1.16, 1.16]) {
        cyl(side * 6.28 + dx, 13.2, -9.19, 0.029, 1.6, brass, 1, 6)
        ball(side * 6.28 + dx, 12.41, -9.19, 0.106, gold)
      }
      cyl(side * 6.28, 12.41, -9.19, 0.069, 2.54, brass, 1, 10, 1, 0, pi / 2)
    } else {
      let library = room.id === 'library',
        prison = room.id === 'prison'
      for (let j of [4.89, 7.72]) {
        if (library || prison) {
          box(j * side, 2.6, -11.39, 2.8, 5, 0.48, library ? walnut : dark, 2)
          if (library) {
            for (let e of [-1, 1])
              box(j * side + e * 1.365, 2.52, -10.774, 0.092, 4.81, 0.78, walnut, 2)
            box(j * side, 5.004, -10.828, 2.91, 0.142, 1.12, oak, 2)
            for (let t = 0; t < 6; t++) {
              box(j * side, 0.35 + t * 0.77, -10.82, 2.87, 0.1, 0.99, walnut, 2)
              furnish('folio', interiorKit(), [j * side, 0.4 + t * 0.77, t, side, k])
            }
          } else {
            for (let b = -4; b <= 4; b++) cyl(j * side + b * 0.3, 2.5, -10.59, 0.063, 5, iron, 1, 8)
            for (let h of [1, 3.8]) box(j * side, h, -10.53, 2.76, 0.12, 0.09, iron, 1)
          }
        } else {
          glazing(cold ? tex.ice : tex.window, j * side, 4.35, -11.69, 1.93, 5.34)
          glow(j * side, 4.18, -11.27, 4.2, undefined, 0.26)
        }
      }
      if (!library && !prison) decal(cold ? tex.blue : tex.banner, side * 6.3, 4.58, -10.92, 1.39, 4.58)
    }
  }
  const rise = room.v === -2 && k === 2 ? 3.6 : 0
  const lintel = 4.78 + rise
  // The lower stairwell has no header above its rising landing.
  const stairs = room.v === -1 && r?.v === -2
  if (lintel < H)
    box(0, (H + lintel) / 2, stairs ? -12 : center, halfDoor * 2, H - lintel, stairs ? 0.48 : thickness, 0x615245)
  const paired = shared && domestic === ['home', 'kitchen', 'dorm'].includes(r.id)
  if (!domestic) arch(0, 2.4 + rise, -11.66, 2.59, 0.36, 0.84, stone, 20, paired)
  if (domestic) {
    for (let side of [-1, 1])
      box(
        side * 2.56,
        2.43,
        paired ? -11.50725 : -11.552,
        0.261,
        4.86,
        paired ? 0.9855 : 1.075,
        walnut,
        2,
      )
    box(0, 4.739, paired ? -11.518 : -11.561, 5.37, 0.31, paired ? 0.964 : 1.05, oak, 2)
    box(0, 4.561, -11.058, 5.17, 0.049, 0.053, brass, 1)
  }
  if (rise) for (let a of [-1, 1]) box(a * 2.55, 3, -11.66, 0.33, 6, 0.84, stone)
  if (!r || (room.id === 'tunnel' && r.id === 'vault')) {
    let gate = room.id === 'tunnel' && r
    if (gate) {
      const door = (root.userData.door = new T.Mesh(
        planeG,
        new T.MeshBasicMaterial({ map: tex.blue, side: T.DoubleSide }),
      ))
      door.scale.set(5, 5, 1)
      door.position.set(0, 2.4, -11.75).applyMatrix4(matrix)
      root.add(door)
      return
    }
    box(0, 2.5, -11.98, 5, 5, 0.46, walnut, 2)
    for (let j = -5; j <= 5; j++) box(j * 0.44, 2.34, -11.68, 0.055, 4.68, 0.09, iron, 1)
    for (let h of [0.72, 2.6, 4]) box(0, h, -11.63, 5, 0.1, 0.11, brass, 1)
  }
  if (r) {
    const plate = (names[r.id] ??= sign(r.name, r))
    // Preserve the crown-to-clock sightline. The north exit reads at eye
    // height on its right pier, directly below the bronze lantern.
    if (high && k === 0) decal(plate, 3.15, 1.94, -10.69, 1.405, 0.23)
    else {
      // Clear the lowest coffer in the lounge (5.0135 m at the beam).
      const centre = high ? 4.978 : rise ? 7.48 : room.id === 'kitchen' ? 4.4 : domestic ? 4.64 : 5.53
      decal(plate, 0, centre, -10.96, 4.1, 0.67)
    }
  }
  if (high && k % 2 === 0) {
    dial()
    cyl(0, 9.38, -10.19, 3.29, 0.72, iron, 1, 56, 1, pi / 2)
    cyl(0, 9.38, -9.76, 3.04, 0.19, brass, 1, 56, 1, pi / 2)
    decal(tex.clock, 0, 9.38, -9.64, 5.93, 5.93)
    glow(0, 9.38, -9.45, 4.45, 0xff9f39, 0.33)
  } else if (high) decal(tex.banner, 0, 9.6, -10, 2.3, 6.6)
}
const chairLibrary = new Map()
function chair(x, z, a, s = 1, cloth = red) {
  if (compact) return
  place(x, z, a)
  const label = String(cloth)
  const chairs = (root.userData.seats[label] ??= [])
  chairs.push({ transform: matrix.clone().scale(new V(s, s, s)), x: x + room.x, z: z + room.z })
  shadow(0, high ? 0.113 : 0.029, 0, 2.9 * s, 2.95 * s)
}
function placeSeats(mat) {
  for (const [label, chairs] of Object.entries(root.userData.seats)) {
    for (const low of [true, false]) {
      const id = label + ':' + low
      if (!chairLibrary.has(id)) {
        startMesh()
        reset()
        if (low && kit.chairfar) model('chairfar', 1, 0, Number(label))
        else if (!kit.chair) plainChair(Number(label))
        else model('chair', 1, 0, Number(label))
        chairLibrary.set(id, geometry())
      }
      const obj = new T.InstancedMesh(chairLibrary.get(id), mat, chairs.length)
      obj.frustumCulled = false
      Object.assign(obj.userData, { chairs, low, slots: [] })
      obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
      root.add(obj)
    }
  }
  startMesh()
  reset()
}
const seatBounds = new T.Sphere(new V(), 1.15)
function updateSeats(obj, group, neighbor, portal) {
  const { slots } = obj.userData
  let count = 0,
    changed = false
  for (const c of obj.userData.chairs) {
    const far = neighbor || distance(c, me) > (inMotion ? 3.8 : 10.3)
    if ((neighbor && inMotion) || far !== obj.userData.low) continue
    seatBounds.center.set(c.x, group.position.y + 0.85, c.z)
    if (!frustum.intersectsSphere(seatBounds)) continue
    if (portal) {
      const bounds = chunkBox
        .copy(obj.geometry.boundingBox)
        .applyMatrix4(c.transform)
        .translate(group.position)
      if (!insidePortal(bounds, portal)) continue
    }
    // A change in draw count alone does not invalidate any instance data.
    if (slots[count] !== c) {
      obj.setMatrixAt(count, c.transform)
      slots[count] = c
      changed = true
    }
    count++
  }
  obj.count = count
  obj.visible = count > 0
  if (changed) obj.instanceMatrix.needsUpdate = true
}
function plainChair(cloth) {
  const s = 1
  for (let i of [-1, 1])
    for (let j of [-1, 1])
      box(i * 0.29 * s, 0.31 * s, j * 0.29 * s, 0.086 * s, 0.6 * s, 0.087 * s, walnut, 2)
  box(0, 0.55 * s, 0, 0.83 * s, 0.17 * s, 0.79 * s, walnut, 2)
  if (compact) {
    box(0, 1.03 * s, 0.35 * s, 0.83 * s, 0.85 * s, 0.14 * s, cloth, 4)
    return
  }
  box(0, 0.67 * s, 0, 0.74 * s, 0.12 * s, 0.7 * s, cloth, 4)
  box(0, 1.03 * s, 0.35 * s, 0.83 * s, 0.85 * s, 0.14 * s, walnut, 2)
  box(0, 1.08 * s, 0.35 * s, 0.72 * s, 0.63 * s, 0.17 * s, cloth, 4)
  for (let i of [-1, 1]) {
    cyl(i * 0.38 * s, 1.05 * s, 0.35 * s, 0.044 * s, 0.89 * s)
    ball(i * 0.38 * s, 1.51 * s, 0.35 * s, 0.065 * s, gold)
  }
  box(0, 1.49 * s, 0.35 * s, 0.85 * s, 0.058 * s, 0.17 * s, brass, 1)
}
function crown(x, z, y) {
  decal(tex.carpet, 0, 0.104, 0, 7.82, 7.82, -pi / 2)
  shadow(0, 0.112, 0, 10, 10)
  if (!compact) rimwork(tables.find((t) => t.id === 'crown').radius)
  // Eight alternating spires around the velvet cap.
  // The felt sits 12 mm below the ornament datum. Rest each candle,
  // chip stack and the two opposing hands directly on its surface.
  const felt = y - 0.012
  shadow(0, felt + 0.002, 0, 2.75, 2.75)
  cyl(0, y + 0.036, 0, 0.69, 0.095, brass, 1, 32)
  cyl(0, y + 0.092, 0, 0.64, 0.055, walnut, 2, 32)
  cyl(0, y + 0.144, 0, 0.57, 0.094, red, 4, 32, 0.92)
  if (!kit.regalia || compact) {
    cyl(0, y + 0.206, 0, 0.424, 0.096, gold, 1, 32)
    cyl(0, y + 0.301, 0, 0.402, 0.142, brass, 1, 32, 1.09)
    cyl(0, y + 0.382, 0, 0.464, 0.04, gold, 1, 32)
    ball(0, y + 0.378, 0, 0.422, 0x821e29, 4, 0.66)
    for (let i = 0; i < 8; i++) {
      place(x, z, (i * pi) / 4)
      let height = i % 2 ? 0.21 : 0.32
      box(0, y + 0.302, 0.44, 0.101, 0.101, 0.044, gold, 1, pi / 4)
      box(0, y + 0.302, 0.471, 0.072, 0.072, 0.034, i % 2 ? red : 0x075248, 1, pi / 4)
      cyl(0, y + 0.36 + height * 0.5, 0.441, 0.151, height, gold, 1, 5, 0.12, 0.225)
      ball(0, y + 0.38 + height, 0.441 + height * 0.115, 0.049, gold)
    }
    cyl(0, y + 0.63, 0, 0.047, 0.125, gold, 1, 8)
    box(0, y + 0.752, 0, 0.128, 0.128, 0.128, gold, 1, pi / 4, pi / 4)
  }
  glow(0, y + 0.75, 0.1, 1.15, 0xffae48, 0.4)
  for (let i = 0; i < 4; i++) {
    place(x, z, (i * pi) / 2)
    if (i % 2 === 0) decal(i ? tex.spades : tex.hearts, 0, felt + 0.003, 1.56, 1.59, 0.43, -pi / 2)
    for (let s of [-1, 1]) {
      const a = 0.932 * s,
        u = 1.23,
        stack = s > 0 ? 5 : 3
      shadow(a, felt + 0.002, u, 0.8, 0.81)
      for (let j = 0; j < stack; j++) {
        const base = felt + j * 0.042
        cyl(a, base + 0.021, u, 0.131, 0.042, j % 2 ? brass : gold, 1, 24)
        cyl(a, base + 0.038, u, 0.132, 0.009, j % 2 ? red : dark, 4, 24)
        // Ivory edge spots rotate a little as the stack rises.
        if (!compact)
          for (let n = 0; n < 6; n++) {
            const angle = (n * pi) / 3 + (j % 3) * 0.26
            box(
              a + Math.sin(angle) * 0.13,
              base + 0.018,
              u + Math.cos(angle) * 0.13,
              0.033,
              0.031,
              0.007,
              0xffe9b6,
              4,
              0,
              angle,
            )
          }
      }
      const top = felt + 0.042 * stack
      cyl(a, top + 0.004, u, 0.082, 0.009, gold, 1, 18)
      box(a, top + 0.01, u, 0.071, 0.006, 0.071, s > 0 ? green : red, 4, 0, pi / 4)
    }
    place(x, z, (i * pi) / 2 + pi / 4)
    const u = 1.916
    // The candle stands on the lower band outside the raised green baize.
    const rail = felt - 0.012
    shadow(0, rail + 0.002, u, 0.96, 0.69)
    cyl(0, rail + 0.006, u, 0.112, 0.013, brass, 1, 16)
    if (kit.taper && !compact) model('taper', 1, felt, undefined, u)
    else {
      cyl(0, felt + 0.027, u, 0.154, 0.054, brass, 1, 16, 0.82)
      cyl(0, felt + 0.1, u, 0.095, 0.13, gold, 1, 12, 0.4)
      cyl(0, felt + 0.2, u, 0.045, 0.104, brass, 1, 12, 2.25)
      cyl(0, felt + 0.259, u, 0.133, 0.05, gold, 1, 16)
      cyl(0, felt + 0.437, u, 0.081, 0.327, 0xf8db99, 4, 12)
      cyl(0, felt + 0.615, u, 0.008, 0.038, dark, 4, 6)
      ball(0, felt + 0.703, u, 0.039, 0xfff9cf, 3, 2.24)
    }
    glow(0, felt + 0.7, u, 1.12, 0xffb137, 0.83)
    glow(0, felt + 0.7, u, 0.44, 0xffca5c, 0.9)
  }
}
function stoneBoard(id, y) {
  const mill = id === 'mill',
    size = id === 'five' ? 2.32 : 1.72
  const n = mill ? 7 : id === 'five' ? 11 : 9
  const step = size / (n + 0.25)
  box(0, y + 0.015, 0, size + 0.04, 0.074, size + 0.04, brass, 1)
  box(0, y + 0.067, 0, size, 0.054, size, 0xd49a58, 2)
  y += 0.101
  function line(x, z, w, d) {
    box(x * step, y, z * step, w * step, 0.009, d * step, 0x39241c, 4)
  }
  if (mill) {
    for (let j = 1; j <= 3; j++)
      for (let s of [-1, 1]) {
        line(0, s * j, j * 2 + 0.085, 0.078)
        line(s * j, 0, 0.078, j * 2 + 0.085)
      }
    for (let d of [-2, 2]) {
      line(0, d, 0.078, 2)
      line(d, 0, 2, 0.078)
    }
  } else
    for (let j = 0; j < n; j++) {
      line(0, j - (n - 1) / 2, n - 1 + 0.05, 0.046)
      line(j - (n - 1) / 2, 0, 0.046, n - 1 + 0.05)
    }
  let state = mill
    ? [
        [3, 3],
        [0, -2],
        [0, 3],
        [-3, 0],
        [-2, 0],
        [1, 1],
        [-1, -1],
        [-3, -3],
      ]
    : [
        [0, 0],
        [-1, 0],
        [1, 1],
        [1, 0],
        [1, -1],
        [2, 2],
        [-1, -1],
        [0, -1],
        [2, -2],
        [-2, -1],
        [2, 0],
        [0, 2],
        [-1, -2],
        [-1, 2],
      ]
  for (const [i, [x, z]] of state.entries()) {
    const a = x * step,
      b = z * step
    shadow(a, y + 0.009, b, 0.56, 0.56)
    if (id === 'blind') {
      cyl(a, y + 0.022, b, step * 0.426, 0.041, 0x10352e, 1, 12)
      box(a, y + 0.043, b, step * 0.36, 0.005, step * 0.36, gold, 1, 0, i % 2 ? pi / 4 : 0)
    } else ball(a, y + step * 0.233, b, step * 0.438, i % 2 ? 0x161416 : 0xffefd0, 1, 0.54)
  }
}
// The display pieces are examples. Hidden cards are dealt by the server
// only when a match starts.
function wingTable(id, y) {
  const { sin, cos } = Math
  if (id === 'scale') {
    // Equal-arm steelyard with suspended brass pans.
    shadow(0, y + 0.017, 0, 2.29, 1.42)
    for (const [h, r, d, c] of [
      [0.042, 0.461, 0.087, walnut],
      [0.098, 0.401, 0.041, brass],
      [0.139, 0.305, 0.063, iron],
      [0.194, 0.221, 0.051, gold],
      [0.652, 0.071, 0.921, brass],
      [0.947, 0.131, 0.131, gold],
      [1.14, 0.098, 0.121, brass],
    ])
      cyl(0, y + h, 0, r, d, c, 1, 24)
    box(0, y + 1.049, 0, 1.58, 0.065, 0.092, gold, 1, 0.042)
    ball(0, y + 1.186, 0, 0.092, gold)
    for (const d of [-1, 1]) {
      const x = d * 0.741,
        h = y + 0.366 + d * 0.031
      ball(x, h + 0.68, 0, 0.064, gold)
      for (const a of [0, tau / 3, (2 * tau) / 3]) {
        const u = 0.312 * cos(a),
          v = 0.312 * sin(a)
        cyl(
          x + u * 0.5,
          h + 0.37,
          v * 0.5,
          0.0087,
          0.69,
          gold,
          1,
          6,
          1,
          -Math.atan2(v, 0.627),
          Math.atan2(u, Math.hypot(0.627, v)),
        )
      }
      cyl(x, h, 0, 0.076, 0.126, brass, 1, 24, 4.12)
      cyl(x, h + 0.071, 0, 0.326, 0.031, gold, 1, 32)
      cyl(x, h + 0.087, 0, 0.289, 0.011, 0x4f3621, 1, 32)
      if (d < 0) ball(x, h + 0.234, 0, 0.153, 0x225c54)
      else box(x, h + 0.195, 0, 0.222, 0.222, 0.222, 0x9b3421, 1, 0, 0.34)
    }
    return true
  }
  if (['sum', 'ledger', 'bingo', 'cubes', 'cube', 'difference'].includes(id)) {
    const n = { sum: 4, ledger: 5, bingo: 3, cubes: 4, cube: 5, difference: 4 }[id]
    const step = 1.478 / n
    box(0, y + 0.024, 0, 1.609, 0.064, 1.609, brass, 1)
    box(0, y + 0.058, 0, 1.567, 0.021, 1.567, 0x251d19, 2)
    for (let i = 0; i < n * n; i++) {
      const a = i % n,
        b = Math.floor(i / n)
      const x = (a - (n - 1) * 0.5) * step,
        z = (b - (n - 1) * 0.5) * step
      const lit =
        (id === 'ledger' && (a === 2 || b === 1)) || (id === 'cube' && (i === 9 || i === 22))
      box(x, y + 0.091, z, step * 0.966, 0.072, step * 0.966, lit ? 0xd7a052 : 0x764a32, lit ? 1 : 2)
      const j = (i * 7 + b * 3) % 4
      if (id === 'cubes' || id === 'cube') {
        if (id === 'cube') {
          // In the lesson, both dice roll right. Split on the next roll.
          if (i === 6) displayDie(x, y + 0.127, z, step * 0.83, [2, 3, 1])
          if (i === 2) displayDie(x, y + 0.127, z, step * 0.83, [5, 1, 3], true)
          if (i === 24) cyl(x, y + 0.141, z, step * 0.33, 0.028, gold, 1, 8)
          continue
        }
        const count = j
        for (let l = 0; l < count; l++)
          box(
            x,
            y + 0.127 + step * (l + 0.5),
            z,
            step * 0.92,
            step,
            step * 0.92,
            [iron, brass, 0x80323a][l],
            1,
          )
      } else if (id === 'bingo') {
        if (i % 3 !== 1) cyl(x, y + 0.176, z, 0.155, 0.093, i % 2 ? gold : 0xb2cadf, 1, 20, 0.96)
      } else {
        const pips = [
          [[0, 0]],
          [
            [1, 1],
            [-1, -1],
          ],
          [
            [1, 1],
            [0, 0],
            [-1, -1],
          ],
          [
            [1, 1],
            [-1, -1],
            [-1, 1],
            [1, -1],
          ],
        ]
        for (const [dx, dz] of pips[j])
          cyl(x + dx * 0.065, y + 0.13, z + dz * 0.065, 0.024, 0.012, lit ? iron : gold, 1, 8)
      }
    }
    return true
  }
  if (id === 'bells') {
    const size = 1.166
    shadow(0, y + 0.004, 0, 2.21, 1.72)
    for (const [h, r, c] of [
      [0.0325, 0.624, brass],
      [0.096, 0.564, walnut],
      [0.158, 0.481, brass],
      [0.211, 0.422, iron],
    ])
      cyl(0, y + h, 0, r, 0.065, c, c === walnut ? 2 : 1, 24)
    if (kit.watch)
      for (const { g, tint, kind } of kit.watch)
        add(g, 0, y + 0.72, -0.17, size, size, size, tint, kind, 1.092)
    else {
      cyl(0, y + 0.71, -0.137, 0.53, 0.19, gold, 1, 32, 1, pi / 2)
      decal(tex.clock, 0, y + 0.71, -0.031, 0.98, 0.98)
    }
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 0.369
      cyl(x, y + 0.059, 0.754, 0.171, 0.119, brass, 1, 24)
      cyl(x, y + 0.141, 0.754, 0.152, 0.066, j % 2 ? 0x212d35 : 0x41614a, 1, 24)
      box(
        x + 0.051 * sin((j * pi) / 2),
        y + 0.18,
        0.754 + 0.051 * cos((j * pi) / 2),
        0.036,
        0.01,
        0.131,
        gold,
        1,
        0,
        (j * pi) / 2,
      )
    }
    return true
  }
  if (id === 'gems') {
    for (let j = 0; j < 7; j++) {
      const a = (j * pi) / 3,
        r = j === 6 ? 0 : 0.827,
        x = sin(a) * r,
        z = cos(a) * r,
        h = j === 6 ? 0.436 : 0.172
      cyl(x, y + 0.5 * h, z, 0.293, h, 0x2f1414, 4, 16)
      cyl(x, y + h, z, 0.31, 0.04, gold, 1, 16)
      const gem = [0xe16b24, 0x109672, 0x202d4f][j % 3]
      const cut = [12, 4, 8][j % 3]
      cyl(x, y + h + 0.133, z, 0.067, 0.231, gem, 1, cut, 3.67)
      cyl(x, y + h + 0.303, z, 0.246, 0.114, gem, 1, cut, 0.61)
    }
    return true
  }
}
// Display props sit on a common plane. These are illustrative public setups,
// never a copy of a private deal. A single mesh batch is kept per table.
function displayDie(x, y, z, size, faces, dark = false) {
  // Reuse the chamfer mesh for each die, including The Rolling Die.
  if (!geoCache.resinDie) {
    const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3)
    const v = g.attributes.position,
      normal = g.attributes.normal
    const p = new V(),
      q = new V()
    for (let j = 0; j < v.count; j++) {
      p.fromBufferAttribute(v, j)
      for (let d = 0; d < 3; d++) {
        const t = p.getComponent(d)
        p.setComponent(d, Math.sign(t) * (Math.abs(t) < 0.4 ? 0.418 : 0.5))
      }
      q.copy(p).clampScalar(-0.418, 0.418)
      p.sub(q).normalize()
      normal.setXYZ(j, p.x, p.y, p.z)
      q.addScaledVector(p, 0.082)
      v.setXYZ(j, q.x, q.y, q.z)
    }
    geoCache.resinDie = g
  }
  const mid = y + size * 0.5,
    cream = 0xffedce
  add(geoCache.resinDie, x, mid, z, size, size, size, dark ? 0x203349 : cream, 4)
  const [up, north, east] = faces
  const patterns = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
  for (const [face, side] of [up, north, east, 7 - north, 7 - east].entries()) {
    for (const k of patterns[side - 1]) {
      const dx = ((k % 3) - 1) * size * 0.255,
        dz = (Math.floor(k / 3) - 1) * size * 0.255
      const pm = face < 3 ? 1 : -1
      const px = face && !(face % 2) ? pm * size * 0.5 : dx
      const py = face ? dz : size * 0.5
      const pz = face % 2 ? -pm * size * 0.5 : face ? dx : dz
      cyl(
        x + px,
        mid + py,
        z + pz,
        size * (side === 1 ? 0.082 : 0.063),
        0.005,
        dark ? cream : side === 1 ? red : 0x1c1310,
        4,
        8,
        1,
        face % 2 ? pi / 2 : 0,
        face && !(face % 2) ? pi / 2 : 0,
      )
    }
  }
}

function displayShaker(id, y) {
  const layouts = {
    dice: [
      [-0.33, 0.18],
      [-0.074, 0.248],
      [0.19, 0.214],
      [0.323, -0.04],
    ],
    doubt: [
      [-0.305, 0.188],
      [0.006, 0.304],
      [0.284, 0.118],
    ],
    race: [[0.058, 0.186]],
  }
  const setup = layouts[id]
  const values = [
    [1, 2, 3],
    [4, 1, 5],
    [6, 3, 2],
    [2, 6, 3],
  ]
  for (const [i, [x, z]] of setup.entries()) {
    shadow(x, y + 0.003, z, 0.68, 0.61, 0.88)
    displayDie(x, y, z, id === 'race' ? 0.325 : id === 'doubt' ? 0.246 : 0.221, values[i])
  }
  const x = -0.19,
    z = -0.26
  shadow(x, y + 0.003, z, 0.94, 0.86, 0.91)
  cyl(x, y + 0.236, z, 0.168, 0.472, red, 4, 24, 1.16)
  cyl(x, y + 0.473, z, 0.189, 0.006, 0x1b0f0e, 4, 24)
  for (const [dy, r] of [
    [0.013, 0.179],
    [0.044, 0.176],
    [0.42, 0.197],
    [0.454, 0.204],
  ])
    cyl(x, y + dy, z, r, 0.013, gold, 1, 24)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    ball(x + 0.181 * Math.cos(a), y + 0.246, z + 0.181 * Math.sin(a), 0.017, brass, 1, 1.68)
  }
}

function displayLantern(y) {
  shadow(0, y + 0.004, 0, 1.68, 1.47)
  for (const [dy, r, h, c] of [
    [0.037, 0.324, 0.074, iron],
    [0.086, 0.327, 0.03, brass],
    [0.117, 0.276, 0.041, iron],
    [0.163, 0.303, 0.052, gold],
    [0.397, 0.23, 0.434, 0xffc067],
    [0.644, 0.322, 0.061, gold],
    [0.693, 0.305, 0.038, iron],
    [0.841, 0.132, 0.055, brass],
  ]) {
    cyl(0, y + dy, 0, r, h, c, c === 0xffc067 ? 3 : 1, 20)
  }
  cyl(0, y + 0.763, 0, 0.283, 0.122, iron, 1, 20, 0.4)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8 + pi / 8
    cyl(0.253 * Math.cos(a), y + 0.397, 0.253 * Math.sin(a), 0.016, 0.461, brass, 1, 8)
  }
  for (const dy of [0.241, 0.532]) cyl(0, y + dy, 0, 0.248, 0.014, brass, 1, 20)
  add(
    (geoCache.lanternBail ??= new T.TorusGeometry(0.104, 0.017, 5, 16)),
    0,
    y + 0.961,
    0,
    1,
    1,
    1,
    gold,
    1,
  )
  glow(0, y + 0.448, 0.267, 1.41, 0xffb450, 0.6)
  glow(0, y + 0.448, -0.267, 1.41, 0xffb450, 0.6)
}

function displayLock(id, y) {
  const n = { lock: 3, cipher: 4, order: 5 }[id],
    span = (n - 1) * 0.207
  shadow(0, y + 0.004, 0, 2.04, 1.08)
  box(0, y + 0.234, 0, span + 0.419, 0.468, 0.393, walnut, 2)
  for (const dy of [0.029, 0.435]) box(0, y + dy, 0, span + 0.44, 0.059, 0.417, brass, 1)
  for (const side of [-1, 1]) {
    box(side * (span * 0.5 + 0.152), y + 0.237, 0, 0.069, 0.412, 0.411, brass, 1)
    cyl(0.262 * side, y + 0.55, 0, 0.041, 0.246, gold, 1, 12)
    cyl(0.262 * side, y + 0.491, 0, 0.067, 0.058, brass, 1, 12)
  }
  const arc = (geoCache.shackle ??= new T.TorusGeometry(0.262, 0.041, 8, 18, pi))
  add(arc, 0, y + 0.672, 0, 1, 1, 1, gold, 1)
  for (let i = 0; i < n; i++) {
    const x = i * 0.207 - 0.5 * span
    cyl(x, y + 0.223, 0.183, 0.165, 0.19, iron, 1, 12, 1, 0, pi / 2)
    for (const edge of [-1, 1])
      cyl(x + edge * 0.083, y + 0.223, 0.183, 0.173, 0.022, gold, 1, 12, 1, 0, pi / 2)
    for (const d of [-1, 0, 1]) {
      const a = (d * pi) / 6
      ball(
        x,
        y + 0.223 + 0.161 * Math.sin(a),
        0.183 + 0.161 * Math.cos(a),
        0.021,
        d === 0 ? gold : brass,
        1,
        1.24,
      )
    }
  }
}

function displayPawn(x, y, z, rook = false) {
  const color = rook ? 0x1b2631 : 0xffe8bf
  shadow(x, y + 0.004, z, 0.53, 0.48, 0.78)
  cyl(x, y + 0.025, z, 0.103, 0.05, color, 1, 14, 0.96)
  cyl(x, y + 0.058, z, 0.094, 0.017, gold, 1, 14)
  cyl(x, y + 0.125, z, 0.085, 0.13, color, 1, 12, rook ? 0.72 : 0.5)
  cyl(x, y + 0.197, z, 0.073, 0.022, gold, 1, 12)
  if (!rook) ball(x, y + 0.26, z, 0.068, color)
  else {
    cyl(x, y + 0.226, z, 0.087, 0.045, color, 1, 12)
    for (const a of [0, pi / 2, pi, -pi / 2])
      box(
        x + 0.067 * Math.sin(a),
        y + 0.26,
        z + 0.067 * Math.cos(a),
        0.051,
        0.037,
        0.041,
        brass,
        1,
        0,
        a,
      )
  }
}

function displayLattice(id, y) {
  const goats = id === 'goats',
    n = goats ? 5 : 4,
    step = 1.297 / (n - 1)
  box(0, y + 0.031, 0, 1.687, 0.062, 1.687, brass, 1)
  box(0, y + 0.071, 0, 1.63, 0.044, 1.63, 0xcd9b5c, 2)
  const top = y + 0.093
  for (let k = 0; k < n * n; k++) {
    const i = k % n,
      j = Math.floor(k / n),
      x = (i - (n - 1) * 0.5) * step,
      z = (j - (n - 1) * 0.5) * step
    if (goats) {
      // Diagonals connect only the alternating intersections.
      if (i === 0) box(0, top + 0.002, z, 1.3, 0.005, 0.013, dark, 4)
      if (j === 0) box(x, top + 0.002, 0, 0.013, 0.005, 1.3, dark, 4)
      if (i < n - 1 && j < n - 1)
        box(
          x + step * 0.5,
          top + 0.002,
          z + step * 0.5,
          step * Math.SQRT2,
          0.005,
          0.013,
          dark,
          4,
          0,
          (i + j) % 2 ? pi / 4 : -pi / 4,
        )
      cyl(x, top + 0.006, z, 0.033, 0.014, dark, 1, 8)
      if ([0, 4, 20, 24, 6, 7, 12].includes(k))
        displayPawn(x, top + 0.004, z, [0, 4, 20, 24].includes(k))
    } else {
      cyl(x, top + 0.014, z, 0.064, 0.028, brass, 1, 12)
      ball(x, top + 0.026, z, 0.051, gold, 1, 0.52)
      if ([0, 5, 8, 9, 13].includes(k))
        box(x + step * 0.5, top + 0.012, z, step, 0.024, 0.042, green, 4)
      if ([1, 5, 6, 8, 9, 10].includes(k))
        box(x, top + 0.012, z + step * 0.5, 0.042, 0.024, step, green, 4)
      if ([5, 8].includes(k))
        ball(x + step * 0.5, top + 0.046, z + step * 0.5, 0.119, k === 5 ? 0xffedc6 : iron, 1, 0.39)
    }
  }
}

function displayGrid(id, y, n) {
  const step = 1.542 / n
  box(0, y + 0.031, 0, 1.67, 0.062, 1.67, brass, 1)
  box(0, y + 0.063, 0, 1.595, 0.019, 1.595, walnut, 2)
  const route = ['maze', 'tour', 'path', 'route'].includes(id)
  const territory = ['garden', 'walls', 'trail', 'orbit', 'stack'].includes(id)
  for (let k = 0; k < n * n; k++) {
    const i = k % n,
      j = Math.floor(k / n)
    const x = (i - (n - 1) * 0.5) * step,
      z = (j - (n - 1) * 0.5) * step
    const surface = y + 0.114
    if (id === 'sow') {
      if ([5, 6, 9, 10].includes(k)) continue
      cyl(x, y + 0.091, z, 0.169, 0.044, brass, 1, 16)
      cyl(x, y + 0.106, z, 0.146, 0.019, 0x35150b, 2, 16)
      const count = 1 + ((i * 3 + j * 2) % 4)
      for (let l = 0; l < count; l++) {
        const a = (tau * l) / count,
          r = count === 1 ? 0 : 0.077
        ball(x + r * Math.cos(a), y + 0.141, z + r * Math.sin(a), 0.041, 0xf7c476, 1, 0.67)
      }
      continue
    }
    const light = (i + j) % 2 === 0
    const tone =
      id === 'constellation'
        ? 0x12273f
        : route
          ? light
            ? 0xdab379
            : 0x936234
          : light
            ? 0xdcb679
            : 0xc3935e
    box(x, y + 0.092, z, step * 0.963, 0.044, step * 0.963, tone, 2)
    if (territory) {
      if ([1, 4, 7, 11, 13, 16, 22].includes(k)) {
        const count = id === 'stack' ? 1 + (k % 3) : 1
        for (let l = 0; l < count; l++)
          cyl(
            x,
            surface + 0.021 + l * 0.042,
            z,
            step * 0.373,
            0.042,
            (k + l) % 2 ? iron : 0xffe8bc,
            1,
            16,
            0.968,
          )
      } else
        for (let l = 0; l < 1 + ((i * 7 + j) % 3); l++)
          box(
            x + step * (l - ((i * 7 + j) % 3) * 0.5) * 0.197,
            surface + 0.001,
            z,
            0.025,
            0.003,
            0.025,
            dark,
            4,
            0,
            pi / 4,
          )
    } else if (route) {
      if (id === 'maze' && [2, 5, 7, 9, 10, 13, 15, 17, 22].includes(k))
        box(x, surface + 0.043, z, step * 0.87, 0.086, step * 0.87, walnut, 2)
      if (k === (id === 'tour' ? 7 : 0)) displayPawn(x, surface, z)
      if (k === n * n - 1 && id !== 'path') cyl(x, surface + 0.012, z, step * 0.32, 0.024, gold, 1, 8)
    } else if (id === 'constellation') {
      if ([0, 5, 19, 24].includes(k)) {
        cyl(x, surface + 0.03, z, 0.115, 0.06, brass, 1, 14)
        ball(x, surface + 0.065, z, 0.097, k === 0 || k === 19 ? 0xffc666 : 0x8fceff, 3, 0.34)
      }
      if ([1, 2, 7, 8, 13, 14].includes(k)) cyl(x, surface + 0.022, z, 0.092, 0.044, 0xffe8ba, 1, 12)
    } else if (id === 'pairs') {
      box(x, surface + 0.021, z, step * 0.894, 0.042, step * 0.894, 0x7d1d27, 4)
      box(x, surface + 0.045, z, step * 0.323, 0.009, step * 0.323, brass, 1, 0, pi / 4)
    } else {
      // Brass inserts carry the puzzle's rhythm without printing a solution.
      const code = (i + j * 3) % 4
      box(
        x,
        surface + 0.003,
        z,
        step * (code === 2 ? 0.52 : 0.39),
        0.008,
        step * (code === 1 ? 0.16 : 0.39),
        code === 0 ? green : walnut,
        1,
        0,
        (code * pi) / 4,
      )
      if (code !== 1)
        box(x, surface + 0.008, z, step * 0.235, 0.005, step * 0.235, gold, 1, 0, (code * pi) / 4)
    }
  }
}

// The Exchange, Council and Scriptorium use separate centrepieces. Keep
// these originals in the geometry pass so they receive the house lighting.
function displayCabinet(id, y) {
  if (id === 'pact') {
    // An open parchment on a lacquer desk, secured with a single wax seal.
    box(0, y + 0.032, 0, 1.02, 0.064, 0.806, walnut, 2)
    box(0, y + 0.064, 0, 0.961, 0.015, 0.734, brass, 1)
    box(0, y + 0.077, 0, 0.89, 0.016, 0.688, 0xf5d6a2, 4)
    for (const s of [-1, 1]) {
      cyl(0, y + 0.144, 0.331 * s, 0.066, 0.931, 0xffe0b0, 4, 14, 1, 0, pi / 2)
      for (const t of [-1, 1])
        cyl(0.485 * t, y + 0.144, 0.331 * s, 0.051, 0.06, gold, 1, 12, 1, 0, pi / 2)
    }
    for (let k = 0; k < 5; k++) {
      const w = [0.496, 0.644, 0.398, 0.337, 0.199][k]
      box(-0.319 + w * 0.5, y + 0.085, -0.166 + k * 0.062, w, 0.005, 0.012, 0x62351e, 4)
    }
    cyl(0.221, y + 0.11, 0.091, 0.136, 0.054, 0x971d1b, 4, 15)
    cyl(0.221, y + 0.138, 0.091, 0.103, 0.015, brass, 1, 18)
    box(0.221, y + 0.149, 0.091, 0.101, 0.011, 0.101, red, 4, 0, pi / 4)
    return
  }
  if (id === 'bound' || id === 'formula') {
    const symbols = id === 'formula'
    const tones = symbols ? [green, red, iron] : [0xb82931, 0x1a528c, 0xe5aa2b]
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.454
      const h = symbols ? 0.131 : [0.214, 0.378, 0.289][i]
      cyl(x, y + 0.037, 0, 0.219, 0.074, brass, 1, 20)
      box(x, y + 0.074 + h / 2, 0, 0.29, h, 0.29, tones[i], 4)
      if (symbols) {
        for (const a of [[0, pi / 2], [0], [pi / 4, -pi / 4]][i])
          box(x, y + 0.074 + h, 0, 0.205, 0.021, 0.046, gold, 1, 0, a)
      } else {
        box(x, y + 0.075 + h, 0, 0.293, 0.031, 0.293, brass, 1)
        box(x, y + 0.094 + h, 0, 0.142, 0.017, 0.142, tones[i], 4, 0, pi / 4)
        box(x, y + 0.074 + h / 2, 0.151, 0.105, 0.105, 0.016, gold, 1, pi / 4)
      }
    }
    return
  }
  cyl(0, y + 0.036, 0, 0.56, 0.072, brass, 1, 24)
  cyl(0, y + 0.092, 0, 0.513, 0.043, dark, 1, 24)
  y += 0.113
  if (id === 'oracle') {
    cyl(0, y + 0.082, 0, 0.235, 0.164, brass, 1, 20, 0.568)
    cyl(0, y + 0.17, 0, 0.169, 0.046, gold, 1, 18, 1.31)
    const orb = (geoCache.augury ??= new T.SphereGeometry(1, 24, 16))
    add(orb, 0, y + 0.419, 0, 0.301, 0.301, 0.301, 0x41788e, 1)
    const meridian = (geoCache.meridian ??= new T.TorusGeometry(0.335, 0.013, 7, 32))
    add(meridian, 0, y + 0.419, 0, 1, 1, 1, gold, 1, 0, 0.31)
    add(meridian, 0, y + 0.419, 0, 1, 1, 1, brass, 1, pi / 2, 0, -0.311)
    for (const s of [-1, 1]) ball(s * 0.333, y + 0.419, 0, 0.034, gold)
    return
  }
  if (id === 'bid') {
    // Each coin bears the same inlaid diamond as the table's legal bids.
    for (let j = 0; j < 7; j++) {
      const a = (j * tau) / 6,
        r = j === 6 ? 0 : 0.319,
        x = r * Math.cos(a),
        z = r * Math.sin(a)
      const n = [3, 4, 6, 5, 2, 3, 8][j]
      for (let k = 0; k < n; k++)
        cyl(x, y + 0.028 + k * 0.056, z, 0.147, 0.056, k % 2 ? 0xc18839 : 0xf6bd67, 1, 16)
      cyl(x, y + 0.004 + n * 0.056, z, 0.114, 0.011, walnut, 2, 16)
      box(x, y + n * 0.056 + 0.012, z, 0.091, 0.008, 0.091, gold, 1, 0, pi / 4)
    }
    return
  }
  // Three firms. Their silk spool, salt cellar and tea cup reappear in
  // the live market. The glaze and trim share its large-scale silhouettes.
  const x = -0.281,
    z = 0.153
  cyl(x, y + 0.206, z, 0.137, 0.412, 0xb0142c, 4, 24)
  for (let j = 0; j < 10; j++) cyl(x, y + 0.068 + j * 0.03, z, 0.141, 0.013, red, 4, 20)
  for (const h of [0.021, 0.391]) cyl(x, y + h, z, 0.168, 0.047, brass, 1, 24)
  cyl(x, y + 0.414, z, 0.122, 0.009, gold, 1, 24)
  cyl(x, y + 0.419, z, 0.042, 0.009, dark, 4, 16)
  cyl(-x, y + 0.088, z, 0.122, 0.176, 0x1a4772, 1, 20, 1.49)
  for (const h of [0.141, 0.176]) cyl(-x, y + h, z, 0.185, 0.014, gold, 1, 20)
  for (let j = 0; j < 9; j++) {
    const a = (j * tau) / 8,
      r = j === 8 ? 0 : 0.102
    box(
      -x + r * Math.cos(a),
      y + (j === 8 ? 0.254 : 0.202),
      z + r * Math.sin(a),
      0.087,
      j === 8 ? 0.151 : 0.111,
      0.084,
      j % 2 ? 0xf4ead5 : 0xb8e0e2,
      4,
      a * 0.35,
      a,
    )
  }
  const v = -0.245
  cyl(0, y + 0.019, v, 0.207, 0.038, green, 1, 24)
  cyl(0, y + 0.041, v, 0.217, 0.019, gold, 1, 24)
  cyl(0, y + 0.128, v, 0.108, 0.178, green, 1, 22, 1.32)
  cyl(0, y + 0.221, v, 0.151, 0.02, gold, 1, 24)
  cyl(0, y + 0.23, v, 0.133, 0.014, 0x591d0d, 1, 24)
  add(
    (geoCache.teaHandle ??= new T.TorusGeometry(0.067, 0.013, 6, 16)),
    0.155,
    y + 0.149,
    v,
    1,
    1,
    1,
    gold,
    1,
  )
}

function tableModel(t) {
  const x = t.x - room.x,
    z = t.z - room.z,
    r = t.radius,
    hero = t.id === 'crown',
    top = hero ? 1.04 : 0.91,
    support = top - 0.25
  const cards = ['cards', 'council'].includes(room.id),
    felt = cold ? 0x254459 : cards ? 0x772536 : green
  if (t.id === 'seal') {
    place(x, z)
    shadow(0, 0.012, 0, 6, 5)
    for (let [h, rad, height, color] of [
      [0.095, 1.325, 0.19, iron],
      [0.224, 1.235, 0.084, brass],
      [0.647, 1.126, 0.774, dark],
      [1.04, 1.19, 0.07, brass],
      [1.145, 1.322, 0.147, iron],
    ])
      cyl(0, h, 0, rad, height, color, 1, 8)
    box(0, 1.541, 0, 2.269, 0.978, 0.524, iron, 1)
    for (let side of [-1, 1]) {
      box(side * 1.109, 1.561, 0, 0.066, 1.027, 0.607, brass, 1)
      box(0, 1.561 + side * 0.48, 0, 2.23, 0.046, 0.607, gold, 1)
    }
    for (let j of [-1, 0, 1]) {
      let x = j * 0.707
      cyl(x, 1.535, 0.339, 0.34, 0.245, brass, 1, 24, 1, pi / 2)
      decal(tex.wheel, x, 1.535, 0.469, 0.627, 0.627)
      box(x, 1.913, 0.331, 0.09, 0.09, 0.128, gold, 1, pi / 4)
      box(x, 1.165, 0.346, 0.207, 0.02, 0.062, 0xbbefff, 3)
      glow(x, 1.178, 0.443, 0.614, 0x7cc8fa, 0.6)
    }
    return
  }
  for (const seat of seatsAt(t.id)) {
    chair(seat.x - room.x, seat.z - room.z, seat.yaw, seat.scale, cold ? dark : cards ? green : red)
  }
  place(x, z)
  shadow(0, hero ? 0.109 : 0.014, 0, r * 3.6, r * 3.6)
  if (hero) {
    cyl(0, 0.032, 0, r + 1.78, 0.064, 0x322b28, 2, 64)
    cyl(0, 0.072, 0, r + 1.59, 0.03, brass, 1, 64)
    cyl(0, 0.09, 0, r + 1.53, 0.02, 0x453537, 4, 64)
  }
  for (let [y, size, h, c, k] of [
    [hero ? 0.18 : 0.127, 0.74, hero ? 0.16 : 0.254, iron, 1],
    [0.27, 0.69, 0.068, brass, 1],
    [0.51, 0.51, 0.53, walnut, 2],
    [support, 0.85, 0.11, brass, 1],
    [top - 0.15, 1, 0.24, walnut, 2],
    [top - 0.08, 1.008, 0.047, brass, 1],
    [top, 1, 0.11, walnut, 2],
    [top + 0.06, 0.94, 0.02, gold, 1],
    [top + 0.074, 0.914, 0.02, felt, 4],
    [top + 0.084, 0.77, 0.01, brass, 1],
    [top + 0.091, 0.76, 0.01, felt, 4],
  ]) {
    if (!compact || hero || h > 0.045) cyl(0, y, 0, r * size, h, c, k, hero ? 48 : cards ? 24 : 8)
    // Preserve one uninterrupted arena vertex stream, even when only
    // the tabletop is sampled more densely than the dais and pedestal.
    if (compact && hero && y === support) root.userData.firstTop = batch.used
  }
  const y = top + (hero ? 0.108 : 0.096)
  if (compact) {
    if (hero) {
      heroDetail = true
      crown(x, z, y)
      heroDetail = false
    }
    return
  }
  if (room.style === 'wing' && wingTable(t.id, y)) return
  if (t.id === 'relay' || t.id === 'eclipse') {
    let size = t.id === 'relay' ? 0.414 : 0.587
    box(0, y + 0.027, 0, 3 * size + 0.08, 0.098, 3 * size + 0.08, brass, 1)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const x = i * size,
          z = j * size,
          lit = i * j <= 0 && i !== j
        box(x, y + 0.106, z, size * 0.965, 0.071, size * 0.965, dark, 1)
        cyl(x, y + 0.149, z, 0.337 * size, 0.029, brass, 1, 16)
        cyl(x, y + 0.175, z, 0.274 * size, 0.031, lit ? 0xffdfa3 : iron, lit ? 3 : 1, 18)
        if (lit) glow(x, y + 0.21, z, 0.898, 0xffb64c, 0.7)
      }
    return
  }
  if (hero) return crown(x, z, y)
  const id = t.id
  if (['five', 'mill', 'blind'].includes(id)) return stoneBoard(id, y)
  if (['dice', 'race', 'doubt'].includes(id)) return displayShaker(id, y)
  if (['order', 'cipher', 'lock'].includes(id)) return displayLock(id, y)
  if (id === 'hunt') return displayLantern(y)
  if (id === 'goats' || id === 'fence') return displayLattice(id, y)
  const n = {
    garden: 6,
    walls: 6,
    trail: 6,
    stack: 5,
    orbit: 5,
    tour: 5,
    maze: 5,
    path: 5,
    route: 6,
    seven: 7,
    magic: 3,
    rect: 4,
    mirror: 6,
    word: 3,
    constellation: 5,
    pairs: 4,
    sow: 4,
  }[id]
  if (n) return displayGrid(id, y, n)
  if (id === 'tower' || id === 'pyramid') {
    box(0, y + 0.028, 0, 1.614, 0.056, 1.614, brass, 1)
    box(0, y + 0.061, 0, 1.555, 0.023, 1.555, walnut, 2)
    for (let level = 0; level < 4; level++) {
      const width = id === 'tower' ? 1 : 4 - level
      const span = id === 'tower' ? 0.78 - level * 0.095 : 0.341
      for (let col = 0; col < width; col++) {
        const u = (col - (width - 1) * 0.5) * 0.36
        const v = id === 'tower' ? 0 : (1.5 - level) * 0.34
        const h = y + 0.072 + level * (id === 'tower' ? 0.194 : 0)
        box(u, h + 0.085, v, span, 0.17, span * 0.91, [red, green, iron, red][level], 4)
        box(u, h + 0.181, v, span + 0.008, 0.025, span * 0.92, gold, 1)
        box(u, h + 0.194, v, span * 0.52, 0.004, span * 0.52, walnut, 2, 0, pi / 4)
      }
    }
    return
  }
  // Cards meet the felt on their inner edges. Metal discs rest on the
  // thinner outer border crossing underneath each stack.
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    place(x, z, a)
    if (['bid', 'bound', 'stock', 'veil', 'pact'].includes(id)) {
      for (let j = -1; j <= 1; j++) {
        const u = r * 0.593
        const count = 1 + ((i + j + 2) % 3)
        const c = [green, red, 0x454975][j + 1]
        for (let k = 0; k < count; k++)
          cyl(j * 0.261, y + 0.022 + k * 0.044, u, 0.113, 0.044, k % 2 ? brass : c, 1, 12)
        cyl(j * 0.261, y + 0.044 * count + 0.004, u, 0.096, 0.009, gold, 1, 12)
      }
      continue
    }
    const u = r * 0.704
    for (let j = -1; j <= 1; j++) {
      const a = j * 0.21,
        c = (i + j) % 2 ? dark : red
      box(a, y + 0.008, u, 0.196, 0.016, 0.303, 0xfbe4bd, 4)
      box(a, y + 0.017, u, 0.071, 0.004, 0.071, c, 4, 0, pi / 4)
      for (const s of [-1, 1])
        box(a + s * 0.063, y + 0.017, u + s * 0.119, 0.028, 0.004, 0.028, c, 4, 0, pi / 4)
    }
    const outside = 0.51 ** 2 + (r * 0.68) ** 2 > (r * 0.76) ** 2
    const base = y - (outside ? 0.012 : 0)
    for (let j = 0; j < 3; j++)
      cyl(0.51, base + 0.019 + j * 0.038, r * 0.68, 0.111, 0.038, j % 2 ? brass : gold, 1, 12)
    cyl(0.51, base + 0.118, r * 0.68, 0.086, 0.009, i % 2 ? red : green, 4, 12)
  }
  place(x, z)
  if (['stock', 'pact', 'bid', 'bound', 'oracle', 'formula'].includes(id)) return displayCabinet(id, y)
  if (id === 'veil') {
    cyl(0, y + 0.036, 0, 0.56, 0.072, brass, 1, 24)
    cyl(0, y + 0.092, 0, 0.513, 0.043, dark, 1, 24)
    const tones = [red, 0x244b92, green]
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3 + pi / 3,
        u = 0.278 * Math.sin(a),
        v = 0.278 * Math.cos(a)
      cyl(u, y + 0.145, v, 0.19, 0.066, gold, 1, 18)
      cyl(u, y + 0.182, v, 0.166, 0.022, tones[i], 1, 18)
      if (i === 0) {
        cyl(u, y + 0.209, v, 0.058, 0.035, gold, 1, 16)
        for (let k = 0; k < 8; k++) {
          const b = (k * pi) / 4
          box(
            u + 0.104 * Math.sin(b),
            y + 0.205,
            v + 0.104 * Math.cos(b),
            0.016,
            0.026,
            0.058,
            gold,
            1,
            0,
            b,
          )
        }
      } else if (i === 1) {
        cyl(u, y + 0.203, v, 0.113, 0.024, gold, 1, 18)
        cyl(u + 0.043, y + 0.213, v, 0.099, 0.01, tones[i], 1, 18)
      } else {
        for (let k = 0; k < 5; k++) {
          const b = (k * tau) / 5
          box(
            u + 0.047 * Math.sin(b),
            y + 0.202,
            v + 0.047 * Math.cos(b),
            0.044,
            0.021,
            0.155,
            gold,
            1,
            0,
            b,
          )
        }
      }
    }
  } else {
    for (let k = -1; k <= 1; k++) {
      const u = k * 0.392
      shadow(u, y + 0.003, 0, 0.81, 0.92)
      box(u, y + 0.065, 0, 0.315, 0.13, 0.484, 0xf2d9af, 4)
      box(u, y + 0.135, 0, 0.316, 0.012, 0.486, gold, 1)
      box(u, y + 0.144, 0, 0.285, 0.008, 0.457, red, 4)
      box(u, y + 0.151, 0, 0.137, 0.008, 0.137, gold, 1, 0, pi / 4)
      box(u, y + 0.156, 0, 0.088, 0.004, 0.088, red, 4, 0, pi / 4)
    }
  }
}
const linen = 0xedd3ae,
  milk = 0xffedcd,
  oak = 0x885035
function cushion(x, y, z, w, h, d, c, rx = 0, rz = 0) {
  const key = 'pad' + [w, h, d]
  if (!geoCache[key]) {
    // Round the corners and give each fabric face a light crown.
    const g = (geoCache[key] = new T.BoxGeometry(w, h, d, 4, 4, 4))
    let pos = g.attributes.position,
      normals = g.attributes.normal
    let p = new V(),
      q = new V(),
      normal = new V(),
      r = Math.min(0.116, w * 0.32, h * 0.38, d * 0.32)
    const size = new V(w / 2, h / 2, d / 2),
      max = size.clone().addScalar(-r),
      min = max.clone().negate()
    for (let j = 0; j < pos.count; j++) {
      p.fromBufferAttribute(pos, j)
      q.copy(p).clamp(min, max)
      normal.subVectors(p, q).normalize()
      let bulge = Math.max(0, 2 - p.clone().divide(size).lengthSq()) * 0.2
      p.copy(q).addScaledVector(normal, r * (1 + bulge))
      pos.setXYZ(j, p.x, p.y, p.z)
      normals.setXYZ(j, normal.x, normal.y, normal.z)
    }
  }
  add(geoCache[key], x, y, z, 1, 1, 1, c, 4, rx, 0, rz)
}
function shadeLamp(x, y, z, size = 1) {
  cyl(x, y + 0.028, z, 0.223 * size, 0.068, brass)
  cyl(x, y + 0.56 * size, z, 0.036 * size, 1.09 * size, brass)
  cyl(x, y + 1.1 * size, z, 0.338 * size, 0.469 * size, 0xffda89, 3, 18, 0.81)
  cyl(x, y + 0.854 * size, z, 0.343 * size, 0.024, brass, 1, 18)
  ball(x, y + 1.39 * size, z, 0.048 * size, gold)
  glow(x, y + 1.1 * size, z + 0.16, 2.6 * size, 0xffac55, 0.69)
}
function interiorKit() {
  return {
    T,
    add,
    box,
    cyl,
    ball,
    lamp,
    decal,
    shadow,
    glow,
    tex,
    boxG,
    sphereG,
    place,
    reset,
    cushion,
    shadeLamp,
    scan: sampler && scan,
  }
}
function residenceWall(side, k) {
  batch.trim ??= []
  furnish(room.id, interiorKit(), side, k)
}
function vase(x, y, z, size) {
  const s = size
  cyl(x, y + 0.195 * s, z, 0.132 * s, 0.38 * s, 0x88a59a, 1, 10, 0.71)
  cyl(x, y + 0.384 * s, z, 0.104 * s, 0.028 * s, gold, 1, 12)
  for (let j = 0; j < 9; j++) {
    let a = j * 2.4,
      r = (j % 4) * 0.107 * s,
      co = Math.cos(a),
      si = Math.sin(a)
    let leaf = j % 2 ? 0x6b874c : 0x355641
    add(
      sphereG,
      x + co * r * 0.59,
      y + (0.644 - 0.036 * (j % 4)) * s,
      z + si * r * 0.59,
      0.053 * s,
      0.247 * s,
      0.028 * s,
      leaf,
      4,
      0,
      -a,
      -0.344 * (j % 4),
    )
  }
}
function cup(x, y, z) {
  cyl(x, y + 0.006, z, 0.16, 0.026, milk, 4, 12)
  cyl(x, y + 0.099, z, 0.068, 0.164, milk, 4, 12, 1.4)
  cyl(x, y + 0.182, z, 0.095, 0.014, brass, 1, 12)
  cyl(x, y + 0.19, z, 0.082, 0.006, 0x341a10, 2, 12)
  const handle = (geoCache.teacup ??= new T.TorusGeometry(0.063, 0.013, 6, 12, pi))
  add(handle, x + 0.074, y + 0.105, z, 1, 1, 1, milk, 4, 0, 0, -pi / 2)
  shadow(x, y + 0.002, z, 0.74, 0.74)
}
function lounge() {
  place(-6, 5.6)
  decal(tex.rug, 0, 0.012, 0, 7.77, 6.64, -pi / 2)
  for (let side of [-1, 1]) {
    // Low backs keep the sightline open across both sofas.
    place(-6, 5.6 + side * 2.17, side < 0 ? pi : 0)
    shadow(0, 0.025, 0, 10, 4.4)
    box(0, 0.198, 0, 6.18, 0.245, 1.38, oak, 2)
    for (let end of [-1, 1])
      for (let foot of [-1, 1]) {
        box(2.778 * end, 0.066, 0.538 * foot, 0.174, 0.132, 0.147, walnut, 2)
        box(2.778 * end, 0.046, 0.538 * foot, 0.181, 0.038, 0.162, brass, 1)
      }
    cushion(0, 0.37, 0, 6.31, 0.268, 1.44, 0xb89774)
    for (let j of [-1, 0, 1]) {
      const x = 1.887 * j
      cushion(x, 0.601, -0.14, 1.876, 0.278, 1.19, linen)
      cushion(x, 0.93, 0.565, 1.883, 1.03, 0.399, linen, 0.145)
      shadow(x, 0.029, 0, 4.9, 3.8)
      if (j !== 0)
        cushion(
          x + j * 0.295,
          1.024,
          0.066,
          0.816,
          0.744,
          0.29,
          j === side ? 0x30615c : 0xa45537,
          0.26,
          j * 0.16,
        )
    }
    for (let i of [-1, 1]) cushion(2.993 * i, 0.717, 0, 0.396, 0.655, 1.5, linen)
    place(-6, 5.6)
    box(side * 1.64, 0.306, 0, 0.18, 0.56, 1.3, walnut, 2)
    box(side * 1.64, 0.067, 0, 0.266, 0.082, 1.31, brass, 1)
    cup(side * 1.45, 0.675, 0.354 * side)
  }
  shadow(0, 0.034, 0, 9, 4)
  box(0, 0.603, 0, 4.32, 0.136, 1.59, walnut, 2)
  box(0, 0.532, 0, 4.28, 0.033, 1.57, brass, 1)
  vase(-0.42, 0.675, 0, 1.04)
  for (let j = 0; j < 3; j++)
    box(0.487, 0.717 + j * 0.088, 0, 0.789, 0.08, 0.523, [green, linen, red][j], 4, 0, j * 0.14)
  for (let side of [-1, 1]) {
    place(-9.72, 5.6 + side * 2.14)
    cyl(0, 0.37, 0, 0.45, 0.74, walnut, 2, 12, 0.68)
    cyl(0, 0.76, 0, 0.494, 0.074, brass, 1, 16)
    shadeLamp(0, 0.79, 0)
  }
}
function dining() {
  place(0, 5.8)
  box(0, 0.87, 0, 13, 0.19, 2, walnut, 2)
  box(0, 0.972, 0, 12.79, 0.014, 0.575, 0x90332d, 4)
  for (let x of [-4, 0, 4]) {
    vase(x, 0.991, 0, 0.944)
  }
  for (let i = -5; i <= 5; i += 2) {
    for (let j of [-1, 1]) {
      place(0, 5.8)
      box(i, 0.41, j * 0.74, 0.14, 0.83, 0.14, walnut, 2)
      shadow(i, 0.017, 0, 5, 5)
      cyl(i, 0.987, j * 0.613, 0.31, 0.038, linen, 4, 18)
      cyl(i, 1.009, j * 0.613, 0.287, 0.013, brass, 1, 18)
      cyl(i, 1.021, j * 0.613, 0.27, 0.016, milk, 4, 18)
      cup(i + 0.642, 0.974, j * 0.497)
      shadow(i, 0.972, j * 0.623, 1.172, 1.132, 0.84)
      for (let k of [-1, 1]) {
        const u = i + k * 0.396
        box(u, 0.978, j * 0.702, 0.034, 0.019, 0.32, brass, 1)
        if (k === j) add(sphereG, u, 0.987, j * 0.49, 0.051, 0.019, 0.091, brass, 1)
        else {
          box(u, 0.977, j * 0.55, 0.069, 0.019, 0.055, brass, 1)
          for (let t = -1; t <= 1; t++)
            box(u + t * 0.027, 0.977, j * 0.488, 0.014, 0.018, 0.087, brass, 1)
        }
      }
      chair(i, 5.8 + j * 1.46, j > 0 ? 0 : pi, 0.78, green)
    }
  }
  reset()
  for (let s of [-1, 1]) {
    box(s * 6, 0.657, -10.39, 6, 1.27, 1.74, walnut, 2)
    box(s * 6, 1.35, -10.39, 6.14, 0.119, 1.91, milk, 4)
    for (let i = 0; i < 6; i++) {
      let x = s * (3.51 + i)
      box(x, 0.691, -9.492, 0.966, 1.107, 0.094, oak, 2)
      box(x, 1.12, -9.394, 0.43, 0.049, 0.108, brass, 1)
      if (i === 4) vase(x, 1.413, -10.316, 1.16)
    }
  }
}
// Local, metre-scale interventions share the existing doorway, collision grid
// and lighting pipeline. Rotate the model about the room centre for each bay.
function specialInterior() {
  if (
    !['library', 'cards', 'garden', 'death', 'workshop', 'scribe', 'sky', 'bids', 'exile'].includes(
      room.id,
    )
  )
    return
  batch.trim ??= []
  const sides = [-1, 1]
  const trim = (x, y, z, w, h, d, c = brass, a = 0) => box(x, y, z, w, h, d, c, 1, a)
  const cloth = (x, y, z, w, h, d, c = red, a = 0) => box(x, y, z, w, h, d, c, 4, a)
  const beam = (x, y, z, w, h, d, c = walnut, a = 0) => box(x, y, z, w, h, d, c, 2, a)
  const tile = [0x13675f, 0x25777e, 0xb19d6f, 0x1b4550, 0x264443]
  // Drapery is a pair of continuous, tessellated, fluted surfaces.
  const textile = (name, columns, rows, vertex) => {
    if (geoCache[name]) return geoCache[name]
    const mesh = new T.BufferGeometry(),
      points = [],
      indices = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        points.push(...vertex(i / columns, j / rows))
        if (i < columns && j < rows) {
          const n = i + (columns + 1) * j
          indices.push(n, n + 1, n + columns + 2, n, n + columns + 2, n + columns + 1)
        }
      }
    mesh.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    mesh.setIndex(indices)
    mesh.computeVertexNormals()
    return (geoCache[name] = mesh)
  }
  const swag = (u, v) => {
    const scallop = Math.sin(pi * u)
    return [
      u - 0.5,
      v - 0.63 * scallop * (1 - 0.81 * v),
      0.1 * scallop + 0.048 * Math.cos(v * 31.416 + u * 2) * (0.15 + scallop),
    ]
  }
  const gathering = (u, v) => {
    const cinch = Math.sin(v * pi),
      flute = Math.cos(10 * pi * u - v * 0.78)
    return [(u - 0.5) * (1 - 0.38 * cinch), v, 0.22 * flute + 0.05 * Math.cos(v * 8)]
  }
  for (let i = 0; i < 4; i++) {
    place(0, 0, (i * pi) / 2)
    if (room.id === 'bids') {
      // Brass wickets recessed above long counters. Each is backed by a
      // wall of lockboxes. The central bay frames a stamped coin.
      for (const d of sides) {
        const x = d * 6.286
        beam(x, 0.628, -10.132, 7.18, 1.256, 1.27, 0x3c1f17)
        box(x, 1.338, -10.024, 7.274, 0.164, 1.53, 0x31403c)
        for (let h of [0.21, 1.205, 1.429, 4.072, 4.385]) trim(x, h, -9.358, 7.259, 0.045, 0.081)
        for (let j = -1; j <= 1; j++) {
          const u = x + 2.316 * j
          trim(u, 0.7, -9.469, 2.134, 0.772, 0.073, 0x185758)
          for (let k of [-1, 1]) trim(u + k * 1.023, 0.7, -9.405, 0.034, 0.76, 0.039)
          for (let k = -4; k <= 4; k++) {
            trim(u + k * 0.221, 3.171, -9.876, 0.041, 1.98, 0.054)
            if (Math.abs(k) >= 3) trim(u + k * 0.221, 1.768, -9.876, 0.041, 0.84, 0.054)
            for (let row = 0; row < 5; row++) {
              const y = 1.816 + row * 0.468
              if (k % 2 === 0)
                trim(
                  u + k * 0.44 * 0.5,
                  y,
                  -10.76,
                  0.42,
                  0.437,
                  0.17,
                  (k + j + row) % 3 ? 0x493927 : 0x68543a,
                )
            }
          }
          trim(u, 2.183, -9.877, 2.107, 0.067, 0.078)
          trim(u, 3.518, -9.877, 2.107, 0.081, 0.1)
          box(u, 4.297, -9.728, 2.315, 0.517, 0.825, 0x183732, 1)
          for (let k of [-1, 1]) {
            const p = u + k * 1.113
            beam(p, 3.17, -9.754, 0.141, 3.679, 0.198)
            trim(p, 3.16, -9.605, 0.032, 3.71, 0.075)
          }
          cyl(u, 4.288, -9.243, 0.187, 0.045, gold, 1, 12, 1, pi / 2)
        }
        cyl(x, 5.839, -9.866, 1.44, 0.21, brass, 1, 48, 1, pi / 2)
        cyl(x, 5.839, -9.709, 1.286, 0.107, 0x114145, 1, 48, 1, pi / 2)
        for (let j = 0; j < 24; j++) {
          const a = (j * pi) / 12
          trim(
            x + Math.cos(a) * 1.134,
            5.839 + Math.sin(a) * 1.134,
            -9.631,
            j % 3 ? 0.111 : 0.29,
            0.033,
            0.05,
            gold,
            a,
          )
        }
        for (const s of sides)
          for (const k of sides)
            trim(x + s * 0.347, 5.839 + k * 0.417, -9.597, 1.13, 0.149, 0.15, gold, -s * k * 0.881)
      }
    }
    if (room.id === 'workshop') {
      // Riveted cast-iron drive wheels. The rail above the shaft spans each
      // wall and carries paired, tensioned belts to the upper pulleys.
      for (let h of [4.83, 5.66, 7.204]) {
        trim(0, h, -8.796, 18.98, 0.188, 0.22, iron)
        trim(0, h - 0.109, -8.762, 19.04, 0.075, 0.32, 0x9d4926)
      }
      for (let j = -9; j <= 9; j++) {
        trim(j, 5.25, -8.778, 0.094, 1.31, 0.152, iron, j % 2 ? 0.876 : -0.876)
        cyl(j, 5.66, -8.559, 0.067, 0.081, brass, 1, 6, 1, pi / 2)
      }
      for (const d of sides) {
        const x = 6.522 * d
        for (const [X, y, r] of [
          [x, 2.73, 2.135],
          [x + 1.76, 6.31, 0.736],
        ]) {
          for (const z of [-9.431, -9.126]) ring(X, y, z, r, 0.054, 0x9d4125)
          cyl(X, y, -9.298, 0.178 * r, 0.657, iron, 1, 14, 1, pi / 2)
          cyl(X, y, -8.916, 0.125 * r, 0.167, gold, 1, 12, 1, pi / 2)
          for (let k = 0; k < 6; k++) {
            const a = (k * pi) / 6
            trim(X, y, -9.343, r * 2, 0.089, 0.212, 0x84442a, a)
          }
        }
        for (const side of sides) {
          const slope =
            Math.atan2(1.76, 3.58) + side * Math.asin((2.135 - 0.736) / Math.hypot(1.76, 3.58))
          trim(
            x + 0.88 - side * 1.43 * Math.cos(slope),
            4.52 + side * 1.43 * Math.sin(slope),
            -9.298,
            0.091,
            3.76,
            0.213,
            dark,
            -slope,
          )
          const u = x + side * 2.43
          cyl(u, 3.872, -9.711, 0.141, 7.744, 0xab5735, 1, 12)
          for (const y of [0.498, 1.03, 3.221, 6.918, 7.624])
            cyl(u, y, -9.711, 0.222, 0.124, iron, 1, 10)
        }
      }
    }
    if (room.id === 'exile') {
      // A bunker cut into the rock under the east stair. Each bent lands
      // beyond the playing area and carries a narrow strip of frosted light.
      for (let j = -4; j <= 4; j++) {
        const x = j * 2.177
        const z = -9.283
        if (!j) continue
        if (Math.abs(j) > 1) {
          box(x, 2.334, z, 0.58, 4.668, 0.66, 0x41434a)
          trim(x, 2.334, z + 0.337, 0.048, 4.391, 0.044, 0xbecbc8)
          box(x + 0.107, 2.67, z + 0.361, 0.059, 3.444, 0.065, 0xafd7e3, 3)
          for (const h of [0.18, 1.112, 4.342, 4.631]) trim(x, h, z, 0.716, 0.138, 0.783, 0x201f25)
        }
        if (i % 2 === 0) {
          add(boxG, x, 6.022, -7.691, 0.414, 4.654, 0.414, 0x50535a, 0, 0.794)
          add(boxG, x, 5.92, -7.414, 0.072, 4.625, 0.073, 0xc8dee0, 3, 0.794)
          box(x, 7.61, -2.96, 0.415, 0.265, 5.92, 0x50535a)
        }
      }
      trim(0, 4.71, -9.278, 19.642, 0.199, 0.628, 0x21242a)
      trim(0, 4.896, -9.278, 19.642, 0.071, 0.674, 0x708895)
      for (const side of sides) box(4.2 * side, 0.011, 0, 0.075, 0.02, 8.475, 0x9cb5c0, 3)
    }
    if (room.id === 'sky' && !i) {
      // A hanging orrery. The brass annuli are tilted about different axes.
      const planets = [0xc86939, 0xa5c9cb, 0x906d4c, 0x2c8289, 0xbc9164]
      cyl(0, 6.51, 0, 0.067, 2.68, brass, 1, 16)
      ball(0, 5.018, 0, 0.72, 0xffd893, 3)
      glow(0, 5.018, 0.695, 4.56, 0xffc17c, 0.41)
      for (let k = 0; k < 5; k++) {
        const r = 1.67 + k * 0.876,
          tip = pi / 2 + (k % 2 ? 0.217 : -0.311)
        const a = 0.59 + k * 2.81
        const x = r * Math.cos(a),
          z = r * Math.sin(a) * Math.sin(tip),
          y = 5.11 + r * Math.sin(a) * Math.cos(tip)
        ring(0, 5.11, 0, r, 0.036, k % 2 ? brass : gold, tip, 56)
        ball(x, y, z, 0.173 + k * 0.041, planets[k])
        cyl(x, (y + 7.824) / 2, z, 0.013, 7.824 - y, brass, 1, 6)
        if (k === 4) ring(x, y, z, 0.542, 0.031, gold, 1.193, 26)
      }
    }
    if (room.id === 'scribe') {
      // Illuminated scroll cabinets in narrow pointed bays.
      for (const d of sides) {
        const x = d * 6.22
        for (let j = -2; j <= 2; j++) {
          const u = x + 1.304 * j
          beam(u, 1.301, -10.696, 1.303, 2.602, 0.978, 0x42251c)
          const swatch = [0xc39757, 0x944430, 0x415a49][(i + j + 3) % 3]
          for (let row = 0; row < 5; row++) {
            const y = 0.459 + row * 0.403
            for (let k = -2; k <= 2; k++)
              cyl(
                u + k * 0.235,
                y,
                -10.161,
                0.104,
                0.272,
                (k + j + row) % 4 === 0 ? swatch : pale,
                0,
                9,
                1,
                pi / 2,
              )
            beam(u, y - 0.163, -10.179, 1.304, 0.062, 0.207)
          }
          for (let k of sides) beam(u + k * 0.628, 1.322, -10.074, 0.086, 2.596, 0.177)
        }
        beam(x, 2.693, -10.639, 6.716, 0.167, 1.262)
        for (let s of sides) {
          const u = x + s * 3.244
          beam(u, 3.82, -9.989, 0.223, 7.64, 0.349, 0x432319)
          for (const h of [0.235, 2.693, 3.057, 4.888]) trim(u, h, -9.989, 0.286, 0.098, 0.427)
          beam(x + s * 1.645, 6.43, -10.014, 0.328, 4.557, 0.373, 0x492016, -s * 0.815)
          trim(x + s * 1.645, 6.287, -9.782, 0.064, 4.565, 0.077, brass, -s * 0.815)
        }
      }
    }
    if (room.id === 'cards') {
      // Panelled boxes with gathered wine velvet. The gap in the hangings
      // leaves all door names and lines of travel unobstructed.
      for (const d of sides) {
        beam(d * 6.68, 1.04, -10.51, 7.6, 2.08, 0.21, 0x381916)
        for (const y of [0.15, 0.32, 1.86, 2.09]) beam(d * 6.68, y, -10.37, 7.64, 0.098, 0.184)
        for (let j = 0; j < 6; j++) {
          const x = d * (3.51 + j * 1.246)
          cloth(x, 1.12, -10.383, 0.96, 1.23, 0.073, 0x55151e)
          for (const s of sides) {
            trim(x + 0.51 * s, 1.12, -10.332, 0.032, 1.31, 0.031)
            trim(x, 1.12 + s * 0.65, -10.332, 1.046, 0.032, 0.031)
          }
          trim(x, 1.12, -10.312, 0.24, 0.24, 0.075, brass, pi / 4)
        }
        for (const x of [3.19, 6.68, 10.17]) {
          const far = x !== 6.68
          if (far) {
            cyl(d * x, 3.83, -9.69, 0.194, 7.66, 0x351516, 2, 16)
            for (const y of [0.18, 0.33, 0.63, 2.37, 4.83, 5.94, 6.18])
              cyl(d * x, y, -9.69, 0.255, 0.119, brass, 1, 16)
          }
          const z = far ? -9.91 : -10.24
          add(
            textile('gather', 48, 10, gathering),
            d * x,
            far ? 0.13 : 2.09,
            z,
            far ? 1.04 : 1.14,
            far ? 6.25 : 4.24,
            0.56,
            0x901827,
            4,
          )
          for (const y of [-0.09, 0, 0.09])
            trim(d * x, 3.67 + y, z + 0.105, 0.83, 0.066, 0.104, y === 0 ? brass : gold, -d * 0.13)
          ball(d * x, 3.47, z + 0.17, 0.073, gold)
          cyl(d * x, 3.25, z + 0.17, 0.09, 0.33, brass, 1, 7, 0.21)
        }
        for (const x of [4.94, 8.42]) {
          add(textile('festoon', 34, 32, swag), d * x, 5.42, -9.466, 3.53, 1.647, 0.994, 0x86202d, 4)
          for (let j = 0; j < 18; j++) {
            const a = ((j + 0.5) * pi) / 18
            const slope = (-pi * 1.04 * Math.cos(a)) / 3.53
            trim(
              d * x + 3.53 * (a / pi - 0.5),
              5.417 - 1.04 * Math.sin(a),
              -9.392 + 0.109 * Math.sin(a),
              0.202 * Math.hypot(1, slope),
              0.061,
              0.074,
              gold,
              Math.atan(slope),
            )
            if (j % 2)
              cyl(
                d * x + 3.53 * (a / pi - 0.5),
                5.306 - 1.04 * Math.sin(a),
                -9.367 + 0.109 * Math.sin(a),
                0.023,
                0.168,
                brass,
                1,
                6,
                0.44,
              )
          }
        }
        beam(6.66 * d, 7.285, -9.718, 7.665, 0.447, 0.673)
        for (const y of [7.02, 7.396, 7.532]) trim(6.66 * d, y, -9.371, 7.63, 0.047, 0.097)
      }
    }
    if (room.id === 'library') {
      // Walkway brackets land on bookcase stiles. Ladders clear the
      // numbered plate on the north wall.
      for (const d of sides) {
        const x = d * 6.41
        beam(x, 3.924, -10.469, 7.54, 0.238, 2.05, 0x492514)
        beam(x, 4.05, -9.461, 7.61, 0.29, 0.172)
        for (const y of [3.914, 4.184, 5.084]) trim(x, y, -9.347, 7.63, 0.055, 0.097)
        beam(x, 5.139, -9.337, 7.655, 0.078, 0.123)
        for (let j = 0; j <= 24; j++) {
          const u = d * (2.66 + j * 0.313)
          const r = j % 4 ? 0.022 : 0.049
          cyl(u, 4.633, -9.383, r, 0.892, j % 4 ? brass : walnut, 1, 6)
          if (j % 4 === 0) {
            ball(u, 5.211, -9.383, 0.078, brass)
            beam(u, 3.41, -10.2, 0.15, 1.741, 0.174, 0x4b1f12)
            add(boxG, u, 3.34, -10.117, 0.128, 1.259, 0.104, walnut, 2, 0.886)
          }
        }
        for (let k = 0; k < 6; k++) {
          const u = d * (3.21 + k * 1.267)
          beam(u, 6.19, -10.899, 1.216, 2.96, 0.59, 0x321910)
          for (let j = 0; j < 4; j++) {
            const y = 5.298 + j * 0.55
            beam(u, y, -10.507, 1.265, 0.086, 0.633)
            for (let b = 0; b < 7; b++) {
              const col = [0x79322a, 0x234441, 0x794329, 0x54432e, 0x252737][(i + k + b + j * 3) % 5]
              const h = 0.337 + 0.047 * ((b + k * 7 + j * 5) % 4)
              cloth(u - 0.507 + b * 0.161, y + h / 2 + 0.041, -10.317, 0.141, h, 0.304, col)
            }
          }
        }
        for (const x of [d * 2.593, d * 10.316]) {
          beam(x, 3.91, -9.714, 0.273, 7.82, 0.39)
          for (let y of [0.27, 0.446, 3.79, 4.141, 5.27, 7.36, 7.46])
            trim(x, y, -9.672, 0.349, 0.069, 0.582)
        }
        if ((i % 2 === 0) === d < 0) {
          const offset = d * 7.631
          for (const side of sides) {
            add(boxG, offset + 0.309 * side, 2.19, -9.426, 0.084, 4.51, 0.095, 0x995c2d, 2, -0.209)
            cyl(offset + 0.308 * side, 0.093, -8.989, 0.096, 0.064, brass, 1, 12, 1, 0, pi / 2)
          }
          for (let j = 1; j <= 12; j++)
            beam(offset, 0.34 * j, -8.962 - j * 0.0722, 0.651, 0.064, 0.092, 0xb87a3f)
        }
        for (const u of [3.18, 9.31]) {
          cyl(u * d, 5.31, -8.51, 0.027, 5.09, brass)
          cyl(u * d, 2.881, -8.51, 0.318, 0.225, 0x1a6044, 1, 18, 0.27)
          cyl(u * d, 2.744, -8.51, 0.303, 0.053, 0xffdd95, 3, 18)
          glow(u * d, 2.72, -8.45, 1.4, 0xffb655, 0.465)
        }
      }
    }
    if (room.id === 'garden') {
      // Hand-set mosaic dados, keyhole arches and a coffered timber roof.
      beam(0, 6.193, -8.67, 17.71, 0.718, 0.597, 0x153f39)
      for (const h of [5.81, 6.02, 6.52, 6.68]) trim(0, h, -8.346, 17.79, 0.065, 0.205)
      for (let j = -36; j <= 36; j++) {
        trim(j * 0.239, 6.266, -8.335, 0.178, 0.178, 0.074, j % 3 ? 0x427d77 : gold, pi * 0.25)
      }
      for (const d of sides) {
        const x = d * 6.17
        for (const u of [3.67, 8.67]) {
          cyl(u * d, 2.128, -8.67, 0.254, 4.265, 0xbda988, 0, 16, 0.791)
          for (const y of [0.126, 0.409, 0.593, 2.89, 3.12, 3.298, 3.48, 4.06])
            cyl(
              u * d,
              y,
              -8.67,
              y === 0.126 ? 0.438 : 0.323,
              0.143,
              y === 2.89 || y === 0.409 ? gold : 0x235956,
              1,
              12,
            )
        }
        for (let k = 0; k <= 26; k++) {
          const a = ((k + 0.5) * pi) / 27
          box(
            x + 2.511 * Math.cos(a),
            3.28 + 2.511 * Math.sin(a),
            -8.67,
            0.459,
            0.324,
            0.518,
            k % 2 ? 0xbfae91 : 0x286058,
            0,
            a,
          )
          trim(
            x + 2.238 * Math.cos(a),
            3.28 + 2.238 * Math.sin(a),
            -8.682,
            0.078,
            0.277,
            0.586,
            brass,
            a,
          )
        }
        box(x, 1.026, -10.93, 6.938, 2.061, 0.786, 0x163333)
        for (const y of [0.113, 1.954, 2.077]) trim(x, y, -10.488, 6.968, 0.074, 0.129)
        for (let n = -10; n <= 10; n++)
          for (let j = -2; j <= 2; j++) {
            const u = x + n * 0.31
            const a = tile[(Math.abs(n) + Math.abs(j) + 1) % 5]
            trim(u, 1.024 + j * 0.313, -10.514, 0.203, 0.203, 0.048, a, pi / 4)
          }
        cyl(x, 4.879, -8.74, 0.024, 5.917, brass)
        for (const h of [2.359, 3.15])
          cyl(x, h, -8.74, 0.313, 0.286, brass, 1, 8, h < 2.6 ? 1.42 : 0.398)
        cyl(x, 2.76, -8.74, 0.314, 0.633, 0xffd28c, 3, 8)
        for (let j = 0; j < 8; j++)
          cyl(
            x + 0.325 * Math.cos((j * pi) / 4),
            2.786,
            -8.74 + 0.325 * Math.sin((j * pi) / 4),
            0.024,
            0.826,
            brass,
            1,
            6,
          )
        glow(x, 2.68, -8.36, 2.7, 0xffbc67, 0.57)
      }
      for (let j = -6; j <= 6; j++) {
        beam(j * 1.291, 7.511, -4.18, 0.152, 0.317, 8.49, 0x203f37)
        if (i % 2) beam(j * 1.291, 7.38, -4.18, 0.026, 0.021, 8.49, brass)
      }
    }
    if (room.id === 'death') {
      for (const d of sides) {
        for (let j = 0; j < 5; j++) {
          const x = d * (3.27 + 1.38 * j)
          for (const s of sides) {
            for (const h of [2.235, 5.81]) {
              trim(x, h, -9.256, 0.188, 3.83, 0.202, 0x263947, s * 0.36)
              trim(x, h, -9.136, 0.018, 3.826, 0.028, 0x769eaa, s * 0.36)
            }
          }
          trim(x, 4.023, -9.101, 0.228, 0.228, 0.141, 0x97c7db, pi / 4)
        }
      }
      for (const h of [4.732, 7.696]) {
        trim(0, h, -9.257, 18.619, 0.082, 0.443, 0x354958)
        if (h > 3) trim(0, h, -8.987, 18.639, 0.026, 0.037, 0x9ee1ff)
      }
    }
  }
  reset()
}

function extras() {
  specialInterior()
  reset()
  if (high) {
    if (!quick) furnish('lantern', interiorKit())
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        pier(i * 8.7, j * 8.7)
        shadow(i * 8.7, 0.021, j * 8.7, 4, 4)
        for (let h of [5.4, 5.9, 9.3, 10.1]) box(i * 8.7, h, j * 8.7, 1.26, 0.18, 1.26, brass, 1)
      }
  }
  if (room.id === 'death') {
    // A concentric cold oculus instead of a brass chandelier.
    for (let r of [4.981, 3.177, 2.82]) {
      cyl(0, 7.391, 0, r, 0.173, dark, 1, 48)
      cyl(0, 6.898 + 0.066 * r, 0, r, 0.068, 0xb7e5ff, 3, 48)
      cyl(0, 6.852 + 0.066 * r, 0, r - 0.104, 0.056, 0x0e1117, 1, 48)
    }
    for (let i = 0; i < 24; i++) {
      place(0, 0, (i * tau) / 24)
      box(0, 7.049, 4.139, 0.067, 0.04, 1.487, iron, 1)
    }
    for (let j = 0; j < 4; j++) {
      place(0, 0, (j * pi) / 2)
      for (let d of [-1, 1]) {
        box(4.601 * d, 0.003, 0, 0.072, 0.01, 9.25, 0x9ad3ff, 3)
        box(4.826 * d, 0.004, 0, 0.052, 0.01, 9.65, iron, 1)
        box(2.65 * d, 1.01, -9.713, 0.121, 2.021, 0.148, iron, 1)
        box(2.65 * d, 2.006, -9.711, 0.132, 0.044, 0.155, 0xb7eaff, 3)
      }
    }
  } else if (!domestic && !['sky', 'exile', 'workshop', 'library', 'council'].includes(room.id)) {
    let radius = high ? 5.6 : 2.8,
      cy = high ? 11.75 : 6.43
    for (let i = 0; i < 32; i++) {
      place(0, 0, (i * tau) / 32)
      for (let h of [cy, cy - 0.32]) box(0, h, radius, radius * 0.201, 0.084, 0.084, brass, 1)
      cyl(0, cy - 0.16, radius, 0.028, 0.38)
      if (i % 2 === 0) {
        cyl(0, cy + 0.22, radius, 0.062, 0.36, cold ? 0xc8f2ff : 0xffd998, 3, 8)
        glow(0, cy + 0.25, radius, 1.35)
      }
      if (i % 4 === 0) cyl(0, cy + 2.71, radius, 0.032, 5.38, iron, 1, 8)
    }
  }
  reset()
  if (room.id === 'death') {
    for (let sign of [-1, 1]) {
      for (let i = -9; i <= 9; i++) {
        if (Math.abs(i) < 3) continue
        box(i, 3.78, sign * 10.23, 0.77, 7.54, 0.64, dark, 1)
        box(i, 3.8, sign * 9.9, 0.041, 7.29, 0.04, 0xb2eaff, 3)
        if (i % 2 === 0) glow(i, 3.8, sign * 9.8, 3, 0x87cfff, 0.38)
      }
      for (let p of [-7, -4, 4, 7]) {
        box(sign * 10.13, 3.92, p, 1.33, 7.84, 1.74, dark)
        lamp(sign * 9.41, 3.64, p, 2.4)
      }
    }
  }
  if (room.id === 'sky' || room.id === 'vault') decal(tex.stars, 0, 7.793, 0, 21.5, 21.5, pi / 2)
  if (room.id === 'vault') {
    // Eclipsed sun above the light puzzle, suspended by three offset rings.
    const ring = (geoCache.orbit ??= new T.TorusGeometry(1, 0.018, 6, 48))
    for (let j of [-1, 0, 1])
      add(ring, 0, 4.617, 0, 1.984, 1.984, 1.984, gold, 1, 0.238 + j * 0.492, j * 0.7)
    for (let d of [-1, 1]) cyl(d * 1.433, 6.825, 0, 0.025, 2.466, brass)
    ball(0, 4.617, 0, 1.099, 0xf9c564, 3)
    ball(0.117, 4.657, 0.399, 1.017, 0x1c1822, 1)
    glow(0, 4.617, 1.493, 5.782, 0xffb445, 0.421)
  }
  if (['sky', 'vault', 'scribe', 'workshop'].includes(room.id)) {
    for (let i = 0; i < 4; i++) {
      place(0, 0, (i * pi) / 2)
      for (let d of [-1, 1]) {
        if (room.id === 'workshop') continue
        if (room.id === 'scribe') {
          decal(tex.clock, d * 6.21, 4.27, -10.64, 4.13, 4.13)
          continue
        }
        cyl(d * 6.37, 1.46, -10.26, 0.83, 2.92, iron, 1, 8, 0.78)
        cyl(d * 6.37, 2.97, -10.26, 0.84, 0.11, brass)
        ball(d * 6.37, 4.04, -10.26, 0.9, cold ? 0x355777 : 0xd29a46, 1)
        cyl(d * 6.37, 4.08, -10.26, 1.43, 0.052, gold, 1, 32, 1, 0.34, 0.31)
      }
    }
    reset()
  }
  if (domestic || room.id === 'library' || room.id === 'council') {
    batch.trim ??= []
    if (room.id === 'home') lounge()
    if (room.id === 'kitchen') dining()
    reset()
    furnish(room.id, interiorKit())
    reset()
  }
  if (['library', 'prison', 'home'].includes(room.id)) {
    let sym = { library: 'I   •   7', prison: 'III   •   9', home: 'II   •   3' }[room.id]
    decal(roomSign(sym), 6, 1.63, -10.18, 2.17, 0.38)
  }
}
// Shared artwork, geometry templates, and sky resources stay resident.
// The room-specific light field and traffic map are owned by the room.
const roomSign = (text) => {
  const target = rooms.find((r) => r.name.toUpperCase() === text.toUpperCase())
  if (target) return (names[target.id] ??= sign(target.name, target))
  return (names['plate/' + text] ??= sign(text))
}
const arrivals = new Map()
const roomLimit = globalThis.navigator?.deviceMemory <= 4 ? 6 : 9
let roomClock = 0,
  cacheChanged = false
function mapSet(id, warm) {
  const owner = { id, warm, closed: false, pendingImages: 0 }
  owner.traffic = wearMaps.has(id) ? scan('wear/' + id + '.webp', true, owner) : null
  owner.baked = scan(id + '-bake.png', true, owner)
  owner.bounce = bouncedLight(id, owner)
  if (id !== 'promenade') owner.baize = scan('baize/' + id + '.webp', true, owner)
  return owner
}
function releaseMaps(owner) {
  if (!owner || owner.closed) return
  if (!owner.warm) pendingMaps -= owner.pendingImages
  owner.closed = true
  owner.pendingBounce?.abort()
  owner.pendingAO?.abort()
  owner.traffic?.dispose()
  owner.baize?.dispose()
  owner.baked?.dispose()
  owner.bounce = null
}
function prepare(r) {
  if (
    !sampler ||
    !r ||
    built[r.id] ||
    arrivals.has(r.id) ||
    globalThis.navigator?.connection?.saveData ||
    quality === 'rooms'
  )
    return
  // Reserve at most two destinations. These loads never delay the boot frame.
  if (arrivals.size >= 2) {
    const oldest = arrivals.keys().next().value
    releaseMaps(arrivals.get(oldest))
    arrivals.delete(oldest)
  }
  watchFor(r)
  arrivals.set(r.id, mapSet(r.id, true))
}
function claimMaps(id) {
  const owner = arrivals.get(id) ?? mapSet(id, false)
  arrivals.delete(id)
  // A speculative request starts counting only when its room is claimed.
  if (owner.warm) pendingMaps += owner.pendingImages
  owner.warm = false
  return owner
}
function evictRoom(id) {
  const group = built[id]
  scene.remove(group)
  const owned = new Set([group.userData.full, group.userData.motion])
  if (group.userData.slab) owned.add(group.userData.slab)
  for (const child of group.children) {
    // Chair geometry is shared by every room but its instance buffer is local.
    if (!child.userData.chairs) child.geometry.dispose()
    if (child.isInstancedMesh) child.dispose()
    owned.add(child.material)
  }
  for (const material of owned) material.dispose()
  releaseMaps(group.userData.maps)
  delete built[id]
}
function trimRooms() {
  const ids = Object.keys(built)
  if (ids.length <= roomLimit) return
  const cold = ids
    .filter((id) => !built[id].visible)
    .sort((a, b) => built[a].userData.seen - built[b].userData.seen)
  for (let i = 0; i < ids.length - roomLimit && i < cold.length; i++) evictRoom(cold[i])
}
function build(r) {
  room = r
  root = new T.Group()
  root.userData.seats = {}
  built[r.id] = root
  cacheChanged = true
  const maps = (root.userData.maps = sampler ? claimMaps(r.id) : null)
  root.position.set(r.x, r.v <= -2 ? -3.6 : 0, r.z)
  scene.add(root)
  reset()
  cold = ['prison', 'death', 'tunnel', 'exile', 'sky'].includes(r.id)
  high = r.id === 'arena'
  const outside = r.id === 'promenade',
    conservatory = r.id === 'orangery'
  cold ||= r.id === 'horology'
  domestic = ['home', 'kitchen', 'dorm'].includes(r.id)
  layers = {}
  // Stay within sixteen fragment samplers. Only wooden floors use
  // parquet. In the glass hall its slot holds projected air visibility.
  const wooden = domestic || r.id === 'library'
  if (sampler && wooden) scans.parquet ??= { value: scan('parquet.webp') }
  if (sampler && conservatory && !scans.air) {
    const air = scan('hall-air.png', true)
    air.generateMipmaps = false
    air.anisotropy = 1
    air.minFilter = air.magFilter = T.LinearFilter
    scans.air = { value: air }
  }
  const mat = new T.ShaderMaterial({
    ...worldShader,
    uniforms: {
      ...scans,
      parquet: (conservatory ? scans.air : wooden && scans.parquet) || { value: null },
      mirror,
      sunlight,
      mirrorPass,
      clarity,
      rawLight,
      traffic: { value: maps?.traffic ?? null },
      viewport,
      baked: { value: maps?.baked ?? null },
      windowPlan: {
        value:
          outside || conservatory || r.id === 'library' || r.id === 'prison'
            ? 0
            : r.id === 'dorm'
              ? 4
              : r.id === 'home'
                ? 3
                : domestic
                  ? 2
                  : 1,
      },
      daylight: {
        value: high
          ? 1
          : domestic
            ? 0.62
            : ['library', 'prison', 'tunnel', 'vault', 'death'].includes(r.id)
              ? 0
              : 0.52,
      },
      chill: { value: +cold },
      hall: { value: +high },
      station: { value: outside ? 2 : conservatory ? 1 : 0 },
      wooden: { value: +wooden },
      noiseTex: { value: tex.noise },
      ground: { value: tex.floor },
    },
  })
  // These properties are fixed by the room plan. Specialize the full
  // shader once per layout so solid rooms skip glazing, spray and air
  // sampling. The travel shader still uses the shared uniforms below.
  for (const name of ['chill', 'hall', 'wooden', 'daylight', 'station', 'windowPlan'])
    mat.defines[name] = 'float(' + mat.uniforms[name].value + ')'
  // The floor and ceiling share one mesh. Compile out the paving,
  // foot traffic and mirror samples on walls and furnishings.
  if (software) {
    root.userData.slab = new T.ShaderMaterial({
      ...worldShader,
      uniforms: mat.uniforms,
      defines: { ...mat.defines },
    })
    mat.defines.ABOVE_FLOOR = 1
  }
  root.userData.full = mat
  root.userData.motion = new T.ShaderMaterial({
    vertexShader: worldShader.vertexShader,
    fragmentShader: motionShader,
    uniforms: mat.uniforms,
  })
  startMesh()
  box(0, -0.126, 0, 24, 0.25, 24, stone, 5)
  if (!outside && !conservatory) box(0, high ? 14 : domestic ? 5.58 : 8, 0, 24, 0.3, 24, dark)
  finishMesh(root.userData.slab ?? mat, 3)
  root.userData.slabMesh = root.children.at(-1)
  if (!outside && !conservatory)
    for (const basic of high ? [false, true] : [false]) {
      quick = compact = basic
      for (let i = 0; i < 4; i++) {
        batch.trim = []
        wall(i)
        finishMesh(mat, 2)
        if (high) root.children.at(-1).userData.basic = basic
      }
      batch.trim = []
      extras()
      finishMesh(mat, 1)
      if (high) root.children.at(-1).userData.basic = basic
    }
  quick = compact = false
  let leaded
  if (r.style === 'wing') {
    let glass = { panel() {}, finish() {} }
    if (sampler && (outside || conservatory)) {
      if (!sunlight.value) {
        const depth = scan('garden-sun.png', true)
        depth.minFilter = depth.magFilter = T.NearestFilter
        depth.generateMipmaps = false
        depth.anisotropy = 1
        sunlight.value = depth
      }
      gardenSky ??= scan('garden-sky.webp')
      glass = envelope(
        T,
        root,
        gardenSky,
        outside ? (gardenLeaves ??= scan('leaves.webp', true)) : null,
        outside ? sunlight.value : null,
      )
      if (outside && !waterFeature) {
        waterFeature = fountains(T, gardenSky)
        waterFeature.fountain.visible = oldRoom?.id === 'promenade' || oldRoom?.id === 'orangery'
        cast.add(waterFeature.fountain)
      }
    }
    batch.trim = []
    palace({
      T,
      room: r,
      tex,
      box,
      cyl,
      ball,
      place,
      reset,
      decal,
      shadow,
      glow,
      ring,
      sign: roomSign,
      add,
      glass,
    })
    finishMesh(mat, 1)
    glass.finish()
    leaded = glass.leaded
  }
  for (let t of tables)
    if (t.room === r.id) {
      tableModel(t)
      finishMesh(mat, 0)
      const detail = root.children.at(-1)
      compact = true
      tableModel(t)
      compact = false
      finishMesh(mat, 0)
      const simple = root.children.at(-1)
      if (t.id === 'crown') {
        root.userData.crown = simple
        const p = simple.geometry.attributes.position.array
        root.userData.tableBounds = new T.Box3()
          .setFromArray(p.subarray(3 * root.userData.firstTop))
          .translate(root.position)
      }
      for (const [obj, low] of [
        [detail, false],
        [simple, true],
      ])
        Object.assign(obj.userData, { low, table: t })
    }
  reset()
  if (r.v === -2)
    for (let i = 0; i < 18; i++) {
      let z = 11.75 - i * 0.5,
        y = 3.6 - i * 0.2
      box(0, y / 2, z, 4.91, y, 0.5, iron)
      box(0, y, z + 0.23, 4.91, 0.04, 0.055, brass, 1)
      for (let s of [-1, 1]) box(s * 2.45, y / 2, z, 0.155, y * 1.02 + 0.44, 0.52, stone)
    }
  finishMesh(mat, 0)
  placeSeats(mat)
  if (sampler && typeof coverTables === 'function') coverTables(T, root, r)
  flushLayers(leaded)
  root.updateMatrixWorld(true)
  for (const child of root.children) {
    const geometry = child.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    // A box already drives our visibility. Reuse its conservative sphere
    // so Three never scans these static vertices twice more on first draw.
    geometry.boundingSphere ??= geometry.boundingBox.getBoundingSphere(new T.Sphere())
    child.userData.bounds = child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld)
    child.matrixAutoUpdate = false
  }
  if (sampler) {
    pendingMaps++
    maps.lighting = true
    illuminate(root, r.id).finally(() => {
      maps.lighting = false
      pendingMaps--
    })
  }
  batch = null
  if (staging.capacity > 65536) staging = null
}
// The visibility stream uses the same order as the room mesh exporter.
// Verify the layout before applying it, so an earlier cache is harmless.
const indirectRooms = new Set(rooms.map((r) => r.id))
async function bouncedLight(id, owner) {
  if (!indirectRooms.has(id) || !globalThis.DecompressionStream) return
  try {
    const decoded = await readAsset('/materials/bounce/' + id + '.vgi', 7000, {
      gzip: true,
      owner,
      priority: owner.warm ? 'low' : 'auto',
    })
    if (!decoded || owner.closed || decoded.byteLength < 8) return
    const head = new DataView(decoded)
    if (head.getUint32(4, true) * 3 + 8 !== decoded.byteLength) return
    if (head.getUint32(0) === 0x56474932) return unpackLight(decoded)
    if (head.getUint32(0) === 0x56474931) return new Uint8Array(decoded, 8)
  } catch {
    // Offline or older browsers can use the ambient visibility bake instead.
  }
}
async function illuminate(group, id) {
  const arrays = group.children
    .filter(
      (obj) =>
        obj.geometry.attributes.finish &&
        !obj.userData.low &&
        !obj.userData.basic &&
        !obj.userData.chairs,
    )
    .map((obj) => obj.geometry.attributes)
  try {
    const count = arrays.reduce((n, attrs) => n + attrs.tint.count, 0)
    const maps = group.userData.maps
    let bounce = await maps.bounce
    maps.bounce = null
    if (maps.closed) return
    if (!bounce && maps.retryBounce) {
      maps.retryBounce = false
      bounce = await bouncedLight(id, maps)
      if (maps.closed) return
    }
    const rgb = bounce?.length === count * 3 ? bounce : null
    let bytes
    if (!rgb) {
      // A stalled fallback can otherwise retain the whole detached mesh.
      // Keep cancellation active through the body read, even after headers.
      const controller = new AbortController()
      maps.pendingAO = controller
      const timeout = setTimeout(() => controller.abort(), 7000)
      try {
        const response = await fetch('/materials/' + id + '.ao', { signal: controller.signal })
        if (!response.ok || controller.signal.aborted) return
        bytes = new Uint8Array(await response.arrayBuffer())
        if (maps.closed || controller.signal.aborted || bytes.length !== count) return
      } finally {
        clearTimeout(timeout)
        maps.pendingAO = null
      }
    }
    group.userData.indirect = !!rgb
    let j = 0
    for (const { tint, finish } of arrays) {
      for (let v = 0; v < tint.count; v++, j++) {
        const kind = finish.array[v]
        if (kind === 3 || kind === 5) continue
        if (rgb) {
          // The irradiance field is an offline multiplier, never an extra
          // scene texture. Keep fine brasswork legible in recesses.
          const k = kind === 1 ? 0.78 : 0.88
          for (let c = 0; c < 3; c++) {
            const amount = 1 - k + k * (0.28 + rgb[3 * j + c] / 255)
            tint.array[3 * v + c] = Math.min(65535, Math.round(tint.array[3 * v + c] * amount))
          }
        } else {
          const light = bytes[j] / 255
          const factor = 0.49 + 0.59 * light
          tint.array[3 * v] *= factor
          tint.array[3 * v + 1] *= factor * (0.94 + 0.06 * light)
          tint.array[3 * v + 2] *= factor * (0.92 + 0.08 * light)
        }
      }
      tint.needsUpdate = true
    }
    if (group.visible) renderVersion++
  } catch {
    // Textured materials and the real-time ambient pass remain available.
  }
}
function startMesh() {
  staging ??= { capacity: 0, i: new Uint32Array(0), extra: new Uint32Array(0) }
  batch = staging
  batch.used = batch.count = batch.trimmed = 0
  batch.trim = batch.dial = null
}
function geometry() {
  const geo = new T.BufferGeometry()
  const { used, count, trimmed } = batch
  geo.setAttribute('position', new T.BufferAttribute(batch.p.slice(0, 3 * used), 3))
  geo.setAttribute('normal', new T.BufferAttribute(batch.n.slice(0, 3 * used), 3, !!sampler))
  geo.setAttribute('tint', new T.BufferAttribute(batch.c.slice(0, 3 * used), 3, !!sampler))
  geo.setAttribute('finish', new T.BufferAttribute(batch.f.slice(0, used), 1))
  // Reserve 0xffff for the WebGL primitive-restart marker.
  const Index = used > 65535 ? Uint32Array : Uint16Array
  const indices = new Index(count + trimmed)
  indices.set(batch.i.subarray(0, count))
  if (batch.trim) {
    geo.userData.primary = count
    indices.set(batch.extra.subarray(0, trimmed), count)
  }
  geo.setIndex(new T.BufferAttribute(indices, 1))
  return geo
}
function finishMesh(mat, order) {
  if (!batch.used) return
  let mesh = new T.Mesh(geometry(), mat)
  mesh.renderOrder = order
  if (batch.dial) {
    mesh.userData.dial = batch.dial
    if (clockReading) setHands(mesh, clockReading)
  }
  if (sampler && mesh.geometry.index.count >= 3072) prepareChunks(mesh, root.position)
  root.add(mesh)
  startMesh()
}
// Keep the original triangle order, vertex buffer and lighting indices. Compact
// only the visible runs of a long index stream, still one draw per batch. Both
// the floor and basin cameras can see shapes above the normal field of view.
const chunkBox = new T.Box3()
const chunkLens = new T.PerspectiveCamera()
const floorFrustum = new T.Frustum(),
  waterFrustum = new T.Frustum()
let mirrorChunks = false,
  waterChunks = false
function prepareChunks(mesh, origin) {
  const geo = mesh.geometry,
    index = geo.index.array,
    points = geo.attributes.position.array
  const split = geo.userData.primary || index.length
  const step = 96 // 32 triangles. Never mix structural and decorative triangles.
  const main = Math.ceil(split / step)
  const count = main + Math.ceil((index.length - split) / step)
  const boxes = new Float32Array(count * 6)
  for (let i = 0, start = 0; i < count; i++) {
    const end = Math.min(start + step, i < main ? split : index.length)
    chunkBox.makeEmpty()
    for (let j = start; j < end; j++) chunkBox.expandByPoint(pt.fromArray(points, 3 * index[j]))
    // The hand tips must remain in this chunk's bounds at every angle.
    const dial = mesh.userData.dial
    if (dial)
      for (let i = start; i < end; i++) {
        if (index[i] < dial.start || index[i] >= dial.start + 2 * dial.count) continue
        chunkBox.expandByPoint(pt.set(-2.6, dial.y - 2.6, points[3 * index[i] + 2]))
        chunkBox.expandByPoint(pt.set(2.6, dial.y + 2.6, points[3 * index[i] + 2]))
        break
      }
    chunkBox.translate(origin).expandByScalar(0.01)
    chunkBox.min.toArray(boxes, i * 6)
    chunkBox.max.toArray(boxes, i * 6 + 3)
    start = end
  }
  // The initial bufferData (also on context restore) uploads the entire
  // index stream. Do not resend a pre-upload compaction on the next turn.
  geo.index.setUsage(T.DynamicDrawUsage).onUpload(function () {
    this.clearUpdateRanges()
  })
  mesh.userData.chunks = { step, main, split, count, boxes, live: new Uint8Array(count).fill(1) }
}
function reflectedFrustum(target, floor, roll) {
  chunkLens.copy(cam, false)
  chunkLens.position.y = 2 * floor - cam.position.y
  chunkLens.rotation.set(-cam.rotation.x, cam.rotation.y, roll, 'YXZ')
  chunkLens.updateMatrixWorld()
  target.setFromProjectionMatrix(
    projection.multiplyMatrices(chunkLens.projectionMatrix, chunkLens.matrixWorldInverse),
  )
}
function insidePortal(box, portal) {
  const { sign, axis, side, center } = portal
  // Projections that reach into our side of the doorway are never occluded.
  const near = sign * (box[sign > 0 ? 'min' : 'max'][axis] - side)
  if (near < 0.1) return true
  return through(box, axis, sign * (side - cam.position[axis]), sign, center, cam.position, 2.84)
}
function compactDraw(obj, portal) {
  const geo = obj.geometry,
    chunk = obj.userData.chunks
  const { step, main, split, count, boxes, live } = chunk
  const target = geo.index.array
  const n = geo.drawRange.count <= split ? main : count
  let start = 0,
    used = 0,
    primary = 0,
    changed = -1,
    run = -1
  // Only upload from the first changed chunk. Turning a little often changes
  // no chunks at all. Skip rather than rewrite the inactive detail suffix.
  for (let i = 0; i < n; i++) {
    const end = Math.min(start + step, i < main ? split : target.length)
    chunkBox.min.fromArray(boxes, i * 6)
    chunkBox.max.fromArray(boxes, i * 6 + 3)
    const visible =
      (frustum.intersectsBox(chunkBox) ||
        (i < main &&
          mirrorChunks &&
          (floorFrustum.intersectsBox(chunkBox) ||
            (waterChunks && waterFrustum.intersectsBox(chunkBox))))) &&
      (!portal || insidePortal(chunkBox, portal))
    if (changed < 0 && live[i] !== +visible) {
      chunk.source ??= target.slice()
      changed = used
    }
    live[i] = +visible
    if (visible) {
      if (changed >= 0 && run < 0) run = start
      used += end - start
    }
    if (run >= 0 && (!visible || i === n - 1)) {
      const stop = visible ? end : start
      target.set(chunk.source.subarray(run, stop), used - (stop - run))
      run = -1
    }
    start = end
    if (i + 1 === main) primary = used
  }
  // Any structural edit invalidates where the next detail range starts.
  if (n === main && changed >= 0 && main < count) live[main] = 2
  if (changed >= 0 && used > changed) {
    geo.index.addUpdateRange(changed, used - changed)
    geo.index.needsUpdate = true
  }
  obj.userData.reflectedCount = primary
  geo.setDrawRange(0, used)
  if (!used) obj.visible = false
}
// Clip a neighbor's static batches to the rays through its doorway. The far
// edge of each box matters when the camera is far off the doorway axis.
const frustum = new T.Frustum(),
  projection = new M(),
  aperture = new T.Box3()
function through(bounds, axis, dist, sign, center, eyePoint = me, half = 2.65) {
  const cross = axis === 'x' ? 'z' : 'x',
    eye = eyePoint[cross],
    dir = sign * eyePoint[axis]
  const near = Math.max(dist, sign * bounds[sign > 0 ? 'min' : 'max'][axis] - dir)
  const far = Math.max(near, sign * bounds[sign > 0 ? 'max' : 'min'][axis] - dir)
  const left = center - half - eye,
    right = center + half - eye
  return (
    (bounds.max[cross] - eye) * dist >= left * (left > 0 ? near : far) &&
    (bounds.min[cross] - eye) * dist <= right * (right > 0 ? far : near)
  )
}
// Full geometry for the room and its immediate neighbours. Distant rooms
// share a few hundred kilobytes of quantised architectural triangles. They
// are not photographs. Looking sideways through arches still gives parallax.
const distant = new Map()
const sightJobs = new Map()
const missingViews = new Set()
function waitingForView() {
  if (missingViews.size) return true
  if (!pendingMaps) return false
  // A transfer may supersede another mid-download. Keep the old requests
  // warm, but only hold the frame for materials visible from this eye.
  let needed = pendingMaps
  for (const group of Object.values(built)) {
    const maps = group.userData.maps
    if (!group.visible && maps) needed -= maps.pendingImages + Number(!!maps.lighting)
  }
  return needed > 0
}
let distantMaterial
// Request real parallax geometry along this room's open axes. A failed
// individual response falls back to the complete older package once.
function loadVistas(id = '') {
  if (!globalThis.DecompressionStream || (id && distant.has(id))) return Promise.resolve()
  const pending = sightJobs.get('') || sightJobs.get(id)
  if (pending) return pending
  const request = readVista(id)
    .then((ok) => (!ok && id ? loadVistas() : ok))
    .finally(() => sightJobs.delete(id))
  sightJobs.set(id, request)
  return request
}
async function readVista(expected) {
  try {
    const path = expected ? '/materials/views/' + expected + '.vst' : '/materials/vistas.vst'
    const buffer = await readAsset(path, 12000, {
      priority: 'low',
      gzip: true,
    })
    if (!buffer) return
    const data = new DataView(buffer)
    const packed = data.getUint32(0) === 0x56535432
    if (!packed && data.getUint32(0) !== 0x56535431) return
    distantMaterial ??= new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
    let pos = 4
    while (pos < buffer.byteLength) {
      const length = data.getUint8(pos),
        count = data.getUint32(pos + 1, true)
      pos += 5
      if (count > 48000 || pos + length + count * 21 > buffer.byteLength) return
      const id = new TextDecoder().decode(new Uint8Array(buffer, pos, length))
      const r = rooms.find((r) => r.id === id)
      if (!r || (expected && (id !== expected || pos + length + count * 21 !== buffer.byteLength)))
        return
      pos += length
      if (distant.has(id)) {
        pos += count * 21
        continue
      }
      const points = packed ? unpackVista(buffer, pos, count) : new Int16Array(count * 9),
        colors = new Uint8Array(count * 9)
      if (packed) pos += count * 18
      else for (let j = 0; j < count * 9; j++, pos += 2) points[j] = data.getInt16(pos, true)
      for (let j = 0; j < count; j++)
        for (let k = 0; k < 3; k++) {
          const c = data.getUint8(pos++)
          const a = j * 9 + k
          colors[a] = colors[a + 3] = colors[a + 6] = Math.round((c * c) / 255)
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(points, 3))
      g.setAttribute('color', new T.BufferAttribute(colors, 3, true))
      const mesh = new T.Mesh(g, distantMaterial)
      mesh.position.set(r.x, r.v <= -2 ? -3.6 : 0, r.z)
      mesh.scale.setScalar(0.001)
      mesh.updateMatrix()
      mesh.matrixAutoUpdate = false
      mesh.renderOrder = 24
      mesh.visible = false
      scene.add(mesh)
      distant.set(id, mesh)
    }
    return expected ? distant.has(expected) : distant.size === rooms.length
  } catch {
    // Optional. A slow connection must never hold the first room open.
  }
}
// A far room is only visible through collinear doors, up to four
// grid intervals. Budget mode also uses neighbors during travel.
function sightlines(r, open, quick) {
  const selected = []
  for (const a of rooms) {
    const dx = a.u - r.u,
      dz = a.v - r.v
    const range = Math.abs(dx) + Math.abs(dz)
    if ((dx && dz) || range < (quick ? 1 : 2) || range > 4 || (!open && a.id === 'vault')) continue
    selected.push(a.id)
  }
  return selected
}
function throughGalleries(r, a, dx, dz, open) {
  if ((dx && dz) || (!open && a.id === 'vault')) return false
  const count = Math.abs(dx || dz)
  if (count < 2 || count > 4) return false
  const sx = Math.sign(dx),
    sz = Math.sign(dz)
  const cross = dx ? 'z' : 'x',
    along = dx ? 'x' : 'z'
  // Intersect the angular intervals of all intermediate openings. A floor
  // of 45 cm handles a player standing right inside the first threshold.
  let left = -Infinity,
    right = Infinity
  const eye = me[cross] - r[cross]
  for (let k = 1; k <= count; k++) {
    const x = r.x + sx * (k * 24 - 12),
      z = r.z + sz * (k * 24 - 12)
    if (k < count && !roomAt(x + sx * 12, z + sz * 12)) return false
    const y = level(x, z),
      width = 2.64
    const depth = Math.abs((dx ? x : z) - me[along])
    if (depth < 0.45) continue
    left = Math.max(left, (-width - eye) / depth)
    right = Math.min(right, (width - eye) / depth)
    if (left >= right) return false
    aperture.min.set(x - (dx ? 0.4 : width), y - 0.4, z - (dz ? 0.4 : width))
    aperture.max.set(x + (dx ? 0.4 : width), y + 5.2, z + (dz ? 0.4 : width))
    if (!frustum.intersectsBox(aperture)) return false
  }
  return true
}

function visibleRooms(r, open) {
  missingViews.clear()
  roomClock++
  cam.updateMatrixWorld()
  frustum.setFromProjectionMatrix(
    projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
  )
  mirrorChunks = !inMotion && quality !== 'speed' && r.v !== -2
  waterChunks = mirrorChunks && r.id === 'promenade'
  if (mirrorChunks) reflectedFrustum(floorFrustum, r.v <= -2 ? -3.6 : 0, 0)
  if (waterChunks) reflectedFrustum(waterFrustum, 0.576, -cam.rotation.z)
  for (const a of rooms) {
    let neighbor = a !== r,
      dx = a.u - r.u,
      dz = a.v - r.v
    let side = (dx ? r.x : r.z) + 12 * (dx || dz),
      axis = dx ? 'x' : 'z',
      dist = Math.abs(side - me[axis])
    const openVista =
      neighbor && [a.id, r.id].includes('promenade') && [a.id, r.id].includes('orangery')
    // Through the vaulted hall, the next portal is visible from the garden.
    const endView =
      ((a.id === 'cards' && r.id === 'promenade') ||
        (a.id === 'arena' && (r.id === 'promenade' || r.id === 'orangery'))) &&
      Math.abs(me.x) < 5.4 &&
      Math.cos(me.yaw) > 0.09
    let visible = !neighbor || endView
    if (Math.abs(dx) + Math.abs(dz) === 1 && (a.id !== 'vault' || open)) {
      const x = r.x + 12 * dx,
        z = r.z + 12 * dz,
        y = level(x, z)
      aperture.min.set(x - (dx ? 0.4 : 2.65), y - 0.3, z - (dx ? 2.65 : 0.4))
      aperture.max.set(x + (dx ? 0.4 : 2.65), y + 5, z + (dx ? 2.65 : 0.4))
      visible = openVista || dist < 0.65 || frustum.intersectsBox(aperture)
    }
    const vista = distant.get(a.id)
    // During travel through the house, a far arch occupies a narrow slice of
    // the frame. Use its true low-detail geometry until we approach the door.
    // The large glass facade is open to the gardens and needs its full depth.
    const farArch =
      vista &&
      visible &&
      neighbor &&
      !openVista &&
      inMotion &&
      a.id !== 'tunnel' &&
      (endView || dist > 14.25)
    if (vista) vista.visible = !!farArch || (!visible && throughGalleries(r, a, dx, dz, open))
    else if (
      !visible &&
      (sightJobs.has(a.id) || sightJobs.has('')) &&
      throughGalleries(r, a, dx, dz, open)
    )
      missingViews.add(a.id)
    if (farArch) visible = false
    if (visible && !built[a.id]) build(a)
    const group = built[a.id]
    if (!group) continue
    group.visible = visible
    if (!visible) continue
    group.userData.seen = roomClock
    group.renderOrder = neighbor ? 10 : 0
    const portal =
      neighbor && !openVista && !endView && (dx || dz) * (side - cam.position[axis]) > 0.8
        ? { axis, side, sign: dx || dz, center: dx ? r.z : r.x }
        : null
    for (const obj of group.children) {
      const { bounds, table, low, chairs } = obj.userData
      if (obj.userData.sky) {
        obj.visible = !neighbor
        continue
      }
      if (
        endView &&
        (chairs ||
          (table && table.id !== 'stairs' && table.id !== 'crown') ||
          (bounds && !through(bounds, 'z', Math.max(0.1, me.z - (r.z - 12)), -1, r.x)))
      ) {
        obj.visible = false
        continue
      }
      const { primary } = obj.geometry.userData
      if (primary)
        obj.geometry.setDrawRange(
          0,
          inMotion || endView || (neighbor && !openVista) ? primary : Infinity,
        )
      if (obj.geometry.attributes.finish)
        obj.material = inMotion
          ? group.userData.motion
          : group.userData.slab && obj === group.userData.slabMesh
            ? group.userData.slab
            : group.userData.full
      if (obj.userData.basic != null && obj.userData.basic !== (inMotion || neighbor)) {
        obj.visible = false
        continue
      }
      if (chairs) {
        updateSeats(obj, group, neighbor, portal)
        continue
      }
      if (
        table &&
        low !== distance(table, me) > (inMotion ? (table.id === 'crown' ? 0 : 5.55) : 13.7)
      ) {
        obj.visible = false
        continue
      }
      obj.visible =
        (obj !== group.userData.door || !open) &&
        (!obj.frustumCulled || frustum.intersectsBox(bounds)) &&
        (!neighbor ||
          openVista ||
          endView ||
          dist < 0.65 ||
          through(bounds, axis, dist, dx || dz, dx ? r.z : r.x))
      if (obj.visible && obj.userData.chunks) compactDraw(obj, portal)
    }
  }
  if (cacheChanged) {
    trimRooms()
    cacheChanged = false
  }
}
// Private skinning palette and two shared levels of detail per costume.
let company,
  updateEmbers,
  castSeconds = 0
let walking = 0,
  weight = 0,
  prev = 0,
  oldRoom,
  shift = null

// Capture only the camera offset. The shared route still owns the
// standing point and the guest's authoritative choice of chair.
function seatTransition(seat) {
  shift =
    !reduced.matches && quality !== 'rooms' && distance(me, seat) < 2.7
      ? {
          at: performance.now(),
          seat,
          x: cam.position.x,
          y: cam.position.y,
          z: cam.position.z,
          yaw: me.yaw,
          pitch: me.pitch,
        }
      : null
  renderVersion++
}
export function headFor(guest) {
  const f = figures.get(guest.id)
  if (f?.person && f.g.visible)
    return { x: f.g.position.x, z: f.g.position.z, y: f.g.position.y + (f.headHeight || 1.76) }
}
export function preferences(settings) {
  quality = settings.quality || 'auto'
  configure(settings)
  const wasStill = still
  still = settings.motion === 'still'
  if (still !== wasStill) renderVersion++
}
// Queue a resident's farewell while the conversation pauses drawing.
export function greet(id) {
  company?.greet(id)
}
let studioPose
export function standForPortrait(user, open) {
  if (!company || !user || resting || studioPose) return false
  const poses = viewpoints(me, open)
  if (!poses.length) return false
  const person = { id: 'self-portrait', x: me.x, z: me.z, yaw: poses[0].yaw, color: user.color }
  company.actor(person.id, user.color, person)
  studioPose = { person, poses, point: 0, close: false, yaw: me.yaw }
  stop()
  me.yaw = person.yaw
  renderVersion++
  return true
}
export function changeLens(turn) {
  if (!studioPose) return
  if (turn) {
    const s = studioPose
    s.point = (s.point + 1) % s.poses.length
    me.yaw = s.person.yaw = s.poses[s.point].yaw
  } else studioPose.close = !studioPose.close
  renderVersion++
}
export function leavePortrait() {
  if (!studioPose) return
  me.yaw = studioPose.yaw
  company.remove('self-portrait', figures.get('self-portrait'))
  studioPose = null
  renderVersion++
}
let waitingGuests = []
// Practice partners share the peer rig. This seat is local to a practice
// match, so a real arriving guest always has priority over this projection.
let practice
function stageOpponent(m) {
  if (!company) return
  const rival =
    m?.partnerId && m.id === resting?.table && residents.findIndex((r) => r.id === m.partnerId)
  let spot
  if (Number.isInteger(rival) && rival >= 0) {
    const occupied = new Set(
      [...figures.values()].filter((f) => f.person && f !== practice?.actor).map((f) => f.person.rest),
    )
    const options = seatsAt(m.id).filter((p) => p !== resting && !occupied.has(p.id))
    // Leave the sightline to the prize open for the guest opposite.
    const cost = (p) => Math.abs(Math.cos(p.yaw - resting.yaw) + (m.id === 'crown' ? 0.706 : 1))
    spot = options.sort((a, b) => cost(a) - cost(b))[0]
  }
  if (practice && (!spot || practice.spot !== spot || practice.key !== m.key)) {
    company.remove('practice', practice.actor)
    practice = null
    renderVersion++
  }
  if (!spot) return
  if (!practice) {
    const person = {
      id: 'practice',
      residentIndex: rival,
      x: spot.x,
      z: spot.z,
      yaw: spot.yaw,
      rest: spot.id,
    }
    company.actor('practice', rival, person)
    practice = {
      key: m.key,
      actor: figures.get('practice'),
      spot,
      partner: m.partnerId,
      round: m.round,
    }
    renderVersion++
  }
  if (practice.round !== m.round) {
    practice.round = m.round
    practice.actor.person.motion = { id: 'nod', at: nowInHouse() }
  }
}

export function people(data) {
  if (!company) {
    waitingGuests = data
    return
  }
  const present = new Set(data.map((person) => person.id))
  for (let [id, f] of figures)
    if (id !== 'self-portrait' && id !== 'practice' && f.person && !present.has(id)) {
      company.remove(id, f)
    }
  for (let p of data) {
    let f = figures.get(p.id)
    if (!f) {
      company.actor(p.id, p.color, p)
    } else f.person = p
  }
}
export function project(x, y, z) {
  let p = new V(x, y, z).project(cam)
  if (p.z > 1 || p.z < 0 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return
  return [((p.x + 1) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2]
}
function step(elapsed, free, open) {
  const dt = Math.min(0.16, elapsed)
  const stride = advance(elapsed, free, open)
  // Walk phase follows accepted displacement. Sliding along a pier, stopping
  // against it and releasing the keys should all settle the same way.
  if (reduced.matches || resting || studioPose || !free) {
    weight = 0
  } else {
    walking += Math.min(stride / 0.835, dt * 3.53) * Math.PI
    const pace = dt > 0 ? Math.min(1, stride / (dt * 3)) : 0
    weight += (pace - weight) * (1 - Math.exp(-dt * 15))
    if (weight < 0.004) weight = 0
  }
  const sway = 0.012 * Math.sin(walking) * weight
  const r = roomAt(me.x, me.z)
  oldRoom = r
  if (waterFeature) {
    waterFeature.fountain.visible = r.id === 'promenade' || r.id === 'orangery'
    if (!reduced.matches) waterFeature.time.value = performance.now() / 1000
  }
  // Advance on the same bounded clock as the camera. A slow software
  // frame or a long conversation cannot consume a resident's whole nod.
  if (free && !reduced.matches) castSeconds += dt
  const vantage = studioPose?.poses[studioPose.point]
  if (studioPose && localLife) {
    Object.assign(studioPose.person, {
      holding: localLife.holding,
      motion: localLife.motion,
      color: localLife.color,
    })
  }
  company?.animate(
    vantage || resting || me,
    r,
    dt,
    castSeconds,
    reduced.matches,
    quality === 'speed',
    free,
    nowInHouse(),
    localLife?.motion,
    studioPose || practice || Math.abs(me.pitch) > 0.94 ? null : me.yaw,
  )
  if (practice && figures.has(practice.partner)) figures.get(practice.partner).g.visible = false
  cam.position.set(
    me.x + sway * Math.cos(me.yaw),
    1.81 +
      level(me.x, me.z) +
      Math.sin(walking * 2) * 0.017 * weight +
      (r.id === 'arena' ? 0.1 * (1 - T.MathUtils.smoothstep(Math.hypot(me.x, me.z), 3.78, 4.24)) : 0),
    me.z - sway * Math.sin(me.yaw),
  )
  let tilt = me.pitch + 0.00145 * weight * Math.cos(walking * 2),
    heading = me.yaw
  if (resting) {
    const p = resting
    cam.position.set(p.x, level(p.x, p.z) + p.height + 0.837, p.z)
  }
  if (shift) {
    const elapsed = (performance.now() - shift.at) / (resting ? 480 : 310)
    if (elapsed >= 1 || reduced.matches) shift = null
    else {
      const f = T.MathUtils.smoothstep(elapsed, 0, 1),
        angle = heading - shift.yaw
      heading = shift.yaw + f * Math.atan2(Math.sin(angle), Math.cos(angle))
      tilt = shift.pitch + f * (tilt - shift.pitch)
      const blend = seatBlend(shift.seat, elapsed, !!resting)
      const endY = cam.position.y
      cam.position.lerp(shift, 1 - blend.horizontal)
      cam.position.y = shift.y + (endY - shift.y) * blend.vertical + blend.lift
    }
  }
  if (vantage) {
    const d = studioPose.close ? 0.6 : 1
    cam.position.set(
      me.x + (vantage.x - me.x) * d,
      level(me.x, me.z) + (studioPose.close ? 1.67 : 1.51),
      me.z + (vantage.z - me.z) * d,
    )
    tilt = studioPose.close ? -0.127 : -0.248
    heading = vantage.yaw + Math.PI
  } else if (!reduced.matches && localLife?.motion) {
    const { id, at } = localLife.motion
    const progress = (nowInHouse() - at) / (id === 'bow' ? 1800 : 1250)
    if (progress >= 0 && progress <= 1) {
      const amount = Math.sin(Math.PI * progress) ** 2
      if (id === 'bow') {
        tilt -= amount * 0.24
        cam.position.y -= amount * 0.16
      }
      if (id === 'nod') tilt -= amount * (0.05 - 0.045 * Math.cos(progress * Math.PI * 6))
    }
  }
  cam.rotation.set(tilt, heading, -sway * 0.265, 'YXZ')
}
// Reuse one linear scene buffer. Depth samples around the pixel darken nearby
// creases at two physical scales, with a tight filter to soften stair steps.
let plate, postScene, postCamera, postMaterial, backdrop, compositor, screen
const screenVertex = `varying vec2 st;
     void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
// A guest can start in Performance before the lighting pass has ever run.
function displayPass(material) {
  if (!screen) {
    postScene = new T.Scene()
    postCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    screen = new T.Mesh(new T.PlaneGeometry(2, 2), material)
    screen.frustumCulled = false
    postScene.add(screen)
  } else screen.material = material
  renderer.render(postScene, postCamera)
}

// Actors walk in front of, behind and between props. Cache both colour and
// depth after the final room lighting pass. Never bake a moving guest into it.
// The cached image already contains full lighting and contact shading.
// On a software context the canvas cannot multisample actors. Resolve the
// closest guest in a tightly clipped subfrustum, reusing the plate's depth.
// This leaves distant furniture and the rest of the room untouched.
let portrait, actorLens, actorDepth, actorCopy
const clip = new T.Matrix4(),
  cornerPoint = new T.Vector3()
function cropLens(lens, region) {
  lens.copy(cam, false)
  // The buffer may have rounded dimensions. Apply the off-axis transform
  // directly to the original projection so its pixel centres agree.
  clip.set(
    1 / region.z,
    0,
    0,
    (1 - 2 * region.x) / region.z - 1,
    0,
    1 / region.w,
    0,
    (1 - 2 * region.y) / region.w - 1,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  )
  lens.projectionMatrix.premultiply(clip)
  lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
}
// One shared scratch box, consumed before the next projection.
const projected = {}
function pixelBounds(w, h, x0, y0, z0, x1, y1, z1) {
  let left = w,
    right = 0,
    top = 0,
    bottom = h
  // Positive camera-space Z would invert a projected box.
  for (let i = 0; i < 8; i++) {
    cornerPoint.set(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0)
    cornerPoint.applyMatrix4(cam.matrixWorldInverse)
    if (cornerPoint.z >= -0.045) continue
    cornerPoint.applyMatrix4(cam.projectionMatrix)
    const sx = (cornerPoint.x + 1) * 0.5 * w,
      sy = (cornerPoint.y + 1) * 0.5 * h
    left = Math.min(left, Math.floor(sx))
    right = Math.max(right, Math.ceil(sx))
    bottom = Math.min(bottom, Math.floor(sy))
    top = Math.max(top, Math.ceil(sy))
  }
  left = Math.max(0, left)
  bottom = Math.max(0, bottom)
  right = Math.min(w, right)
  top = Math.min(h, top)
  projected.left = left
  projected.right = right
  projected.top = top
  projected.bottom = bottom
  return projected
}
function portraitRect(w, h) {
  let selected,
    nearest = quality === 'auto' ? 4.25 : 7.6
  for (const { g } of figures.values()) {
    if (!g.visible) continue
    const { x, y, z } = g.position
    const dist = Math.hypot(x - me.x, z - me.z)
    if (dist >= nearest || dist < 0.66) continue
    // Shoulder width, lifted arms, headwear and a movement margin.
    const { left, right, top, bottom } = pixelBounds(
      w,
      h,
      x - 0.5,
      y - 0.045,
      z - 0.5,
      x + 0.5,
      y + 2.22,
      z + 0.5,
    )
    if (right - left < 24 || top - bottom < 100) continue
    nearest = dist
    selected = [left, bottom, right - left, top - bottom]
  }
  return selected
}
function resolvePortrait() {
  const { width: w, height: h } = backdrop
  const box = portraitRect(w, h)
  if (!box) return
  let [x, y, width, height] = box
  const maxW = 768,
    maxH = 1056
  // Cap memory on a print view. Favour the mask and shoulders in a close-up.
  if (width > maxW) {
    x += Math.floor((width - maxW) / 2)
    width = maxW
  }
  if (height > maxH) {
    y += Math.floor((height - maxH) * 0.7)
    height = maxH
  }
  if (!portrait) {
    portrait = new T.WebGLRenderTarget(2 * maxW, 2 * maxH, { colorSpace: T.SRGBColorSpace })
    actorLens = new T.PerspectiveCamera()
    const windowMap = { value: new T.Vector4() }
    actorDepth = new T.ShaderMaterial({
      uniforms: { ...compositor.uniforms, windowMap },
      depthFunc: T.AlwaysDepth,
      vertexShader: screenVertex,
      fragmentShader: `uniform sampler2D image,sceneDepth;
      uniform vec4 windowMap;
      varying vec2 st;
      void main(){
        vec2 q=st*windowMap.zw+windowMap.xy;
        // Preserve the underlying room sample exactly at all four taps.
        vec2 size=vec2(textureSize(image,0));
        q=(floor(q*size)+.5)/size;
        gl_FragDepth=texture2D(sceneDepth,q).r;
        gl_FragColor=texture2D(image,q);
        #include <colorspace_fragment>
      }`,
    })
    actorCopy = new T.ShaderMaterial({
      uniforms: { image: { value: portrait.texture }, windowMap: { value: new T.Vector4() } },
      depthTest: false,
      depthWrite: false,
      vertexShader: screenVertex,
      fragmentShader: `uniform sampler2D image;uniform vec4 windowMap;
      varying vec2 st;
      void main(){
        gl_FragColor=texture2D(image,st*windowMap.zw);
        #include <colorspace_fragment>
      }`,
    })
  }
  const region = actorDepth.uniforms.windowMap.value.set(x / w, y / h, width / w, height / h)
  actorCopy.uniforms.windowMap.value.set(0, 0, width / maxW, height / maxH)
  cropLens(actorLens, region)
  portrait.viewport.set(0, 0, 2 * width, 2 * height)
  portrait.scissor.copy(portrait.viewport)
  portrait.scissorTest = true
  renderer.setRenderTarget(portrait)
  displayPass(actorDepth)
  renderer.autoClear = false
  if (dust?.visible) dust.material.uniforms.pixels.value = 2 * renderer.domElement.height
  renderer.render(cast, actorLens)
  renderer.setRenderTarget(null)
  const ratio = renderer.getPixelRatio()
  renderer.setViewport(x / ratio, y / ratio, width / ratio, height / ratio)
  displayPass(actorCopy)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  // setViewport rounds fractional pixels. Rebinding the canvas floors them
  // to match its backing store before the next cached actor pass.
  renderer.setRenderTarget(null)
  renderer.autoClear = true
}

// Dust in illuminated air is part of the moving layer. Every point lives in
// metres and shares the depth of the room, including the glass galleries.
let dust
function motes() {
  let seed = 30510
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const points = [],
    charges = []
  for (let n = 0; n < 640; n++) {
    points.push((random() - 0.5) * 20.5, 0.3 + random() * 7, (random() - 0.5) * 20.5)
    charges.push(random(), random(), random())
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('charge', new T.Float32BufferAttribute(charges, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, family: { value: 0 }, pixels: { value: 1 } },
    vertexShader: `uniform float time,family,pixels;
      attribute vec3 charge;
      varying float energy;
      void main(){
        float phase=charge.x*32.+time*(.29+charge.y*.18);
        vec3 q=position+vec3(.37*sin(phase),.21*cos(phase*.74),.52*sin(phase*.61));
        vec4 v=modelViewMatrix*vec4(q,1.);
        float d=length(v.xyz);
        vec2 light=q.xz+q.y*vec2(.57,.39);
        float ray=pow(.5+.5*cos(light.x*.94+light.y*.68),4.);
        float fade=smoothstep(.7,2.5,d)*(1.-smoothstep(10.,17.,d));
        energy=fade*(.014+.34*ray)*(.31+charge.z*.64)*(.62+.38*cos(phase));
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(pixels*(.0018+charge.y*.0026)*6./max(1.,d),1.15,6.);
      }`,
    fragmentShader: `uniform float family;
      varying float energy;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float weight=1.-smoothstep(.013,.23,dot(q,q));
        gl_FragColor=vec4(mix(vec3(.98,.806,.476),vec3(.64,.83,1.),family),energy*weight);
        #include <colorspace_fragment>
      }`,
  })
  const layer = new T.Points(g, material)
  layer.renderOrder = 15
  layer.frustumCulled = false
  cast.add(layer)
  return layer
}
function air(r) {
  if (!dust) dust = motes()
  dust.visible = !inMotion && quality !== 'speed' && !reduced.matches && r?.id !== 'promenade'
  if (!dust.visible) return
  dust.position.set(r.x, r.v <= -2 ? -3.6 : 0, r.z)
  const u = dust.material.uniforms
  u.pixels.value = renderer.domElement.height
  u.time.value = castSeconds
  u.family.value = ['prison', 'death', 'tunnel', 'exile', 'sky', 'horology'].includes(r.id) ? 1 : 0
}

function composeActors(cached) {
  air(oldRoom)
  updateEmbers?.(oldRoom, castSeconds, !inMotion && quality !== 'speed' && !reduced.matches)
  if (waterFeature && !oldRoom) waterFeature.fountain.visible = false
  if (cached) displayPass(compositor)
  renderer.autoClear = false
  renderer.render(cast, cam)
  renderer.autoClear = true
  if (cached && software && renderer.capabilities.maxTextureSize >= 2112 && !inMotion) resolvePortrait()
}
// A pure camera rotation changes the direction of each ray but not its origin.
// Capture a wider frustum once, and map the new view into that frustum until
// any corner falls outside it. Any change in position invalidates the view.
let panorama,
  rayMaterial,
  lensKey = ''
const fromLens = new M(),
  rays = new M(),
  corner = new T.Vector4()
function panView(key, open) {
  cam.updateMatrixWorld()
  if (!panorama) {
    panorama = new T.WebGLRenderTarget(2, 2, {
      depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType),
      colorSpace: T.SRGBColorSpace,
    })
    rayMaterial = new T.ShaderMaterial({
      uniforms: {
        image: { value: panorama.texture },
        zMap: { value: panorama.depthTexture },
        rays: { value: rays },
      },
      vertexShader: screenVertex,
      depthFunc: T.AlwaysDepth,
      fragmentShader: `uniform sampler2D image,zMap;
        uniform mat4 rays;
        varying vec2 st;
        void main(){
          vec4 ray=rays*vec4(st*2.-1.,0.,1.);
          vec2 uv=ray.xy/ray.w*.5+.5;
          // Both views share the near/far planes. Perspective depth is
          // A - B / z, where z in the wide view is ray.w times the new z.
          float z=texture2D(zMap,uv).r;
          const float A=95./(95.-.045);
          gl_FragDepth=z>=1.?1.:clamp(A+(z-A)*ray.w,0.,1.);
          gl_FragColor=texture2D(image,uv);
          #include <colorspace_fragment>
        }`,
    })
  }
  function updateRays() {
    rays.multiplyMatrices(fromLens, cam.matrixWorld).multiply(cam.projectionMatrixInverse)
  }
  let inside = key === lensKey
  if (inside) {
    updateRays()
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        corner.set(x, y, 0, 1).applyMatrix4(rays)
        if (Math.max(Math.abs(corner.x), Math.abs(corner.y)) >= 0.996 * corner.w) inside = false
      }
  }
  if (!inside) {
    const factor = 1.45
    cam.zoom = 1 / factor
    cam.updateProjectionMatrix()
    visibleRooms(oldRoom, open)
    fromLens.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    renderer.getDrawingBufferSize(viewport.value)
    panorama.setSize(Math.ceil(viewport.value.x * factor), Math.ceil(viewport.value.y * factor))
    renderer.setRenderTarget(panorama)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    cam.zoom = 1
    cam.updateProjectionMatrix()
    updateRays()
    lensKey = key
  }
  displayPass(rayMaterial)
  composeActors(false)
}
// A tall pile of coins can project onto three rows of pixels across the hall.
// Collect the subpixel samples only on this dense object. Keep the original
// depth for the test against chairs, doors, shadows and guests.
let tableLens, tablePlate, tableResolve, tableQuad
const tableBounds = new T.Vector4(),
  tableClear = new T.Color(),
  occludedCards = []
function photographTable() {
  const arena = built.arena
  const mesh = arena?.visible && arena.userData.crown
  if (!mesh?.visible || !arena.userData.cardFaces) return false
  const compactTarget = globalThis.navigator?.deviceMemory <= 2
  const capX = compactTarget ? 576 : 1024,
    capY = compactTarget ? 448 : 832
  const { width: w, height: h } = plate
  const { min, max } = arena.userData.tableBounds
  const { left, bottom, right, top } = pixelBounds(w, h, min.x, min.y, min.z, max.x, max.y, max.z)
  const width = right - left,
    height = top - bottom
  if (width <= 0 || height <= 0) return false
  // Tilt the lattice so that the horizontal lip and vertical trim
  // are sampled at different offsets. The smaller lattice is nested in
  // the larger. Change their weights smoothly without any frame history.
  // A narrow viewport can put a large part of the scene on one
  // tabletop. Limit the extra rays to a fraction of the full buffer.
  const area = (width * height) / (w * h)
  const dense =
    !plate.samples && 25 * area < 0.4 && 4 * width + 3 * height < capX && 3 * width + 4 * height < capY
  const a = dense ? 4 : 2,
    b = dense ? -3 : 1
  const tw = a * width + Math.abs(b) * height,
    th = Math.abs(b) * width + a * height
  const occupied = Math.max(tw / capX, th / capY, ((dense ? 25 : 5) * area) / 0.4)
  if (occupied >= 1) return false
  if (!tablePlate) {
    tableLens = new T.PerspectiveCamera()
    tablePlate = new T.WebGLRenderTarget(capX, capY, {
      depthTexture: new T.DepthTexture(capX, capY, T.UnsignedIntType),
      type: plate.texture.type,
      colorSpace: plate.texture.colorSpace,
    })
    tableResolve = new T.ShaderMaterial({
      transparent: true,
      uniforms: {
        bounds: { value: tableBounds },
        surface: { value: tablePlate.depthTexture },
        image: { value: tablePlate.texture },
        cell: { value: new T.Vector4() },
      },
      vertexShader: `uniform vec4 bounds;
        void main(){
          vec2 point=bounds.xy+bounds.zw*(.5+.5*position.xy);
          gl_Position=vec4(2.*point-1.,0.,1.);
        }`,
      fragmentShader: `uniform vec4 cell;
            uniform sampler2D image;
            uniform sampler2D surface;
            float nearest(ivec2 p,ivec2 d) {
              ivec2 e=ivec2(-d.y,d.x);
              return min(min(texelFetch(surface,p+d,0).r,texelFetch(surface,p-d,0).r),
                         min(texelFetch(surface,p+e,0).r,texelFetch(surface,p-e,0).r));
            }
            vec4 collect(ivec2 p) {
              vec4 value=texelFetch(image,p,0);
              // Compact bright glints before filtering. A single reflection
              // should not paint the entire chip white. The plate stores
              // premultiplied colour at the cut edges of the cards.
              vec3 divisor=max(vec3(.00001),value.a+.42*value.rgb);
              return vec4(value.a*sqrt(value.rgb/divisor),value.a);
            }
            // Accumulate the four quarter turns of a single offset.
            vec4 quarter(ivec2 p,ivec2 d) {
              ivec2 e=ivec2(-d.y,d.x);
              return collect(p+d)+collect(p-d)
                   + collect(p+e)+collect(p-e);
            }
            void main() {
              vec2 pos=floor(gl_FragCoord.xy)+.5-cell.xy;
              bool dense=cell.z<0.;
              ivec2 p=ivec2(dense ? vec2(4.*pos.x-3.*pos.y-cell.z,3.*pos.x+4.*pos.y)
                                  : vec2(2.*pos.x+pos.y,cell.z-pos.x+2.*pos.y));
              vec4 center=collect(p);
              vec4 five=(center+quarter(p,dense?ivec2(1,2):ivec2(1,0)))*.2;
              vec4 filtered;
              if (dense) {
                // Taper sensitivity toward each pixel corner. The radial
                // weight 1 - (dx*dx + dy*dy)/25 sums to 20.84. Four
                // common taps at radius sqrt(.2) are already in 'five'.
                vec4 beam=.2*center+4.*five+.96*quarter(p,ivec2(1,0))
                         +.84*quarter(p,ivec2(2,0))+.64*quarter(p,ivec2(3,0))
                         +.92*quarter(p,ivec2(1,1))+.8*quarter(p,ivec2(2,1));
                filtered=mix(five,beam/20.84,cell.w);
              } else filtered=mix(center,five,cell.w);
              if(filtered.a<.001) discard;
              // Keep the centre depth whenever it exists. Only a silhouette
              // with fractional coverage needs a neighbouring depth.
              float depth=texelFetch(surface,p,0).r;
              if(depth>=1.){
                depth=nearest(p,dense?ivec2(1,2):ivec2(1,0));
                if(depth>=1. && dense) {
                  depth=min(min(nearest(p,ivec2(1,0)),nearest(p,ivec2(2,0))),nearest(p,ivec2(3,0)));
                  depth=min(depth,min(nearest(p,ivec2(1,1)),nearest(p,ivec2(2,1))));
                }
              }
              if(depth>=1.)discard;
              gl_FragDepth=depth;

              vec3 sampled=filtered.rgb/filtered.a;
              vec3 radiance=sampled*sampled/max(vec3(.01),1.-sampled*sampled*.42);
              gl_FragColor=vec4(radiance,clamp(filtered.a,0.,1.));
              #include <colorspace_fragment>
            }`,
    })
    tableQuad = new T.Mesh(new T.PlaneGeometry(2, 2), tableResolve)
    tableQuad.frustumCulled = false
  }
  cropLens(tableLens, tableBounds.set(left / w, bottom / h, width / w, height / h))
  // Rotate and scale the cropped projection in pixel space. Both
  // transforms send native centres to texel centres and leave Z alone.
  tableLens.projectionMatrix.premultiply(
    clip.set(
      (a * width) / tw,
      (b * height) / tw,
      0,
      0,
      (-b * width) / th,
      (a * height) / th,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
    ),
  )
  tableLens.projectionMatrixInverse.copy(tableLens.projectionMatrix).invert()
  tablePlate.viewport.set(0, 0, tw, th)
  tablePlate.scissor.copy(tablePlate.viewport)
  tablePlate.scissorTest = true
  tableResolve.uniforms.cell.value.set(
    left,
    bottom,
    dense ? -3 * height : width,
    1 - T.MathUtils.smoothstep(occupied, 0.72, 1),
  )
  // Compaction can remove pedestal triangles but never reorders
  // them across the top. Find the first surviving tabletop index.
  const geometry = mesh.geometry
  const { start, count } = geometry.drawRange
  const end = Math.min(start + count, geometry.index.count)
  let first = start,
    last = end
  while (first < last) {
    const mid = (first + last) >>> 1
    if (geometry.index.array[mid] < arena.userData.firstTop) first = mid + 1
    else last = mid
  }
  if (first === end) return false
  const autoClear = renderer.autoClear
  const alpha = renderer.getClearAlpha()
  renderer.getClearColor(tableClear)
  try {
    renderer.setRenderTarget(tablePlate)
    renderer.setClearColor(0, 0)
    geometry.setDrawRange(first, end - first)
    renderer.render(mesh, tableLens)
    // A hand of cards sits 3 mm over the felt. The same sample
    // determines whether it or the brass below supplies the colour.
    renderer.autoClear = false
    for (const hand of arena.userData.cardFaces) {
      if (!hand.visible) continue
      renderer.render(hand, tableLens)
      occludedCards.push(hand)
      hand.visible = false
    }
    renderer.autoClear = autoClear
    renderer.setClearColor(tableClear, alpha)
    renderer.setRenderTarget(plate)
    // Write the selected surface depth back to the room. Doors,
    // chairs and guests still test against the same eye projection.
    geometry.setDrawRange(start, first - start)
    arena.add(tableQuad)
    renderer.render(scene, cam)
    return true
  } finally {
    for (const hand of occludedCards) hand.visible = true
    occludedCards.length = 0
    renderer.autoClear = autoClear
    tableQuad.removeFromParent()
    geometry.setDrawRange(start, count)
    renderer.setClearColor(tableClear, alpha)
  }
}
// A lit window two rooms away can fall between sample centres. Resolve
// only the second doorway's footprint, including its reveal. These meshes
// are prelit flat-colour proxies, so an RGBA8 target is sufficient.
let doorLens, doorPlate, doorResolve
const doorRay = new T.Vector4()
function lightThroughDoors() {
  if (!oldRoom || !distant.size || plate.samples) return
  const cap = globalThis.navigator?.deviceMemory <= 2 ? 384 : 640
  const { width: w, height: h } = plate
  // Use plan order so network completion order cannot select a different door.
  for (const far of rooms) {
    const mesh = distant.get(far.id)
    if (!mesh?.visible) continue
    const du = far.u - oldRoom.u,
      dv = far.v - oldRoom.v
    if (Math.abs(du) + Math.abs(dv) !== 2 || (du && dv)) continue
    const x = far.x - 6 * du,
      z = far.z - 6 * dv
    const y = level(x, z)
    const rx = du ? 0.5 : 2.85,
      rz = dv ? 0.5 : 2.85
    const { left, bottom, right, top } = pixelBounds(
      w,
      h,
      x - rx,
      y - 0.4,
      z - rz,
      x + rx,
      y + 5.6,
      z + rz,
    )
    const width = right - left,
      height = top - bottom
    const occupied = (Math.max(width, height) * 4) / cap
    if (width < 2 || height < 2 || occupied >= 1) continue
    if (!doorPlate) {
      doorLens = new T.PerspectiveCamera()
      doorPlate = new T.WebGLRenderTarget(cap, cap)
      doorResolve = new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        uniforms: {
          image: { value: doorPlate.texture },
          region: { value: doorRay },
          weight: { value: 1 },
        },
        vertexShader: `varying vec3 paint;
          void main(){
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            paint=color;
          }`,
        fragmentShader: `uniform sampler2D image;
          uniform vec4 region;
          uniform float weight;
          varying vec3 paint;
          void main(){
            vec2 p=floor(gl_FragCoord.xy)+.5-region.xy;
            vec3 c=paint;
            if(min(p.x,p.y)>0. && all(lessThan(p,region.zw))){
              // Each bilinear tap integrates a square of four rays.
              vec2 pixel=1./vec2(textureSize(image,0));
              vec2 q=4.*p*pixel;
              vec2 r=pixel*vec2(-1.,1.);
              vec3 mean=textureLod(image,q+pixel,0.).rgb + textureLod(image,q-pixel,0.).rgb
                       +textureLod(image,q+r,0.).rgb + textureLod(image,q-r,0.).rgb;
              c=mix(c,.25*mean,weight);
            }
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      })
    }
    cropLens(doorLens, doorRay.set(left / w, bottom / h, width / w, height / h))
    doorPlate.viewport.set(0, 0, 4 * width, 4 * height)
    doorPlate.scissor.copy(doorPlate.viewport)
    doorPlate.scissorTest = true
    renderer.setRenderTarget(doorPlate)
    // A third doorway can expose narrow bars behind the second.
    // Resolve all visible rooms along the same axis in one depth buffer.
    const layers = [mesh]
    const autoClear = renderer.autoClear
    try {
      renderer.render(mesh, doorLens)
      renderer.autoClear = false
      for (const next of rooms) {
        // Require a collinear step beyond this opening, never a side hall.
        const dx = next.u - far.u,
          dz = next.v - far.v
        if (dx * dv !== dz * du || dx * du + dz * dv <= 0) continue
        const behind = distant.get(next.id)
        if (!behind?.visible) continue
        renderer.render(behind, doorLens)
        layers.push(behind)
      }
    } finally {
      renderer.autoClear = autoClear
    }
    doorRay.set(left, bottom, width, height)
    doorResolve.uniforms.weight.value = 1 - T.MathUtils.smoothstep(occupied, 0.74, 1)
    for (const layer of layers) layer.material = doorResolve
    return layers
  }
}

function photograph(enabled) {
  if (!enabled) {
    renderer.render(scene, cam)
    composeActors(false)
    return
  }
  if (!plate) {
    const hdr =
      !!renderer.extensions.has('EXT_color_buffer_float') &&
      !(navigator.deviceMemory && navigator.deviceMemory <= 2)
    plate = new T.WebGLRenderTarget(2, 2, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType),
      colorSpace: hdr ? T.LinearSRGBColorSpace : T.SRGBColorSpace,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      samples: quality === 'print' || (software && quality !== 'fine') ? 0 : 4,
    })
    postMaterial = new T.ShaderMaterial({
      uniforms: {
        hdr: { value: +hdr },
        beauty: { value: plate.texture },
        depth: { value: plate.depthTexture },
        size: viewport,
        apertureSun: { value: new T.Vector3() },
      },
      depthWrite: false,
      depthTest: false,
      // Meter at the four film corners. The same exposure reaches
      // every pixel, without a GPU readback or per-fragment fetches.
      vertexShader: `
   uniform sampler2D beauty;
   uniform vec2 size;
   uniform float hdr;
   varying float exposure;
   varying vec2 st;
   void main(){
     st=uv;
     gl_Position=vec4(position.xy,0.,1.);
     exposure=1.;
     if(hdr>.5){
       // A non-power-of-two mip pyramid can put a bright source on
       // one side of the final 1x1 sample. Average broad overlapping
       // fields in normalized coordinates and retain the centre meter.
       vec3 avg=vec3(0.);
       float radius=max(0.,log2(size.y/2.5));
       for(int y=0;y<8;y++)for(int x=0;x<8;x++){
         vec2 p=(vec2(float(x),float(y))+.5)/8.;
         avg+=textureLod(beauty,p,radius).rgb;
       }
       vec3 mid=textureLod(beauty,vec2(.5),max(0.,log2(size.y)-2.2)).rgb;
       vec3 measured=max(vec3(.01),mix(avg/64.,mid,.21));
       float level=dot(measured,vec3(.24,.62,.14));
       exposure=clamp(pow(.155/max(level,.025),.142),.866,1.214);
     }
   }`,
      fragmentShader: `
   varying vec2 st;
   varying float exposure;
   uniform sampler2D beauty,depth;
   uniform float hdr;
   ${finishCurve}
   uniform vec2 size;
   uniform vec3 apertureSun;
   float z(vec2 coord){
     float v=texture2D(depth,coord).x;
     return (95.*.045)/(95.-v*(95.-.045));
   }
   float luma(vec3 c){return dot(c,vec3(.24,.62,.14));}
   void main(){
     vec2 px=1./size;
     float center=z(st);
     float radius=clamp(.107*size.y/center,3.,37.);
     vec2 dir=vec2(.953,.304);
     float occlusion=0.;
     for(int i=0;i<8;i++){
       vec2 delta=dir*px*radius*((float(i)+.87)*.124);
       float a=center-z(st+delta);
       float b=center-z(st-delta);
       float limit=.17+.046*float(i);
       // Opposing directions cancel slopes on flat surfaces.
       float weight=1.-smoothstep(limit*.5,limit,max(abs(a),abs(b)));
       occlusion+=weight*smoothstep(.002+.00032*center,.036+.007*float(i),a+b);
       dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
     }
     vec3 c=texture2D(beauty,st).rgb;
     vec3 w=texture2D(beauty,st-vec2(px.x,0.)).rgb;
     vec3 e=texture2D(beauty,st+vec2(px.x,0.)).rgb;
     vec3 n=texture2D(beauty,st+vec2(0.,px.y)).rgb;
     vec3 s=texture2D(beauty,st-vec2(0.,px.y)).rgb;
     vec2 edge=vec2(luma(e-w),luma(n-s));
     float power=length(edge);
     vec2 along=vec2(-edge.y,edge.x)/(power+.00001)*px*.64;
     // Stay on the sensor grid through a corner. The direction of the
     // edge can jump over a single pixel and would select a coarser mip.
     vec3 soft=(textureLod(beauty,st+along,0.).rgb+textureLod(beauty,st-along,0.).rgb)*.5;
     c=mix(c,soft,smoothstep(.03,.16,power)*.54);
     c*=1.-min(.46,occlusion*.081);
     vec3 bleed=texture2D(beauty,st,3.6).rgb;
     if(hdr>.5){
       vec3 halo=texture2D(beauty,st,5.6).rgb;
       c+=.13*max(bleed-.53,vec3(0.))+.074*max(halo-.45,vec3(0.));
       c=displayLight(c*exposure);
     }else c+=max(vec3(0.),bleed-.28)*.14;
     // Light optical falloff across the outside of the field. Keep
     // projected player labels out of this transform.
     vec2 radiusUV=st*2.-1.;
     float corners=smoothstep(.28,2.,dot(radiusUV,radiusUV));
     c=pow(max(vec3(.00008),c),vec3(1.036,1.03,1.017))*1.069*(1.-.178*corners);
     if(apertureSun.z>.002){
       // Trace towards the sky opening in the same direction used for the
       // frame's direct sun and shadow map. Piers and trusses interrupt it.
       vec2 ray=apertureSun.xy-st;
       float d2=dot(ray,ray);
       float energy=0.;
       // Fixed midpoint taps keep thin roof openings steady during a pan.
       for(int j=0;j<12;j++){
          vec2 q=st+ray*(.17+.067*(float(j)+.5));
          float clear=step(.999995,texture2D(depth,clamp(q,vec2(.001),vec2(.999))).x);
          energy+=clear;
       }
       float light=energy*apertureSun.z*exp(-3.6*d2)*smoothstep(.2,3.8,center);
       c+=vec3(.0094,.006,.0036)*light*(1.-.76*min(c,vec3(1.)));
     }
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
   }`,
    })
    backdrop = new T.WebGLRenderTarget(2, 2, { colorSpace: T.SRGBColorSpace, depthBuffer: false })
    compositor = new T.ShaderMaterial({
      uniforms: {
        image: { value: backdrop.texture },
        sceneDepth: { value: plate.depthTexture },
      },
      depthFunc: T.AlwaysDepth,
      depthWrite: true,
      depthTest: true,
      vertexShader: screenVertex,
      fragmentShader: `uniform sampler2D image,sceneDepth;
      varying vec2 st;
      void main(){
        gl_FragDepth=texture2D(sceneDepth,st).r;
        gl_FragColor=texture2D(image,st);
        #include <colorspace_fragment>
      }`,
    })
  }
  renderer.getDrawingBufferSize(viewport.value)
  const samples = quality === 'print' || (software && quality !== 'fine') ? 0 : 4
  if (plate.samples !== samples) {
    plate.dispose()
    plate.samples = samples
  }
  plate.setSize(viewport.value.x, viewport.value.y)
  rawLight.value = +(plate.texture.type === T.HalfFloatType)
  let vista
  try {
    vista = lightThroughDoors()
    if (!photographTable()) {
      renderer.setRenderTarget(plate)
      renderer.render(scene, cam)
    }
  } catch (error) {
    renderer.setRenderTarget(null)
    throw error
  } finally {
    if (vista) for (const layer of vista) layer.material = distantMaterial
    rawLight.value = 0
  }
  const light = postMaterial.uniforms.apertureSun.value
  light.set(-0.53, 0.83, -0.84).transformDirection(cam.matrixWorldInverse)
  const outdoors = oldRoom?.id === 'promenade',
    glass = oldRoom?.id === 'orangery'
  if ((outdoors || glass) && light.z < -0.18) {
    light.applyMatrix4(cam.projectionMatrix)
    const penumbra = T.MathUtils.smoothstep(Math.max(Math.abs(light.x), Math.abs(light.y)), 0.93, 1.18)
    light.set(0.5 + 0.5 * light.x, 0.5 + 0.5 * light.y, (1 - penumbra) * (outdoors ? 1 : 0.74))
  } else light.set(0, 0, 0)
  backdrop.setSize(viewport.value.x, viewport.value.y)
  try {
    renderer.setRenderTarget(backdrop)
    displayPass(postMaterial)
  } finally {
    renderer.setRenderTarget(null)
  }
  composeActors(true)
}

let localLife,
  nowInHouse = Date.now,
  photoPending
export function captureRoom(done) {
  if (photoPending || !renderer || quality === 'rooms') return done(null)
  const timer = setTimeout(() => {
    photoPending = null
    done(null)
  }, 15000)
  photoPending = () => {
    clearTimeout(timer)
    photoPending = null
    renderer.domElement.toBlob(done, 'image/jpeg', 0.965)
  }
  renderVersion++
}
export function init(canvas, hooks, device = {}) {
  software = !!device.software
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: !software,
    powerPreference: 'high-performance',
  })
  const drawHands = createHands(T),
    palmLight = new Float32Array(3),
    palmDirection = new Float32Array(3)
  let handFrame = ''
  let castDirty = false
  nowInHouse = hooks.clock || Date.now
  renderer.info.autoReset = false
  materials()
  const castLight = readAsset('/materials/cast-ao.bin', 7000).catch(() => null)
  scene = new T.Scene()
  cast = new T.Scene()
  updateEmbers = createEmbers(T, cast)
  scene.background = new T.Color(0x180f0d)
  let outlook,
    activeFields,
    watchDeadline = 0
  function surroundings(r) {
    if (!r) return
    const open = hooks.open()
    // Only Performance replaces nearby rooms with distant meshes during travel.
    const quick = quality === 'speed'
    const key = r.id + Number(open) + Number(quick)
    if (outlook === key) return
    outlook = key
    // Start as soon as admission identifies the room, even while the
    // furniture kit is downloading. Don't flash Room view on a cache hit.
    watchDeadline = watchFor(r) ? performance.now() + 1150 : 0
    const cells = lightRooms(r).map((nearby) =>
      loadProbes(nearby.id).then((ok) => {
        if (ok) castDirty = true
      }),
    )
    // Fetch all approach directions. Only a currently visible opening
    // can hold the first frame or invalidate a completed photograph.
    for (const id of sightlines(r, open, quick))
      if (!distant.has(id))
        loadVistas(id).finally(() => {
          if (missingViews.delete(id) && distant.has(id)) renderVersion++
        })
    if (!activeFields) pendingMaps++
    activeFields = cells
    Promise.all(cells).finally(() => {
      if (activeFields !== cells) return
      activeFields = null
      pendingMaps--
    })
  }
  // Begin the scans and sightlines before painting the procedural textures.
  // Until admission, the default camera may be in an entirely different room.
  if (!hooks.life || hooks.life()) surroundings(roomAt(me.x, me.z))
  tex = textures(hooks.catalog)
  hooks.readyTitles?.then(() => {
    tex?.relabel()
    renderVersion++
  })
  cam = new T.PerspectiveCamera(65, innerWidth / innerHeight, 0.045, 95)
  function resize() {
    cam.aspect = innerWidth / innerHeight
    cam.fov = cam.aspect < 0.9 ? 78 : 65
    cam.updateProjectionMatrix()
    renderVersion++
  }
  resize()
  window.addEventListener('resize', resize)
  // Start control, socket sync and the fallback independently of the mesh
  // requests. A stalled download cannot hold a seat or a sealed choice.
  let waitingForKit = true
  const grace = device.grace ?? performance.now() + 1150
  workshopReady.then(() => {
    company = createCompany(
      T,
      kit,
      scans,
      sunlight,
      cast,
      figures,
      level,
      roomAt,
      placeById,
      hooks.visitorStep,
      sampleRoomLight,
      probeDirection,
      hooks.residentCue,
      houseTime,
    )
    // Include the guests' own shading in the first draw. Loading it after
    // the room can otherwise change a stationary guest's face in one frame.
    pendingMaps++
    castLight
      .then((buffer) => {
        if (buffer && company.light(buffer)) castDirty = true
      })
      .catch(() => {})
      .finally(() => pendingMaps--)
    for (const [i, r] of residents.entries()) {
      const g = company.actor(r.id, i)
      g.position.set(r.x, level(r.x, r.z), r.z)
      g.rotation.y = r.yaw
    }
    for (const [i, lane] of strolls.entries()) company.actor('visitor-' + i, i + 1, null, lane)
    people(waitingGuests)
    waitingGuests = []
    waitingForKit = false
    renderVersion++
  })
  const cssSize = new T.Vector2()
  let view = '',
    last = '',
    previousCast = '',
    eyePoint = '',
    previousYaw = 0,
    previousPitch = 0,
    fastUntil = 0,
    pressure = 0,
    backoffUntil = 0,
    settle = 0,
    idle = 0,
    lost = false
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    lost = true
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    renderVersion++
  })

  // Fold the first wave of image decodes into a single room capture.
  let boot = 0,
    transfer = false,
    prepared = '',
    fallback = device.fromRooms
  const transferGrace = 450
  bindNavigation({
    rise: hooks.rise,
    prepare,
    seat: seatTransition,
    relocate(destination) {
      leavePortrait()
      shift = null
      // A direct jump can put the viewer in a room whose materials and
      // light field have never been loaded. Present that room together.
      if (last && destination !== oldRoom) {
        transfer = true
        hooks.leavingRoom?.()
        boot = performance.now()
        prepared = ''
      }
    },
  })
  function showRooms(loading) {
    if (fallback) return
    fallback = true
    view = last = prepared = ''
    inMotion = false
    settle = 0
    hooks.roomMode(true, false, loading)
  }
  function frame(now) {
    if (!fallback && waitingForKit && !lost && quality !== 'rooms' && now < grace) {
      requestAnimationFrame(frame)
      return
    }
    const roomsOnly =
      lost ||
      quality === 'rooms' ||
      waitingForKit ||
      (!!fallback && hooks.paused() && !hooks.restoreSeat?.())
    const dt = Math.max(0, (now - prev) * 0.001)
    prev = now
    if (roomsOnly) {
      showRooms(waitingForKit)
      advance(dt, hooks.free(), hooks.open())
      hooks.paint(now, roomAt(me.x, me.z))
      requestAnimationFrame(frame)
      return
    }
    localLife = hooks.life?.()
    if (!localLife && hooks.life) {
      requestAnimationFrame(frame)
      return
    }
    stageOpponent(hooks.opponent?.())
    step(dt, hooks.free(), hooks.open())
    surroundings(oldRoom)
    // Build the real mechanism and its matching irradiance together. Keep
    // the same usable Room controls as a delayed main kit on direct entry.
    if (watchDeadline && !watchSettled) {
      const until = last && transfer ? boot + transferGrace : last ? watchDeadline : grace
      if (performance.now() >= until) showRooms(true)
      if (fallback) hooks.paint(now, oldRoom)
      requestAnimationFrame(frame)
      return
    }
    const pose = [
      cam.position.x,
      cam.position.z,
      shift ? cam.position.y : 0,
      cam.rotation.y,
      cam.rotation.x,
    ].join(',')
    const paused = hooks.paused()
    if (!last || (transfer && !paused)) {
      // Room controls remain usable while the first capture is being built.
      // A guest can travel or take a seat before the original room is ready.
      const key = [pose, hooks.open(), innerWidth, innerHeight, quality].join(',')
      if (key !== prepared) {
        visibleRooms(oldRoom, hooks.open())
        prepared = key
        boot ||= performance.now()
      }
      if (waitingForView()) {
        if (performance.now() - boot >= (transfer ? transferGrace : 1600)) showRooms(true)
        if (fallback) hooks.paint(now, oldRoom)
        requestAnimationFrame(frame)
        return
      }
      transfer = false
    }
    syncTime(nowInHouse())
    const viewpoint = [cam.position.x, cam.position.y, cam.position.z].join(',')
    const environment = [
      hooks.open(),
      renderVersion,
      innerWidth,
      innerHeight,
      devicePixelRatio,
      quality,
    ].join(',')
    const next = pose + ',' + environment
    const moving = !!view && pose !== view
    // A large look delta is likely to exhaust a 1.45x overscan in one
    // frame. Keep the genuine motion view in that case. Cache small pans.
    const turn = Math.hypot(me.yaw - previousYaw, me.pitch - previousPitch)
    previousYaw = me.yaw
    previousPitch = me.pitch
    if (turn > 0.145) fastUntil = now + 125
    // Budget idle animation after sustained pressure. Changing the buffer or
    // swapping lighting while turning made even stationary edges pulse.
    if (moving && !paused && quality === 'auto' && !software) {
      pressure = dt > 0.043 ? pressure + 1 : 0
      if (pressure >= 3) backoffUntil = now + 1900
    } else pressure = 0
    const adaptive = quality === 'auto' && !software && now < backoffUntil
    const guests = paused
      ? previousCast
      : [...figures.values()]
          .filter((f) => f.person && f.g.visible)
          .map(({ g, body, activity }) => [
            activity,
            g.id,
            g.position.x.toFixed(3),
            g.position.z.toFixed(3),
            g.rotation.y,
            body.material.uniforms.stride.value,
          ])
          .join(',')
    const castMoved = guests !== previousCast
    const handNow = nowInHouse()
    const motion = localLife?.motion
    const gesture = motion && motion.at + 2250 > handNow ? motion : null
    const handKey = [
      localLife?.color,
      localLife?.holding,
      gesture?.id,
      gesture?.at,
      hooks.inGame?.(),
    ].join()
    const recapture = next !== last || (settle && now >= settle)
    const water = waterFeature?.fountain.visible && oldRoom.id === 'promenade'
    const animate =
      !paused &&
      (!software ||
        water ||
        oldRoom.style === 'wing' ||
        [...figures.values()].some((f) => f.g.visible && !f.person)) &&
      !reduced.matches &&
      quality !== 'speed' &&
      now >= idle
    if (
      (!paused || !last) &&
      (recapture ||
        castMoved ||
        castDirty ||
        animate ||
        handFrame !== handKey ||
        (gesture && !reduced.matches && now >= idle))
    ) {
      renderer.info.reset()
      if (recapture || inMotion || quality === 'speed') {
        // Only Performance opts in to lower detail and reprojected turns.
        if (quality !== 'speed' || paused) settle = 0
        else if (moving) settle = now + 145
        else if (now >= settle) settle = 0
        inMotion = !!settle
        const pan = inMotion && eyePoint === viewpoint && now >= fastUntil
        const ratio = inMotion
          ? Math.min(528 / innerWidth, 1, Math.sqrt(178000 / (innerWidth * innerHeight)))
          : Math.min(
              devicePixelRatio,
              quality === 'print' ? 3 : quality === 'fine' ? 2 : 1.55,
              (quality === 'print' ? 3840 : quality === 'fine' ? 2560 : 2048) / innerWidth,
              Math.sqrt(
                (quality === 'print' ? 8294400 : quality === 'fine' ? 4300000 : 2900000) /
                  (innerWidth * innerHeight),
              ),
            )
        const size = renderer.getSize(cssSize)
        if (renderer.getPixelRatio() !== ratio || size.x !== innerWidth || size.y !== innerHeight)
          renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio)
        if (pan) panView(viewpoint + '/' + environment, hooks.open())
        else {
          lensKey = ''
          visibleRooms(oldRoom, hooks.open())
          reflectedWorld(!inMotion && quality !== 'speed')
          photograph(!inMotion && quality !== 'speed')
        }
        eyePoint = viewpoint
        last = next
        view = pose
      } else composeActors(true)
      if (photoPending && !settle) photoPending()
      if (!studioPose && !hooks.inGame?.() && (gesture || localLife?.holding)) {
        drawHands(
          renderer,
          cam,
          castSeconds,
          {
            ...guestStyles[localLife.color],
            light: sampleRoomLight(
              cam.position.x,
              cam.position.y - 0.28,
              cam.position.z,
              oldRoom,
              palmLight,
            ),
            direction: probeDirection(
              cam.position.x,
              cam.position.y - 0.28,
              cam.position.z,
              oldRoom,
              palmDirection,
            ),
            holding: localLife.holding,
            motion: gesture,
            now: handNow,
            rest: localLife.rest,
          },
          reduced.matches,
          inMotion,
        )
      }
      castDirty = false
      handFrame = handKey
      previousCast = guests
      idle = now + (software ? (quality === 'print' ? 380 : water ? 108 : 145) : adaptive ? 60 : 42)
    }
    // Swap the backplate and controls in the same paint as the complete
    // world. Revealing the canvas before its first draw exposes an empty frame.
    if (fallback !== false) {
      fallback = false
      hooks.roomMode(false, false, false)
    }
    hooks.paint(now, roomAt(me.x, me.z), pose, cam.rotation.y, castMoved)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
