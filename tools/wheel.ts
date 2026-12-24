import { BoxGeometry, type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Matrix4, Mesh, Shape, SphereGeometry, TorusGeometry, type WebGLRenderer } from 'three'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { open } from '../src/world/base'
import { CARD, R } from '../src/world/rig'
import { shade } from './shade'
export { WebGLRenderer as Renderer } from 'three'

// Builds one tenth of the timber wheel and one card, and works out how much sky every point of them sees when the
// whole wheel stands there. wheel2bin.py runs this in the page and packs the result into public/world/wheel.bin.

const STEP = Math.PI / 5

/** A flat slab with round corners and a soft rim, cut into small cells so that the part under water can bend. */
function slabOf(w: number, h: number, d: number, r: number, b: number, mid = [5, 8], n = 3, deep = 5) {
  const nx = mid[0] + n * 2
  const ny = mid[1] + n * 2
  const g: BufferGeometry = new BoxGeometry(1, 1, 1, nx, ny, deep)
  const p = g.attributes.position
  // more cells in the corners than in between
  const at = (t: number, all: number, half: number) => {
    const i = Math.round((t + 0.5) * all)
    if (i < n) return -half + (r * i) / n
    if (i > all - n) return half - (r * (all - i)) / n
    return -(half - r) + ((half - r) * 2 * (i - n)) / (all - n * 2)
  }
  for (let i = 0; i < p.count; i++) {
    let x = at(p.getX(i), nx, w / 2)
    let y = at(p.getY(i), ny, h / 2)
    // front and back rims get most of the layers
    const layer = Math.round((p.getZ(i) + 0.5) * deep)
    const z = deep === 5 ? [-d / 2, -d / 2 + b * 0.3, -d / 2 + b, d / 2 - b, d / 2 - b * 0.3, d / 2][layer] : p.getZ(i) * d
    const qx = Math.sign(x) * Math.min(Math.abs(x), w / 2 - r)
    const qy = Math.sign(y) * Math.min(Math.abs(y), h / 2 - r)
    const [a, c] = [x - qx, y - qy]
    const k = Math.max(Math.abs(a), Math.abs(c)) / (Math.hypot(a, c) || 1)
    // the rim: pull the outline in towards the front and the back
    const e = Math.max(0, Math.abs(z) - (d / 2 - b)) / b
    const s = Math.min(1, (r - b * (1 - Math.sqrt(1 - e * e))) / r)
    x = qx + a * k * s
    y = qy + c * k * s
    p.setXYZ(i, x, y, z)
  }
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const m = mergeVertices(g, 1e-5)
  m.computeVertexNormals()
  return m
}

/** One tenth of the wheel: everything between half a step before the top card and half a step after it. */
function sector() {
  const wood: BufferGeometry[] = []
  const iron: BufferGeometry[] = []
  const place = new Matrix4()
  /** Adds a piece: turned to angle a, r out from the hub, at depth z. The number says which way its grain runs. */
  const put = (to: BufferGeometry[], g: BufferGeometry, a: number, r: number, z: number, grain = 128) => {
    const n = g.index ? g.toNonIndexed() : g
    n.deleteAttribute('uv')
    to.push(open(mergeVertices(n.applyMatrix4(place.makeRotationZ(-a).multiply(new Matrix4().makeTranslation(0, r, z)))), grain))
  }
  const ALONG = 0
  const ACROSS = 128
  const ROUND = 255
  const arc = (r0: number, r1: number, half: number, d: number) => {
    const s = new Shape()
    s.absarc(0, 0, r1, Math.PI / 2 + half, Math.PI / 2 - half, true)
    s.absarc(0, 0, r0, Math.PI / 2 - half, Math.PI / 2 + half, false)
    const g = new ExtrudeGeometry(s, { depth: d - 0.024, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 2, curveSegments: 5 })
    return toCreasedNormals(g.translate(0, 0, -(d - 0.024) / 2), 0.5)
  }
  const disc = (r: number, d: number, k: number) => new CylinderGeometry(r, r, d, k, 1, false, -STEP / 2, STEP).rotateX(Math.PI / 2)
  for (const z of [-0.42, 0.42]) {
    for (const a of [-0.5, 0.5]) {
      put(wood, arc(2.58, 2.86, Math.PI / 20 - 0.0012, 0.13), (a * STEP) / 2, 0, z, ROUND)
      put(wood, arc(1.14, 1.36, Math.PI / 20 - 0.002, 0.11), (a * STEP) / 2, 0, z, ROUND)
    }
    put(wood, slabOf(0.19, 2.85, 0.1, 0.014, 0.014, [2, 22], 1, 2), 0, 1.74, z + Math.sign(z) * 0.055, ALONG)
    for (const r of [2.72, 1.25])
      for (const x of [-0.045, 0.045]) put(iron, new SphereGeometry(0.026, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.sign(z) * (Math.PI / 2)).translate(x, x * 0.6, 0), 0, r, z + Math.sign(z) * 0.105)
    for (const y of [-0.03, 0.03]) put(iron, new TorusGeometry(2.874, 0.019, 6, 9, STEP).rotateZ(Math.PI / 2 - STEP / 2), 0, 0, z + y)
    put(iron, disc(0.455, 0.09, 5), 0, 0, z * 1.32)
  }
  put(wood, slabOf(0.95, 0.46, 0.045, 0.012, 0.012, [6, 4], 1, 2).rotateY(Math.PI / 2), STEP / 2, 2.98, 0, ACROSS)
  put(wood, slabOf(0.94, 0.1, 0.1, 0.012, 0.012, [6, 1], 1, 2).rotateY(Math.PI / 2), STEP / 2, 2.52, 0, ACROSS)
  put(wood, disc(0.43, 1.16, 4), 0, 0, 0, ACROSS)
  put(iron, disc(0.1, 2.1, 3), 0, 0, 0)
  return [mergeGeometries(wood)!, mergeGeometries(iron)!, open(slabOf(CARD.w, CARD.h, 0.13, 0.17, 0.035))]
}

export function bake(renderer: WebGLRenderer) {
  const shapes = sector()
  const all = new Group()
  const made = shapes.map((g, k) =>
    Array.from({ length: 10 }, (_, i) => {
      const m = new Mesh(g)
      m.rotation.z = -i * STEP
      if (k === 2) m.position.set(Math.sin(i * STEP) * R, Math.cos(i * STEP) * R, i % 2 ? 0.1 : -0.1)
      all.add(m)
      return m
    }),
  )
  shade(renderer, all, () => -1, 200)
  return made.map((ms, k) => {
    const g = ms[0].geometry
    const n = g.attributes.position.count
    // every second card stands a little further back, so take the middle of all ten
    const ao = Array.from({ length: n }, (_, i) => Math.round(ms.reduce((a, m) => a + m.geometry.attributes.aAo.array[i * 2], 0) / 10))
    const wear = Array.from({ length: n }, (_, i) => g.attributes.aAo.array[i * 2 + 1])
    return { name: ['wood', 'iron', 'card'][k], pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], ao, wear, index: [...g.index!.array] }
  })
}
