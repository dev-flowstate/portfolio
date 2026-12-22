import {
  BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor,
  OneMinusSrcAlphaFactor, Points,
} from 'three'
import { dice, material } from './base'
import { Kit, SOLID_FRAGMENT } from './solid'

const LAP = Math.PI * 20
/** How much of the grass is drawn, 1 = all. Slower devices get less. */
export const LUSH = { value: 1 }

// ---------------------------------------------------------------- ground

function ground() {
  const nx = 220
  const nz = 130
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3)
  const idx: number[] = []
  for (let j = 0, k = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++, k += 3) {
      pos[k] = (i / nx) * 2 - 1
      pos[k + 2] = j / nz
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i
        idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1)
      }
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setIndex(idx)
  const m = new Mesh(
    g,
    material(
      /* glsl */ `
      uniform vec3 uReach;
      varying vec3 vW, vN; varying vec2 vXZ;
      void main() {
        float x = sign(position.x) * pow(abs(position.x), 1. + .8 * uFlat) * uReach.x;
        float z = mix(uReach.y, uReach.z, pow(position.z, 1. + .9 * uFlat));
        float X = x + uTrip, e = .12;
        vec3 p = vec3(x, land(X, z), z);
        vec3 n = normalize(vec3(land(X - e, z) - land(X + e, z), 2. * e, land(X, z - e) - land(X, z + e)));
        vN = turn(n, p); vW = bend(p); vXZ = vec2(X, z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
      /* glsl */ `
      varying vec3 vW, vN; varying vec2 vXZ;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float d = distance(vW, cameraPosition);
        float a = n2(vXZ * vec2(.55, .4)) * .55 + n2(vXZ * vec2(2.3, 1.7) + 9.) * .3 + n2(vXZ * vec2(9., 6.)) * .15 * smoothstep(60., 10., d);
        vec3 root = bio(vXZ.x, vXZ.y, 0.), tip = bio(vXZ.x, vXZ.y, 1.);
        // Far away you only see the tips, close up you look down between the blades.
        float far = smoothstep(14., 46., d) * uFlat;
        vec3 c = mix(root, tip, mix(.22, .52, far) + (a - .5) * .7);
        vec3 f = bio(vXZ.x, vXZ.y, 2. + floor(n2(vXZ * .35) * 4.99));
        c = mix(c, f, far * smoothstep(.70, .82, n2(vXZ * vec2(3.2, 1.1)) * .6 + n2(vXZ * .5 + 4.) * .4) * .55 * smoothstep(110., 40., d));
        // The path the walker follows, and a road where the fog is.
        float w = abs(vXZ.y - path(vXZ.x)), q = abs(vXZ.y - 1.5), on = 1. - uFlat;
        float t = (vXZ.x - FOG) / GAPS, road = smoothstep(.52, .4, abs(t));
        vec3 dust = mix(tip, vec3(1., .90, .70), .62) * (.86 + .2 * a);
        vec3 tar = mix(vec3(.23, .26, .32), vec3(1.), smoothstep(.055, .035, q) * step(.45, fract(vXZ.x * 1.4)) + smoothstep(.035, .02, abs(q - .82)));
        c = mix(c, dust, on * smoothstep(.40, .30, w + (a - .5) * .16));
        c = mix(c, tar, on * road * smoothstep(.98, .93, q));
        vec2 s = shade(vXZ) * uFlat;
        float k = smoothstep(-.3, 1., dot(normalize(vN), uSun)) * (1. - .72 * s.r);
        c *= uSunCol * k + uSkyCol * .82;
        gl_FragColor = vec4(air(c, vW), 1.);
      }`,
      { uReach: { value: [150, 20, -140] } },
      { side: DoubleSide },
    ),
  )
  m.frustumCulled = false
  return m
}

// ---------------------------------------------------------------- grass

const TOUCH = /* glsl */ `
vec2 touch(vec2 at) {
  vec2 o = vec2(0.);
  for (int i = 0; i < 3; i++) {
    vec2 d = at - uTouch[i].xy;
    o += d / (length(d) + .15) * uTouch[i].z * exp(-dot(d, d) / uTouch[i].w);
  }
  return o;
}
float gusts(vec2 p) { return pow(.5 + .5 * sin(p.x * .3 + p.y * .22 + uTime * .85 + 1.4 * sin(p.y * .4 + uTime * .23)), 3.); }
`

/** Grass and flowers come as two sets: a dense one near the camera, and one that covers the planet. */
export type Field = { planet: boolean; near: number; count: number }

function spots(f: Field, seed: number) {
  const r = dice(seed)
  const all = Array.from({ length: f.count }, (_, i) => {
    const v = r()
    const x = r() * (f.planet ? LAP : SPAN)
    // On the planet: evenly over the ball. In the meadow: thinning out into the distance.
    const z = f.planet ? Math.asin(v * 2 - 1) * 10 : i % 5 === 0 ? f.near + v * 15 : f.near - (f.near + 34) * Math.pow(v, 1.75)
    return [x, z, r(), r()]
  })
  // Nearest first, so everything hidden behind it costs nothing to draw.
  all.sort((a, b) => b[1] - a[1])
  return new InstancedBufferAttribute(new Float32Array(all.flat()), 4)
}
const SPAN = 44

function grass(f: Field) {
  const blades = 7
  const r = dice(4)
  const pos: number[] = []
  const blade: number[] = []
  const idx: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28
    const q = Math.sqrt(r()) * 0.26
    const b4 = [Math.cos(a) * q, Math.sin(a) * q, r() * 6.28, 0.55 + 0.6 * r()]
    const o = pos.length / 3
    for (const [x, y] of [[-1, 0], [1, 0], [-0.82, 0.4], [0.82, 0.4], [-0.5, 0.75], [0.5, 0.75], [0, 1]]) {
      pos.push(x, y, 0)
      blade.push(...b4)
    }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6)
  }
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aBlade', new BufferAttribute(new Float32Array(blade), 4))
  g.setAttribute('aSpot', spots(f, f.planet ? 11 : 12))
  g.setIndex(idx)
  g.instanceCount = f.count
  const m = new Mesh(
    g,
    material(
      TOUCH + /* glsl */ `
      attribute vec4 aBlade, aSpot;
      uniform float uSet, uNear, uLush;
      varying vec3 vC;
      void main() {
        if (fract(aSpot.z * 43.7) > uLush) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float span = PLANET ? LAP : ${SPAN}.;
        float t = position.y, x = around(aSpot.x, span), z = aSpot.y, dc = length(cameraPosition);
        float grow = uSet * smoothstep(0., 1., uGrow * 2.6 - length(vec2(x, z)) / 17.);
        if (!PLANET) grow *= smoothstep(uNear, uNear - 1.4, z) * step(abs(x), (dc - z) * .75 + 2.) * smoothstep(-34., -22., z);
        if (grow < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float th = aSpot.z * 6.2832, s = sin(th), c = cos(th);
        vec2 root = vec2(x, z) + mat2(c, s, -s, c) * aBlade.xy;
        float X = root.x + uTrip;
        vec2 sh = shade(vec2(X, root.y)) * uFlat;
        float clump = sin(X * .7 + root.y * .9) * sin(X * .3 - root.y * .5);
        float road = PLANET ? smoothstep(.3, .55, abs(root.y - path(X))) * max(smoothstep(.9, 1.1, abs(root.y - 1.5)), smoothstep(.42, .52, abs((X - FOG) / GAPS))) : 1.;
        float H = (PLANET ? .50 : .74) * aBlade.w * (.86 + .3 * clump) * grow * (1. - sh.g) * mix(.12, 1., road);
        float an = aBlade.z + th;
        vec2 lean = vec2(cos(an), sin(an)) * (.18 + .42 * aSpot.w);
        float gust = gusts(vec2(X, root.y));
        lean += vec2(.95, .2) * uWind * (.08 + .42 * gust + .05 * sin(uTime * 2.6 + an * 3. + X));
        lean += touch(root);
        vec3 p = vec3(root.x, land(X, root.y), root.y);
        vec3 up = turn(vec3(0., 1., 0.), p), l = turn(vec3(lean.x, 0., lean.y), p);
        vec3 w = bend(p) + l * H * t * t + up * H * t * (1. - .26 * min(dot(lean, lean), 2.) * t);
        vec3 v = cameraPosition - w; float d = length(v); v /= d;
        vec3 side = normalize(mix(normalize(cross(up + l * 2. * t, v)), turn(vec3(-sin(an), 0., cos(an)), p), .3));
        w += side * position.x * (PLANET ? .042 : .026 + d * .0012) * (.7 + .6 * aSpot.w) * (1.5 - .5 * uLush);
        vec3 n = normalize(up + l * .8 + side * position.x * .45);
        vec3 a = bio(X, root.y, 0.), b = bio(X, root.y, 1.);
        b = mix(b, b * vec3(1.16, 1.02, .66), clamp(aSpot.w * .8 + clump * .25, 0., 1.));
        vec3 col = mix(a, b, t * t * .55 + t * .45);
        float lit = (1. - .78 * sh.r), sun = .3 + .7 * max(dot(n, uSun), 0.), back = pow(max(dot(-v, uSun), 0.), 2.) * t;
        col *= uSunCol * lit * (sun + back * .55 + gust * .18 * t) + uSkyCol * (.5 + .4 * t);
        col *= mix(.45, 1.10, smoothstep(0., .8, t));
        // Far blades melt into the hill behind them.
        vec3 hill = mix(a, b, .5) * (uSunCol * lit * (.35 + .65 * max(dot(up, uSun), 0.)) + uSkyCol * .82);
        col = mix(col, hill, smoothstep(24., 46., d) * uFlat);
        vC = air(col, w);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
      /* glsl */ `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }`,
      { uSet: { value: 1 }, uNear: { value: 10 }, uLush: LUSH },
      { side: DoubleSide, defines: { PLANET: String(f.planet) } },
    ),
  )
  m.frustumCulled = false
  return m
}

// ---------------------------------------------------------------- flowers

function flowers(f: Field) {
  const pos: number[] = []
  const part: number[] = [] // what (0 stem, 1 petal, 2 middle) and which way it points
  const idx: number[] = []
  const face = (vs: number[][], p: number[], tri: number[]) => {
    const o = pos.length / 3
    vs.forEach((v) => {
      pos.push(v[0], v[1], v[2] ?? 0)
      part.push(...p)
    })
    tri.forEach((t) => idx.push(o + t))
  }
  face([[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [-1, 1], [1, 1]], [0, 0], [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4])
  for (let i = 0; i < 6; i++)
    face([[0, 0.06], [-0.34, 0.45], [0.34, 0.45], [-0.36, 0.78], [0.36, 0.78], [-0.16, 1], [0.16, 1]], [1, (i / 6) * 6.2832],
      [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5])
  const mid = [[0, 0, 0.16]]
  for (let i = 0; i < 7; i++) mid.push([Math.cos((i / 7) * 6.2832) * 0.27, Math.sin((i / 7) * 6.2832) * 0.27, 0.05])
  face(mid, [2, 0], Array.from({ length: 7 }, (_, i) => [0, i + 1, ((i + 1) % 7) + 1]).flat())

  const r = dice(77)
  const kind = new Float32Array(f.count * 3)
  for (let i = 0; i < f.count; i++) kind.set([Math.floor(r() * 5), r() < 0.35 ? 0.95 + r() * 0.3 : 0.12 + r() * 0.35, 0.45 + 0.75 * Math.pow(r(), 1.6)], i * 3)
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 2))
  g.setAttribute('aSpot', spots(f, f.planet ? 21 : 22))
  g.setAttribute('aKind', new InstancedBufferAttribute(kind, 3))
  g.setIndex(idx)
  g.instanceCount = f.count
  const m = new Mesh(
    g,
    material(
      TOUCH + /* glsl */ `
      attribute vec4 aSpot; attribute vec3 aKind; attribute vec2 aPart;
      uniform float uSet, uNear;
      varying vec3 vC;
      void main() {
        float span = PLANET ? LAP : ${SPAN}.;
        // Flowers grow in drifts, not evenly.
        float x = around(aSpot.x, span), z = aSpot.y, X = x + uTrip;
        float drift = sin(X * .6 + z * .8 + aKind.x * 2.1) * sin(X * .4 - z * .6 + aKind.x);
        float dc = length(cameraPosition), far = length(vec2(x, z));
        float grow = uSet * smoothstep(0., 1., uGrow * 2.6 - .25 - far / 17. - aSpot.w * .2) * smoothstep(-.55, .1, drift + aSpot.z * .35);
        if (PLANET) grow *= smoothstep(.45, .7, abs(z - path(X))) * max(smoothstep(1., 1.3, abs(z - 1.5)), smoothstep(.42, .52, abs((X - FOG) / GAPS)));
        else grow *= smoothstep(uNear, uNear - 1., z) * step(abs(x), (dc - z) * .75 + 2.) * smoothstep(-34., -20., z);
        vec2 sh = shade(vec2(X, z)) * uFlat;
        grow *= 1. - sh.g;
        if (grow < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float H = (PLANET ? .36 : mix(.36, .56, smoothstep(.5, 4., abs(z + 1. - .047 * X * X * uFar)))) * (.75 + .85 * aSpot.w) * grow;
        float pop = grow * (1. + .35 * sin(min(grow, 1.) * 3.1416));
        float S = (PLANET ? .20 : .165) * aKind.z * pop;
        float gust = gusts(vec2(X, z));
        vec2 lean = vec2(.95, .2) * uWind * (.05 + .30 * gust + .06 * sin(uTime * 2.1 + aSpot.z * 30.)) + touch(vec2(x, z)) * .8 + (vec2(aSpot.z, fract(aSpot.z * 7.)) - .5) * .35;
        vec3 p = vec3(x, land(X, z), z);
        vec3 up = turn(vec3(0., 1., 0.), p), l = turn(vec3(lean.x, 0., lean.y), p), base = bend(p);
        float t = aPart.x < .5 ? position.y : 1.;
        vec3 w = base + l * H * t * t + up * H * t * (1. - .22 * dot(lean, lean) * t);
        vec3 v = normalize(cameraPosition - w), c;
        if (aPart.x < .5) {
          w += normalize(cross(up, v)) * position.x * .011;
          c = mix(bio(X, z, 0.), bio(X, z, 1.), .25 + .5 * t);
        } else {
          vec3 U = normalize(up + l * .8 + v * mix(.75, .2, step(.9, aKind.y))), E = normalize(cross(U, vec3(.31, .2, .93))), F = cross(U, E);
          float a = aPart.y + aSpot.z * 6.28;
          if (aPart.x < 1.5) {
            float cup = aKind.y + position.y * .25 * step(.9, aKind.y) - position.y * position.y * .28 * step(aKind.y, .9);
            vec3 e = E * cos(a) + F * sin(a), f = F * cos(a) - E * sin(a);
            w += (e * position.y * cos(cup) + U * position.y * sin(cup) * 1.15 + f * position.x * mix(1.25, 1.7, step(.9, aKind.y))) * S;
            c = bio(X, z, 2. + aKind.x);
            c *= mix(.68, 1.08, position.y);
          } else {
            w += (E * position.x + F * position.y + U * position.z) * S;
            c = aKind.y > .9 ? bio(X, z, 2. + aKind.x) * .6 : mix(vec3(1., .74, .12), vec3(.42, .24, .12), step(.5, aKind.x) * step(aKind.x, 1.5));
          }
        }
        vec3 col = c * (uSunCol * (.78 + .5 * pow(max(dot(-v, uSun), 0.), 2.)) * (1. - .7 * sh.r) + uSkyCol * .74) * 1.08;
        col += c * uNight * .22 * step(.5, aPart.x);
        vC = air(col, w);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
      /* glsl */ `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }`,
      { uSet: { value: 1 }, uNear: { value: 10 } },
      { side: DoubleSide, defines: { PLANET: String(f.planet) } },
    ),
  )
  m.frustumCulled = false
  return m
}

// ---------------------------------------------------------------- pollen by day, fireflies by night

function sparks(count: number) {
  const r = dice(9)
  const a = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) a.set([r() * LAP, r(), 0.25 + r() * r() * 3.4, r()], i * 4)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aSpot', new BufferAttribute(a, 4))
  const m = new Points(
    g,
    material(
      /* glsl */ `
      attribute vec4 aSpot; uniform float uPx; varying float vA;
      void main() {
        float k = aSpot.w * 6.2832, x = around(aSpot.x + uTime * (.08 + .12 * aSpot.w), LAP);
        float z = mix((aSpot.y - .5) * 22., mix(12., -20., aSpot.y), uFlat);
        vec3 p = vec3(x + sin(uTime * .5 + k) * .5, aSpot.z * mix(.7, 1., uFlat) + sin(uTime * .7 + k * 3.) * .25, z + cos(uTime * .4 + k * 2.) * .5);
        vec4 q = viewMatrix * vec4(bend(p), 1.);
        gl_Position = projectionMatrix * q;
        float blink = smoothstep(-.2, .9, sin(uTime * (1. + aSpot.w) + k * 5.));
        gl_PointSize = min(uPx * mix(.035, .16, uNight) * (.6 + .8 * aSpot.w) / -q.z, 60.);
        vA = uGrow * mix(.62, blink, uNight) * smoothstep(3., 7., -q.z);
      }`,
      /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float glow = exp(-d * d * 5.) * smoothstep(1., .7, d), dot_ = smoothstep(1., .5, d);
        vec3 c = mix(vec3(1., .99, .9), vec3(1., .86, .36), uNight);
        float a = mix(dot_, glow + smoothstep(.3, .1, d), uNight) * vA;
        gl_FragColor = vec4(c * a, a * (1. - uNight));
      }`,
      { uPx: { value: 1000 } },
      { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor },
    ),
  )
  m.frustumCulled = false
  return m
}

// ---------------------------------------------------------------- mountains

function ridge(x: number, y: number, seed: number) {
  const h = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453
    return s - Math.floor(s)
  }
  let a = 0.5
  let sum = 0
  let prev = 1
  for (let o = 0; o < 6; o++) {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const u = x - i
    const v = y - j
    const s = u * u * (3 - 2 * u)
    const t = v * v * (3 - 2 * v)
    const n = (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t
    const q = Math.pow(1 - Math.abs(n * 2 - 1), 1.7)
    sum += q * a * prev
    prev = 0.35 + q * 0.75
    a *= 0.5
    const nx = x * 1.62 + y * 1.18 + 7.3
    y = y * 1.62 - x * 1.18 + 3.1
    x = nx
  }
  return sum
}

function mountains() {
  const nx = 420
  const nz = 46
  const pos: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx
      const v = j / nz
      const x = (u * 2 - 1) * 150
      const z = -78 - v * 74
      // Two massifs with a low saddle, so the sky stays open behind the name.
      const big = 0.42 + 0.62 * Math.exp(-Math.pow((x - 46) / 27, 2)) + 0.62 * Math.exp(-Math.pow((x + 52) / 30, 2)) + 0.3 * Math.exp(-Math.pow((x + 4) / 16, 2))
      const env = Math.sin(Math.PI * Math.min(1, v * 1.15)) ** 0.8
      pos.push(x, ridge(x * 0.026 + 4, z * 0.03, 5) * 41 * big * env - 1.5, z)
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i
        idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1)
      }
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m = new Mesh(
    g,
    material(
      /* glsl */ `
      varying vec3 vN, vP, vW;
      void main() {
        vec3 p = vec3(position.x - uTrip * .5, position.y, position.z);
        vN = turn(normal, p); vP = position; vW = bend(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
      /* glsl */ `
      varying vec3 vN, vP, vW;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 n = normalize(vN);
        // Streaks that run down the slope, finer and finer.
        vec2 q = vec2(vP.x * .8 + vP.z * .5, vP.y * .32);
        float a = n2(q) * .45 + n2(q * 2.3 + 5.) * .28 + n2(q * 5.1 + 1.) * .17 + n2(q * 11. + 7.) * .10;
        n = normalize(n + vec3(a - .5, (n2(q * 3.1 + 2.) - .5) * .4, .0) * .9);
        float steep = 1. - normalize(vN).y, snow = smoothstep(.62, .40, steep + (a - .5) * .9) * smoothstep(5., 10., vP.y + a * 5.);
        vec3 rock = mix(vec3(.27, .34, .49), vec3(.50, .55, .66), a);
        vec3 wood = mix(vec3(.13, .36, .31), vec3(.27, .52, .36), a);
        vec3 c = mix(mix(wood, rock, smoothstep(3., 8., vP.y + a * 4.)), vec3(.97, .98, 1.), snow);
        float k = smoothstep(-.15, .9, dot(n, normalize(vec3(uSun.x, uSun.y * .8, .30))));
        c *= uSunCol * k * .86 + uSkyCol * .92;
        float d = distance(vW, cameraPosition);
        // Blue air gathers in the valleys and leaves the peaks clear.
        c = mix(c, uHaze, clamp(.20 + .62 * exp(-max(vP.y, 0.) * .15) + (d - 100.) * .002, 0., .94));
        gl_FragColor = vec4(c, 1.);
      }`,
      {},
      { side: DoubleSide },
    ),
  )
  m.frustumCulled = false
  return m
}

// ---------------------------------------------------------------- trees on the hills

function trees(count: number) {
  const k = new Kit()
  k.tube(0.09, 0.16, 1.1, '#7A4B32')
  const r = dice(3)
  const greens = ['#3FA35A', '#58B95E', '#8AD162', '#4BAE5E']
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * 6.28
    const q = i === 8 ? 0 : 0.52
    k.ball(i === 8 ? 0.82 : 0.5 + r() * 0.2, greens[i % 4], [Math.cos(a) * q, (i === 8 ? 1.95 : 1.55 + r() * 0.55), Math.sin(a) * q], { n: 16 })
  }
  const src = k.mesh().geometry
  const g = new InstancedBufferGeometry()
  for (const n of ['position', 'normal', 'color', 'glow']) g.setAttribute(n, src.attributes[n])
  const spot = new Float32Array(count * 4)
  const q = dice(15)
  for (let i = 0; i < count; i++) {
    // Little groups, with open meadow between them.
    const z = -13 - Math.pow(q(), 0.8) * 42
    const x = (Math.floor(q() * 9) - 4 + (q() - 0.5) * 0.5) * 11 + (q() - 0.5) * 3
    spot.set([x, Math.abs(x) < 9 && z > -26 ? z - 20 : z, q() * 6.28, 0.8 + q() * 0.9], i * 4)
  }
  g.setAttribute('aSpot', new InstancedBufferAttribute(spot, 4))
  g.instanceCount = count
  const m = new Mesh(
    g,
    material(
      /* glsl */ `
      attribute float glow; attribute vec4 aSpot; varying vec3 vN, vW, vC; varying float vG;
      void main() {
        float x = around(aSpot.x, 104.), z = aSpot.y, s = sin(aSpot.z), c = cos(aSpot.z);
        float on = smoothstep(1.25, .9, -z / uR) * smoothstep(0., 1., uGrow * 3. - 1.6 - fract(aSpot.z) * .4) * aSpot.w;
        mat2 r = mat2(c, s, -s, c);
        vec3 q = position; q.xz = r * q.xz; vec3 n = normal; n.xz = r * n.xz;
        q.xz += vec2(.05, .01) * uWind * q.y * (sin(uTime * 1.1 + aSpot.z * 5.) + .6 * sin(uTime * 2.3 + q.y));
        vec3 p = vec3(x, land(x + uTrip, z) - .06, z) + q * on;
        vN = turn(n, p); vW = bend(p); vC = color * mix(.86, 1.12, fract(aSpot.z * 3.7)); vG = 0.;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
      SOLID_FRAGMENT,
      {},
      { vertexColors: true },
    ),
  )
  m.frustumCulled = false
  return m
}

// ----------------------------------------------------------------

export function createMeadow(scale: number, near: number, fogAt: number, gap: number) {
  const group = new Group()
  const small = scale < 1
  const parts = {
    ground: ground(),
    mountains: mountains(),
    grass: grass({ planet: false, near, count: Math.round(20000 * scale) }),
    grassBall: grass({ planet: true, near, count: Math.round(10500 * scale) }),
    flowers: flowers({ planet: false, near, count: Math.round(6200 * scale) }),
    flowersBall: flowers({ planet: true, near, count: Math.round(2600 * scale) }),
    trees: trees(small ? 26 : 44),
    sparks: sparks(Math.round(260 * scale)),
  }
  for (const m of Object.values(parts)) {
    m.material.defines = { ...m.material.defines, FOG: fogAt.toFixed(3), GAPS: gap.toFixed(4) }
    group.add(m)
  }
  // What is in front is drawn first, and the ground last: most of it is under the grass.
  for (const m of [parts.grass, parts.grassBall, parts.flowers, parts.flowersBall]) m.renderOrder = -1
  parts.ground.renderOrder = 1
  return { group, ...parts }
}
