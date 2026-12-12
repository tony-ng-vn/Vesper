// Both water surfaces are coplanar. One clipped camera sees the opaque
// architecture and glass, while the moving streams stay in the actor pass.
export function basinWater(T, texture, time, environment) {
  const pools = []
  const eye = new T.Vector3()
  const capture = new T.Matrix4()
  const inverse = new T.Matrix4()
  const uniform = {
    sky: { value: texture },
    time,
    basinColor: { value: null },
    basinDepth: { value: null },
    basinMatrix: { value: capture },
    basinInverse: { value: inverse },
    basinEye: { value: eye },
    basinReady: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms: uniform,
    vertexShader: `
      varying vec3 p;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: environment + surface,
  })
  const camera = new T.PerspectiveCamera()
  const frustum = new T.Frustum()
  const projection = new T.Matrix4()
  const crop = new T.Matrix4()
  const corner = new T.Vector4()
  const clip = new T.Vector4()
  const plane = new T.Plane()
  const bounds = new T.Box3()
  const last = new T.Matrix4()
  let target,
    version = -1

  function reflect(renderer, scene, viewer, software) {
    const height = pools[0].position.y
    if (viewer.position.y < height + 0.04) return false
    viewer.updateMatrixWorld()
    projection.multiplyMatrices(viewer.projectionMatrix, viewer.matrixWorldInverse)
    if (uniform.basinReady.value && version === texture.version && projection.equals(last)) return false
    camera.copy(viewer, false)
    camera.position.y = 2 * height - viewer.position.y
    camera.rotation.set(-viewer.rotation.x, viewer.rotation.y, -viewer.rotation.z, 'YXZ')
    camera.updateMatrixWorld()
    const lens = camera.projectionMatrix
    crop.multiplyMatrices(lens, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(crop)

    // Crop the reflected view to the union of the two visible disks. This
    // prevents a shallow foreground pool using only a few rows of texels.
    let left = 1,
      right = -1,
      bottom = 1,
      top = -1
    for (const pool of pools) {
      const { x, y, z } = pool.position,
        r = pool.geometry.parameters.radius
      bounds.min.set(x - r, y, z - r)
      bounds.max.set(x + r, y, z + r)
      if (!frustum.intersectsBox(bounds)) continue
      for (let i = 0; i < 4; i++) {
        corner.set(x + (i & 1 ? r : -r), y, z + (i & 2 ? r : -r), 1).applyMatrix4(crop)
        if (corner.w <= 0.05) {
          left = bottom = -1
          right = top = 1
          break
        }
        const u = corner.x / corner.w,
          v = corner.y / corner.w
        left = Math.min(left, u)
        right = Math.max(right, u)
        bottom = Math.min(bottom, v)
        top = Math.max(top, v)
      }
    }
    if (right <= left || top <= bottom) return false
    // Leave enough overscan for disturbed rays along the rim and at nozzles.
    left = Math.max(-1, left) - 0.12
    right = Math.min(1, right) + 0.12
    bottom = Math.max(-1, bottom) - 0.12
    top = Math.min(1, top) + 0.12
    const w = right - left,
      h = top - bottom
    crop.set(2 / w, 0, 0, -(right + left) / w, 0, 2 / h, 0, -(top + bottom) / h, 0, 0, 1, 0, 0, 0, 0, 1)
    lens.premultiply(crop)

    // Make the water plane the oblique near plane. Without this, a camera
    // below the paving mostly sees the undersides of the stone basins.
    plane.normal.set(0, 1, 0)
    plane.constant = -height - 0.001
    plane.applyMatrix4(camera.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    camera.projectionMatrixInverse.copy(lens).invert()
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse)
    const dot = clip.dot(corner)
    if (dot <= 1e-5) return false
    clip.multiplyScalar(2 / dot)
    const a = lens.elements
    a[2] = clip.x - a[3]
    a[6] = clip.y - a[7]
    a[10] = clip.z - a[11]
    a[14] = clip.w - a[15]
    camera.projectionMatrixInverse.copy(lens).invert()

    if (!target) {
      const width = software ? 336 : 512,
        height = software ? 144 : 224
      target = new T.WebGLRenderTarget(width, height, {
        depthTexture: new T.DepthTexture(width, height, T.UnsignedIntType),
        minFilter: T.LinearMipmapLinearFilter,
        generateMipmaps: true,
      })
      target.texture.name = 'Garden · water reflection'
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        uniform.basinReady.value = 0
      })
    }
    const previous = renderer.getRenderTarget()
    uniform.basinReady.value = 0
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(previous)
    }
    capture.multiplyMatrices(lens, camera.matrixWorldInverse)
    inverse.copy(capture).invert()
    eye.copy(viewer.position)
    uniform.basinColor.value = target.texture
    uniform.basinDepth.value = target.depthTexture
    uniform.basinReady.value = 1
    last.copy(projection)
    version = texture.version
    return true
  }
  return { pools, material, reflect }
}

const surface = `
  varying vec3 p;
  uniform float time, basinReady;
  uniform mat4 basinMatrix,basinInverse;
  uniform vec3 basinEye;
  uniform sampler2D basinColor;
  uniform highp sampler2D basinDepth;

  // Suppress unresolved waves at grazing angles. The slope of a height
  // field perturbs the normal, so the reflected light moves with the wave.
  float wave(float phase,float rate){
    return cos(phase-rate*time)*(1.-smoothstep(1.15,3.12,fwidth(phase)));
  }

  // Unpolarised dielectric Fresnel for an air to water boundary.
  float waterFresnel(float c){
    const float n=1.333;
    float t=sqrt(1.-(1.-c*c)/(n*n));
    vec2 a=vec2(c,n*c), b=vec2(n*t,t);
    vec2 f=(a-b)/(a+b);
    return .5*dot(f,f);
  }

  void main(){
    vec2 st=p.xz-vec2(sign(p.x)*5.85,71.4);
    float radius=length(st);
    vec2 radial=st/max(.001,radius);
    float angle=atan(st.y,st.x);
    float nozzle=floor(angle*2.228169+.5)*.44879895;
    vec2 delta=st-1.41*vec2(cos(nozzle),sin(nozzle));
    float r=length(delta);
    float impact=wave(67.*r+nozzle*2.,11.2);
    float ring=wave(31.*(radius-1.41),7.2);
    float bend=sin(4.8*st.y+2.8*st.x-1.8*time);
    float breeze=wave(dot(st,vec2(8.1,5.6))+.89*bend,4.15);
    float crest=wave(dot(st,vec2(-11.3,18.8))-.72*bend,6.11);
    float fine=wave(dot(st,vec2(33.2,12.4)),8.42);
    vec2 slope=vec2(.008,.0056)*breeze+vec2(-.0046,.0076)*crest+vec2(.0035,.0013)*fine;
    slope+=radial*(.0065*ring+.004*wave(19.*radius,5.03));
    slope+=delta/max(r,.02)*impact*.067*(1.-smoothstep(.025,.302,r));
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 dir=normalize(p-cameraPosition);
    float cosine=clamp(dot(-dir,normal),0.,1.);
    vec3 ray=reflect(dir,normal);
    vec3 reflected=atmosphere(ray);
    float openSun=1.;
    float trust=basinReady*(1.-smoothstep(.08,.92,distance(cameraPosition,basinEye)));
    if(trust>.001){
      vec4 planePoint=basinMatrix*vec4(p,1.);
      vec2 flatNdc=planePoint.xy/max(.001,planePoint.w);
      float depth=texture2D(basinDepth,flatNdc*.5+.5).r;
      // Unproject the first reflected object. A nearby plinth has a much
      // shorter lever arm for wave distortion than the distant glass nave.
      vec4 hit=basinInverse*vec4(flatNdc,depth*2.-1.,1.);
      float path=depth>=.999999?80.:min(80.,distance(p,hit.xyz/max(.00001,hit.w)));
      float eye=distance(cameraPosition,p);
      vec3 jump=(ray-vec3(dir.x,-dir.y,dir.z))*(eye*path/(eye+path));
      vec4 perturbed=basinMatrix*vec4(p+jump,1.);
      vec2 uv=perturbed.xy/max(.001,perturbed.w)*.5+.5;
      vec2 edge=min(uv,1.-uv);
      float visible=trust*smoothstep(0.,.04,min(edge.x,edge.y))*step(.01,perturbed.w);
      vec3 captured=texture2D(basinColor,uv,.18).rgb;
      reflected=mix(reflected,captured,visible);
      openSun=mix(1.,step(.999999,texture2D(basinDepth,uv).r),visible);
    }
    float sun=pow(max(dot(ray,normalize(vec3(-.53,.83,-.84))),0.),620.);
    reflected+=vec3(1.,.89,.66)*openSun*sun*4.75;

    // A shallow blue-green bed, darkened at the rim and pedestal. The
    // crossing caustics use the same phase field as the surface normal.
    float shade=(.53+.47*smoothstep(.67,.99,radius))*(1.-.38*smoothstep(1.75,1.965,radius));
    vec3 bed=vec3(.022,.111,.118)*shade;
    float focus=(1.-abs(breeze-crest)*.5)*(1.-.25*ring-.12*fine);
    bed+=vec3(.03,.045,.034)*shade*pow(max(0.,focus),6.);
    vec3 water=mix(bed,reflected,waterFresnel(cosine));
    float foam=(.74+.26*impact)*(1.-smoothstep(.008,.143,r));
    foam+=.058*(1.+impact)*(1.-smoothstep(.085,.304,r));
    foam+=.039*(1.-smoothstep(.0,.16,abs(radius-1.41)));
    gl_FragColor=vec4(mix(water,vec3(.57,.63,.62),foam*.65),1.);
    #include <colorspace_fragment>
  }`
