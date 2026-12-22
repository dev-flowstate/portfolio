import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry, Matrix4, Mesh, Euler, Quaternion,
  ShaderMaterial, SphereGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { material } from './base'

let one: ShaderMaterial | undefined

export const SOLID_FRAGMENT = /* glsl */ `
varying vec3 vN, vW, vC; varying float vG;
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), up = normalize(vW + vec3(0., uR, 0.));
  float k = smoothstep(-.45, 1., dot(n, uSun)), hemi = dot(n, up) * .5 + .5;
  // A little light always comes from the viewer's side, so the front of things stays readable.
  float front = max(dot(n, normalize(vec3(-.08, .42, 1.))), 0.);
  vec3 l = uSunCol * (k * .60 + front * .80) + mix(uBounce, uSkyCol, hemi) * .78;
  float rim = pow(1. - max(dot(n, v), 0.), 3.);
  vec3 c = vC * l + rim * uSunCol * .16;
  float high = length(vW + vec3(0., uR, 0.)) - uR;
  c *= mix(.70, 1., smoothstep(-.05, .55, high));
  c = mix(c + vC * vec3(.18, .19, .26) * vG * (1. - uNight), vC * mix(1., 1.12, vG), vG * uNight);
  gl_FragColor = vec4(air(c, vW), 1.);
}`

/** The one material all built things share: soft sun, sky light from above, a lit rim, lamps at night. */
export const solid = () =>
  (one ??= material(
    /* glsl */ `
    attribute float glow; varying vec3 vN, vW, vC; varying float vG;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.);
      vN = mat3(modelMatrix) * normal; vW = w.xyz; vC = color; vG = glow;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
    SOLID_FRAGMENT,
    {},
    { vertexColors: true },
  ))

type V3 = [number, number, number]
type Opt = { r?: V3; s?: number | V3; glow?: number }

/** Builds one mesh out of many simple coloured shapes. Shapes stand on the point they are placed at. */
export class Kit {
  private parts: BufferGeometry[] = []

  add(g: BufferGeometry, color: string, at: V3 = [0, 0, 0], o: Opt = {}) {
    const p = g.index ? g.toNonIndexed() : g.clone()
    const s = o.s ?? 1
    p.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...(o.r ?? [0, 0, 0]))),
        typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
      ),
    )
    const c = new Color(color)
    const n = p.attributes.position.count
    p.setAttribute('color', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
    p.setAttribute('glow', new BufferAttribute(new Float32Array(n).fill(o.glow ?? 0), 1))
    for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'color', 'glow'].includes(k)) p.deleteAttribute(k)
    this.parts.push(p)
    return this
  }

  box = (w: number, h: number, d: number, c: string, at?: V3, o?: Opt) => this.add(new BoxGeometry(w, h, d).translate(0, h / 2, 0), c, at, o)
  soft = (w: number, h: number, d: number, c: string, at?: V3, o?: Opt & { b?: number }) =>
    this.add(new RoundedBoxGeometry(w, h, d, 3, o?.b ?? 0.07).translate(0, h / 2, 0), c, at, o)
  tube = (top: number, bottom: number, h: number, c: string, at?: V3, o?: Opt & { n?: number }) =>
    this.add(new CylinderGeometry(top, bottom, h, o?.n ?? 28).translate(0, h / 2, 0), c, at, o)
  cone = (r: number, h: number, c: string, at?: V3, o?: Opt & { n?: number }) => this.add(new ConeGeometry(r, h, o?.n ?? 28).translate(0, h / 2, 0), c, at, o)
  ball = (r: number, c: string, at?: V3, o?: Opt & { n?: number }) => this.add(new SphereGeometry(r, o?.n ?? 28, Math.round((o?.n ?? 28) * 0.64)), c, at, o)
  rock = (r: number, c: string, at?: V3, o?: Opt) => this.add(new IcosahedronGeometry(r, 1), c, at, o)
  lathe = (pts: number[][], c: string, at?: V3, o?: Opt) => this.add(new LatheGeometry(pts.map((p) => new Vector2(p[0], p[1])), 36), c, at, o)

  mesh() {
    return new Mesh(mergeGeometries(this.parts), solid())
  }
}

/** Water drop outline: round below, pointed on top, 1 unit tall. */
export const drop = (r = 0.36) =>
  Array.from({ length: 22 }, (_, i) => {
    const t = (i / 21) * Math.PI
    return [Math.max(0.0001, Math.sin(t) * Math.pow(Math.cos(t / 2), 1.15) * r * 1.42), (1 - Math.cos(t)) / 2]
  })
