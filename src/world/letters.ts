import { Group, Mesh, MeshPhysicalMaterial, RedFormat, Vector3, type Texture } from 'three'
import { calm, clamp, trip } from '../trip'
import { rgb, VINYL, wet } from './base'
import { unpack } from './pack'

// PORTFOLIO WEBSITE as pool floats. Each letter was simulated: two sheets of vinyl, welded along the outline and
// blown up, so the creases at the seams are what the air really does. Packed as thin shapes
// and one picture of all their folds.

const HIGH = 1.046 // a big letter, in ems

export type Letter = { at: Group; w: number; home: Vector3; turn: number; em: number; delay: number; air: number; lean: number; leanV: number; dip: number; dipV: number; rang: number }

export async function createLetters(base: string, folds: Promise<Texture>, touch: (x: number, z: number, size: number, force: number) => void) {
  const [shapes, relief] = await Promise.all([unpack(`${base}world/floats.bin`), folds])
  const made = new Map(shapes.map((h) => [h.name, h]))
  relief.format = RedFormat
  relief.anisotropy = 4
  const group = new Group()
  const vinyl = (hex: string) => wet(new MeshPhysicalMaterial({ color: rgb(hex), roughness: 0.13, ior: 1.52 }), { key: 'vinyl', dress: VINYL, play: 0.4, uniforms: { uRelief: { value: relief } } })
  const red = vinyl('#c11409')
  const yellow = vinyl('#e2a000')
  const white = vinyl('#e4e1d8')
  const letters: Letter[] = [...'PORTFOLIOwebsite'].map((ch, i) => {
    const h = made.get(ch)!
    const m = new Mesh(h.g, i < 9 ? red : yellow)
    m.renderOrder = -9 // nearest first: what they hide then costs nothing
    m.castShadow = m.receiveShadow = true
    const at = new Group()
    at.add(m)
    group.add(at)
    return { at, w: h.w!, home: new Vector3(), turn: 0, em: 1, delay: 0, air: calm ? 1 : 0, lean: 0, leanV: 0, dip: 0, dipV: 0, rang: 0 }
  })
  // START, printed on a white one. The word itself is a real link that lies over it.
  const oval = new Group()
  oval.add(new Mesh(made.get('0')!.g, white))
  oval.children[0].castShadow = oval.children[0].receiveShadow = true
  oval.children[0].position.y = -0.25
  group.add(oval)
  const big = letters.slice(0, 9)
  const small = letters.slice(9)
  const hole = new Vector3()

  /** Sets both words afloat for this screen shape. `from` is how far away the big word is. */
  function arrange(w: number, h: number, focal: number, from: number) {
    const tall = w < h * 0.9
    const rows = tall ? [big.slice(4), big.slice(0, 4)] : [big]
    const widest = Math.max(...rows.map((r) => r.reduce((a, l) => a + l.w, 0)))
    const em = Math.min(((tall ? 0.95 : 0.92) * w * from) / (focal * widest), (0.34 * h * from) / (focal * HIGH))
    rows.forEach((row, r) => {
      let x = (-row.reduce((a, l) => a + l.w, 0) * em) / 2
      row.forEach((l, i) => {
        const cx = x + (l.w * em) / 2
        x += l.w * em
        const bow = tall ? 0 : (cx * cx) / 95 // a shallow curve, open towards the viewer
        l.home.set(cx, -0.11 * em + r * em * (HIGH + 0.02), -from + bow - r * 0.1)
        l.em = em
        l.turn = (tall ? 0 : -cx / 50) + (((i * 37) % 7) - 3) * 0.008
        l.delay = 0.6 + (cx / em + 4) * 0.13 + (rows.length - 1 - r) * 0.3
      })
    })
    const o = big[5]
    hole.set(o.home.x, o.home.y + em * 0.52, o.home.z)
    const near = tall ? from - 2.6 : from - 3.6
    const wide1 = small.reduce((a, l) => a + l.w, 0)
    const e2 = tall ? (0.62 * w * near) / (focal * wide1) : em * 0.4
    const right = tall ? (wide1 * e2) / 2 : Math.min((0.43 * w * near) / focal, 5.6)
    let x = right - wide1 * e2
    small.forEach((l, i) => {
      l.home.set(x + (l.w * e2) / 2, -0.1 * e2, -near + (((i * 53) % 5) - 2) * 0.03)
      x += l.w * e2
      l.em = e2
      l.turn = (((i * 29) % 7) - 3) * 0.022
      l.delay = 1.9 + i * 0.09
    })
    // near the bottom edge of the screen, and beside the small word when there is room
    const eye1 = 1.5
    const d = (eye1 * focal) / ((tall ? 0.31 : 0.262) * h)
    const px = Math.min(0.46 * w, 0.27 * h)
    oval.userData = { x: tall ? 0 : (-0.12 * w * d) / focal, z: -d, s: (px * d) / focal }
    trip.start.w = px
    return { hole, em, tall }
  }

  const v = new Vector3()
  /** Fills them with air one after another, then lets them bob. The pointer pushes them. */
  function float(dt: number, now: number, since: number, project: (v: Vector3) => Vector3, speed: number) {
    for (const [i, l] of letters.entries()) {
      const t = clamp((since - l.delay) / 1.15)
      const k = 1 - t
      l.air = calm ? 1 : 1 - k * k * k * Math.cos(t * 7.5) // a little too full, then right
      // pushed by the pointer
      v.copy(l.home).y += l.em * 0.5
      project(v)
      const half = (l.w * l.em * trip.focal) / Math.max(l.at.position.distanceTo(eye), 1) / trip.w
      const on = Math.abs(trip.mx - v.x) < half && Math.abs(-trip.my - v.y) < half * 1.5 * (trip.w / trip.h)
      if (on && t === 1) {
        l.leanV -= speed * dt * 9
        l.dipV -= speed * dt * 5
      }
      l.leanV += (-l.lean * 16 - l.leanV * 1.5) * dt
      l.lean = clamp(l.lean + l.leanV * dt, -0.32, 0.32)
      l.dipV += (-l.dip * 20 - l.dipV * 1.7) * dt
      l.dip = clamp(l.dip + l.dipV * dt, -0.3, 0.2)
      const wave = Math.sin(now * 0.92 + l.home.x * 0.55) * 0.6 + Math.sin(now * 1.41 + i * 1.7) * 0.4
      const down = Math.max(0, 1 - l.air)
      l.at.position.set(l.home.x, l.home.y + (wave * 0.018 + l.dip * 0.3) * l.em - down * 0.05 * l.em * (l.home.y > l.em ? 0 : 1), l.home.z)
      // empty, it lies on the water like a wet towel. Full, it stands up.
      l.at.rotation.set(l.lean + Math.sin(now * 0.77 + i * 1.3) * 0.018 - Math.PI * 0.47 * down, l.turn + Math.sin(now * 0.5 + i) * 0.015, Math.sin(now * 0.83 + i * 2.1) * 0.014, 'YXZ')
      const flat = 1 + down * 0.1
      l.at.scale.set(l.em * flat, l.em * flat, l.em * Math.max(0.05, l.air) * (1 + l.dipV * 0.02))
      if (now - l.rang > (down > 0.02 ? 0.1 : 0.9 + (i % 5) * 0.13) && since > l.delay && l.home.y < l.em * 0.5) {
        l.rang = now
        touch(l.home.x + (Math.random() - 0.5) * l.w * l.em * 0.8, l.home.z + 0.2 * l.em * (down > 0.02 ? 1 - 2 * Math.random() * down * 3 : 1), 0.12 + l.em * 0.05, down > 0.02 ? 0.035 : 0.006 + Math.abs(l.dipV) * 0.02)
      }
    }
  }
  const eye = new Vector3()

  let press = 0
  /** The badge rides the waves a little, sinks when it is pressed, and tells the page where it is. */
  function badge(dt: number, now: number, project: (v: Vector3) => Vector3) {
    const { x, z, s } = oval.userData
    press += ((trip.start.over ? 1 : 0) - press) * (1 - Math.exp(-dt * 10))
    const roll = Math.sin(now * 0.9 + 2) * 0.022
    oval.position.set(x, s * 0.13 + Math.sin(now * 1.1) * 0.02, z)
    oval.rotation.set(-0.16 + Math.sin(now * 0.8) * 0.025, Math.sin(now * 0.45) * 0.07 + trip.mx * 0.05 * press, roll)
    oval.scale.set(s * (1 + press * 0.05), s * (1 + press * 0.05), s * (1 + press * 0.12))
    project(v.copy(oval.position))
    trip.start.x = (v.x * 0.5 + 0.5) * trip.w
    trip.start.y = (0.5 - v.y * 0.5) * trip.h
    trip.start.turn = -roll
    trip.start.k = ((1 + press * 0.05) * -z) / Math.max(eye.z - z, 0.4) // the word grows as the badge comes closer
  }
  return { badge, oval, group, letters, arrange, float, eye, red, yellow, white }
}
