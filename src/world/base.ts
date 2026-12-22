import { Color, ColorManagement, DataTexture, FloatType, NearestFilter, RGBAFormat, ShaderMaterial, Texture, Vector3, Vector4 } from 'three'
import { projects } from '../projects'
import { FIRST, GAP, N } from '../trip'

// Colours are worked out by eye in plain sRGB, exactly like the page's CSS.
ColorManagement.enabled = false

export const MEADOW = {
  sky: ['#3C9BF0', '#EAF6FF'],
  grass: ['#1E6B42', '#A9DB5E'],
  flowers: ['#FF6F61', '#FFD84D', '#FFFFFF', '#FF9FCB', '#A995FF'],
}

/** Uniforms every material in the world reads. */
export const U = {
  uR: { value: 4000 },
  uTrip: { value: 0 },
  uTime: { value: 0 },
  uFlat: { value: 1 },
  uFar: { value: 1 },
  uNight: { value: 0 },
  uGrow: { value: 0 },
  uWind: { value: 1 },
  uMist: { value: 0 },
  uSun: { value: new Vector3(0.5, 0.62, -0.42).normalize() },
  uSunCol: { value: new Color() },
  uSkyCol: { value: new Color() },
  uBounce: { value: new Color() },
  uHaze: { value: new Color() },
  uBio: { value: bioTexture() as Texture },
  uShadow: { value: null as Texture | null },
  uBox: { value: new Vector4(-12, -8, 24, 16) },
  uTouch: { value: [new Vector4(), new Vector4(), new Vector4()] },
}

/** One column per stretch of ground (meadow, 10 projects, meadow), one row per colour. */
function bioTexture() {
  const all = [MEADOW, ...projects, MEADOW]
  const rows = [0, 1, 2, 3, 4, 5, 6].flatMap((row) =>
    all.flatMap((b) => {
      const c = new Color(row < 2 ? b.grass[row] : b.flowers[(row - 2) % b.flowers.length])
      return [c.r, c.g, c.b, 1]
    }),
  )
  const t = new DataTexture(new Float32Array(rows), all.length, 7, RGBAFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.needsUpdate = true
  return t
}

export const COMMON = /* glsl */ `
uniform float uR, uTrip, uTime, uFlat, uFar, uNight, uGrow, uWind, uMist;
uniform vec3 uSun, uSunCol, uSkyCol, uBounce, uHaze;
uniform sampler2D uBio, uShadow;
uniform vec4 uBox, uTouch[3];
const float LAP = 62.8318531; // once around the planet

// The whole world is modelled flat (x along the trip, y up, z towards the viewer) and rolled up here.
vec3 bend(vec3 p) {
  float a = p.x / uR, b = p.z / uR, r = uR + p.y, c = cos(b);
  return vec3(r * sin(a) * c, r * cos(a) * c - uR, r * sin(b));
}
vec3 turn(vec3 d, vec3 p) {
  float a = p.x / uR, b = p.z / uR, sa = sin(a), ca = cos(a), sb = sin(b), cb = cos(b);
  return vec3(ca, -sa, 0.) * d.x + vec3(sa * cb, ca * cb, sb) * d.y + vec3(-sa * sb, -ca * sb, cb) * d.z;
}
float around(float x, float span) { return mod(x - uTrip + span * .5, span) - span * .5; }

float path(float x) { return 4.1 + .3 * sin(x * .5) + .16 * sin(x * 1.1 + 1.); }

float land(float x, float z) {
  float near = .15 * sin(x * .4 + 1.) * sin(z * .35) + .09 * sin(x * .9 + z * .5);
  float far = 2.7 * (.5 + .5 * sin(x * .07 + 2.4)) * (.55 + .45 * sin(z * .09 + x * .04)) + 1.1 * sin(x * .13 - z * .06);
  return near * smoothstep(1.4, 6., abs(z)) + uFar * smoothstep(6., 34., -z) * far;
}

vec3 bio(float x, float z, float row) {
  float t = (x + .45 * sin(z * 1.4) + .2 * sin(z * 3.7)  - ${FIRST.toFixed(3)}) / ${GAP.toFixed(5)} + 1.;
  float i = floor(t + .5), f = t - i, n = ${(N + 2).toFixed(1)};
  vec3 a = texture2D(uBio, vec2((clamp(i, 0., n - 1.) + .5) / n, (row + .5) / 7.)).rgb;
  vec3 b = texture2D(uBio, vec2((clamp(i + sign(f), 0., n - 1.) + .5) / n, (row + .5) / 7.)).rgb;
  vec3 m = texture2D(uBio, vec2(.5 / n, (row + .5) / 7.)).rgb;
  return mix(mix(a, b, .5 * smoothstep(.3, .5, abs(f))), m, uFlat);
}

// Shadow (r) and footprint (g) of the big letters.
vec2 shade(vec2 xz) {
  vec2 uv = (xz - uBox.xy) / uBox.zw;
  vec2 e = step(vec2(0.), uv) * step(uv, vec2(1.));
  return texture2D(uShadow, uv).rg * e.x * e.y;
}

vec3 air(vec3 c, vec3 w) {
  float d = distance(w, cameraPosition);
  float up = length(w + vec3(0., uR, 0.)) - uR;
  c = mix(uHaze, c, exp(-d * d * 3.2e-5));
  return mix(c, uHaze, uMist * .8 * exp(-max(up, 0.) * .75));
}
`

export const material = (vertexShader: string, fragmentShader: string, more: Record<string, { value: unknown }> = {}, rest = {}) =>
  new ShaderMaterial({ uniforms: { ...U, ...more }, vertexShader: COMMON + vertexShader, fragmentShader: COMMON + fragmentShader, ...rest })

/** A repeatable random, so the meadow is the same one on every visit. */
export function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
