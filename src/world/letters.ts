import { BufferAttribute, CanvasTexture, Color, ExtrudeGeometry, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, ShapePath, Vector4 } from 'three'
import { U } from './base'
import glyphs from './letters-90.json'
import { solid } from './solid'

type Glyph = { w: number; d: (string | number)[][] }
const G = glyphs as unknown as Record<string, Glyph>

const EM = 2.8
const TALL = 1.2
const DEEP = 0.62
const SMALL = 0.4 // WEBSITE stands in front of PORTFOLIO at this size
const SIDES = ['#FF5A3C', '#FFB300', '#14A88C', '#2F62FF', '#FF4F9A', '#FF7A1A', '#12B5D6', '#FFC800', '#E0187A']

export type Letter = { ch: string; s: number; spin: Group; x: number; y: number; z: number; yaw: number; w: number; h: number; drop: number; vel: number; hop: number }

function build(ch: string, side: string) {
  const path = new ShapePath()
  for (const s of G[ch].d) {
    const [op, ...n] = s as [string, ...number[]]
    const v = n.map((k, i) => k * EM * (i % 2 ? TALL : 1))
    if (op === 'M') path.moveTo(v[0], v[1])
    else if (op === 'L') path.lineTo(v[0], v[1])
    else if (op === 'Q') path.quadraticCurveTo(v[0], v[1], v[2], v[3])
  }
  const bevel = 0.045
  const g = new ExtrudeGeometry(path.toShapes(), { depth: DEEP, curveSegments: 18, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4 })
  g.translate((-G[ch].w * EM) / 2, 0, -DEEP / 2)
  const face = new Color('#FFF8EA')
  const edge = new Color(side)
  const n = g.attributes.normal
  const col = new Float32Array(n.count * 3)
  const glow = new Float32Array(n.count)
  for (let i = 0; i < n.count; i++) {
    const f = n.getZ(i) > 0.6
    const c = f ? face : edge
    col.set([c.r, c.g, c.b], i * 3)
    glow[i] = f ? 0.78 : 0.3
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.setAttribute('glow', new BufferAttribute(glow, 1))
  g.deleteAttribute('uv')
  return g
}

export function createLetters() {
  const group = new Group()
  const letters: Letter[] = [...'PORTFOLIOWEBSITE'].map((ch, i) => {
    const s = i < 9 ? 1 : SMALL
    const spin = new Group()
    spin.add(new Mesh(build(ch, SIDES[(i * (i < 9 ? 1 : 4)) % 9]), solid()))
    group.add(spin)
    return { ch, s, spin, x: 0, y: 0, z: 0, yaw: 0, w: G[ch].w * EM * s, h: 0.686 * EM * TALL * s, drop: 16 + i * 1.6, vel: 0, hop: 0 }
  })
  const big = letters.slice(0, 9)
  const little = letters.slice(9)

  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const map = new CanvasTexture(canvas)
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.flipY = false
  U.uShadow.value = map

  /** Stands the word up for this screen shape, and returns how far back the camera has to be. */
  function arrange(w: number, h: number, focal: number) {
    const tall = w < h * 0.9
    const rows = tall ? [big.slice(0, 4), big.slice(4)] : [big]
    let half = 0
    let front = 0
    rows.forEach((row, r) => {
      const total = row.reduce((a, l) => a + l.w, 0)
      // One row stands on a curve that opens towards the viewer, so the outer letters are bigger.
      const k = tall ? 0 : 0.047
      let s = -total / 2
      row.forEach((l) => {
        const at = s + l.w / 2
        let x = 0
        const n = 60
        for (let i = 0; i < n; i++) x += at / n / Math.hypot(1, 2 * k * x)
        l.x = x
        l.z = k * x * x - (tall ? 0.4 : 1.2)
        l.yaw = -Math.atan(2 * k * x)
        l.y = tall && r === 0 ? l.h * 1.02 : 0
        s += l.w
        if (Math.abs(x) + l.w / 2 > half) {
          half = Math.abs(x) + (l.w / 2) * Math.cos(l.yaw)
          front = l.z + (l.w / 2) * Math.sin(Math.abs(l.yaw))
        }
      })
    })
    // WEBSITE, in the flowers in front.
    let s = -little.reduce((a, l) => a + l.w * 1.08, 0) / 2
    little.forEach((l, i) => {
      l.x = s + l.w * 0.54
      l.z = (tall ? 4.4 : 4.7) + 0.12 * Math.sin(i * 2.4)
      l.yaw = 0.1 * Math.sin(i * 1.9 + 1)
      l.y = 0.3
      s += l.w * 1.08
    })
    drawShadow()
    return front + (focal * half) / ((tall ? 0.43 : 0.462) * w)
  }

  /** The real outlines, thrown onto the ground by the sun. Drawn once per layout. */
  function drawShadow() {
    const c = canvas.getContext('2d')!
    const box = new Vector4(-12, -8, 24, 16)
    U.uBox.value.copy(box)
    const sx = canvas.width / box.z
    const sy = canvas.height / box.w
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#000'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.globalCompositeOperation = 'lighten'
    const L = U.uSun.value
    letters.forEach((l) => {
      const cos = Math.cos(l.yaw)
      const sin = Math.sin(l.yaw)
      const p = new Path2D()
      for (const s of G[l.ch].d) {
        const [op, ...n] = s as [string, ...number[]]
        const v = n.map((k, j) => k * EM * l.s * (j % 2 ? TALL : 1) - (j % 2 ? 0 : l.w / 2))
        if (op === 'M') p.moveTo(v[0], v[1])
        else if (op === 'L') p.lineTo(v[0], v[1])
        else if (op === 'Q') p.quadraticCurveTo(v[0], v[1], v[2], v[3])
        else p.closePath()
      }
      for (let k = 0; k <= 10; k++) {
        const d = (k / 10 - 0.5) * DEEP * l.s
        const x0 = l.x + d * sin - (l.y * L.x) / L.y - box.x
        const z0 = l.z + d * cos - (l.y * L.z) / L.y - box.y
        c.setTransform(cos * sx, -sin * sy, (-L.x / L.y) * sx, (-L.z / L.y) * sy, x0 * sx, z0 * sy)
        c.fillStyle = '#f00'
        c.fill(p)
      }
      if (l.y > 1) return
      c.setTransform(cos * sx, -sin * sy, sin * sx, cos * sy, (l.x - box.x) * sx, (l.z - box.y) * sy)
      c.fillStyle = '#0f0'
      c.fillRect(-l.w / 2, (-DEEP / 2) * l.s - 0.06, l.w, DEEP * l.s + 0.12)
      if (l.s === 1) return
      // The grass in front of the small word is mown, so the word can be read.
      c.fillStyle = '#009000'
      c.fillRect(-l.w * 0.8, 0, l.w * 1.6, 2.1)
    })
    // Soften the edge without canvas filters, which Safari does not have.
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 0.28
    for (const [x, y] of [[5, 0], [-5, 0], [0, 5], [0, -5], [3, 3], [-3, -3]]) c.drawImage(canvas, x, y)
    c.globalAlpha = 1
    map.needsUpdate = true
  }

  return { group, letters, arrange }
}
