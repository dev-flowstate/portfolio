import { BackSide, Color, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, Scene, ShaderMaterial, SphereGeometry, Texture, Vector3, type IUniform } from 'three'
import { LOOK, U } from './base'
import { WORDS } from './words'

// The sky, mountains and forest were rendered once, offline, as amounts of light: from the sun, from the open sky,
// from the moon. Here they are lit again for whatever time of day it is.

const deg = Math.PI / 180
const dir = (az: number, el: number) => new Vector3(Math.sin(az * deg) * Math.cos(el * deg), Math.sin(el * deg), -Math.cos(az * deg) * Math.cos(el * deg))

/** Colours of the light through an evening: day, golden hour, dusk, night. */
const HOURS = {
  low: ['#bfe2fa', '#ffc98a', '#c9849a', '#1b2c50'],
  mid: ['#3488ee', '#93a8d8', '#5a5a9c', '#0b1734'],
  high: ['#0a49bd', '#4a6cb4', '#262c62', '#050a1c'],
  sun: [[2.1, 2.02, 1.88], [2.5, 1.55, 0.86], [0.95, 0.42, 0.36], [0, 0, 0]],
  amb: [[0.42, 0.52, 0.66], [0.4, 0.42, 0.56], [0.17, 0.17, 0.3], [0.012, 0.02, 0.044]],
  moon: [[0, 0, 0], [0, 0, 0], [0.02, 0.024, 0.034], [0.15, 0.185, 0.27]],
  haze: ['#a3c6ef', '#f0b98c', '#9c7090', '#16264a'],
} as const

type Stop = string | readonly [number, number, number]
const stops = Object.fromEntries(
  Object.entries(HOURS).map(([k, v]) => [k, (v as readonly Stop[]).map((c) => (typeof c === 'string' ? new Color(c) : new Color(c[0], c[1], c[2])))]),
) as Record<keyof typeof HOURS, Color[]>

export const hour = (out: Color, k: keyof typeof HOURS, t: number) => {
  const at = Math.min(2.9999, Math.max(0, t * 3))
  const i = Math.floor(at)
  return out.copy(stops[k][i]).lerp(stops[k][i + 1], at - i)
}

const SKY = /* glsl */ `
uniform highp sampler3D uNoise; uniform sampler2D uClouds, uPeaks, uPines; uniform float uTime, uNight, uAngle; uniform vec3 uLow, uMid, uHigh, uSunT, uAmbT, uMoonT, uHaze, uMoonAt; uniform vec2 uDrift;
float hash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){ return textureLod(uNoise,p/16.,0.).r; }
vec3 stars(vec3 d){
  vec3 c=vec3(0.);
  for(int k=0;k<2;k++){
    float g=k==0?70.:150.; vec3 p=d*g, i=floor(p); float r=hash(i+float(k)*31.);
    if(r>.90){ vec3 o=vec3(hash(i+3.1),hash(i+7.7),hash(i+11.3))*.6+.2; vec3 s=normalize(i+o); float a=acos(min(dot(d,s),1.)), z=max(uAngle*.85,.00045); float b=pow((r-.90)*10.,5.)*1.6+.10; float tw=.75+.25*sin(uTime*(1.2+r*3.)+r*90.); c+=mix(vec3(.72,.82,1.),vec3(1.,.86,.7),hash(i+5.5))*b*tw*exp(-a*a/(z*z)); }
  }
  // the Milky Way
  vec3 pole=normalize(vec3(.62,.42,.66)); float b=dot(d,pole); float band=exp(-b*b*16.); if(band>.02){ vec3 q=d*5.+2.; float n=vnoise(q)*.5+vnoise(q*2.1)*.28+vnoise(q*4.7)*.15+vnoise(q*11.)*.07; float dust=smoothstep(.45,.72,vnoise(q*1.7+9.)*.6+vnoise(q*4.1+3.)*.4)*exp(-b*b*70.); c+=mix(vec3(.10,.13,.22),vec3(.26,.20,.20),exp(-b*b*50.))*band*smoothstep(.25,.75,n)*(1.-dust*.75)*.55; }
  return c;
}
vec3 skyAt(vec3 d){
  float az=atan(d.x,BACK)/0.017453293, el=asin(clamp(d.y,-1.,1.))/0.017453293, e=max(el,0.);
  float k=1.-exp(-e/8.), k2=clamp(e/40.,0.,1.);
  vec3 c=mix(mix(uLow,uMid,k),uHigh,k2);
  if(uNight>.02){
    float ma=acos(clamp(dot(d,uMoonAt),-1.,1.))/0.017453293;
    c+=stars(d)*uNight*smoothstep(0.,9.,e)*(1.-.8*exp(-ma*.11));
    vec3 mx=normalize(cross(vec3(0,1,0),uMoonAt)), my=cross(uMoonAt,mx); vec2 m=vec2(dot(d,mx),dot(d,my))/sin(1.45*0.017453293); float r=length(m);
    float disc=smoothstep(1.+uAngle*45.,1.-uAngle*45.,r); vec3 mp=vec3(m*1.7,4.2); float sea=smoothstep(.42,.66,vnoise(mp)*.62+vnoise(mp*2.3)*.28+vnoise(mp*6.1)*.1);
    c=mix(c,vec3(1.35,1.32,1.22)*(1.-.42*sea)*(.80+.2*sqrt(max(1.-r*r,0.))),disc*uNight);
    c+=uNight*vec3(.20,.24,.34)*(exp(-ma*.55)*.75+exp(-ma*.13)*.16);
  }
  vec2 uv=vec2((az+uDrift.x+62.)/124.,(el+1.)/59.);
  vec2 g=vec2(vnoise(vec3(uv*vec2(26.,13.),uTime*.018)),vnoise(vec3(uv*vec2(26.,13.)+40.,uTime*.018)))-.5; uv+=g*.0021;
  float in1=smoothstep(0.,.03,uv.x)*smoothstep(1.,.97,uv.x)*smoothstep(1.,.96,uv.y);
  vec4 s=textureLod(uClouds,uv,0.); vec3 l=s.rgb*s.rgb*vec3(.9,1.,2.)*in1;
  c=c*(1.-s.a*in1)+l.g*uSunT+l.r*uAmbT+l.b*uMoonT;
  TYPE
  float hz=(el+.35)/16.85; vec2 dx=dFdx(vec2(az,el)),dy=dFdy(vec2(az,el));
  if(hz<1.&&abs(az)<62.){
    float lr=step(0.,az), x=(az+62.)/62.-lr; vec2 q=vec2(clamp(x,.0006,.9994),(clamp(hz,.002,.996)+1.-lr)*.5); vec2 sc=vec2(1./62.,.5/16.85);
    vec4 p=textureGrad(uPeaks,q,dx*sc,dy*sc); vec2 li=p.rg*p.rg; float T=pow(p.b,.42), lum=clamp((li.r+li.g)*1.7,0.,1.); vec3 tint=mix(vec3(.78,.90,1.),vec3(1.),lum);
    vec3 m=(li.r*uSunT*1.50+li.g*uAmbT*1.25+li.g*uMoonT*.55)*tint; c=mix(c,mix(uHaze,m,T),p.a);
  }
  float aa=abs(az), hp=(el+.35)/9.35;
  if(aa>8.&&aa<60.&&hp<1.){
    vec2 q=vec2(az<0.?(az+60.)/104.:(az-8.)/104.+.5,clamp(hp,.002,.998)); vec2 sc=vec2(1./104.,1./9.35);
    vec4 p=textureGrad(uPines,q,dx*sc,dy*sc); vec2 li=p.rg*p.rg; vec3 leaf=mix(vec3(.030,.058,.024),vec3(.070,.112,.026),clamp(li.r*1.6,0.,1.));
    vec3 m=(li.r*uSunT*1.5+li.g*uAmbT*1.35+li.g*uMoonT*.4)*leaf*1.25; c=mix(c,mix(uHaze,m,pow(p.b,.8)),p.a*smoothstep(8.,9.5,aa));
  }
  return c;
}`

export function createSky(fine: boolean, base: string, words: Record<string, IUniform>) {
  const S = {
    uClouds: { value: null as Texture | null },
    uPeaks: { value: null as Texture | null },
    uPines: { value: null as Texture | null },
    uAngle: { value: 0.0006 }, // how much sky one pixel covers
    uDrift: { value: [0, 0] },
    uLow: { value: new Color() },
    uMid: { value: new Color() },
    uHigh: { value: new Color() },
    uSunT: { value: new Color() },
    uAmbT: { value: new Color() },
    uMoonT: { value: new Color() },
    uHaze: { value: new Color() },
    uMoonAt: { value: dir(21, 12) },
  }
  const make = (below: string) =>
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { ...U, ...S, ...words },
      vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+vD,1.); gl_Position=p.xyww; }`,
      fragmentShader: /* glsl */ `#define BACK ${below ? 'abs(d.z)' : '-d.z'}
        varying vec3 vD; ${LOOK} ${below ? '' : WORDS} ${SKY.replace('TYPE', below ? '' : 'c=mix(c,vec3(mix(3.,1.05,uNight)),words(d));')} uniform vec3 uDeep;
        void main(){ vec3 d=normalize(vD); ${below} vec3 c=skyAt(d); ${below ? 'c=mix(c,mix(uDeep*1.1,c,.16+.7*pow(1.-dn,4.)),step(.0001,dn));' : ''}
        gl_FragColor=uMirror>.5?vec4(c,.0001):vec4(look(c),1.); }`,
    })
  const ball = new SphereGeometry(100, 48, 24)
  const dome = new Mesh(new SphereGeometry(100, 48, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), make(''))
  dome.frustumCulled = false
  dome.renderOrder = 50
  // What shiny things reflect: the same sky, with the lake below it.
  const around = new Scene()
  const shell = new Mesh(ball, make('float dn=max(-d.y,0.); d.y=abs(d.y);'))
  shell.frustumCulled = false
  around.add(shell)

  const load = async (name: string, wrap = false) => {
    const r = await fetch(`${base}world/${name}${fine ? '' : '-s'}.webp`)
    if (!r.ok) throw new Error(`${name}: ${r.status}`)
    const t = new Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    t.flipY = false
    t.colorSpace = NoColorSpace
    t.minFilter = name === 'sky' ? LinearFilter : LinearMipmapLinearFilter
    t.generateMipmaps = name !== 'sky'
    t.magFilter = LinearFilter
    t.anisotropy = wrap ? 6 : 1
    t.needsUpdate = true
    return t
  }
  const ready = ([['sky', 'uClouds'], ['peaks', 'uPeaks'], ['pines', 'uPines']] as const).map(([name, u]) => load(name).then((t) => void (S[u].value = t)))

  /** t: 0 is midday, 1 is deep night. */
  const setHour = (t: number) => {
    for (const [u, k] of [['uLow', 'low'], ['uMid', 'mid'], ['uHigh', 'high'], ['uSunT', 'sun'], ['uAmbT', 'amb'], ['uMoonT', 'moon'], ['uHaze', 'haze']] as const) hour(S[u].value, k, t)
  }
  return { dome, around, S, ready, setHour, load, dir }
}
