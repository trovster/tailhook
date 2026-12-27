import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { random, V } from './model'
import { clamp } from './flight'

export const sunshine = new V(-0.06, 0.52, -0.91).normalize()
const rand = random(5723),
  seed = Float32Array.from({ length: 256 * 256 }, rand)
const smooth = (x: number) => x * x * (3 - 2 * x)
function noise(x: number, y: number, period = 256) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = smooth(x - a),
    v = smooth(y - b)
  const index = (i: number, j: number) => seed[((b + j) & (period - 1)) * 256 + ((a + i) & (period - 1))]
  return (index(0, 0) * (1 - u) + index(1, 0) * u) * (1 - v) + (index(0, 1) * (1 - u) + index(1, 1) * u) * v
}
// Periodic fBm. Pack height gradients, white noise and wave height into one mipmapped tile.
function spectrum() {
  const n = 512,
    h = new Float32Array(n * n),
    data = new Uint8Array(n * n * 4)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let f = 0
      for (let p = 8; p <= 256; p *= 2) f += (noise((p * i) / n, (p * j) / n, p) - 0.5) * Math.pow(8 / p, 0.8)
      h[i + n * j] = f
    }
  const height = (x: number, y: number) => h[(x & 511) + ((y & 511) << 9)]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = (n * y + x) * 4
      data[k] = clamp(128 + 1320 * (height(x + 1, y) - height(x - 1, y)), 0, 255)
      data[k + 1] = clamp(128 + 1320 * (height(x, y + 1) - height(x, y - 1)), 0, 255)
      data[k + 2] = 255 * rand()
      data[k + 3] = clamp(128 + 165 * height(x, y), 0, 255)
    }
  const map = new T.DataTexture(data, n, n)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

// Integrate density and attenuated sunlight through a three-dimensional cloud layer.
// Bake the slowly changing sky into a cube map, shared with the reflection and PBR lighting passes.
function sky(renderer: T.WebGLRenderer, map: T.Texture) {
  const cloud = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { field: { value: map }, sun: { value: sunshine } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D field;
      uniform vec3 sun;
      float volume(vec3 p){
        vec3 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        vec2 uv=(i.xz+vec2(39.,53.)*i.y+f.xz+.5)/512.;
        return mix(texture2DLodEXT(field,uv,0.).b,texture2DLodEXT(field,uv+vec2(39.,53.)/512.,0.).b,f.y);
      }
      float density(vec3 p) {
        vec3 q=p*1.53;
        float d=volume(q)*.54+volume(q*2.13)*.28+volume(q*4.36)*.13+volume(q*9.3)*.05;
        return max(0.,d-.575-.29*pow(abs(p.y-1.49)*2.,2.));
      }
      void main(){
        vec3 d=normalize(ray);
        float a=max(dot(d,sun),0.);
        float y=max(d.y,0.);
        vec3 mist=mix(vec3(.55,.74,.88),vec3(1.12,.83,.59),pow(a,8.));
        vec3 colour=mix(mist,vec3(.018,.18,.49),1.-exp(-10.5*y));
        colour+=vec3(1.,.72,.39)*(.16*pow(a,10.)+.48*pow(a,145.)+8.*pow(a,14500.));
        if(y>.008) {
          float tr=1.;
          vec3 light=vec3(0.);
          float ds=.98/22.;
          float jitter=fract(sin(dot(gl_FragCoord.xy,vec2(41.,289.)))*43758.54);
          for(int i=0;i<22;i++){
            vec3 p=d*((1.+ds*(float(i)+jitter))/y);
            float den=density(p);
            if(den>0.){
              float shadow=den*.3+density(p+sun*.094)*.57+density(p+sun*.226)*.8;
              float lit=exp(-7.4*shadow);
              float opacity=1.-exp(-den*ds*23./y);
              vec3 ambient=mix(vec3(.29,.398,.559),vec3(.66,.75,.84),p.y-1.);
              vec3 direct=vec3(1.,.86,.68)*(lit+pow(a,16.)*.54*exp(-3.*shadow));
              light+=tr*opacity*(ambient+direct);
              tr*=1.-opacity;
              if(tr<.008)break;
            }
          }
          colour=mix(colour,light+tr*colour,smoothstep(.027,.125,y));
        }
        gl_FragColor=vec4(colour,1.);
      }`.replaceAll('texture2DLodEXT', 'textureLod'),
  })
  const cube = new T.WebGLCubeRenderTarget(512, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const sphere = new T.Mesh(new T.SphereGeometry(5, 20, 12), cloud)
  const temp = new T.Scene()
  temp.add(sphere)
  new T.CubeCamera(0.5, 10, cube).update(renderer, temp)
  cloud.dispose()
  sphere.geometry.dispose()
  return cube.texture
}

function ocean(map: T.Texture) {
  const water = new Water(new T.PlaneGeometry(34000, 34000, 1, 1), {
    textureWidth: 640,
    textureHeight: 384,
    waterNormals: map,
    sunDirection: sunshine,
  })
  water.rotation.x = -Math.PI / 2
  const mat = water.material
  mat.uniforms.ship = { value: new T.Vector4() }
  mat.uniforms.swell = { value: 1 }
  mat.uniforms.escorts = { value: [new V(), new V(), new V()] }
  // Use Water's oblique reflection camera and animate waves in world coordinates.
  mat.fragmentShader = `
    uniform sampler2D mirrorSampler,normalSampler;
    uniform float time,swell;
    uniform vec4 ship;
    uniform vec3 escorts[3],eye,sunDirection;
    varying vec4 mirrorCoord,worldPosition;
    vec4 field(vec2 p){return texture2D(normalSampler,p);}
    float froth(vec2 p,float len,float beam,float n){
      float t=p.y+len;
      float x=abs(p.x);
      float bow=smoothstep(-6.,16.,t);
      float front=beam*min(.28,t*.009)+.094*max(0.,t-22.);
      float turbulent=abs(x-front+n*beam*.21);
      float arm=(1.-smoothstep(0.,beam*.18+t*.03+1.,turbulent))*exp(-max(t,0.)*.0017);
      float behind=max(0.,p.y);
      float churn=(1.-smoothstep(beam*.11,beam*.27+behind*.135,x+n*beam*.2))*smoothstep(-20.,2.,p.y);
      return clamp(bow*(arm+churn*exp(-behind*.0027)),0.,1.);
    }
    void main(){
      vec2 p=worldPosition.xz;
      vec3 toEye=eye-worldPosition.xyz;
      float dist=length(toEye);
      vec3 v=toEye/dist;
      vec4 a=field(p*vec2(.004,.008)+time*vec2(.003,.005))-.5;
      vec4 b=field(p.yx*vec2(.021,.012)-time*vec2(.012,.005))-.5;
      vec4 c=field(p*vec2(.062,.094)+time*vec2(.015,.033))-.5;
      vec4 d=field(p.yx*.0017+time*.001)-.5;
      vec2 grad=(a.xy*.59+b.yx*.42+c.xy*.34+d.yx*.24)*swell;
      vec3 normal=normalize(vec3(grad.x,1.,grad.y));
      float horizon=clamp(1.-v.y,0.,1.);
      float fresnel=.024+.43*pow(horizon,5.);
      vec2 offset=clamp(grad*.094,vec2(-.035),vec2(.035));
      vec3 reflected=texture2D(mirrorSampler,mirrorCoord.xy/mirrorCoord.w+offset).rgb;
      vec3 halfVec=normalize(v+sunDirection);
      float spec=clamp(dot(normal,halfVec),0.,1.);
      float h=a.a+.61*b.a+.38*c.a+.63*d.a;
      float n=a.a*.61+b.a*.66+c.a*.6;
      vec2 local=p-ship.xy;
      float wake=froth(local,ship.z,ship.w,n);
      for(int i=0;i<3;i++)wake+=froth(p-escorts[i].xz,130.,27.,n);
      float shallows=smoothstep(-.17,.53,d.a+.45*a.a);
      vec3 deep=mix(vec3(.002,.044,.105),vec3(.002,.151,.212),shallows);
      float scatter=pow(max(dot(-sunDirection,normalize(v-normal*.46)),0.),3.)*smoothstep(-.55,.65,h);
      // Light focusing on the shallow shelf. Two advected wave fronts bend the caustic network.
      vec2 bend=(p+grad*1.8)*.043;
      float fold=field(bend+time*.016).a+field(bend.yx*.81-time*.021).a-1.;
      float caustics=pow(max(0.,1.-abs(fold*7.)),4.)*shallows;
      // Beer attenuation through thinner wave crests, with a forward-scattering lobe.
      float thickness=max(.08,.94-h);
      vec3 through=exp(-vec3(5.5,1.56,1.26)*thickness)*scatter;
      vec3 water=deep*(1.+h*.56)+vec3(.012,.145,.132)*(scatter+.5*caustics+.9*wake)+through*.12;
      float shadow=(1.-smoothstep(ship.w*.22,ship.w*.6,abs(local.x)))*smoothstep(-ship.z-10.,-ship.z+25.,local.y)*(1.-smoothstep(-4.,20.,local.y));
      vec3 col=mix(water,reflected,fresnel*.34)*(1.-.5*shadow);
      col+=vec3(1.,.8,.51)*(pow(spec,1100.)*4.+.35*pow(spec,130.))*(1.-shadow);
      float white=smoothstep(.45,.86,h)*smoothstep(.14,.45,b.a+c.a);
      float foam=clamp(wake*(.44+1.24*n+1.64*c.a)+.57*white,0.,1.);
      col=mix(col,vec3(.63,.84,.91),foam);
      col=mix(col,vec3(.46,.69,.78),1.-exp(-.000000026*dist*dist));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  return water
}
function island(x: number, z: number, radius: number, height: number) {
  const g = new T.PlaneGeometry(2 * radius, 1.21 * radius, 170, 100).rotateX(-Math.PI / 2)
  const pos = g.getAttribute('position'),
    cols = []
  const rock = new T.Color('#625e59'),
    pine = new T.Color('#315547'),
    sand = new T.Color('#c6b695')
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / radius,
      v = (pos.getZ(i) / radius) * 1.68
    let f = 0
    for (let k = 2; k <= 128; k *= 2) f += (Math.abs(noise(x + u * k, z + v * k) - 0.48) * 1.45) / k ** 0.65
    const h = (0.79 - f * 0.77 - 1.12 * Math.pow(u * u + v * v, 0.68)) * height * 0.68
    pos.setY(i, h)
    const c = rock
      .clone()
      .lerp(pine, clamp(1.16 - (h / height) * 1.85 + rand() * 0.36, 0, 1))
      .lerp(sand, clamp((11 - h) / 7, 0, 1))
    cols.push(...c.multiplyScalar(0.6 + 0.5 * rand()).toArray())
  }
  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  g.computeVertexNormals()
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ flatShading: true, vertexColors: true, roughness: 1 }))
  m.position.set(x, 0, z)
  return m
}

export function environment(renderer: T.WebGLRenderer, scene: T.Scene) {
  const map = spectrum()
  scene.background = scene.environment = sky(renderer, map)
  scene.environmentIntensity = 0.58
  scene.fog = new T.FogExp2(0xc6dfe8, 0.00037)
  const water = ocean(map)
  scene.add(water)
  for (const [x, z, r, h] of [
    [-2100, -1190, 1010, 465],
    [-2010, -2350, 1180, 584],
    [1200, -2000, 1060, 535],
    [2050, -940, 890, 650],
    [2460, 750, 820, 560],
    [-2000, 1100, 690, 430],
    [-2750, 220, 1160, 760],
    [365, 3600, 1550, 520],
  ])
    scene.add(island(x, z, r, h))
  const sun = new T.DirectionalLight('#ffe5bf', 3.05)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(2048)
  sun.shadow.normalBias = 0.031
  sun.shadow.bias = -0.00019
  sun.shadow.radius = 3
  scene.add(sun, sun.target, new T.HemisphereLight(0xe0f1ff, 0x8195bf, 0.8))
  return { sun, uniforms: water.material.uniforms }
}
