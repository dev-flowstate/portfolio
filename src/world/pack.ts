import { BufferAttribute, BufferGeometry } from 'three'

/** map: has places on a picture, counted in these many steps, but no normals. They are worked out here. w: how much room a letter takes in a word. */
type Head = { name: string; at: [number, number, number]; size: number; points: number; parts: [string, number][]; map?: [number, number]; w?: number }

/** Reads the packed shapes in public/world. Numbers are stored as steps from the one before, which zips well. */
export async function unpack(url: string) {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`)
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const u8 = new Uint8Array(buf)
  const hl = new DataView(buf).getUint32(0, true)
  const heads: Head[] = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + hl)))
  let o = 4 + hl
  const wide = (n: number) => {
    const at = o
    o += n * 2
    return (i: number) => u8[at + i] | (u8[at + n + i] << 8)
  }
  const back = (z: number) => (z >>> 1) ^ -(z & 1)
  return heads.map((h) => {
    const n = h.parts.reduce((a, p) => a + p[1] * 3, 0)
    const code = wide(n)
    const index = new Uint16Array(n)
    for (let i = 0, top = 0; i < n; i++) {
      index[i] = top - code(i)
      if (index[i] === top) top++
    }
    const pos = new Float32Array(h.points * 3)
    for (let c = 0; c < 3; c++) {
      const d = wide(h.points)
      for (let i = 0, v = 0; i < h.points; i++) pos[i * 3 + c] = h.at[c] + ((v = (v + back(d(i))) & 65535) / 65535) * h.size
    }
    const uv = new Float32Array(h.map ? h.points * 2 : 0)
    h.map?.forEach((most, c) => {
      const d = wide(h.points)
      for (let i = 0, v = 0; i < h.points; i++) uv[i * 2 + c] = (v = (v + back(d(i))) & 65535) / most
    })
    const bytes = () => {
      const out = new Uint8Array(h.points)
      for (let i = 0, v = 0; i < h.points; i++) out[i] = v = (v + back(u8[o++])) & 255
      return out
    }
    const [nx, ny] = h.map ? [] : [bytes(), bytes()]
    const [open, wear] = [bytes(), bytes()]
    const ao = new Uint8Array(h.points * 2)
    for (let i = 0; i < h.points; i++) ao.set([open[i], wear[i]], i * 2)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(pos, 3))
    g.setAttribute('aAo', new BufferAttribute(ao, 2, true))
    g.setIndex(new BufferAttribute(index, 1))
    if (h.map) g.setAttribute('uv', new BufferAttribute(uv, 2))
    if (nx && ny) {
      const nor = new Float32Array(h.points * 3)
      for (let i = 0; i < h.points; i++) {
        let x = ((nx[i] << 24) >> 24) / 127
        let y = ((ny[i] << 24) >> 24) / 127
        const z = 1 - Math.abs(x) - Math.abs(y)
        if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]
        const l = Math.hypot(x, y, z)
        nor.set([x / l, y / l, z / l], i * 3)
      }
      g.setAttribute('normal', new BufferAttribute(nor, 3))
    } else g.computeVertexNormals()
    let start = 0
    h.parts.forEach(([, k], i) => {
      g.addGroup(start, k * 3, i)
      start += k * 3
    })
    if (h.parts.length === 1) g.clearGroups()
    return { ...h, g }
  })
}
