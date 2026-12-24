import {
  CircleGeometry, Color, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoBlending, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, Texture,
  Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { LOOK, U } from './base'

// The lake. Three layers: the bed seen through moving water, whatever stands in the water (drawn by the scene),
// and the surface, which mirrors a second picture of the world taken from below.

const WAVES = 40
const TILE = 256
const RIP = 512
/** How wide the patch of water is that ripples when something touches it, in metres. */
export const POND = 28

const quad = new PlaneGeometry(2, 2)
const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

/** Three sizes of the same wave pattern, turned against each other so the eye never finds the repeat. */
const SWELL = /* glsl */ `
uniform highp sampler3D uNoise; uniform sampler2D uWave, uRip; uniform vec3 uRipAt; uniform float uTime, uCalm;
const mat2 T1=mat2(.8290,.5592,-.5592,.8290), T2=mat2(.3624,-.9320,.9320,.3624);
float n2(vec2 p){ return textureLod(uNoise,vec3(p/16.,.37),0.).r; }
/** xy: slope of the water, z: how much finer slope this pixel cannot see, w: bend (gathers light on the bed) */
vec4 swell(vec2 p){
  vec4 a=texture2D(uWave,p/6.), b=texture2D(uWave,T1*p/2.3+uTime*.012), c=texture2D(uWave,T2*p/19.-uTime*.004);
  // light breezes roughen the lake in patches and leave the rest like glass
  float air=n2(p*.045+vec2(uTime*.02,0.))*.65+n2(p*.13-vec2(0.,uTime*.03))*.35; air=mix(.30,1.15,smoothstep(.34,.72,air))*uCalm;
  vec3 w=vec3(.80,.55,.75)*air;
  vec2 s=a.xy*w.x+(b.xy*T1)*w.y+(c.xy*T2)*w.z;
  float v=max(a.z-dot(a.xy,a.xy),0.)*w.x*w.x+max(b.z-dot(b.xy,b.xy),0.)*w.y*w.y+max(c.z-dot(c.xy,c.xy),0.)*w.z*w.z;
  vec2 q=(p-uRipAt.xy)/uRipAt.z+.5; vec2 e=min(q,1.-q); float in1=smoothstep(0.,.08,min(e.x,e.y));
  if(in1>0.){ const float t=1./${RIP}.; float hx=texture2D(uRip,q-vec2(t,0.)).r-texture2D(uRip,q+vec2(t,0.)).r, hy=texture2D(uRip,q-vec2(0.,t)).r-texture2D(uRip,q+vec2(0.,t)).r; vec2 r=vec2(hx,hy)*5.; s+=r*in1/sqrt(1.+dot(r,r)*34.); }
  return vec4(s,v,a.w*w.x+b.w*w.y);
}
/** The same without the finest parts, for bending the view of the bed. */
vec2 bend(vec2 p){
  vec4 a=texture2D(uWave,p/6.), b=texture2D(uWave,T1*p/2.3+uTime*.012); vec2 s=a.xy*.5+(b.xy*T1)*.36; vec2 q=(p-uRipAt.xy)/uRipAt.z+.5;
  const float t=1./${RIP}.; float h=texture2D(uRip,q).r; vec2 r=vec2(h-texture2D(uRip,q+vec2(t,0.)).r,h-texture2D(uRip,q+vec2(0.,t)).r)*5.; return s+r/sqrt(1.+dot(r,r)*34.);
}
float depthAt(vec2 p,float n){ float s=-p.y, e=s+5.*sin(p.x*.12+.9)+2.2*sin(p.x*.31+2.); return .40+.62*smoothstep(0.,12.,s)+7.*smoothstep(13.,28.,e)+3.*smoothstep(13.,30.,abs(p.x))+(n-.5)*.38; }
`

export function createWater(renderer: WebGLRenderer) {
  // ------------------------------------------------------------- the wave pattern, drawn fresh every frame
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const k: Vector4[] = []
  const amp: number[] = []
  let sum = 0
  for (let i = 0; i < WAVES; i++) {
    const n = 1 + 21 * Math.pow(i / (WAVES - 1), 1.5) // waves per tile
    const a = 0.5 + (rnd() - 0.5) * (1.5 + n * 0.09)
    const x = Math.round(Math.cos(a) * n)
    const y = Math.round(Math.sin(a) * n) || (x ? 0 : 1)
    const len = Math.hypot(x, y)
    k.push(new Vector4(x, y, Math.sqrt((9.81 * 2 * Math.PI * len) / 6) * 0.72, rnd() * 6.2832))
    const s = Math.pow(len, -0.32) * (0.6 + rnd() * 0.8)
    amp.push(s)
    sum += (s * s) / 2
  }
  const norm = 0.062 / Math.sqrt(sum)
  const waveRT = new WebGLRenderTarget(TILE, TILE, { type: HalfFloatType, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4 })
  const waveMat = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    uniforms: { uTime: U.uTime, uK: { value: k }, uS: { value: amp.map((a) => a * norm) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uTime; uniform vec4 uK[${WAVES}]; uniform float uS[${WAVES}];
      void main(){ vec2 s=vec2(0.); float c=0.; for(int i=0;i<${WAVES};i++){ vec4 k=uK[i]; float a=6.2831853*dot(k.xy,vUv)-k.z*uTime+k.w, l=length(k.xy); s+=k.xy/l*uS[i]*cos(a); c+=uS[i]*l*sin(a); } gl_FragColor=vec4(s,dot(s,s),c*1.9); }`,
  })
  const waveScene = new Scene()
  waveScene.add(new Mesh(quad, waveMat))
  U.uWave.value = waveRT.texture

  // ------------------------------------------------------------- ripples
  const ripOpt = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } as const
  let ripA = new WebGLRenderTarget(RIP, RIP, ripOpt)
  let ripB = new WebGLRenderTarget(RIP, RIP, ripOpt)
  const drops = Array.from({ length: 10 }, () => new Vector4(0, 0, 1, 0))
  let next = 0
  const ripMat = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    uniforms: { uOld: { value: null as Texture | null }, uShift: { value: new Vector2() }, uDrop: { value: drops } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D uOld; uniform vec2 uShift; uniform vec4 uDrop[10];
      void main(){ vec2 q=vUv+uShift; const float t=1./${RIP}.; vec2 c=texture2D(uOld,q).rg;
        float n=texture2D(uOld,q+vec2(t,0.)).r+texture2D(uOld,q-vec2(t,0.)).r+texture2D(uOld,q+vec2(0.,t)).r+texture2D(uOld,q-vec2(0.,t)).r;
        float d=texture2D(uOld,q+vec2(t,t)).r+texture2D(uOld,q-vec2(t,t)).r+texture2D(uOld,q+vec2(-t,t)).r+texture2D(uOld,q+vec2(t,-t)).r;
        float lap=(n*4.+d-20.*c.r)/6.; float h=c.r+(c.r-c.g)*.990+lap*.17; h*=.9975;
        for(int i=0;i<10;i++){ vec4 k=uDrop[i]; if(k.w!=0.){ vec2 e=(vUv-k.xy)/k.z; float r=dot(e,e); h+=k.w*exp(-r*2.2)*(1.-r*1.1); } }
        vec2 e=min(vUv,1.-vUv); h*=smoothstep(0.,.05,min(e.x,e.y)); gl_FragColor=vec4(clamp(h,-2.,2.),c.r,0.,1.); }`,
  })
  const ripScene = new Scene()
  ripScene.add(new Mesh(quad, ripMat))
  const cell = POND / RIP
  let owed = 0
  /** Touches the water at x, z. */
  const touch = (x: number, z: number, size: number, force: number) => {
    const d = drops[next++ % drops.length]
    d.set((x - U.uRipAt.value.x) / POND + 0.5, (z - U.uRipAt.value.y) / POND + 0.5, size / POND, force)
  }
  U.uRipAt.value.set(0, -10, POND)

  // ------------------------------------------------------------- the picture in the mirror
  const mirror = new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, samples: 4 })
  const below = new PerspectiveCamera()
  below.matrixAutoUpdate = below.matrixWorldAutoUpdate = false
  const X = new Vector3()
  const Y = new Vector3()
  const Z = new Vector3()
  const at = new Vector3()
  const S = {
    uMir: { value: mirror.texture },
    uMirM: { value: new Matrix4() },
    uBed: { value: null as Texture | null },
    uCalm: { value: 1 },
    uGlint: { value: new Color() }, // the moon (or a low sun) scattered over the waves
    uMoonAt: { value: new Vector3(0, 1, 0) },
  }

  const sheet = new CircleGeometry(7000, 64)
  sheet.rotateX(-Math.PI / 2)
  const VERT = 'varying vec3 vWP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }'
  const bed = new Mesh(
    sheet,
    new ShaderMaterial({
      depthWrite: false,
      uniforms: { ...U, ...S },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `varying vec3 vWP; uniform sampler2D uBed; uniform vec3 uSun,uSunCol,uAmb,uDeep; uniform float uNight; ${LOOK} ${SWELL}
      const vec3 SOAK=vec3(.62,.105,.075);
      void main(){
        vec3 V=normalize(vWP-cameraPosition); float dist=cameraPosition.y/max(-V.y,1e-4); vec2 p=cameraPosition.xz+V.xz*dist; vec3 c=uDeep;
        if(dist<60.){
          vec2 w=bend(p); vec3 t=refract(V,normalize(vec3(-w.x,1.,-w.y)),.75); t.y=min(t.y,-.2);
          float n=n2(p*.45); float d=depthAt(p,n); vec2 q=p+t.xz/-t.y*d; d=depthAt(q,n); q=p+t.xz/-t.y*d;
          float run=d/-t.y;
          vec3 a=texture2D(uBed,q/2.6).rgb, b=texture2D(uBed,T1*q/3.4+.31).rgb; vec3 st=mix(a,b,smoothstep(.40,.60,n));
          st*=st*.94+.06; st=mix(vec3(dot(st,vec3(.3,.5,.2))),st,.95); st=mix(vec3(.135,.128,.110),st,.72);
          vec2 cq=q+uSun.xz/uSun.y*d*.7; float ca=web(texture2D(uWave,cq/5.1).w+texture2D(uWave,T1*cq/2.7+uTime*.012).w);
          float soft=smoothstep(1.,.1,d*.55);
          vec3 li=uSunCol*.62*mix(.62,ca,.85*soft+.05)+uAmb*1.1;
          c=st*li*exp(-SOAK*(run+d))+uDeep*(1.-exp(-.55*run));
          c=mix(c,uDeep,smoothstep(34.,60.,dist));
        }
        gl_FragColor=vec4(look(c),1.);
      }`,
    }),
  )
  bed.position.y = -9 // drawn from further down, so that everything in the water stands in front of it
  bed.renderOrder = 45
  bed.frustumCulled = false

  const top = new Mesh(
    sheet,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...U, ...S },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `varying vec3 vWP; uniform sampler2D uMir; uniform mat4 uMirM; uniform vec3 uGlint,uMoonAt; uniform float uNight; ${LOOK} ${SWELL}
      vec2 onto(vec3 q){ vec4 c=uMirM*vec4(q,1.); return c.xy/c.w; }
      /** Past the edge of the picture there is only sky, so its rim is carried on, softly. */
      vec3 seen(vec2 q){ vec2 e=max(abs(q-.5)-.497,0.); return texture2D(uMir,clamp(q,.003,.997),min((e.x+e.y)*60.,6.)).rgb; }
      void main(){
        vec3 V=vWP-cameraPosition; float dist=length(V); V/=dist; vec2 p=vWP.xz;
        vec4 w=swell(p); float sg=sqrt(w.z*.5+.00002); vec2 go=normalize(V.xz);
        // how far behind the surface is the thing being mirrored?
        float near=textureLod(uMir,clamp(onto(vWP+vec3(V.x,-V.y,V.z)*50.),.003,.997),4.).a; float far=clamp(1./max(near,.0001)-dist,.25,9000.);
        vec3 c=vec3(0.); float f=0.,tot=0.;
        for(int i=0;i<5;i++){
          float o=float(i)-2., g=exp(-o*o*.36); vec2 s=w.xy+go*o*.85*sg;
          vec3 n=normalize(vec3(-s.x,1.,-s.y)); vec3 r=reflect(V,n); r.y=abs(r.y)+.0015;
          float co=max(dot(-V,n),0.); float F=.02+.98*pow(1.-co,5.);
          c+=g*F*seen(onto(vWP+r*far)); f+=g*F; tot+=g;
        }
        c/=tot; f/=tot;
        vec3 h=normalize(uMoonAt-V); vec2 hs=-h.xz/h.y-w.xy; float v=w.z*.5+.00035; float D=exp(-dot(hs,hs)/(2.*v))/(6.2832*v); c+=uGlint*D*(.02+.98*pow(1.-max(dot(h,-V),0.),5.))/max(4.*max(-V.y,.03),.12);
        // the picture is mixed after it became screen colours, so the share is bent to look the same
        float k=clamp(pow(f,.80),0.,1.); vec3 o=look(c/max(f,.001)); gl_FragColor=vec4(o,k);
      }`,
    }),
  )
  top.renderOrder = 60
  top.frustumCulled = false

  const bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

  return {
    bed,
    top,
    S,
    touch,
    drops,
    resize(w: number, h: number) {
      mirror.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h * 0.64)))
    },
    /** Moves the rippling patch under the camera, one whole cell at a time. */
    center(x: number, z: number) {
      const c = U.uRipAt.value
      const nx = Math.round(x / cell) * cell
      const nz = Math.round(z / cell) * cell
      ripMat.uniforms.uShift.value.x += (nx - c.x) / POND
      ripMat.uniforms.uShift.value.y += (nz - c.y) / POND
      c.x = nx
      c.y = nz
    },
    /** Waves and ripples, every frame. */
    move(dt: number) {
      renderer.setRenderTarget(waveRT)
      renderer.render(waveScene, flat)
      owed = Math.min(owed + dt, 0.05)
      while (owed > 0) {
        owed -= 1 / 60
        ripMat.uniforms.uOld.value = ripA.texture
        renderer.setRenderTarget(ripB)
        renderer.render(ripScene, flat)
        ;[ripA, ripB] = [ripB, ripA]
        ripMat.uniforms.uShift.value.set(0, 0)
        for (const d of drops) d.w = 0
      }
      U.uRip.value = ripA.texture
      renderer.setRenderTarget(null)
    },
    /** The mirrored picture. The water finds its place in it by position, so it may be a frame old. */
    reflect(scene: Scene, camera: PerspectiveCamera) {
      camera.matrixWorld.extractBasis(X, Y, Z)
      at.setFromMatrixPosition(camera.matrixWorld)
      X.set(-X.x, X.y, -X.z)
      Y.y *= -1
      Z.y *= -1
      below.matrixWorld.makeBasis(X, Y, Z).setPosition(at.x, -at.y, at.z)
      below.matrixWorldInverse.copy(below.matrixWorld).invert()
      below.matrix.copy(below.matrixWorld)
      below.projectionMatrix.copy(camera.projectionMatrix)
      const e = below.projectionMatrix.elements
      e[8] *= -1
      // Only the strip of the picture between the horizon and the bottom of the screen is ever seen in the water.
      const flatZ = Math.hypot(Z.x, Z.z)
      const line = (e[5] * -(Y.x * Z.x + Y.z * Z.z)) / flatZ / flatZ - e[9]
      bed.visible = top.visible = line > -1
      if (line < -1) return
      const lo = -1 - 0.3 * (line + 1) - 0.08
      const half = (line + 0.05 - lo) / 2
      e[5] /= half
      e[9] = (e[9] + lo + half) / half
      below.projectionMatrixInverse.copy(below.projectionMatrix).invert()
      S.uMirM.value.copy(bias).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse)
      bed.visible = top.visible = false
      U.uMirror.value = 1
      renderer.setRenderTarget(mirror)
      renderer.clear()
      renderer.render(scene, below)
      renderer.setRenderTarget(null)
      U.uMirror.value = 0
      bed.visible = top.visible = true
    },
    dispose() {
      for (const t of [waveRT, ripA, ripB, mirror]) t.dispose()
    },
  }
}
