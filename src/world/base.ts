import { BufferAttribute, type BufferGeometry, Color, Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector3, Vector4, type IUniform, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three'

// Everything in the scene shares one light, one lake and one way of turning light into screen colours.

type Shared = { [k: string]: IUniform }

export const U = {
  uTime: { value: 0 },
  uMirror: { value: 0 }, // 1 while drawing what the lake reflects
  uNight: { value: 0 },
  uGain: { value: 1 }, // exposure
  uSun: { value: new Vector3(-0.714, 0.588, 0.38).normalize() }, // towards the sun, or the moon at night
  uSunCol: { value: new Color() },
  uAmb: { value: new Color() }, // light of the open sky
  uDeep: { value: new Color() }, // what lake water itself looks like
  uWave: { value: null as Texture | null },
  uRip: { value: null as Texture | null },
  uRipAt: { value: new Vector3(0, 0, 1) }, // middle of the rippling patch, and its size
  uNoise: { value: noise() },
  uLamp: { value: new Vector4(0, 0, 0, 0) }, // warm lamplight at night: where, and how strong
} satisfies Shared

/** Light to screen: a soft shoulder for the highlights, a little more colour and contrast, then sRGB. */
export const LOOK = /* glsl */ `
uniform float uMirror, uGain;
vec3 look(vec3 x){
  x=max(x*uGain,0.); x+=(x.r+x.g+x.b)*.022; // very bright colours lose some of it, like on film
  x=x*(1.+x/7.)/(1.+x*.66); float l=dot(x,vec3(.2126,.7152,.0722)); x=max(mix(vec3(l),x,1.12),0.);
  x=mix(x*12.92,1.055*pow(max(x,1e-5),vec3(1./2.4))-.055,step(.0031308,x)); x=min(x,1.); return mix(x,x*x*(3.-2.*x),.32);
}
/** The light that look() turns into this screen colour, so that pictures of my projects keep their own colours. */
vec3 unlook(vec3 c){
  vec3 s=pow(max(c,1e-5),vec3(1./2.4))*1.055-.055; s-=.32*(s*s*(3.-2.*s)-s)/(1.+.32*(6.*s*(1.-s)-1.)); s=pow((max(s,.03)+.055)/1.055,vec3(2.4));
  s=max(mix(vec3(dot(s,vec3(.2126,.7152,.0722))),s,.893),0.); vec3 k=1.-.66*s; return 3.5*(sqrt(k*k+s*.5714)-k)/uGain;
}
/** Sunlight gathered into thin bright lines by the waves. a: how much the surface bends */
float web(float a){ return min(.30/(abs(1.-a*.36)+.13),2.2); }
`

/** Where a point under water seems to be, seen from above. Light bends at the surface, so everything sunken looks shallow. */
const SINK = /* glsl */ `
uniform float uMirror, uTime; uniform sampler2D uWave; varying vec3 vWP;
vec3 sink(vec3 p){
  vec2 to=p.xz-cameraPosition.xz; float H=max(length(to),.01), h=max(cameraPosition.y,.02), d=-p.y, s=d*.9;
  for(int i=0;i<3;i++){ float a=max(H-s,.04), k=a/sqrt(a*a+h*h)/1.333; s=min(d*k/sqrt(1.-k*k),H*.92); }
  vec4 w=textureLod(uWave,p.xz/6.+d*.1,2.); float far=smoothstep(0.,1.,d);
  p.y=-h*s/(H-s); p.xz+=w.xy*far*.9; p.y+=w.x*far*.12; return p;
}`

const DROWN = /* glsl */ `
uniform float uTime, uNight; uniform vec3 uSun, uSunCol, uAmb, uDeep; uniform vec4 uLamp; uniform sampler2D uWave; varying vec3 vWP;
${LOOK}
const vec3 SOAK=vec3(.62,.105,.075);
float gFoot=.01; // how much of the world one pixel covers
float dance(vec2 p,float k){ float l=log2(max(gFoot*k*50.,1.)); return web(textureLod(uWave,p/5.1,l).w+textureLod(uWave,p.yx/2.7+.37,l+.9).w); }
/** The colour of something under water after its light has come up through the lake. */
vec3 drown(vec3 c,vec3 p){
  float d=max(-p.y,0.); vec3 v=normalize(p-cameraPosition); float k=1.-(1.-v.y*v.y)/1.777, run=d/sqrt(max(k,.05));
  c*=1.+(dance(p.xz-uSun.xz*p.y/uSun.y,1.)-.42)*smoothstep(0.,.25,d)*exp(-d*.5)*.8*(1.-uNight*.7);
  return c*exp(-SOAK*(run+d))+uDeep*(1.-exp(-.62*run));
}`

export type Finish = {
  /** What the surface is made of, see PATTERNS. */
  pat?: number
  /** Unevenness of the surface and its fineness, so nothing reflects like a computer drawing. */
  rough?: number
  grain?: number
  /** How strongly sunlight thrown up from the waves plays over the lower part of it. */
  play?: number
  /** Extra shader code at the end, may change `gl_FragColor.rgb` (linear light). */
  end?: string
  /** Extra shader code at the start, may discard. */
  start?: string
  frag?: string
  /** Extra shader code that moves the points. */
  vert?: string
  uniforms?: Shared
  /** Needs to know where the camera is, seen from the thing itself. */
  eye?: boolean
  /** Which program: things with the same key share one, so it only has to be prepared once. */
  key?: string
  /** Its own dress() instead of the shared patterns. */
  dress?: string
}

export const CLOTH = 3
export const PAPER = 4
export const CEDAR = 5
export const PAINT = 6
export const BRASS = 7
export const CHALK = 8
export const LENS = 9

/** Soft random bumps, ready made: red is the height, the rest is the slope. Far cheaper than working them out per pixel. */
function noise() {
  const N = 64
  const C = 16
  let r = 11
  const v = Float32Array.from({ length: C ** 3 }, () => (r = (r * 16807) % 2147483647) / 2147483647)
  const h = new Float32Array(N ** 3)
  const at = (x: number, y: number, z: number) => v[(x & 15) + (y & 15) * C + (z & 15) * C * C]
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  for (let i = 0, z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++, i++) {
        const [X, Y, Z] = [x >> 2, y >> 2, z >> 2]
        const [a, b, c] = [(x & 3) / 4, (y & 3) / 4, (z & 3) / 4].map((t) => t * t * (3 - 2 * t))
        h[i] = mix(mix(mix(at(X, Y, Z), at(X + 1, Y, Z), a), mix(at(X, Y + 1, Z), at(X + 1, Y + 1, Z), a), b), mix(mix(at(X, Y, Z + 1), at(X + 1, Y, Z + 1), a), mix(at(X, Y + 1, Z + 1), at(X + 1, Y + 1, Z + 1), a), b), c)
      }
  const out = new Uint8Array(N ** 3 * 4)
  const H = (x: number, y: number, z: number) => h[(x & 63) + (y & 63) * N + (z & 63) * N * N]
  for (let i = 0, z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++, i += 4) {
        out[i] = h[i / 4] * 255
        out[i + 1] = 127.5 + (H(x + 1, y, z) - H(x - 1, y, z)) * 2 * 63
        out[i + 2] = 127.5 + (H(x, y + 1, z) - H(x, y - 1, z)) * 2 * 63
        out[i + 3] = 127.5 + (H(x, y, z + 1) - H(x, y, z - 1)) * 2 * 63
      }
  const t = new Data3DTexture(out, N, N, N)
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

/** f says how fine the finest detail is, so that it fades out when it would be smaller than a pixel. */
export const NOISE = /* glsl */ `
uniform highp sampler3D uNoise; float gPix=.001;
float vn(vec3 p,float f){ return textureLod(uNoise,p/16.,log2(max(gPix*f*4.,1.))).r; }
vec3 vg(vec3 p,float f){ return (textureLod(uNoise,p/16.,log2(max(gPix*f*4.,1.))).gba-.5)*4.; }`

// p: place on the thing itself. ao: how open the place is. wear: over .5 on edges that stick out, under .5 in corners.
export const TIMBER = /* glsl */ `
vec3 timber(vec3 g,float id,out float line,out vec3 rise){
  g.x+=id*13.7; vec2 q=g.yz*vec2(1.,.85)+vec2(.33+.1*sin(id*5.),.21+.12*cos(id*3.)); q+=.055*textureLod(uNoise,vec3(g.x*.8,id,1.)/16.,0.).rg;
  float r=fract(length(q)*30.+vn(g*vec3(1.3,7.,7.),7.)*1.8), k=smoothstep(.0,1.,gPix*60.); line=mix(smoothstep(0.,.78,r)*(1.-smoothstep(.84,1.,r)),.45,k); vec4 thread=textureLod(uNoise,g*vec3(7.,120.,120.)/16.,log2(max(gPix*480.,1.))); rise=(thread.gba-.5)*.2; float fib=thread.r, dark=vn(g*vec3(1.7,16.,16.)+id,16.);
  vec3 c=mix(vec3(.38,.215,.105),vec3(.15,.068,.028),line*.75); c*=.62+.62*fib; c=mix(c,vec3(.24,.205,.165)*(.6+.6*fib),smoothstep(.42,.85,dark)*.55); line=line*.5+fib; return c;
}
void dress(inout vec3 c,inout float ro,inout float me,inout vec3 g){
  if(uMirror>.5){ c=vec3(.17,.092,.045); return; }
  vec3 p=vOP, q, rise; float r=length(p.xy), th=atan(p.x,p.y), id, line, seam=1.;
  if(vAo.y>.75){ float s=th/.31415927; id=floor(s)+31.*floor(r)+7.*step(0.,p.z); q=vec3((fract(s)-.5)*.314*r,r-floor(r*2.)*.5,p.z); seam=min(fract(s),1.-fract(s))*.314*r; }
  else { float half1=step(.25,vAo.y)*.5, s=floor(th/.62831853+.5-half1)+half1, a=s*.62831853; vec2 o=vec2(sin(a),cos(a)); id=s*2.+3.*step(0.,p.z)+50.+half1*90.; q=vec3(dot(p.xy,o),dot(p.xy,vec2(o.y,-o.x)),p.z); if(half1>.2) q=q.zxy; }
  c=timber(q,id,line,rise); c*=mix(.25,1.,smoothstep(.002,.012,seam)); ro=.62-.2*line; g+=rise.zxy;
  gGlow=c*uNight*vec3(1.5,.72,.24)*(.95*exp(-abs(r-2.9)*4.5)+.05)*mix(.4,1.,vAo.x);
}`

/** Thin vinyl full of air: light goes in on one side and glows out of the other. Its folds come from a picture, made by relief.py. */
export const VINYL = /* glsl */ `
uniform sampler2D uRelief; varying vec2 vMap;
void dress(inout vec3 c,inout float ro,inout float me,inout vec3 g){
  vec2 m=vec2(vMap.x/3.,vMap.y); float ao=texture2D(uRelief,m+vec2(2./3.,0.)).r, rim=step(.5,vAo.y), s=sign(vAo.x-.5); gAo.x=ao;
  if(uMirror>.5) return;
  vec2 v=(vec2(texture2D(uRelief,m).r,texture2D(uRelief,m+vec2(1./3.,0.)).r)*255.-128.)/127.; v*=abs(v);
  vec3 o=normalize(vON); float a=-1./(1.+max(o.z*s,-.9)), b=o.x*o.y*a; // the same two directions as in relief.py
  g-=(vec3(1.+o.x*o.x*a,b,-o.x*s)*v.x+vec3(b,1.+o.y*o.y*a,-o.y*s)*v.y)/sqrt(max(1.-dot(v,v),.01));
  vec3 n=normalize(vTurn*vON), e=normalize(cameraPosition-vWP), deep=c*(.35+.65*c/max(max(c.r,c.g),c.b)); gGlow=deep*(uSunCol*(.05+.26*max(-dot(n,uSun),0.))+uAmb*.10)*mix(ao,1.,.3)*(1.+rim*2.);
  if(uNight>.01){ float face=abs(dot(n,e)); gGlow+=pow(c,vec3(.62))*uNight*(.04+.72*face*face)*mix(.12,1.,ao)*(1.35-.95*clamp(vOP.y,0.,1.))*vec3(1.25,1.02,.8); }
  ro+=rim*.12;
}`

const PATTERNS = /* glsl */ `
void dress(inout vec3 c,inout float ro,inout float me,inout vec3 g){
  float pat=uFin.x, ao=vAo.x, wear=vAo.y; vec3 p=vOP;
  if(uMirror>.5) return;
  if(uFin.y>0.) g+=(vg(p*2.1*uFin.z,2.1*uFin.z)*.7+vg(p*7.3*uFin.z,7.3*uFin.z)*.16)*uFin.y;
  if(pat<.5) return;
  if(pat<3.5){ float w=vn(p*vec3(260.,40.,260.),260.)*.5+vn(p*vec3(40.,260.,260.),260.)*.5; c*=.72+.5*w; g+=(w-.5)*.35; }
  else if(pat<4.5){ vec3 n=normalize(vTurn*vON); gGlow=c*uSunCol*.36*max(-dot(n,uSun)*sign(dot(n,cameraPosition-vWP)),0.); // the sun shines through paper
    float w=max(gPix,.0016), l=abs(fract(p.z/.066+.5)-.5)*.066, m=abs(p.x-.13); c=mix(c,vec3(.13,.32,.72),(1.-smoothstep(w*.4,w*1.3,l))*.62); c=mix(c,vec3(.85,.10,.10),(1.-smoothstep(w*.5,w*1.4,m))*.55); }
  else if(pat<5.5){ float f=vn(p*vec3(150.,14.,150.),150.), k=vn(p*34.,34.); c*=.72+.34*f+.24*k; ro+=.1*f; }
  else {
    float n=vn(p*8.,8.)*.6+vn(p*27.,27.)*.4;
    if(pat<6.5){ float chip=smoothstep(.63,.70,wear+(n-.5)*.42), rust=smoothstep(.62,.30,ao+(n-.5)*.35)*.55; c=mix(c,vec3(.33,.30,.27)*(.7+.5*n),chip*.85); ro=mix(ro,.45,chip); c=mix(c,vec3(.20,.075,.028),rust); ro=mix(ro,.85,rust); g+=vg(p*50.,50.)*.03; }
    else if(pat<7.5){ float old=smoothstep(.80,.25,ao+(n-.5)*.4); c=mix(c,vec3(.13,.070,.026),old*.85); ro=mix(ro+.10*n,.62,old); me=mix(me,.55,old); }
    else if(pat<8.5){ c+=vec3(.040,.042,.043)*smoothstep(.45,.85,n); ro=mix(ro,.8,n*.5); }
    else { float k=cos(vLP.x*88.); g+=vLX*k*.42; c*=.82+.18*abs(k); }
  }
}`

/** Puts any three.js material into this world: refraction, water colour, the wet line, soft shading, reflections and tone. */
export function wet<T extends Material>(m: T, f: Finish = {}): T {
  const eye = f.eye ? 'vEye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;' : ''
  const map = f.dress === VINYL ? ['varying vec2 vMap;', 'vMap=uv;'] : ['', '']
  const dress = f.dress ?? (f.key ? '' : PATTERNS)
  const uFin = { value: new Vector4(f.pat ?? 0, f.rough ?? 0, f.grain ?? 1, f.play ?? 0) }
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, U, { uFin }, f.uniforms)
    const vary = 'varying vec3 vOP, vON, vLP, vLX, vEye; varying vec2 vAo;'
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${SINK}\nattribute vec2 aAo; ${vary} varying mat3 vTurn; ${map[0]}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${f.vert ?? ''}`)
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vTurn=mat3(modelMatrix); vTurn[0]/=length(vTurn[0]); vTurn[1]/=length(vTurn[1]); vTurn[2]/=length(vTurn[2]); vOP=transformed; vON=normal; vAo=aAo; ${map[1]} vLX=vec3(cos(.4887),0.,-sin(.4887)); vLP=vec3(dot(transformed,vLX),0.,0.);
        vec4 wp4=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp4=instanceMatrix*wp4;
        #endif
        wp4=modelMatrix*wp4; ${eye}
        vWP=wp4.xyz; if(uMirror<.5&&wp4.y<0.) wp4.xyz=sink(wp4.xyz);
        vec4 mvPosition=viewMatrix*wp4; gl_Position=projectionMatrix*mvPosition;`,
      )
    if (f.key === 'screen')
      // a lit screen needs no lamps or shadows on it, only a faint reflection of the sky
      s.fragmentShader = s.fragmentShader
        .replace('#include <lights_fragment_begin>', 'vec3 geometryNormal=normal, geometryViewDir=normalize(vViewPosition);')
        .replace('#include <lights_fragment_maps>', '')
        .replace('#include <lights_fragment_end>', 'reflectedLight.indirectSpecular=getIBLRadiance(geometryViewDir,geometryNormal,.06)*(.012+.9*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),5.));')
        .replace('#include <aomap_fragment>', '')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${vary}\n${DROWN}\n${NOISE}`)
      .replace('void main() {', `uniform vec4 uFin; // pattern, unevenness, fineness, play of light\n${dress}\n${f.frag ?? ''}\nvoid main() {`)
      .replace('#include <clipping_planes_fragment>', `if(uMirror>.5&&vWP.y<-.015) discard;\n${f.start ?? ''}`)
      .replace(
        '#include <clearcoat_normal_fragment_begin>',
        /* glsl */ `
        { gPix=max(length(dFdx(vOP)),length(dFdy(vOP))); gFoot=max(length(dFdx(vWP)),length(dFdy(vWP))); gAo=vAo;
          ${dress ? 'vec3 g=vec3(0.); dress(diffuseColor.rgb,roughnessFactor,metalnessFactor,g); g=normalMatrixOf(g); normal=normalize(normal-(g-dot(g,normal)*normal)); totalEmissiveRadiance+=gGlow;' : ''}
          float damp=0.; if(vWP.y<.17) damp=1.-smoothstep(.05,.16,max(vWP.y,0.)+.05*vn(vWP*vec3(9.,2.,9.),9.)); diffuseColor.rgb*=1.-.40*damp; roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.12),damp);
          totalEmissiveRadiance*=mix(.05*(1.-uNight),1.,smoothstep(-.5,-.01,vWP.y)); } // lamps and screens go out under water
        vec3 vWN=inverseTransformDirection(normal,viewMatrix);
        #include <clearcoat_normal_fragment_begin>`,
      )
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        { // What a hollow cannot see of the sky it sees of its own surroundings, so shade takes on the colour of the thing.
          float ao=gAo.x, so=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),ao,material.roughness);
          reflectedLight.indirectDiffuse*=computeMultiBounceOcclusion(ao,material.diffuseContribution); reflectedLight.directDiffuse*=mix(.72,1.,ao);
          float sub=smoothstep(.02,-.06,vWP.y); reflectedLight.directSpecular*=1.-.9*sub; // water takes the shine off
          if(uLamp.w>.01){
            vec3 to=uLamp.xyz-vWP, warm=vec3(3.4,1.75,.66)*uLamp.w/(1.+dot(to,to)*.14); to=normalize(to); float sh=mix(260.,10.,material.roughness);
            reflectedLight.directDiffuse+=material.diffuseContribution*.318*warm*(.22+.78*max(dot(vWN,to),0.))*mix(.45,1.,ao);
            reflectedLight.directSpecular+=material.specularColorBlended*warm*pow(max(dot(vWN,normalize(to+normalize(cameraPosition-vWP))),0.),sh)*(sh+8.)*.03;
          }
          vec3 fr=material.specularColorBlended+(1.-material.specularColorBlended)*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),5.);
          reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*so+(1.-so)*fr*(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse*.5)*.8; reflectedLight.indirectSpecular*=1.-.75*sub; }`,
      )
      .replace(
        '#include <tonemapping_fragment>',
        /* glsl */ `
        ${f.end ?? ''}
        if(uFin.w>0.&&uMirror<.5&&vWP.y<3.2){ float hi=max(vWP.y,0.); vec2 q=vWP.xz+vec2(vWP.y*.55,-vWP.y*.9); gl_FragColor.rgb*=1.+uFin.w*(1.-uNight*.8)*exp(-hi*.95)*(dance(q*1.7,1.7)-.42)*clamp(1.-vWN.y*1.4,0.,1.); }
        if(uMirror>.5) gl_FragColor.a=1./length(vWP-cameraPosition);
        else { if(vWP.y<0.) gl_FragColor.rgb=drown(gl_FragColor.rgb,vWP); gl_FragColor.rgb=look(gl_FragColor.rgb); }`,
      )
      .replace('uniform vec3 diffuse;', 'uniform vec3 diffuse; varying mat3 vTurn; vec3 gGlow=vec3(0.); vec2 gAo=vec2(1.,.5); vec3 normalMatrixOf(vec3 g){ return (viewMatrix*vec4(vTurn*g,0.)).xyz; }')
  }
  m.customProgramCacheKey = () => `wet|${f.key ?? ''}`
  return m
}

/** Geometry that is not in anyone's shade still has to say so. */
export function open(g: BufferGeometry, wear = 128) {
  const n = g.attributes.position.count
  const a = new Uint8Array(n * 2)
  for (let i = 0; i < n; i++) a.set([255, wear], i * 2)
  g.setAttribute('aAo', new BufferAttribute(a, 2, true))
  return g
}

export const rgb = (hex: string) => new Color(hex)
