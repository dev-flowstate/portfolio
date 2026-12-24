import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Line, Mesh, MeshPhysicalMaterial, PlaneGeometry,
  QuadraticBezierCurve3, ShaderMaterial, TubeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mix, smooth, trip } from '../trip'
import { LOOK, open, rgb, U, wet } from './base'
import type { Layout, View } from './rig'

// What is up in the air: paper kites by day, sky lanterns by night.

// ---------------------------------------------------------------- glowing things
/** Soft light around small lamps, drawn as flat dots that face the camera. at: x, y, z, size. */
export function glow(at: number[][], tint: string, power: { value: number }, move = '') {
  const g = new InstancedBufferGeometry()
  const quad = new PlaneGeometry(2, 2)
  g.setAttribute('position', quad.attributes.position)
  g.setIndex(quad.index)
  g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at.flat()), 4))
  g.instanceCount = at.length
  const m = new Mesh(
    g,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      premultipliedAlpha: true,
      uniforms: { ...U, uTint: { value: rgb(tint) }, uPower: power },
      vertexShader: /* glsl */ `attribute vec4 aAt; uniform float uTime; varying vec3 vQ; ${DRIFT}
        void main(){ vec3 c=aAt.xyz; float s=aAt.w, id=float(gl_InstanceID); ${move} vec4 w=modelMatrix*vec4(c,1.); s*=smoothstep(-.05,.1,w.y); vQ=vec3(position.xy,.88+.12*sin(uTime*(2.+fract(id*.37)*3.)+id*4.)); vec4 v=viewMatrix*w; v.xy+=position.xy*s; gl_Position=projectionMatrix*v; }`,
      fragmentShader: /* glsl */ `varying vec3 vQ; uniform vec3 uTint; uniform float uPower; void main(){ float r=dot(vQ.xy,vQ.xy); gl_FragColor=vec4(uTint*uPower*vQ.z*(exp(-r*5.)*.42+exp(-r*38.)*.8)*smoothstep(1.,.7,r),0.); }`,
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 70
  return m
}

// ---------------------------------------------------------------- lanterns
const HIGH = 52
/** A lantern climbs slowly, sways, and starts again at the water when it is out of sight. */
const DRIFT = /* glsl */ `
uniform float uLift; float vSize;
vec3 drift(vec3 at,float id){ float r=fract(id*.61803), y=mod(at.y+uTime*(.22+.2*r),${HIGH}.); vSize=smoothstep(0.,2.5,y)*(1.-smoothstep(${HIGH - 9}.,${HIGH}.,y)); return vec3(at.x+sin(uTime*.13+r*40.)*1.8,(y+1.6)*uLift-1.6,at.z+cos(uTime*.10+r*70.)*1.5); }`

function lanterns(uLift: { value: number }, many: number, spread: number) {
  let r = 5
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
  const at = Array.from({ length: many }, (_, i) => {
    const z = -24 - 120 * Math.pow(i / many, 1.5) - rnd() * 6
    const side = rnd() * 2 - 1
    return [(side * (13 + -z * 0.52) + Math.sign(side) * 3) * spread, rnd() * HIGH, z, 0.72 + rnd() * 0.3]
  })
  const shape = new LatheGeometry([[0.26, 0], [0.31, 0.06], [0.37, 0.24], [0.41, 0.48], [0.42, 0.68], [0.38, 0.88], [0.28, 1.03], [0.13, 1.11], [0, 1.13]].map(([x, y]) => new Vector2(x, y)), 18)
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', shape.attributes.position)
  g.setAttribute('normal', shape.attributes.normal)
  g.setIndex(shape.index)
  g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at.flat()), 4))
  g.instanceCount = many
  const paper = new Mesh(
    g,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { ...U, uLift },
      vertexShader: /* glsl */ `attribute vec4 aAt; uniform float uTime; varying vec4 vQ; varying vec3 vN, vWP; ${DRIFT}
        void main(){ float id=float(gl_InstanceID); vec3 c=drift(aAt.xyz,id); float a=sin(uTime*.5+id)*.08; vec3 p=position*aAt.w*vSize; p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy; vQ=vec4(position,.86+.14*sin(uTime*(3.+fract(id*.37)*4.)+id*4.)); vN=normal; vWP=c+p; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }`,
      fragmentShader: /* glsl */ `varying vec4 vQ; varying vec3 vN, vWP; ${LOOK}
        void main(){ if(uMirror>.5&&vWP.y<0.) discard; float y=vQ.y, rib=abs(fract(atan(vQ.x,vQ.z)*8./6.2831853)-.5); vec3 v=normalize(cameraPosition-vWP); float f=abs(dot(normalize(vN),v));
        vec3 c=mix(vec3(1.,.46,.13),vec3(1.,.24,.05),smoothstep(.1,1.1,y))*(exp(-y*2.3)*3.+.42)*(.62+.38*f)*(1.-.28*smoothstep(.44,.5,rib))*vQ.w; if(!gl_FrontFacing) c=vec3(1.6,.95,.4)*vQ.w;
        gl_FragColor=uMirror>.5?vec4(c,1./length(vWP-cameraPosition)):vec4(look(c/uGain),1.); }`,
    }),
  )
  paper.frustumCulled = false
  const halo = glow(at.map(([x, y, z, s]) => [x, y, z, s * 3.1]), '#ff7a26', { value: 0.26 }, 'c=drift(c,id); c.y+=.35*s/3.1; s*=vSize;')
  ;(halo.material as ShaderMaterial).uniforms.uLift = uLift
  const group = new Group()
  group.add(paper, halo)
  return group
}

// ---------------------------------------------------------------- kites
// Patang: tissue paper on a bamboo spine and a bent bamboo bow.
const W = 0.56
const H = 0.5
const PATTERN = /* glsl */ `
uniform vec3 uA, uB, uC; uniform float uKind;
float under(float d,float w){ return 1.-smoothstep(-w,w,d); }
vec3 sheet(vec2 p){
  float w=max(fwidth(p.x),fwidth(p.y))*.7, seam=9.; vec3 c=uA;
  if(uKind<.5){ c=mix(uA,uB,under(-p.x,w)); float d=length((p-vec2(0.,.10))*vec2(1.,.9)); c=mix(c,uC,under(d-.29,w)); c=mix(c,mix(uB,uA,under(-p.x,w)),under(d-.15,w)); seam=min(abs(d-.29),abs(d-.15)); }
  else if(uKind<1.5){ vec2 q=p-vec2(0.,.06); float d=max(length(q)-.36,.31-length(q-vec2(.11,.085))); c=mix(c,uB,under(d,w)); vec2 s=q-vec2(.20,.165); float a=atan(s.x,s.y)+.35, k=6.2831853/5.; a=mod(a+k*.5,k)-k*.5; vec2 e=length(s)*vec2(cos(a),abs(sin(a))); c=mix(c,uB,under(dot(e-vec2(.125,0.),normalize(vec2(.62,1.15))),w)); c=mix(c,uB,under(p.y+.56,w)); seam=abs(p.y+.56); }
  else if(uKind<2.5){ float v=p.y-abs(p.x)*.9; c=mix(c,uB,under(v+.02,w)); c=mix(c,uC,under(v+.34,w)); c=mix(c,uB,under(v+.62,w)); seam=min(min(abs(v+.02),abs(v+.34)),abs(v+.62)); }
  else { float u=p.x+p.y, v=p.y-p.x; c=u>0.?(v>0.?uA:uB):(v>0.?uC:uA); vec2 q=abs(vec2(u,v)); c=mix(c,uC,under(max(q.x,q.y)-.22,w)); seam=min(min(q.x,q.y),abs(max(q.x,q.y)-.22)); }
  c*=1.-.16*under(seam-.012,.006+w);
  float bow=abs(p.y-.58*(1.-p.x*p.x)); c*=1.-.34*under(min(abs(p.x),bow)-.010,.008+w);
  return p.y<-1.005?uC:c;
}`

function kiteShapes() {
  const n = 12
  const at: number[] = []
  const ix: number[] = []
  const billow = (x: number, y: number) => -0.2 * x * x - 0.05 * y * y + 0.03 * Math.cos(x * 3.1) * Math.cos(y * 3.1)
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const [u, v] = [(i / n) * 2 - 1, (j / n) * 2 - 1]
      const [x, y] = [(u - v) / 2, (u + v) / 2]
      at.push(x * W, y * H, billow(x, y))
      if (i < n && j < n) {
        const k = j * (n + 1) + i
        ix.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1)
      }
    }
  // the small tail
  const k0 = at.length / 3
  for (let j = 0; j <= 4; j++) for (const s of [-1, 1]) at.push(s * 0.15 * (0.12 + (j / 4) * 0.88) * W * 1.6, -H * (0.9 + 0.085 * j) - 0.002, billow(0, -1) + 0.004)
  for (let j = 0; j < 4; j++) ix.push(k0 + j * 2, k0 + j * 2 + 2, k0 + j * 2 + 1, k0 + j * 2 + 1, k0 + j * 2 + 2, k0 + j * 2 + 3)
  const paper = new BufferGeometry()
  paper.setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  paper.setIndex(ix)
  paper.computeVertexNormals()
  const bow = new QuadraticBezierCurve3(new Vector3(-W, 0, billow(1, 0) - 0.008), new Vector3(0, 1.16 * H, 0.17), new Vector3(W, 0, billow(1, 0) - 0.008))
  const spars = [new TubeGeometry(bow, 24, 0.0045, 5), new CylinderGeometry(0.0055, 0.0055, H * 2.02, 6).translate(0, 0, -0.012)]
  for (const g of spars) g.deleteAttribute('uv')
  return { paper: open(paper), bamboo: open(mergeGeometries(spars)!) }
}

type Kite = { a: string; b: string; c: string; kind: number; s: number; wide: [Spot3, Spot3]; tall: [Spot3, Spot3] }
/** Where it is on screen (0 to 1) and how far away. */
type Spot3 = [number, number, number]
const KITES: Kite[] = [
  { a: '#e30b5d', b: '#ffbe0b', c: '#1343d6', kind: 0, s: 3.1, wide: [[0.185, 0.465, 40], [0.765, 0.4, 9.5]], tall: [[0.2, 0.355, 40], [0.68, 0.25, 12]] },
  { a: '#00854a', b: '#f7f5ee', c: '#f7f5ee', kind: 1, s: 3, wide: [[0.915, 0.4, 42], [0.93, 0.17, 17]], tall: [[0.83, 0.345, 44], [0.2, 0.17, 19]] },
  { a: '#1550e0', b: '#ffbe0b', c: '#e8380d', kind: 2, s: 2.9, wide: [[0.055, 0.41, 56], [0.585, 0.17, 21]], tall: [[0.07, 0.41, 60], [0.42, 0.4, 23]] },
  { a: '#ff6d00', b: '#f7f5ee', c: '#d3122e', kind: 3, s: 2.9, wide: [[0.735, 0.385, 54], [0.915, 0.64, 24]], tall: [[0.94, 0.4, 62], [0.9, 0.42, 30]] },
  { a: '#ffbe0b', b: '#d3122e', c: '#00a3b8', kind: 2, s: 2.8, wide: [[0.825, 0.475, 66], [0.6, 0.62, 33]], tall: [[0.5, 0.37, 84], [0.1, 0.36, 36]] },
  { a: '#00a3b8', b: '#e30b5d', c: '#ffbe0b', kind: 0, s: 2.8, wide: [[0.385, 0.315, 82], [0.83, 0.72, 48]], tall: [[0.36, 0.42, 92], [0.62, 0.45, 54]] },
]

export function createAir(small: boolean) {
  const group = new Group()
  const uLift = { value: 0 }
  const lamps = small ? lanterns(uLift, 26, 0.5) : lanterns(uLift, 40, 1)
  group.add(lamps)

  const { paper, bamboo } = kiteShapes()
  const cane = wet(new MeshPhysicalMaterial({ color: '#b98a4c', roughness: 0.55 }))
  const cord = new BufferGeometry()
  cord.setAttribute('position', new BufferAttribute(Float32Array.from({ length: 49 * 3 }, (_, i) => (i % 3 ? 0 : i / 3 / 48)), 3))
  const flock = KITES.map((q) => {
    const at = new Group()
    const skin = new Mesh(
      paper,
      wet(new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.62, ior: 1.4, side: DoubleSide }), {
        key: 'kite',
        frag: PATTERN,
        uniforms: { uA: { value: rgb(q.a) }, uB: { value: rgb(q.b) }, uC: { value: rgb(q.c) }, uKind: { value: q.kind } },
        vert: `{ float e=smoothstep(.55,1.,abs(position.x)/${W}+abs(position.y)/${H}); transformed.z+=sin(uTime*9.+position.y*17.+position.x*11.)*.007*e+step(position.y,-${H}*.99)*sin(uTime*11.+position.y*30.)*.03; }`,
        start: `diffuseColor.rgb=sheet(vOP.xy/vec2(${W},${H}));`,
        // light that falls on the far side comes through the paper
        end: `{ vec3 n=normalize(vTurn*vON); float s=dot(n,uSun)*dot(n,cameraPosition-vWP); gl_FragColor.rgb+=diffuseColor.rgb*(uSunCol*.42*max(-sign(s)*abs(dot(n,uSun)),0.)+uAmb*.16); }`,
      }),
    )
    const spars = new Mesh(bamboo, cane)
    at.add(skin, spars)
    at.scale.setScalar(q.s)
    const uFrom = { value: at.position }
    const uTo = { value: new Vector3() }
    const string = new Line(
      cord,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...U, uFrom, uTo },
        vertexShader: /* glsl */ `uniform vec3 uFrom, uTo; uniform float uMirror; varying float vT; void main(){ float t=position.x; vT=t; vec3 p=mix(uFrom,uTo,t); p.y-=distance(uFrom,uTo)*.16*t*(1.-t); gl_Position=uMirror>.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`,
        fragmentShader: 'varying float vT; void main(){ gl_FragColor=vec4(.96,.96,.94,.5*(1.-vT*.7)); }',
      }),
    )
    string.frustumCulled = false
    string.renderOrder = 65
    group.add(at, string)
    return { q, at, string, uTo, home: new Vector3(), near: new Vector3(), up: new Vector3() }
  })

  /** Spreads the kites over the sky of this screen, once for the home view and once for About. */
  function arrange(l: Layout, w: number, h: number, focal: number) {
    const put = (out: Vector3, v: View, [sx, sy, d]: Spot3) => {
      out.set(((sx - v.sx) * w * d) / focal, ((v.sy - sy) * h * d) / focal, -d)
      const { x, y, z } = out
      const y2 = y * Math.cos(v.pitch) - z * Math.sin(v.pitch)
      const z2 = y * Math.sin(v.pitch) + z * Math.cos(v.pitch)
      out.set(v.x + x * Math.cos(v.yaw) + z2 * Math.sin(v.yaw), v.y + y2, v.z - x * Math.sin(v.yaw) + z2 * Math.cos(v.yaw))
    }
    for (const k of flock) {
      const [a, b] = l.tall ? k.q.tall : k.q.wide
      put(k.home, l.home, a)
      put(k.near, l.about, b)
      k.up.set(0, Math.cos(l.about.pitch), Math.sin(l.about.pitch)).multiplyScalar(b[2] / focal)
    }
  }

  /** hour: 0 midday, 1 night. The kites are brought in before it gets dark. */
  function fly(dt: number, now: number, hour: number) {
    const night = U.uNight.value
    uLift.value += (night - uLift.value) * (1 - Math.exp(-dt * (night ? 0.55 : 3)))
    lamps.visible = uLift.value > 0.03
    const down = smooth(0.12, 0.62, hour)
    const e = smooth(0, 1, trip.open) * (1 - smooth(0, 1, trip.last))
    flock.forEach((k, i) => {
      k.at.visible = k.string.visible = down < 1
      if (down === 1) return
      const t = now * 0.42 + i * 2.1
      const far = mix(1, 0.34, e)
      k.at.position.lerpVectors(k.home, k.near, e).addScaledVector(k.up, trip.rise * e) // out of the way of the words
      const p = k.at.position
      p.x += (Math.sin(t) * 1.1 + Math.sin(t * 2.3 + i) * 0.35) * far
      p.y += (Math.sin(t * 1.37 + i) * 0.7 + Math.sin(t * 3.1) * 0.16) * far - down * (p.y + 6)
      const side = Math.sign(k.home.x) || 1
      k.uTo.value.set(p.x + mix(side * 34, 7 + i * 2.5, e), -1.5, p.z + mix(14, 3, e)) // at About they lead away from the words
      k.at.rotation.set(0.32 + Math.sin(t * 1.9) * 0.07, Math.sin(t * 0.8 + i) * 0.32, -Math.cos(t) * 0.26 - side * 0.1 + Math.sin(t * 4.1) * 0.03)
    })
  }
  return { group, arrange, fly, flock, uLift }
}
