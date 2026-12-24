import { DoubleSide, Group, Mesh, MeshPhysicalMaterial, SphereGeometry, Vector3 } from 'three'
import { projects } from '../projects'
import { BRASS, CEDAR, CHALK, CLOTH, LENS, open, PAINT, PAPER, U, wet, type Finish } from './base'
import { unpack } from './pack'

// The props that belong to the projects. Modelled in Blender, packed by glb2bin.py.

// ------------------------------------------------------------------ what they are made of
/** Looks through solid glass: bends the ray on the way in, finds what is inside, bends it on the way out. */
const THROUGH = /* glsl */ `
uniform vec3 uSoak; uniform vec4 uShape; // shape: 0 drop with a white cross, 1 bottle with perfume in it
bool slab(vec3 o,vec3 d,vec3 h,out float near,out float far,out vec3 n){ vec3 i=1./d, a=(-h-o)*i, b=(h-o)*i, lo=min(a,b), hi=max(a,b); near=max(max(lo.x,lo.y),lo.z); far=min(min(hi.x,hi.y),hi.z); n=-sign(d)*step(lo.yzx,lo.xyz)*step(lo.zxy,lo.xyz); return near<far&&far>0.; }
vec3 around(vec3 d){ return textureLod(envMap,envMapRotation*normalize(d),1.2).rgb*envMapIntensity; }
vec3 sunny(vec3 d){ return uSunCol*(pow(max(dot(normalize(d),uSun),0.),90.)*9.+pow(max(dot(normalize(d),uSun),0.),9.)*.55); }
vec3 through(vec3 N){
  vec3 V=normalize(vWP-cameraPosition), o=vOP, v=normalize(vOP-vEye), n=normalize(vON); if(dot(n,v)>0.) n=-n; vec3 a=refract(v,n,1./1.45); float t,f; vec3 m,c;
  if(uShape.x<.5){
    float len=1.05*max(dot(-n,a),0.); vec3 out2=normalize(n*.52+a*len), b=refract(a,-out2,1.45); if(dot(b,b)<.01) b=reflect(a,-out2); b=vTurn*b;
    c=(around(b)*1.25+sunny(b))*exp(-uSoak*len)+vec3(.30,.008,.012)*(uSunCol*.34+uAmb*.8)*(1.-exp(-3.*len));
    vec3 q=o-vec3(0.,.47,0.); float best=9.; vec3 hn=vec3(0.);
    if(slab(q,a,vec3(.075,.215,.058),t,f,m)&&t>0.&&t<best){ best=t; hn=m; } if(slab(q,a,vec3(.215,.075,.058),t,f,m)&&t>0.&&t<best){ best=t; hn=m; }
    if(best<9.){ vec3 w=vTurn*hn; c=(uSunCol*max(dot(w,uSun),0.)*.6+uAmb*(.70+.45*w.y))*mix(.55,1.,smoothstep(-.215,.02,q.y+a.y*best))*exp(-uSoak*best*.13); }
  } else {
    vec3 q=o-vec3(0.,.43,0.); slab(q,a,vec3(.34,.43,.19),t,f,m); vec3 e=q+a*f, en=step(abs(abs(e)-vec3(.34,.43,.19)),vec3(.004))*sign(e); en=normalize(en+1e-4); vec3 b=refract(a,-en,1.45); if(dot(b,b)<.01) b=reflect(a,-en);
    c=around(vTurn*b)*exp(-vec3(.20,.12,.16)*f); float jn,jf;
    if(slab(q+vec3(0.,.04,0.),a,vec3(.262,.265,.118),jn,jf,m)){ float d=jf-max(jn,0.); vec3 w=vTurn*m; c=c*exp(-uSoak*(d+.05))*1.5+vec3(.50,.17,.018)*(uSunCol*.22+uAmb*.5)*(1.-exp(-6.*d)); c+=around(reflect(vTurn*a,w))*.05+sunny(vTurn*a)*vec3(.6,.26,.03)*.25; }
  }
  return c;
}`

const uniform = <T>(value: T) => ({ value })
const F = (o: ConstructorParameters<typeof MeshPhysicalMaterial>[0], f?: Finish) => wet(new MeshPhysicalMaterial(o), { play: 0.4, ...f })
const glass = (shape: number, soak: [number, number, number]) =>
  F({ color: '#000000', roughness: 0.03, ior: 1.5 }, { key: 'glass', play: 0, eye: true, frag: THROUGH, uniforms: { uSoak: uniform(new Vector3(...soak)), uShape: uniform({ x: shape, y: 0, z: 0, w: 0 }) }, end: `{ float fr=.04+.96*pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.); gl_FragColor.rgb=totalSpecular+through(vWN)*(1.-fr); }` })

const MADE_OF: Record<string, () => MeshPhysicalMaterial> = {
  cloth: () => F({ color: '#1b3a5c', roughness: 0.92 }, { pat: CLOTH }),
  silk: () => F({ color: '#e59a12', roughness: 0.42 }, { rough: 0.1, grain: 20 }),
  paint: () => F({ color: '#ffb909', roughness: 0.2, ior: 1.6 }, { rough: 0.01 }),
  cedar: () => F({ color: '#d9a066', roughness: 0.7 }, { pat: CEDAR }),
  lead: () => F({ color: '#22252a', roughness: 0.38, metalness: 0.4 }),
  steel: () => F({ color: '#c9ced3', roughness: 0.27, metalness: 1 }, { rough: 0.03, grain: 9 }),
  chrome: () => F({ color: '#eef1f4', roughness: 0.05, metalness: 1 }, { rough: 0.004 }),
  rubber: () => F({ color: '#e2607a', roughness: 0.7 }),
  yellow: () => F({ color: '#ffc408', roughness: 0.2, ior: 1.6 }, { rough: 0.012, grain: 2 }),
  black: () => F({ color: '#15181b', roughness: 0.38 }, { rough: 0.05, grain: 26 }),
  red: () => F({ color: '#d01a10', roughness: 0.16, ior: 1.65 }, { rough: 0.008 }),
  ruby: () => glass(0, [0.4, 6.8, 5.8]),
  glass: () => glass(1, [0.5, 3.4, 13]),
  amber: () => F({ color: '#ff8a05', roughness: 0.1, ior: 1.6, emissive: '#ff7a00', emissiveIntensity: 0.12 }, { pat: LENS, play: 0 }),
  bulb: () => F({ color: '#fff0cf', roughness: 0.2, emissive: '#ffb45a', emissiveIntensity: 0.2 }),
  blue: () => F({ color: '#0f49cf', roughness: 0.3, ior: 1.6 }, { pat: PAINT, rough: 0.02, grain: 3 }),
  brass: () => F({ color: '#d79f3c', roughness: 0.2, metalness: 1 }, { pat: BRASS, rough: 0.02, grain: 4 }),
  gold: () => F({ color: '#e8b04a', roughness: 0.16, metalness: 1 }),
  lacquer: () => F({ color: '#131114', roughness: 0.06, ior: 1.7 }),
  paper: () => F({ color: '#fbfaf4', roughness: 0.9, side: DoubleSide }, { pat: PAPER }),
  green: () => F({ color: '#0a8a60', roughness: 0.32 }, { rough: 0.02, grain: 30 }),
  deepgreen: () => F({ color: '#06402f', roughness: 0.4 }, { rough: 0.02, grain: 30 }),
  white: () => F({ color: '#f3f0e8', roughness: 0.35 }),
  lcd: () => F({ color: '#bccb9b', roughness: 0.16 }),
  ink: () => F({ color: '#131d17', roughness: 0.5 }),
  solar: () => F({ color: '#1c1214', roughness: 0.08 }),
  orange: () => F({ color: '#ee4e1c', roughness: 0.35 }),
  slate: () => F({ color: '#1a1d20', roughness: 0.5 }, { pat: CHALK }),
  cyan: () => F({ color: '#0fb4c8', roughness: 0.3 }),
  cork: () => F({ color: '#c08d54', roughness: 0.95 }, { pat: CEDAR }),
  scroll: () => F({ color: '#f2e2bd', roughness: 0.9, emissive: '#ffab4d' }, { pat: CEDAR }),
  bottleglass: () => F({ color: '#0c2a22', roughness: 0.03, ior: 1.6, transparent: true, depthWrite: false, side: DoubleSide }, { play: 0, key: 'thin', end: '{ float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),1.6), a=(.16+.74*fr)*(gl_FrontFacing?1.:.7)*mix(.45,1.,smoothstep(-.03,.01,vWP.y)); vec3 g=mix(vec3(.13,.46,.33),vec3(.012,.11,.075),fr)*(uAmb*.9+uSunCol*.24); gl_FragColor=vec4(g+totalSpecular*1.4/a,a); }' }),
}

const SKIP = new Set(['bloodpk_cross', 'pos_juice'])
/** Moving parts and see-through parts, and the thing each belongs to. */
const OF: Record<string, [string, number, number, number]> = { water_lever: ['water', 0, 1.62, -0.06], clips_stick: ['clips', -0.66, 1.14, 0], fog_lens: ['fog', 0, 0, 0], pos_glass: ['pos', 0, 0, 0], mail_in: ['mail', 0, 0, 0] }

export async function loadThings(base: string) {
  const list = await unpack(`${base}world/things.bin`)
  const mats = new Map<string, MeshPhysicalMaterial>()
  const things: Record<string, Group> = {}
  const parts: Record<string, Mesh> = {}
  for (const h of list.filter((x) => !SKIP.has(x.name))) {
    const made = h.parts.map(([k]) => {
      if (!mats.has(k)) mats.set(k, MADE_OF[k]())
      return mats.get(k)!
    })
    const m = new Mesh(h.g, made.length > 1 ? made : made[0]) // a list of one would not be drawn
    m.castShadow = h.name !== 'mail'
    m.renderOrder = -8
    if (h.name === 'mail') m.renderOrder = 62 // glass, so after the water behind it
    m.receiveShadow = h.name !== 'fazaia' // thin paper lets the light through
    parts[h.name] = m
    const [owner, x, y, z] = OF[h.name] ?? [h.name, 0, 0, 0]
    m.position.set(x, y, z)
    ;(things[owner] ??= new Group()).add(m)
  }
  return { things, parts, mats }
}

// ------------------------------------------------------------------ how they behave
/** y: how deep it stands. s: size. turn: the side it shows first. tall: how far it has to sink to be gone. */
type Act = { y: number; s: number; turn: number; tall: number; move?: (g: Group, t: number, p: Record<string, Mesh>) => void }

const beat = (t: number) => Math.exp(-(((t % 1.25) - 0.12) ** 2) / 0.003) + 0.7 * Math.exp(-(((t % 1.25) - 0.36) ** 2) / 0.004)
const ACTS: Record<string, Act> = {
  sat: { y: 0.02, s: 1.06, turn: -0.3, tall: 1.7, move: (g, t) => g.rotation.set(0.16 + Math.sin(t * 1.1) * 0.045, g.rotation.y, Math.sin(t * 0.85) * 0.05) },
  eyeside: { y: 0.16, s: 1.12, turn: 0.25, tall: 1.6, move: (g, t) => (g.rotation.x = Math.sin(t * 1.3) * 0.05 + 0.03 * Math.sin(t * 34) * Math.max(0, Math.sin(t * 1.6)) ** 6) },
  bloodpk: {
    y: -0.14, s: 1.06, turn: 0, tall: 1.7,
    move: (g, t) => {
      const b = beat(t)
      g.scale.set(1.06 * (1 + b * 0.03), 1.06 * (1 - b * 0.022), 1.06 * (1 + b * 0.03))
    },
  },
  fog: { y: 0.36, s: 1.0, turn: -0.75, tall: 2.1, move: (g, t) => (g.rotation.y += Math.sin(t * 0.7) * 0.18) },
  water: { y: -0.3, s: 1.1, turn: 0.95, tall: 2.0, move: (_, t, p) => (p.water_lever.rotation.x = -0.2 + Math.sin(t * 2.4) * 0.26) },
  lahore: { y: -0.05, s: 1.0, turn: 0, tall: 2.1 },
  pos: { y: -0.1, s: 1.22, turn: -0.35, tall: 1.7 },
  fazaia: {
    y: 0.62, s: 1.1, turn: 0.8, tall: 3.1,
    // glides from side to side, leaning into every turn
    move: (g, t) => {
      const a = t * 0.8
      g.position.x += Math.sin(a) * 0.32
      g.position.y += Math.sin(a * 2) * 0.1
      g.rotation.set(-0.33 + Math.cos(a * 2) * 0.07, g.rotation.y + Math.cos(a) * 0.25, 0.42 + Math.cos(a) * 0.22, 'YXZ')
    },
  },
  easify: { y: -0.04, s: 1.02, turn: -0.35, tall: 1.8 },
  clips: {
    y: 0.02, s: 1.05, turn: -0.3, tall: 1.8,
    move: (_, t, p) => {
      const k = t % 3.4
      p.clips_stick.rotation.z = k < 0.16 ? 0.52 * (1 - k / 0.16) : 0.52 * Math.min(1, Math.max(0, (k - 0.9) / 1.4)) ** 0.6
    },
  },
}

export type Cast = Awaited<ReturnType<typeof createCast>>

export async function createCast(base: string, touch: (x: number, z: number, size: number, force: number) => void) {
  const { things, parts, mats } = await loadThings(base)
  const all = new Group()
  const cast = projects.map((q) => {
    const g = things[q.id]
    g.visible = false
    all.add(g)
    return { g, act: ACTS[q.id], up: 0, since: 0, rang: 0 }
  })
  const update = (dt: number, now: number, top: number, on: boolean, x: number, z: number, spin: number) => {
    cast.forEach((c, i) => {
      const want = on && i === top
      const was = c.up
      c.up = Math.min(1, Math.max(0, c.up + (want ? dt / 1.15 : -dt / 0.55)))
      if (want && was === 0) c.since = 0
      c.since += dt
      c.g.visible = c.up > 0
      if (!c.g.visible) return
      const k = 1 - c.up
      const e = want ? 1 - k * k * k + Math.sin(c.up * Math.PI) * 0.06 : 1 - k * k // comes up with a little overshoot
      const { act, g } = c
      g.position.set(x, act.y + (e - 1) * act.tall + Math.sin(now * 1.25 + i) * 0.028, z)
      g.scale.setScalar(act.s)
      g.rotation.set(0, act.turn + Math.sin(now * 0.4) * 0.3 + k * 1.5 + (want ? spin : 0), 0)
      act.move?.(g, c.since, parts)
      // rings on the water while it moves through, and small ones while it floats
      if (act.y < 0.5 && now - c.rang > (c.up < 1 ? 0.07 : 0.62)) {
        c.rang = now
        const a = Math.random() * 6.3
        const r = c.up < 1 ? 0.35 : 0.42
        touch(x + Math.cos(a) * r, z + Math.sin(a) * r * 0.6, c.up < 1 ? 0.3 : 0.26, c.up < 1 ? 0.05 : 0.007)
      }
    })
  }

  // ---------------------------------------------------------------- a message in a bottle
  const bottle = new Group()
  const inside = new Group()
  for (const m of [...things.mail.children]) {
    m.position.y -= 0.5
    inside.add(m)
  }
  inside.scale.setScalar(1.25)
  bottle.add(inside)
  all.add(bottle)
  const b = { up: 0, v: 0, roll: 0.6, spin: 0, rang: 0 }
  const drift = (dt: number, now: number, on: boolean, x: number, z: number) => {
    bottle.visible = on
    if (!on) return
    mats.get('scroll')!.emissiveIntensity = U.uNight.value * 0.5 // the letter glows in the dark
    if (b.up > 0 || b.v > 0) {
      b.v -= dt * 7
      b.up += b.v * dt
      if (b.up <= 0) {
        touch(x, z, 0.5, Math.min(0.16, -b.v * 0.06))
        b.v = b.v < -1.2 ? -b.v * 0.32 : 0
        b.up = 0
      }
    }
    b.spin *= Math.exp(-dt * 0.9)
    b.roll += b.spin * dt
    bottle.position.set(x, 0.03 + Math.sin(now * 1.15) * 0.022 + b.up, z)
    bottle.rotation.set(0, 0.42 + Math.sin(now * 0.31) * 0.16, 1.24 + Math.sin(now * 0.83) * 0.06 - b.up * 0.5, 'YXZ')
    inside.rotation.y = b.roll + Math.sin(now * 0.57) * 0.25
    if (now - b.rang > 0.8 && b.up === 0) {
      b.rang = now
      touch(x + Math.random() * 0.4 - 0.2, z + 0.1, 0.24, 0.008)
    }
  }
  /** Hops out of the water for joy. */
  const cheer = () => {
    b.v = 2.7
    b.up = Math.max(b.up, 0.001)
    b.spin = 9
    bottle.visible && touch(bottle.position.x, bottle.position.z, 0.5, 0.14)
  }
  return { all, cast, parts, mats, things, update, drift, cheer }
}

/** One thing for every program the scene will need later, so that nothing has to be prepared in the middle of the trip. */
export const samples = () => ['red', 'paper', 'ruby', 'bottleglass'].map((k) => new Mesh(open(new SphereGeometry(0.1, 4, 3).deleteAttribute('uv')), MADE_OF[k]()))
