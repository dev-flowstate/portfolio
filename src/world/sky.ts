import {
  BufferAttribute, BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh,
  Texture, TextureLoader, Vector2, Vector4,
} from 'three'
import { dice, material } from './base'

export function createSky(onClouds: () => void) {
  const group = new Group()

  // ------------------------------------------------------------ gradient, sun, moon, stars
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3))
  const sky = {
    uTop: { value: new Color() },
    uLow: { value: new Color() },
    uRes: { value: new Vector2(1, 1) },
    uHorizon: { value: 0.5 },
    uOrbs: { value: new Vector4() }, // sun x,y and moon x,y, in screen heights
    uDusk: { value: 0 },
    uPivot: { value: new Vector2() },
    uSpin: { value: 0 },
  }
  const back = new Mesh(
    g,
    material(
      /* glsl */ `void main() { gl_Position = vec4(position.xy, 1., 1.); }`,
      /* glsl */ `
      uniform vec3 uTop, uLow; uniform vec2 uRes, uPivot; uniform float uHorizon, uDusk, uSpin; uniform vec4 uOrbs;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float stars(vec2 p, float size) {
        vec2 i = floor(p), f = fract(p) - .5; float r = h(i);
        vec2 o = (vec2(h(i + 7.), h(i + 13.)) - .5) * .7;
        float d = length(f - o), tw = .55 + .45 * sin(uTime * (.6 + 2. * h(i + 3.)) + r * 40.);
        return smoothstep(size, 0., d) * step(.72, r) * tw * (.4 + .6 * h(i + 21.));
      }
      void main() {
        vec2 q = gl_FragCoord.xy / uRes.y;
        float t = clamp((q.y - uHorizon) / max(1.02 - uHorizon, .2), 0., 1.);
        float k = pow(t, .8), m = 4. * k * (1. - k);
        vec3 c = mix(uLow, uTop, k);
        // Keep the middle of the sky as colourful as its ends.
        c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1. + .5 * m) + .05 * m * (1. - uNight);
        c += vec3(.95, .35, .22) * uDusk * exp(-t * 4.) * .28;
        // sun
        float s = distance(q, uOrbs.xy), day = 1. - uNight;
        c = 1. - (1. - c) * (1. - vec3(1., .93, .80) * day * clamp(exp(-s * s * 55.) * .42 + exp(-s * 3.4) * .34 + uDusk * exp(-s * 2.) * .30, 0., 1.));
        c = mix(c, mix(vec3(1., .99, .93), vec3(1., .80, .55), uDusk), smoothstep(.046, .043, s) * day);
        if (uNight > .01) {
          float a = uSpin, ca = cos(a), sa = sin(a);
          vec2 p = mat2(ca, sa, -sa, ca) * (q - uPivot);
          float milk = smoothstep(.25, .0, abs(p.x * .55 + p.y * .8 - .75 + (n2(p * 3.) - .5) * .3)) * (.35 + .65 * n2(p * 9.));
          float st = stars(p * 34., .085) + stars(p * 62. + 9., .10) * .7 + stars(p * 110. + 31., .13) * .5 * (.5 + milk * 1.8);
          c += (vec3(.86, .92, 1.) * st + vec3(.32, .36, .62) * milk * .18) * uNight * smoothstep(-.02, .22, t);
          // moon
          vec2 m = q - uOrbs.zw; float d = length(m), R = .052;
          c += vec3(.55, .66, .95) * uNight * (exp(-d * 5.) * .30 + exp(-d * d * 90.) * .22);
          float disc = smoothstep(R, R - .0016, d);
          vec2 u = m / R; float z = sqrt(max(1. - dot(u, u), 0.));
          float sea = n2(u * 1.7 + 3.) * .6 + n2(u * 4.3) * .28 + n2(u * 11.) * .12;
          vec3 mc = mix(vec3(.72, .76, .88), vec3(1., .98, .92), smoothstep(.34, .62, sea)) * (.72 + .32 * z);
          c = mix(c, mc, disc * uNight);
        }
        c += (h(gl_FragCoord.xy + fract(uTime)) - .5) / 200.;
        gl_FragColor = vec4(c, 1.);
      }`,
      sky,
      { depthWrite: false },
    ),
  )
  back.frustumCulled = false
  back.renderOrder = 10 // last, so it only fills what is still empty
  group.add(back)

  // ------------------------------------------------------------ clouds
  const r = dice(31)
  // x, y, z, size. The low ones hide behind the meadow and appear once the planet lifts off.
  const list: number[][] = [
    [-58, 30, -120, 52], [-14, 36, -135, 40], [40, 27, -125, 56], [82, 35, -140, 48], [-104, 24, -130, 46], [118, 24, -120, 50],
    [-34, 17, -150, 34], [22, 17.5, -150, 30], [66, 16, -150, 36], [-80, 15, -150, 32], [4, 45, -110, 44], [-120, 40, -110, 46],
    [-46, -12, -90, 34], [30, -18, -80, 40], [64, -4, -100, 36], [-72, 2, -95, 42], [-16, -30, -85, 46], [92, -22, -90, 44], [-100, -26, -90, 44], [50, 6, -110, 30],
  ]
  const spot = new Float32Array(list.flat())
  const cell = new Float32Array(list.flatMap((_, i) => [i % 6, 0.5 + r() * 0.7, r() < 0.5 ? -1 : 1, i < 12 ? 1 : 0.92]))
  const cg = new InstancedBufferGeometry()
  cg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -0.5, 0, 1, -0.5, 0, -1, 0.5, 0, 1, 0.5, 0]), 3))
  cg.setIndex([0, 1, 2, 1, 3, 2])
  cg.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4))
  cg.setAttribute('aCell', new InstancedBufferAttribute(cell, 4))
  cg.instanceCount = list.length
  const map = new TextureLoader().load(import.meta.env.BASE_URL + 'clouds.webp', onClouds)
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  const cloud = {
    uMap: { value: map as Texture },
    uLit: { value: new Color() },
    uDark: { value: new Color() },
    uEdge: { value: new Color() },
    uLow: sky.uLow,
    uFade: { value: 0 },
  }
  const clouds = new Mesh(
    cg,
    material(
      /* glsl */ `
      attribute vec4 aSpot, aCell; varying vec2 vUv; varying float vA, vFar;
      void main() {
        float span = 260., x = mod(aSpot.x + uTime * aCell.y * .55 - uTrip * .8 + span * .5, span) - span * .5;
        vec2 c = position.xy + .5 * vec2(1., 1.), uv = vec2(position.x * aCell.z * .5 + .5, position.y + .5);
        float i = aCell.x;
        vUv = (vec2(mod(i, 2.), 2. - floor(i / 2.)) + uv * .994 + .003) / vec2(2., 3.);
        vA = aCell.w * smoothstep(span * .5, span * .5 - 24., abs(x));
        vFar = smoothstep(105., 150., -aSpot.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(x + position.x * aSpot.w * .5, aSpot.y + position.y * aSpot.w * .5, aSpot.z, 1.);
      }`,
      /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uLit, uDark, uEdge, uLow; uniform float uFade;
      varying vec2 vUv; varying float vA, vFar;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        vec3 c = uDark * (.42 + .62 * t.g) + uLit * t.r * .72 + uEdge * t.b * .16;
        c = mix(c, uLow, vFar * .42);
        gl_FragColor = vec4(c, t.a * vA * uFade);
      }`,
      cloud,
      { transparent: true, depthWrite: false },
    ),
  )
  clouds.frustumCulled = false
  clouds.renderOrder = 5
  group.add(clouds)

  return { group, sky, cloud, map }
}
