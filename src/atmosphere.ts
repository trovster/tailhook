import * as T from 'three'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { sunshine } from './environment'

// Resolve short-range ambient occlusion and atmospheric perspective from the beauty pass depth.
// Reconstruct camera-space positions before comparing depths, so thin wing edges don't make dark halos.
export function atmosphere(camera: T.PerspectiveCamera, field: T.Texture) {
  return new ShaderPass(
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        tDiffuse: { value: null },
        depth: { value: null },
        field: { value: field },
        world: { value: camera.matrixWorld },
        inverse: { value: camera.projectionMatrixInverse },
        sun: { value: sunshine },
        weather: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: `varying vec2 tex;
      void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 tex;
      uniform sampler2D tDiffuse,depth,field;
      uniform vec3 sun;
      uniform mat4 world,inverse;
      uniform float weather,time;
      vec3 viewAt(vec2 uv){
        float d=texture2D(depth,uv).r;
        vec4 v=inverse*vec4(uv*2.-1.,d*2.-1.,1.);
        return v.xyz/v.w;
      }
      float visibility(vec3 p){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        if(p.z < -1000.)return 1.;
        vec2 scale=1./vec2(inverse[0][0],inverse[1][1]);
        float radius=clamp(-p.z*.046,.24,7.);
        float blocked=0.;
        for(int j=0;j<12;j++){
          float t=(float(j)+.5)/12.;
          float a=2.39996*float(j);
          vec2 uv=tex+vec2(cos(a),sin(a))*scale*(.1+.9*t*t)*radius/(-p.z*2.);
          vec3 diff=viewAt(uv)-p;
          float range=max(length(diff),.0001);
          blocked+=max(dot(n,diff/range)-.083,0.)*(1.-smoothstep(radius*.33,radius,range));
        }
        return 1.-clamp(blocked*.17,0.,.55);
      }
      void main(){
        vec3 p=viewAt(tex);
        vec3 c=texture2D(tDiffuse,tex).rgb*visibility(p);
        vec3 dir=mat3(world)*normalize(p);
        float dist=min(length(p),4100.);
        float phase=pow(max(dot(dir,sun),0.),8.);
        vec3 origin=world[3].xyz;
        float density=0.,glow=0.;
        // March the low marine layer and sample the cloud field along each solar path.
        for(int i=0;i<6;i++){
          vec3 point=origin+dir*dist*((float(i)+.5)/6.);
          float fog=exp(-max(point.y,0.)*.007);
          vec2 cloud=(point.xz+sun.xz*(810.-point.y)/sun.y)*.00019+time*.0005;
          float light=smoothstep(.32,.71,texture2D(field,cloud).a);
          density+=fog;
          glow+=light*fog;
        }
        float veil=1.-exp(-density*dist*(.000003+weather*.000011));
        c=mix(c,vec3(.42,.58,.7)+phase*vec3(.6,.36,.18),veil);
        c+=vec3(1.,.76,.44)*glow*phase*dist*.000015;
        c=mix(c,vec3(dot(c,vec3(.21,.72,.07)))*vec3(.61,.78,.96),weather*.19);
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
}
