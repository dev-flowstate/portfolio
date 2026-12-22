import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, RingGeometry, Shape, SphereGeometry, Texture, TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import { projects } from '../projects'
import { ABOUT, FIRST, GAP, MAIL, smooth, trip } from '../trip'
import { dice, material } from './base'
import { drop, Kit } from './solid'

export type Tick = {
  dt: number
  now: number
  place: (o: Object3D, x: number, y: number, z: number, yaw?: number) => void
  camera: PerspectiveCamera
  night: number
  day: number
  wind: number
}

/** Something that stands on the planet. `move` gets the time and how grown it is (0..1). */
type Mark = { group: Group; move?: (now: number, t: Tick) => void }

const tau = Math.PI * 2

// ---------------------------------------------------------------- small shared pieces

/** A soft cone of light. */
function beam(length: number, wide: number, color: string) {
  const g = new ConeGeometry(wide, length, 28, 1, true).translate(0, -length / 2, 0).rotateZ(Math.PI / 2)
  const mat = material(
    /* glsl */ `varying float vL; varying vec3 vN2, vV; void main() { vec4 w = modelMatrix * vec4(position, 1.); vL = length(position) / ${length.toFixed(2)}; vN2 = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    /* glsl */ `uniform vec3 uC; varying float vL; varying vec3 vN2, vV; void main() { float e = abs(dot(normalize(vN2), vV)); gl_FragColor = vec4(uC * pow(1. - clamp(vL, 0., 1.), 1.5) * smoothstep(0., .9, e) * mix(.30, .85, uNight), 1.); }`,
    { uC: { value: new (class { r = 0; g = 0; b = 0 })() } },
    { transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide },
  )
  const n = parseInt(color.slice(1), 16)
  mat.uniforms.uC.value = new Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
  return new Mesh(g, mat)
}

let soft: CanvasTexture | undefined
/** The soft dark spot under things that stand on the ground. */
function spot(w: number, d = w, strength = 0.42) {
  if (!soft) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const x = c.getContext('2d')!
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64)
    g.addColorStop(0, 'rgba(8,24,30,1)')
    g.addColorStop(0.5, 'rgba(8,24,30,.55)')
    g.addColorStop(1, 'rgba(8,24,30,0)')
    x.fillStyle = g
    x.fillRect(0, 0, 128, 128)
    soft = new CanvasTexture(c)
  }
  const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: soft, transparent: true, opacity: strength, depthWrite: false }))
  m.position.y = 0.05
  m.renderOrder = 1
  return m
}

/** Small drifting puffs cut from the same clouds as the sky. */
function puffs(clouds: Texture, list: [number, number, number, number][], color: string, alpha: number) {
  const g = new Group()
  list.forEach(([x, y, z, s], i) => {
    const geo = new PlaneGeometry(s, s / 2)
    const uv = geo.attributes.uv
    const c = i % 6
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((c % 2) + uv.getX(k) * 0.98 + 0.01) / 2, (2 - Math.floor(c / 2) + uv.getY(k) * 0.98 + 0.01) / 3)
    const m = new Mesh(
      geo,
      material(
        /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        /* glsl */ `uniform sampler2D uMap; uniform vec3 uC; uniform float uA; varying vec2 vUv; void main() { vec4 t = texture2D(uMap, vUv); gl_FragColor = vec4(uC * (.78 + .26 * t.r) * mix(1., .42, uNight), t.a * uA); }`,
        { uMap: { value: clouds }, uC: { value: hex(color) }, uA: { value: alpha } },
        { transparent: true, depthWrite: false },
      ),
    )
    m.position.set(x, y, z)
    m.userData = { x, y, k: i }
    m.renderOrder = 3
    g.add(m)
  })
  return g
}

const hex = (c: string) => {
  const n = parseInt(c.slice(1), 16)
  return new Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

// ---------------------------------------------------------------- one landmark for every project

const makers: Record<string, (clouds: Texture) => Mark> = {
  // A pile of books, a pencil, and a graduation cap that will not stay down.
  sat() {
    const k = new Kit()
    const book = (w: number, h: number, d: number, c: string, y: number, r: number) => {
      const o = { r: [0, r, 0] as [number, number, number] }
      k.soft(w, h * 0.17, d, c, [0, y, 0], { ...o, b: 0.03 })
      k.soft(w, h * 0.17, d, c, [0, y + h * 0.83, 0], { ...o, b: 0.03 })
      k.box(w * 0.95, h * 0.7, d * 0.93, '#FFF6DF', [0, y + h * 0.15, 0], o)
      k.box(w * 0.07, h * 0.95, d, c, [-w * 0.47 * Math.cos(r), y + h * 0.02, w * 0.47 * Math.sin(r)], o)
    }
    book(2.7, 0.56, 1.9, '#12506B', 0, 0.12)
    book(2.45, 0.5, 1.75, '#FF6A4D', 0.56, -0.14)
    book(2.2, 0.46, 1.6, '#FFC93C', 1.06, 0.2)
    const p: [number, number, number] = [0, 0, -0.42]
    const at = (h: number): [number, number, number] => [1.62 + Math.sin(0.42) * h * 1, Math.cos(0.42) * h, 0.35]
    k.tube(0.17, 0.17, 0.3, '#FF8FB0', at(0), { r: p, n: 6 })
    k.tube(0.18, 0.18, 0.16, '#C9D3DA', at(0.3), { r: p, n: 18 })
    k.tube(0.17, 0.17, 2.1, '#FFB81F', at(0.46), { r: p, n: 6 })
    k.cone(0.17, 0.42, '#FFE2B0', at(2.56), { r: p, n: 18 })
    k.cone(0.06, 0.15, '#22303A', at(2.85), { r: p, n: 12 })
    const group = new Group()
    group.add(spot(4.6, 3), k.mesh())
    const c = new Kit()
    c.tube(0.5, 0.56, 0.4, '#1C2B45')
    c.box(1.75, 0.1, 1.75, '#24365A', [0, 0.38, 0], { r: [0, Math.PI / 4, 0] })
    c.ball(0.08, '#FFC93C', [0, 0.52, 0])
    c.tube(0.025, 0.025, 0.62, '#FFC93C', [0.62, -0.1, 0.62])
    c.box(0.62 * 1.42, 0.03, 0.04, '#FFC93C', [0.31, 0.5, 0.31], { r: [0, -Math.PI / 4, 0] })
    c.cone(0.1, 0.3, '#FFC93C', [0.62, -0.34, 0.62])
    const cap = c.mesh()
    group.add(cap)
    return {
      group,
      move(now) {
        const j = Math.abs(Math.sin(now * 1.5))
        cap.position.y = 1.55 + j * 0.55
        cap.rotation.set(Math.sin(now * 1.5) * 0.12, now * 0.5, 0.1)
      },
    }
  },

  // A lighthouse: a guide for when you cannot see.
  eyeside() {
    const k = new Kit()
    const r = (h: number) => 0.86 - h * 0.115
    for (let i = 0; i < 5; i++) k.tube(r((i + 1) * 0.58), r(i * 0.58), 0.58, i % 2 ? '#FFD400' : '#151515', [0, 0.1 + i * 0.58, 0])
    k.tube(0.78, 0.7, 0.12, '#FFFFFF', [0, 3, 0])
    for (let i = 0; i < 10; i++) k.tube(0.02, 0.02, 0.3, '#151515', [Math.cos((i / 10) * tau) * 0.7, 3.12, Math.sin((i / 10) * tau) * 0.7])
    k.add(new TorusGeometry(0.7, 0.025, 8, 40).rotateX(Math.PI / 2), '#151515', [0, 3.42, 0])
    k.tube(0.36, 0.36, 0.56, '#FFF3B8', [0, 3.1, 0], { glow: 1 })
    k.add(new SphereGeometry(0.46, 28, 14, 0, tau, 0, Math.PI / 2), '#151515', [0, 3.64, 0])
    k.ball(0.09, '#FFD400', [0, 4.14, 0])
    k.soft(0.42, 0.72, 0.12, '#FFD400', [0, 0.1, 0.84], { b: 0.05 })
    const d = dice(5)
    for (let i = 0; i < 9; i++) k.rock(0.2 + d() * 0.26, i % 2 ? '#5A5A55' : '#77776F', [Math.cos((i / 9) * tau) * (1.05 + d() * 0.4), 0.05, Math.sin((i / 9) * tau) * (1.05 + d() * 0.4)])
    // The raised yellow paving that people follow with a cane.
    for (let i = 0; i < 4; i++) k.soft(0.42, 0.07, 0.34, '#FFD400', [0, 0.03, 1.32 + i * 0.4], { b: 0.03 })
    const group = new Group()
    const lamp = new Group()
    const a = beam(7, 1.15, '#FFE98A')
    const b = beam(7, 1.15, '#FFE98A')
    b.rotation.y = Math.PI
    lamp.add(a, b)
    lamp.position.y = 3.38
    group.add(spot(4, 3.4), k.mesh(), lamp)
    return { group, move: (now) => void (lamp.rotation.y = now * 0.7) }
  },

  // Trees whose crowns are drops of blood. They beat like a heart.
  bloodpk() {
    const group = new Group()
    group.add(spot(5, 3))
    const crowns: [Mesh, number][] = []
    for (const [x, z, s, c] of [[-0.15, 0, 1.5, '#E0142F'], [-1.55, 0.35, 0.95, '#FF5A6B'], [1.35, 0.3, 1.08, '#B80F2B'], [2.15, -0.5, 0.7, '#FF7F8A']] as const) {
      const t = new Kit().tube(0.07 * s, 0.13 * s, 1.05 * s, '#FFFFFF').mesh()
      const k = new Kit().lathe(drop(0.44), c, [0, -0.1, 0], { s: 1.75 })
      k.ball(0.13, '#FFFFFF', [-0.34, 0.52, 0.5], { s: [0.75, 1.5, 0.5], r: [0, 0, -0.35] })
      const m = k.mesh()
      t.position.set(x, 0, z)
      m.position.set(x, 0.95 * s, z)
      crowns.push([m, s])
      group.add(t, m)
    }
    return {
      group,
      move(now) {
        const q = (now * 1.05) % 1
        const beat = Math.exp(-Math.pow((q - 0.1) / 0.06, 2)) + 0.65 * Math.exp(-Math.pow((q - 0.32) / 0.07, 2))
        crowns.forEach(([m, s]) => m.scale.setScalar(s * (1 + 0.075 * beat)))
      },
    }
  },

  // A small car finding its way along a foggy road.
  fog(clouds) {
    const group = new Group()
    const k = new Kit()
    k.tube(0.05, 0.07, 3.1, '#3A4252', [-1.9, 0, -0.2]).tube(0.04, 0.04, 0.9, '#3A4252', [-1.05, 3.02, -0.2], { r: [0, 0, Math.PI / 2] })
    k.soft(0.5, 0.12, 0.26, '#3A4252', [-1.1, 2.94, -0.2], { b: 0.04 }).soft(0.42, 0.06, 0.2, '#FFF4C2', [-1.1, 2.9, -0.2], { glow: 1, b: 0.02 })
    k.tube(0.04, 0.05, 1.5, '#8A93A3', [1.8, 0, -0.4])
    k.tube(0.52, 0.52, 0.07, '#FFFFFF', [1.8, 1.7, -0.36], { r: [Math.PI / 2, 0, 0], n: 3 }).tube(0.42, 0.42, 0.07, '#C9FF2E', [1.8, 1.7, -0.33], { r: [Math.PI / 2, 0, 0], n: 3 })
    for (let i = 0; i < 3; i++) k.soft(0.34 - i * 0.05, 0.045, 0.03, '#10131A', [1.8, 1.55 + i * 0.1, -0.24], { b: 0.01 })
    group.add(spot(4.4, 2.4, 0.25), k.mesh())

    const c = new Kit()
    c.soft(1.95, 0.42, 0.92, '#2F45FF', [0, 0.2, 0], { b: 0.14 }).soft(1.12, 0.42, 0.8, '#2F45FF', [-0.1, 0.55, 0], { b: 0.14 })
    c.soft(0.98, 0.28, 0.84, '#16204A', [-0.1, 0.6, 0], { b: 0.08 }).box(0.09, 0.36, 0.86, '#2F45FF', [-0.12, 0.57, 0])
    c.box(1.97, 0.07, 0.94, '#C9FF2E', [0, 0.34, 0])
    for (const x of [-0.58, 0.6]) for (const z of [-0.42, 0.42]) c.tube(0.21, 0.21, 0.16, '#14161C', [x, 0.2, z + 0.08], { r: [-Math.PI / 2, 0, 0] }).tube(0.1, 0.1, 0.18, '#DDE3EA', [x, 0.2, z + 0.09], { r: [-Math.PI / 2, 0, 0] })
    for (const z of [-0.28, 0.28]) c.ball(0.09, '#FFFBE0', [0.95, 0.42, z], { glow: 1 }).ball(0.07, '#FF4A4A', [-0.96, 0.42, z], { glow: 1 })
    const car = new Group()
    car.add(c.mesh(), spot(2.4, 1.3, 0.5))
    for (const z of [-0.28, 0.28]) {
      const b = beam(3.2, 0.62, '#FFF6C8')
      b.position.set(1, 0.42, z)
      b.rotation.set(0, 0, -0.06)
      car.add(b)
    }
    group.add(car)
    const mist = puffs(clouds, [[-1.6, 1.1, 1.2, 3.4], [1.5, 0.7, 2.9, 3], [0.4, 2.6, -0.8, 4.2], [-0.6, 0.5, 3.4, 2.6], [2.6, 1.9, 0.6, 3]], '#F4F6F8', 0.62)
    group.add(mist)
    return {
      group,
      move(now) {
        const s = Math.sin(now * 0.45)
        car.position.set(s * 1.25, 0.04 + Math.abs(Math.sin(now * 9)) * 0.012, 1.5)
        car.rotation.y = Math.cos(now * 0.45) >= 0 ? 0 : Math.PI
        mist.children.forEach((m) => (m.position.x = m.userData.x + Math.sin(now * 0.25 + m.userData.k * 1.7) * 0.9))
      },
    }
  },

  // A water tower, a drop, a pond, and the white bird from the site's own picture.
  water() {
    const group = new Group()
    const k = new Kit()
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) k.tube(0.055, 0.075, 2.05, '#F2F6FA', [x * 1.12, 0, z * 1.12], { r: [z * 0.075, 0, -x * 0.075] })
    for (const y of [0.7, 1.4]) k.box(1.3, 0.06, 0.06, '#F2F6FA', [0, y, 0.62]).box(1.3, 0.06, 0.06, '#F2F6FA', [0, y, -0.62]).box(0.06, 0.06, 1.3, '#F2F6FA', [0.62, y, 0]).box(0.06, 0.06, 1.3, '#F2F6FA', [-0.62, y, 0])
    k.tube(0.96, 0.96, 0.1, '#17329C', [0, 1.98, 0]).tube(0.9, 0.9, 1.12, '#2A55E8', [0, 2.06, 0]).tube(0.915, 0.915, 0.26, '#FFFFFF', [0, 2.5, 0]).cone(1.06, 0.62, '#17329C', [0, 3.18, 0]).ball(0.08, '#FFC857', [0, 3.84, 0])
    k.lathe(drop(0.4), '#36C6EE', [0, 2.36, 0.9], { s: [0.5, 0.56, 0.16] })
    k.tube(0.07, 0.07, 0.6, '#C5CFDA', [0.78, 1.62, 0.5], { r: [0, 0, -0.9] }).tube(0.06, 0.07, 0.3, '#C5CFDA', [1.24, 1.68, 0.5])
    k.add(new SphereGeometry(10.05, 40, 8, 0, tau, 0, 0.128), '#39CBE4', [1.35, -10.03, 1.05]).add(new SphereGeometry(10.04, 40, 8, 0, tau, 0, 0.142), '#D8FFF2', [1.35, -10.03, 1.05])
    // the bird
    k.ball(0.24, '#FFFFFF', [2.1, 0.72, 1.05], { s: [1.45, 0.85, 0.7], r: [0, 0, 0.35] })
    k.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(1.86, 0.8, 1.05), new Vector3(1.62, 0.98, 1.05), new Vector3(1.78, 1.2, 1.05), new Vector3(1.6, 1.38, 1.05)]), 18, 0.05, 10), '#FFFFFF')
    k.ball(0.09, '#FFFFFF', [1.57, 1.4, 1.05], { s: [1.25, 0.95, 0.9] }).cone(0.035, 0.36, '#FFB52E', [1.5, 1.4, 1.05], { r: [0, 0, 1.72] })
    k.tube(0.018, 0.018, 0.6, '#FFB52E', [2.04, 0.04, 1.0]).tube(0.018, 0.018, 0.6, '#FFB52E', [2.2, 0.04, 1.12])
    group.add(spot(3.2, 3), k.mesh())
    const d = new Kit().lathe(drop(0.42), '#5FD9F5', [0, 0, 0], { s: 0.24 }).mesh()
    const rings = [0, 1].map(() => {
      const m = new Mesh(new RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false }))
      m.position.set(1.4, 0.08, 0.55)
      group.add(m)
      return m
    })
    group.add(d)
    return {
      group,
      move(now) {
        const q = (now / 1.7) % 1
        const f = Math.max(0, q - 0.35) / 0.65
        d.position.set(1.4, 1.6 - 1.55 * f * f, 0.55)
        d.scale.setScalar(q < 0.35 ? q / 0.35 : f > 0.98 ? 0.01 : 1)
        rings.forEach((m, i) => {
          const u = (now / 1.7 + 0.02 - i * 0.16 + 1) % 1
          m.scale.setScalar(0.1 + u * 0.85)
          ;(m.material as MeshBasicMaterial).opacity = Math.max(0, 0.8 - u * 0.95)
        })
      },
    }
  },

  // Old Lahore: red sandstone, white domes, and kites.
  lahore() {
    const k = new Kit()
    const stone = '#C8492F'
    const dark = '#A33520'
    const white = '#FFF7EC'
    k.soft(4.1, 0.24, 1.7, '#E7B98C', [0, 0, 0], { b: 0.05 }).soft(3.8, 0.12, 1.5, '#F4D3AE', [0, 0.24, 0], { b: 0.04 })
    k.box(3.1, 1.15, 0.95, stone, [0, 0.36, -0.1]).box(3.2, 0.1, 1.02, white, [0, 1.5, -0.1])
    for (let i = -7; i <= 7; i++) k.box(0.12, 0.13, 0.06, white, [i * 0.21, 1.6, 0.38])
    const arch = (w: number, h: number) => {
      const s = new Shape()
      s.moveTo(-w / 2, 0)
      s.lineTo(-w / 2, h * 0.55)
      s.quadraticCurveTo(-w / 2, h * 0.86, 0, h)
      s.quadraticCurveTo(w / 2, h * 0.86, w / 2, h * 0.55)
      s.lineTo(w / 2, 0)
      return s
    }
    const door = (w: number, h: number, x: number, y: number, z: number, c: string, glow = 0) => k.add(new ExtrudeGeometry(arch(w, h), { depth: 0.05, bevelEnabled: false, curveSegments: 14 }), c, [x, y, z], { glow })
    k.box(1.15, 1.72, 0.3, stone, [0, 0.36, 0.42]).box(1.25, 0.09, 0.36, white, [0, 2.06, 0.42])
    door(0.92, 1.44, 0, 0.36, 0.55, white)
    door(0.76, 1.28, 0, 0.36, 0.57, dark)
    door(0.44, 0.8, 0, 0.36, 0.6, '#FFC861', 1)
    for (const x of [-1.12, 1.12]) {
      door(0.62, 0.9, x, 0.36, 0.35, white)
      door(0.5, 0.78, x, 0.36, 0.37, dark)
      door(0.28, 0.46, x, 0.36, 0.4, '#FFC861', 1)
    }
    const dome = [[0.0001, 0], [0.36, 0], [0.47, 0.13], [0.52, 0.3], [0.48, 0.5], [0.34, 0.7], [0.16, 0.85], [0.06, 0.96], [0.0001, 1.12]]
    for (const [x, s] of [[0, 1.05], [-0.98, 0.78], [0.98, 0.78]]) {
      k.tube(0.4 * s, 0.42 * s, 0.22, stone, [x, 1.58, -0.2])
      k.lathe(dome, white, [x, 1.78, -0.2], { s })
      k.tube(0.02, 0.02, 0.26 * s, '#FFC93C', [x, 1.78 + 1.05 * s, -0.2])
    }
    for (const x of [-1.86, 1.86]) {
      k.tube(0.14, 0.2, 2.75, stone, [x, 0.3, 0.36], { n: 8 })
      for (const y of [1.05, 1.95]) k.tube(0.21, 0.21, 0.07, white, [x, y, 0.36], { n: 8 })
      k.tube(0.26, 0.2, 0.1, white, [x, 3.05, 0.36], { n: 8 })
      for (let i = 0; i < 6; i++) k.tube(0.02, 0.02, 0.26, white, [x + Math.cos((i / 6) * tau) * 0.16, 3.15, 0.36 + Math.sin((i / 6) * tau) * 0.16])
      k.lathe(dome, white, [x, 3.4, 0.36], { s: 0.42 })
    }
    const group = new Group()
    group.add(spot(5.4, 3), k.mesh())
    const kites = [['#FF4F9A', '#FFE04D', -2.1, 4.1, 0.9], ['#17B5C9', '#FFFFFF', 2.35, 4.5, 0.3], ['#FFB300', '#E63946', 0.4, 4.75, -0.6]].map(([a, b, x, y, z], i) => {
      const s = new Shape()
      s.moveTo(0, 0.44)
      s.lineTo(0.38, 0)
      s.lineTo(0, -0.44)
      s.lineTo(-0.38, 0)
      const q = new Kit().add(new ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), a as string)
      q.add(new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), b as string, [0, 0, -0.005], { s: [0.5, 0.5, 1] })
      for (let n = 0; n < 4; n++) q.box(0.12, 0.05, 0.02, n % 2 ? (a as string) : (b as string), [Math.sin(n * 1.4) * 0.07, -0.58 - n * 0.14, 0.01], { r: [0, 0, 0.5 - n * 0.3] })
      const m = q.mesh()
      group.add(m)
      return { m, x: x as number, y: y as number, z: z as number, i }
    })
    return {
      group,
      move: (now) =>
        kites.forEach(({ m, x, y, z, i }) => {
          const t = now * (0.7 + i * 0.13) + i * 2.1
          m.position.set(x + Math.sin(t) * 0.45, y + Math.sin(t * 1.7) * 0.2, z)
          m.rotation.set(0.1, Math.sin(t * 0.8) * 0.5, Math.cos(t) * 0.35)
        }),
    }
  },

  // Perfume bottles, and the smell drifting out of one.
  pos() {
    const k = new Kit()
    k.soft(1.5, 1.95, 0.72, '#F2A93B', [-0.3, 0, 0], { b: 0.2 }).soft(1.32, 1.1, 0.76, '#FFC768', [-0.3, 0.12, 0], { b: 0.16 })
    k.soft(0.86, 0.62, 0.06, '#FFF9E8', [-0.3, 0.62, 0.37], { b: 0.03 }).box(0.5, 0.05, 0.02, '#55702A', [-0.3, 0.98, 0.4]).box(0.34, 0.035, 0.02, '#B7A56C', [-0.3, 0.84, 0.4])
    k.tube(0.2, 0.24, 0.2, '#E9C46A', [-0.3, 1.94, 0]).soft(0.62, 0.62, 0.62, '#1C2415', [-0.3, 2.12, 0], { b: 0.1 })
    k.box(0.06, 1.3, 0.02, '#FFE9BE', [-0.9, 0.35, 0.36])
    k.ball(0.68, '#E77DA8', [1.45, 0.64, 0.35], { s: [1, 0.95, 0.72] }).ball(0.16, '#FFD3E2', [1.18, 0.9, 0.78], { s: [0.7, 1.4, 0.4], r: [0, 0, -0.5] })
    k.tube(0.13, 0.17, 0.2, '#E9C46A', [1.45, 1.24, 0.35]).tube(0.15, 0.15, 0.16, '#E9C46A', [1.45, 1.44, 0.35]).tube(0.05, 0.05, 0.14, '#C99A3A', [1.28, 1.52, 0.35], { r: [0, 0, Math.PI / 2] })
    k.tube(0.3, 0.36, 1.15, '#8B7BE8', [-1.62, 0, 0.42], { n: 8 }).tube(0.31, 0.31, 0.16, '#D9D2FF', [-1.62, 0.45, 0.42], { n: 8 }).tube(0.09, 0.12, 0.16, '#E9C46A', [-1.62, 1.14, 0.42]).ball(0.19, '#E9C46A', [-1.62, 1.44, 0.42])
    const group = new Group()
    group.add(spot(5, 2.6), k.mesh())
    const mist = Array.from({ length: 9 }, (_, i) => {
      const m = new Mesh(new SphereGeometry(0.12, 14, 10), new MeshBasicMaterial({ color: i % 3 ? '#ffffff' : '#FFC9DD', transparent: true, depthWrite: false }))
      group.add(m)
      return m
    })
    return {
      group,
      move: (now) =>
        mist.forEach((m, i) => {
          const u = (now * 0.32 + i / 9) % 1
          m.position.set(1.12 - u * 1.9, 1.52 + u * 1.5 + Math.sin(u * 7 + i) * 0.16, 0.35 + Math.sin(i * 2.4) * u * 0.6)
          m.scale.setScalar(0.4 + u * 1.5)
          ;(m.material as MeshBasicMaterial).opacity = 0.75 * Math.sin(u * Math.PI)
        }),
    }
  },

  // A school, and a paper plane that never lands.
  fazaia() {
    const k = new Kit()
    const wall = '#FFF3DC'
    k.soft(4, 0.16, 1.7, '#E6D5B8', [0, 0, 0], { b: 0.04 })
    k.box(3.5, 1.35, 1.05, wall, [0, 0.16, -0.1]).box(3.66, 0.13, 1.2, '#4E6BD8', [0, 1.5, -0.1])
    k.box(1.15, 2.05, 1.2, wall, [0, 0.16, 0]).add(new ConeGeometry(0.98, 0.72, 4).rotateY(Math.PI / 4), '#4E6BD8', [0, 2.57, 0])
    k.tube(0.26, 0.26, 0.05, '#FFFFFF', [0, 1.86, 0.6], { r: [Math.PI / 2, 0, 0] }).box(0.035, 0.18, 0.02, '#1C1A14', [0, 1.86, 0.65], { r: [0, 0, -1.05] }).box(0.035, 0.13, 0.02, '#1C1A14', [0, 1.86, 0.65], { r: [0, 0, 1.05] })
    for (const x of [-1.42, -0.86, 0.86, 1.42]) for (const y of [0.36, 0.98]) k.box(0.36, 0.36, 0.05, '#FFE08A', [x, y, 0.42], { glow: 1 }).box(0.42, 0.05, 0.08, '#FFFFFF', [x, y - 0.04, 0.44])
    k.soft(0.46, 0.8, 0.06, '#B4552D', [0, 0.16, 0.6], { b: 0.02 }).box(0.8, 0.08, 0.3, '#D9C6A5', [0, 0.1, 0.8])
    k.tube(0.03, 0.04, 2.7, '#DDE3EA', [2.05, 0, 0.5]).ball(0.07, '#FFCB3D', [2.05, 2.74, 0.5])
    const group = new Group()
    group.add(spot(5.4, 3), k.mesh())
    const flag = new Kit().box(0.95, 0.55, 0.03, '#F27DB8', [0.48, 0, 0]).box(0.24, 0.55, 0.035, '#FFFFFF', [0.12, 0, 0]).mesh()
    flag.position.set(2.05, 2.12, 0.5)
    const plane = new Group()
    const p = new BufferGeometry()
    // nose, tail left, tail right, keel, tail middle
    const v = [[0.62, 0, 0], [-0.5, 0.06, 0.42], [-0.5, 0.06, -0.42], [-0.46, -0.2, 0], [-0.5, 0, 0.06], [-0.5, 0, -0.06]]
    const f = [[0, 1, 4], [0, 5, 2], [0, 4, 3], [0, 3, 5]]
    p.setAttribute('position', new BufferAttribute(new Float32Array(f.flatMap((t) => t.flatMap((i) => v[i]))), 3))
    p.setAttribute('color', new BufferAttribute(new Float32Array([1, 0.93, 0.78, 0.86].flatMap((c) => Array(3).fill([c * 0.98, c * 0.99, c]).flat())), 3))
    const paper = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    const wings = new Mesh(p, paper)
    wings.scale.setScalar(1.15)
    plane.add(wings)
    group.add(flag, plane)
    return {
      group,
      move(now, { night }) {
        paper.color.setScalar(1 - night * 0.35)
        flag.rotation.y = Math.sin(now * 2.2) * 0.22
        const t = now * 0.62
        plane.position.set(Math.cos(t) * 2.6, 3.5 + Math.sin(t * 2) * 0.4, Math.sin(t) * 1.5)
        plane.rotation.set(0, -t - Math.PI / 2, 0)
        wings.rotation.set(0.5, 0, Math.cos(t * 2) * 0.25)
      },
    }
  },

  // A flask and an atom.
  easify() {
    const k = new Kit()
    const glass = [[0.0001, 0], [0.95, 0], [1.02, 0.1], [0.98, 0.24], [0.34, 1.35], [0.3, 1.5], [0.3, 1.95], [0.38, 1.98], [0.38, 2.08], [0.0001, 2.08]]
    k.lathe(glass, '#D9FFF0', [0, 0, 0]).lathe([[0.0001, 0.03], [0.985, 0.05], [1.045, 0.12], [1.0, 0.27], [0.64, 0.86], [0.0001, 0.9]], '#13B981', [0, 0, 0], { s: [1.012, 1, 1.012] })
    for (const [x, y, r] of [[-0.3, 0.42, 0.1], [0.28, 0.3, 0.14], [0.05, 0.62, 0.08], [0.42, 0.56, 0.06], [-0.5, 0.24, 0.07]]) k.ball(r, '#A7F7D3', [x, y, Math.sqrt(Math.max(0.1, (1.02 - y * 0.62) ** 2 - x * x)) - r * 0.3])
    k.soft(0.95, 0.16, 1.2, '#0F5C46', [-1.62, 0, 0.35], { r: [0, 0.3, 0], b: 0.03 }).soft(0.9, 0.16, 1.1, '#FFE66D', [-1.6, 0.16, 0.35], { r: [0, -0.1, 0], b: 0.03 }).soft(0.84, 0.16, 1.05, '#FFFFFF', [-1.63, 0.32, 0.35], { r: [0, 0.45, 0], b: 0.03 })
    // a set square
    const s = new Shape()
    s.moveTo(0, 0)
    s.lineTo(1.25, 0)
    s.lineTo(0, 1.5)
    s.lineTo(0, 0)
    const hole = new Shape()
    hole.moveTo(0.24, 0.24)
    hole.lineTo(0.24, 0.86)
    hole.lineTo(0.76, 0.24)
    s.holes.push(hole)
    k.add(new ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }), '#FFE66D', [1.25, 0, 0.3], { r: [-0.12, -0.35, 0] })
    const group = new Group()
    group.add(spot(4.8, 2.8), k.mesh())
    const atom = new Group()
    atom.position.y = 3.22
    const core = new Kit()
    ;[[0, 0.1, 0.05, '#FF7A59'], [0.13, -0.04, 0.05, '#FFE66D'], [-0.13, -0.03, 0.06, '#FFE66D'], [0.02, -0.1, -0.09, '#FF7A59'], [0, 0.02, 0.15, '#FF7A59']].forEach(([x, y, z, c]) => core.ball(0.15, c as string, [x as number, y as number, z as number]))
    atom.add(core.mesh())
    const spins = [0, 1, 2].map((i) => {
      const o = new Group()
      o.rotation.set(1.15, 0, (i / 3) * Math.PI, 'ZXY')
      o.add(new Kit().add(new TorusGeometry(0.98, 0.022, 10, 72), '#FFFFFF').mesh())
      const e = new Kit().ball(0.095, ['#2BC08B', '#FF7A59', '#FFD43B'][i], [0, 0, 0], { glow: 0.8 }).mesh()
      o.add(e)
      atom.add(o)
      return e
    })
    group.add(atom)
    return {
      group,
      move(now) {
        atom.rotation.y = now * 0.35
        atom.position.y = 3.22 + Math.sin(now * 1.2) * 0.07
        spins.forEach((e, i) => e.position.set(Math.cos(now * 2.1 + i * 2.1) * 0.98, Math.sin(now * 2.1 + i * 2.1) * 0.98, 0))
      },
    }
  },

  // A clapperboard that cannot wait to start.
  clips() {
    const k = new Kit()
    const stripes = (y: number, into: Kit) => {
      into.box(2.9, 0.36, 0.2, '#14171A', [0, y, 0])
      for (let i = 0; i < 6; i++) {
        const s = new Shape()
        s.moveTo(0, 0)
        s.lineTo(0.25, 0)
        s.lineTo(0.41, 0.36)
        s.lineTo(0.16, 0.36)
        into.add(new ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), '#FFFFFF', [-1.42 + i * 0.48, y, 0.1])
      }
    }
    k.soft(2.9, 1.75, 0.2, '#14171A', [0, 0.18, 0], { b: 0.05 })
    stripes(1.93, k)
    const play = new Shape()
    play.moveTo(-0.3, -0.42)
    play.lineTo(0.46, 0)
    play.lineTo(-0.3, 0.42)
    k.tube(0.66, 0.66, 0.06, '#FFDD00', [0, 1.02, 0.09], { r: [Math.PI / 2, 0, 0] }).add(new ExtrudeGeometry(play, { depth: 0.06, bevelEnabled: false }), '#14171A', [0, 1.02, 0.14])
    k.box(0.55, 0.09, 0.02, '#12C6D6', [-1.05, 1.5, 0.1]).box(0.38, 0.09, 0.02, '#FF2BD6', [-1.13, 1.3, 0.1]).box(0.5, 0.09, 0.02, '#FF2BD6', [1.05, 0.5, 0.1]).box(0.36, 0.09, 0.02, '#12C6D6', [1.12, 0.7, 0.1])
    // a reel leaning on it
    k.tube(0.72, 0.72, 0.16, '#E9EEF2', [1.75, 0.72, 0.55], { r: [Math.PI / 2, 0, 0.2] }).tube(0.13, 0.13, 0.2, '#14171A', [1.75, 0.72, 0.56], { r: [Math.PI / 2, 0, 0] })
    for (let i = 0; i < 5; i++) k.tube(0.17, 0.17, 0.19, '#FF2BD6', [1.75 + Math.cos((i / 5) * tau) * 0.42, 0.72 + Math.sin((i / 5) * tau) * 0.42, 0.56], { r: [Math.PI / 2, 0, 0] })
    k.soft(0.5, 0.2, 0.7, '#12C6D6', [-0.9, 0, 0]).soft(0.5, 0.2, 0.7, '#12C6D6', [0.9, 0, 0])
    const group = new Group()
    const a = new Kit()
    stripes(0, a)
    const arm = new Group()
    const m = a.mesh()
    m.position.x = 1.42
    arm.add(m)
    arm.position.set(-1.42, 2.3, 0)
    group.add(spot(5, 2.4), k.mesh(), arm)
    return {
      group,
      move(now) {
        const q = (now / 2.6) % 1
        arm.rotation.z = q < 0.62 ? 0.62 * smooth(0, 0.35, q) : 0.62 * (1 - smooth(0.62, 0.68, q)) + (q > 0.68 ? 0.05 * Math.exp(-(q - 0.68) * 30) * Math.abs(Math.sin((q - 0.68) * 60)) : 0)
      },
    }
  },
}

// ---------------------------------------------------------------- the walker

function walker() {
  const limb = (r: number, h: number, c: string, extra?: (k: Kit) => void) => {
    const k = new Kit().add(new CapsuleGeometry(r, h, 6, 14).translate(0, -h / 2, 0), c)
    extra?.(k)
    return k.mesh()
  }
  const body = new Group()
  const k = new Kit()
  k.add(new CapsuleGeometry(0.2, 0.26, 8, 20), '#FF5A3C', [0, 0.86, 0], { s: [1, 1, 0.82] })
  k.soft(0.3, 0.42, 0.2, '#FFC93C', [-0.24, 0.7, 0], { b: 0.08 }).soft(0.12, 0.2, 0.17, '#E9A91E', [-0.38, 0.73, 0], { b: 0.05 })
  k.ball(0.185, '#C98C63', [0.02, 1.33, 0]).add(new SphereGeometry(0.2, 24, 16, 0, tau, 0, 1.75), '#241A17', [-0.02, 1.35, 0], { r: [0, 0, 0.42] })
  k.tube(0.07, 0.08, 0.1, '#C98C63', [0.01, 1.12, 0])
  k.ball(0.021, '#241A17', [0.19, 1.35, 0.062]).ball(0.021, '#241A17', [0.19, 1.35, -0.062])
  const torso = k.mesh()
  const shoe = (q: Kit) => q.soft(0.24, 0.1, 0.14, '#FFFFFF', [0.05, -0.54, 0], { b: 0.04 })
  const legs = [-0.09, 0.09].map((z) => {
    const g = new Group()
    g.add(limb(0.075, 0.4, '#2B3F73', shoe))
    g.position.set(0, 0.56, z)
    return g
  })
  const arms = [-0.24, 0.24].map((z) => {
    const g = new Group()
    g.add(limb(0.055, 0.3, '#FF5A3C', (q) => q.ball(0.06, '#C98C63', [0, -0.38, 0])))
    g.position.set(0, 1.03, z)
    return g
  })
  body.add(torso, ...legs, ...arms)
  const group = new Group()
  group.add(spot(0.95, 0.7, 0.55), body)
  return { group, body, legs, arms }
}

// ----------------------------------------------------------------

export function createLandmarks(clouds: Texture) {
  const group = new Group()
  const marks = projects.map((p, i) => {
    const m = makers[p.id](clouds)
    m.group.visible = false
    group.add(m.group)
    return { ...m, i }
  })

  // About: a tree in blossom, with the walker resting under it.
  const tree = new Group()
  {
    const k = new Kit()
    const bark = '#7B4B34'
    k.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, -0.2, 0), new Vector3(0.12, 1, 0), new Vector3(-0.1, 2, 0), new Vector3(0.1, 3.1, 0)]), 24, 0.3, 14), bark)
    k.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 1.7, 0), new Vector3(0.6, 2.3, 0.1), new Vector3(1.25, 2.9, 0.1)]), 14, 0.14, 10), bark)
    k.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 1.9, 0), new Vector3(-0.7, 2.5, 0), new Vector3(-1.3, 3, 0.2)]), 14, 0.13, 10), bark)
    // Hundreds of small blossoms. They are all lit as one round crown, so it looks soft, not lumpy.
    const r = dice(8)
    const tones = ['#FF9CC2', '#FFB6D2', '#FF86B3', '#FFD3E3', '#FFFFFF']
    const lumps = [[0, 4.9, 0, 1.5], [-1.5, 4.0, 0.3, 1.2], [1.55, 4.1, 0.1, 1.25], [0.2, 3.9, 0.9, 1.25], [-0.6, 4.3, -0.7, 1.3], [0.9, 4.7, -0.4, 1.2]]
    const crown = new Vector3(0, 3.7, 0)
    const at = new Vector3()
    const n = new Vector3()
    for (let i = 0; i < 420; i++) {
      const [x, y, z, s] = lumps[i % 6]
      const u = r() * 2 - 1
      const a = r() * tau
      const q = Math.sqrt(1 - u * u)
      at.set(x + Math.cos(a) * q * s, y + u * s * 0.72, z + Math.sin(a) * q * s)
      const g = new IcosahedronGeometry(0.2 + r() * 0.2, 2)
      const N = g.attributes.normal
      const P = g.attributes.position
      for (let v = 0; v < N.count; v++) {
        n.set(P.getX(v), P.getY(v), P.getZ(v)).add(at).sub(crown).normalize().multiplyScalar(1.7)
        n.x += N.getX(v)
        n.y += N.getY(v)
        n.z += N.getZ(v)
        n.normalize()
        N.setXYZ(v, n.x, n.y, n.z)
      }
      k.add(g, tones[Math.min(4, Math.floor(r() * 4.25))], [at.x, at.y, at.z])
    }
    tree.add(spot(6.6, 4.4, 0.5), k.mesh())
  }
  const petals = Array.from({ length: 18 }, (_, i) => {
    const m = new Mesh(new PlaneGeometry(0.11, 0.075), new MeshBasicMaterial({ color: i % 2 ? '#FFB9D3' : '#FFFFFF', side: DoubleSide }))
    tree.add(m)
    return m
  })
  // A swing on the left branch, with me on it.
  const swing = new Group()
  swing.position.set(-1.32, 3.1, 0.55)
  {
    const k = new Kit()
    for (const z of [-0.3, 0.3]) k.tube(0.022, 0.022, 2.3, '#E9D2A6', [0, -2.3, z])
    k.soft(0.46, 0.07, 0.8, '#C98B52', [0, -2.33, 0], { b: 0.03 })
    const rider = walker()
    rider.group.children[0].visible = false
    rider.group.position.set(-0.04, -3.0, 0)
    rider.group.scale.setScalar(1.3)
    rider.legs[0].rotation.z = 1.35
    rider.legs[1].rotation.z = 1.5
    for (const arm of rider.arms) arm.rotation.z = 0.95
    const laptop = new Kit().soft(0.3, 0.025, 0.44, '#D5DBE3', [0.36, 0.63, 0], { b: 0.01 }).soft(0.025, 0.32, 0.44, '#D5DBE3', [0.5, 0.64, 0], { r: [0, 0, -0.3], b: 0.01 }).box(0.01, 0.25, 0.38, '#BFF3FF', [0.49, 0.68, 0], { r: [0, 0, -0.3], glow: 1 }).mesh()
    rider.group.add(laptop)
    swing.add(k.mesh(), rider.group)
    tree.add(swing)
  }

  // Mail: a mailbox, and letters that fly.
  const box = new Group()
  {
    const k = new Kit()
    k.soft(0.2, 1.5, 0.2, '#8A5A3C', [0, 0, 0], { b: 0.03 }).soft(0.7, 0.12, 0.24, '#8A5A3C', [0.05, 1.38, 0], { b: 0.03 })
    const s = new Shape()
    s.moveTo(-0.42, 0)
    s.lineTo(0.42, 0)
    s.lineTo(0.42, 0.42)
    s.absarc(0, 0.42, 0.42, 0, Math.PI, false)
    s.lineTo(-0.42, 0)
    const bodyG = new ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 24 }).translate(0, 0, -0.75)
    k.add(bodyG, '#FF5A3C', [0, 1.5, 0], { r: [0, 0.72, 0] })
    k.add(new ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 24 }), '#D93F22', [Math.sin(0.72) * 0.78, 1.52, Math.cos(0.72) * 0.78], { r: [0, 0.72, 0], s: [0.92, 0.94, 1] })
    k.soft(0.16, 0.07, 0.07, '#FFE9D6', [Math.sin(0.72) * 0.86, 2.02, Math.cos(0.72) * 0.86], { r: [0, 0.72, 0], b: 0.02 })
    box.add(spot(3, 2.2, 0.5), k.mesh())
  }
  const flag = new Group()
  flag.add(new Kit().soft(0.05, 0.72, 0.05, '#FFC93C', [0, 0, 0], { b: 0.01 }).soft(0.05, 0.24, 0.36, '#FFC93C', [0, 0.52, 0.15], { b: 0.02 }).mesh())
  flag.position.set(-0.36, 1.72, 0.32)
  flag.rotation.order = 'YXZ'
  box.add(flag)
  const letters = Array.from({ length: 6 }, (_, i) => {
    const k = new Kit().soft(0.72, 0.48, 0.03, '#FFFFFF', [0, -0.24, 0], { b: 0.012 })
    const s = new Shape()
    s.moveTo(-0.34, 0.22)
    s.lineTo(0, -0.04)
    s.lineTo(0.34, 0.22)
    k.add(new ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: false }), '#E4E9F2', [0, 0, 0.014])
    k.tube(0.055, 0.055, 0.012, ['#FF5A3C', '#2F62FF', '#14A88C'][i % 3], [0, -0.01, 0.02], { r: [Math.PI / 2, 0, 0] })
    const m = k.mesh()
    box.add(m)
    return m
  })
  let party = 0

  const me = walker()
  group.add(tree, box, me.group)

  let walked = 0
  let faced = 0
  let lastX = 0
  let step = 0

  function update(t: Tick) {
    const { rig, ball, end } = trip
    const { now, place, dt } = t
    for (const m of marks) {
      const d = Math.abs(trip.p - m.i)
      // Each landmark grows as its card comes up, and folds away once it has passed.
      const on = ball * (1 - smooth(1.15, 2.6, d))
      m.group.visible = on > 0.01
      if (!m.group.visible) continue
      place(m.group, FIRST + GAP * m.i - rig.x, 0, -0.35)
      const s = on >= 1 ? 1 : on + Math.sin(on * Math.PI) * 0.16
      m.group.scale.setScalar(Math.max(0.001, s * 1.12))
      m.move?.(now, t)
    }

    // About and Mail stand on the meadow after the last project.
    const about = smooth(0.35, 0.95, end)
    tree.visible = box.visible = about > 0.01
    if (tree.visible) {
      place(tree, ABOUT + 1.1 - rig.x, 0, -1.4)
      tree.scale.setScalar(Math.max(0.001, about) * 1.12)
      petals.forEach((m, i) => {
        const u = (now * 0.07 + i / 18) % 1
        m.position.set(-1.6 + ((i * 0.618) % 1) * 3.4 + u * 2.6 + Math.sin(now + i) * 0.25, 3.2 - u * 3.2, Math.sin(i * 2.3) * 1.3 + 0.6)
        m.rotation.set(now * 1.4 + i, now * 1.1 + i * 2, 0)
      })
      place(box, MAIL + 1.5 - rig.x, 0, -0.3)
      box.scale.setScalar(Math.max(0.001, about) * 1.32)
      const up = smooth(1.35, 1.85, end)
      flag.rotation.set(-1.35 * (1 - up), 0.72, 0)
      party = Math.max(0, party - dt / 2.6)
      letters.forEach((m, i) => {
        const u = now * (0.32 + i * 0.022) + i * 1.05
        const wide = 1.7 + (i % 3) * 0.55 + party * 1.4
        m.position.set(Math.cos(u) * wide, 2.9 + (i % 3) * 0.42 + Math.sin(u * 1.7) * 0.28 + party * 0.8, Math.sin(u) * wide * 0.6)
        m.rotation.set(0.25 + Math.sin(now * 5 + i) * 0.2, -u * 0.4 + 0.2, Math.sin(u * 2) * 0.3 + party * now * 3)
        m.scale.setScalar(up * 0.85 + 0.001)
      })
    }

    // The walker is always on top of the planet. Under the tree, he is on the swing instead.
    swing.rotation.z = Math.sin(now * 1.15) * 0.2
    const resting = smooth(0.45, 0.75, end) * (1 - smooth(1.25, 1.5, end))
    const moved = rig.x - lastX
    lastX = rig.x
    if (Math.abs(moved) > 0.0008 && Math.abs(moved) < 3) faced += ((moved > 0 ? 0 : Math.PI) - faced) * (1 - Math.exp(-dt * 9))
    const pace = Math.min(1, (Math.abs(moved) / Math.max(dt, 0.001)) * 0.7)
    step += (pace - step) * (1 - Math.exp(-dt * 8))
    walked += Math.min(Math.abs(moved), 0.14) * 4.6
    const show = Math.max(smooth(0.3, 0.8, ball), about) * (1 - resting)
    me.group.visible = show > 0.01
    if (!me.group.visible) return
    const z = 4.1 + 0.3 * Math.sin(rig.x * 0.5) + 0.16 * Math.sin(rig.x * 1.1 + 1)
    place(me.group, -0.9 * smooth(1.3, 2, end), 0, z + (1.1 - z) * about)
    me.group.scale.setScalar(show * (1.28 + about * 0.12))
    const stride = Math.sin(walked) * 0.75 * step
    me.body.rotation.y = faced
    me.body.position.y = Math.abs(Math.cos(walked)) * 0.05 * step + Math.sin(now * 1.8) * 0.008
    me.legs[0].rotation.z = stride
    me.legs[1].rotation.z = -stride
    me.arms[0].rotation.z = -stride * 0.9
    me.arms[1].rotation.z = stride * 0.9 + (1 - step) * (0.05 + 0.05 * Math.sin(now * 1.8))
  }

  return { group, update, cheer: () => (party = 1) }
}
