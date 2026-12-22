import { Color, LinearSRGBColorSpace, Matrix4, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three'
import { projects } from '../projects'
import { calm, clamp, FIRST, GAP, measure, mix, N, onFrame, setHeroDist, settle, smooth, trip } from '../trip'
import { MEADOW, U } from './base'
import { createLandmarks } from './landmarks'
import { createLetters } from './letters'
import { createMeadow, LUSH } from './meadow'
import { createSky } from './sky'

const rgb = (hex: string) => new Color(hex)
const skies = [MEADOW, ...projects, MEADOW].map((b) => ({ top: rgb(b.sky[0]), low: rgb(b.sky[1]) }))

const LIGHT = {
  day: { sun: rgb('#FFF6E0').multiplyScalar(0.86), sky: rgb('#A9CDF2').multiplyScalar(0.52), bounce: rgb('#7FA05A').multiplyScalar(0.5), lit: rgb('#FFFFFF'), dark: rgb('#8DB4E2'), edge: rgb('#FFFFFF') },
  dusk: { sun: rgb('#FF9B5E').multiplyScalar(0.86), sky: rgb('#8E78C8').multiplyScalar(0.55), bounce: rgb('#7A4A52').multiplyScalar(0.5), lit: rgb('#FFC49A'), dark: rgb('#8E6AA8'), edge: rgb('#FFE0A0') },
  night: { sun: rgb('#8FA9FF').multiplyScalar(0.56), sky: rgb('#4056A8').multiplyScalar(0.72), bounce: rgb('#142238').multiplyScalar(0.8), lit: rgb('#5B70B4'), dark: rgb('#1E2B60'), edge: rgb('#9DB4F0') },
}
const BACKLIT = U.uSun.value.clone()
const FRONTLIT = new Vector3(0.5, 0.72, 0.62).normalize()
const DUSK_SKY = { top: rgb('#5B57A8'), low: rgb('#FFB27A') }
const NIGHT_SKY = { top: rgb('#070C28'), low: rgb('#27407C') }

export type World = { setNight: (v: boolean) => void; dispose: () => void; cheer: () => void }

export function createWorld(canvas: HTMLCanvasElement, night: boolean, onReady: () => void): World {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = LinearSRGBColorSpace
  const small = Math.min(innerWidth, innerHeight) < 560
  const scene = new Scene()
  const camera = new PerspectiveCamera(32, 1, 0.5, 420)

  // A still picture is drawn once, so it is drawn again when the clouds have loaded.
  const sky = createSky(() => calm && still())
  const meadow = createMeadow(small ? 0.55 : 1, 11, FIRST + GAP * projects.findIndex((p) => p.id === 'fog'), GAP)
  const word = createLetters()
  const marks = createLandmarks(sky.map)
  scene.add(sky.group, meadow.group, word.group, marks.group)

  // -------------------------------------------------------------- size and sharpness
  let ratio = Math.min(devicePixelRatio || 1, 2)
  const resize = () => {
    measure()
    renderer.setPixelRatio(ratio)
    renderer.setSize(trip.w, trip.h, false)
    setHeroDist(word.arrange(trip.w, trip.h, trip.focal))
    if (calm) still()
  }
  addEventListener('resize', resize)
  const watch = new ResizeObserver(measure)
  watch.observe(document.body)

  // -------------------------------------------------------------- putting things on the ground
  const m4 = new Matrix4()
  const X = new Vector3()
  const Y = new Vector3()
  const Z = new Vector3()
  const place = (o: Object3D, x: number, y: number, z: number, yaw = 0) => {
    const R = trip.rig.R
    const a = x / R
    const b = z / R
    const r = R + y
    const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)]
    o.position.set(r * sa * cb, r * ca * cb - R, r * sb)
    X.set(ca, -sa, 0)
    Y.set(sa * cb, ca * cb, sb)
    Z.set(-sa * sb, -ca * sb, cb)
    o.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z))
    if (yaw) o.quaternion.multiply(spin.setFromAxisAngle(UP, yaw))
  }
  const spin = new Quaternion()
  const UP = new Vector3(0, 1, 0)

  // -------------------------------------------------------------- time of day
  let goal = night ? 1 : 0
  let dark = goal
  const top = new Color()
  const low = new Color()
  const c = new Color()
  const blend = (out: Color, k: 'sun' | 'sky' | 'bounce' | 'lit' | 'dark' | 'edge', d: number, u: number, n: number) => {
    const g = (f: 'r' | 'g' | 'b') => LIGHT.day[k][f] * d + LIGHT.dusk[k][f] * u + LIGHT.night[k][f] * n
    out.setRGB(g('r'), g('g'), g('b'))
  }

  let grown = 0
  let first = true
  let took = 0
  let seen = 0
  let last = 0
  // How many milliseconds the graphics chip spends on one picture, where the browser can tell. Phones report it badly.
  const gl = renderer.getContext() as WebGL2RenderingContext
  const clock = matchMedia('(pointer: fine)').matches ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null
  let query: WebGLQuery | null = null
  let cost = Infinity
  let raises = 0
  const born = performance.now() / 1000
  const hit = new Vector3()
  let touchAt = 0

  const frame = (dt: number, now: number) => {
    const { rig, w, h, focal } = trip
    const level = 1 - trip.ball

    // Light
    dark += clamp(goal - dark, -dt / 2.6, dt / 2.6)
    const n = smooth(0, 1, dark)
    const nightK = smooth(0.42, 0.95, n)
    const dayK = 1 - smooth(0.05, 0.55, n)
    const duskK = Math.max(0, 1 - nightK - dayK)
    U.uNight.value = nightK
    blend(U.uSunCol.value, 'sun', dayK, duskK, nightK)
    blend(U.uSkyCol.value, 'sky', dayK, duskK, nightK)
    blend(U.uBounce.value, 'bounce', dayK, duskK, nightK)
    blend(sky.cloud.uLit.value, 'lit', dayK, duskK, nightK)
    blend(sky.cloud.uDark.value, 'dark', dayK, duskK, nightK)
    blend(sky.cloud.uEdge.value, 'edge', dayK, duskK, nightK)

    // Sky colour: the meadow's own, or that of whichever project is on top.
    const at = clamp((rig.x - FIRST) / GAP + 1, 0, N + 1)
    const i = Math.floor(at)
    const f = smooth(0.15, 0.85, at - i)
    const j = Math.min(i + 1, N + 1)
    top.copy(skies[0].top).lerp(c.copy(skies[i].top).lerp(skies[j].top, f), trip.ball)
    low.copy(skies[0].low).lerp(c.copy(skies[i].low).lerp(skies[j].low, f), trip.ball)
    const own = trip.ball
    sky.sky.uTop.value.setRGB(0, 0, 0)
    const pour = (out: Color, day: Color, dusk: Color, nite: Color) => {
      const g = (k: 'r' | 'g' | 'b') =>
        day[k] * dayK + mix(dusk[k], day[k], 0.35 * own) * duskK + nite[k] * nightK
      out.setRGB(g('r'), g('g'), g('b'))
    }
    pour(sky.sky.uTop.value, top, DUSK_SKY.top, NIGHT_SKY.top)
    pour(sky.sky.uLow.value, low, DUSK_SKY.low, NIGHT_SKY.low)
    // At night the project's own colour glows on the horizon. Added, not mixed, so the sky stays a night blue.
    for (const [k, v] of [['r', 0.24], ['g', 0.12], ['b', 0.26]] as const) {
      sky.sky.uLow.value[k] += top[k] * v * own * nightK
      sky.sky.uTop.value[k] += top[k] * v * 0.3 * own * nightK
    }
    U.uHaze.value.copy(sky.sky.uLow.value)
    sky.cloud.uDark.value.lerp(sky.sky.uTop.value, 0.35 * own)
    sky.sky.uDusk.value = duskK

    // Camera. It slides back along one line of sight while the ground curls under it, and the
    // picture is shifted so that "here" never moves on screen.
    const cam = camera.position
    const lean = w < h ? 0 : 1
    trip.mx = clamp(trip.mx, -1, 1)
    sway.x += (trip.mx * lean - sway.x) * (1 - Math.exp(-dt * 2.4))
    sway.y += (trip.my * lean - sway.y) * (1 - Math.exp(-dt * 2.4))
    const dist = rig.dist * (1 + 0.16 * Math.pow(1 - grown, 3) * trip.hero)
    cam.set(sway.x * 0.045 * dist * mix(0.6, 1, level), dist * Math.sin(rig.rise) - sway.y * 0.018 * dist, dist * Math.cos(rig.rise))
    camera.rotation.set(rig.pitch, 0, 0)
    const [sp, cp] = [Math.sin(rig.pitch), Math.cos(rig.pitch)]
    const yc = -cam.y * cp - cam.z * sp
    const zc = -cam.y * sp + cam.z * cp
    const px = rig.sx * w - (focal * -cam.x) / zc
    const py = rig.sy * h + (focal * yc) / zc
    camera.fov = (2 * Math.atan(h / 2 / focal) * 180) / Math.PI
    camera.aspect = w / h
    camera.setViewOffset(w, h, w / 2 - px, h / 2 - py, w, h)

    // World
    const R = rig.R
    grown = Math.min(1, grown + dt / 3.4)
    U.uR.value = R
    // Backlit in the meadow, lit from the front once it is a planet.
    U.uSun.value.lerpVectors(BACKLIT, FRONTLIT, Math.max(trip.ball, Math.min(1, trip.end) * 0.85)).normalize()
    U.uTrip.value = rig.x
    U.uTime.value = now % 3600
    U.uFlat.value = level
    U.uFar.value = smooth(150, 1500, R)
    U.uGrow.value = 1 - Math.pow(1 - grown, 2)
    const fogOn = Math.max(0, 1 - Math.abs(trip.p - projects.findIndex((p) => p.id === 'fog')) / 0.8) * trip.ball
    U.uMist.value = fogOn * 0.5

    meadow.ground.material.uniforms.uReach.value = [Math.min(Math.PI * R, 170), Math.min((Math.PI / 2) * R, dist + 3), -Math.min((Math.PI / 2) * R, 145)]
    meadow.mountains.visible = R > 95
    meadow.trees.visible = R > 24
    const near = smooth(0, 0.55, level)
    const ballOn = smooth(0.1, 0.8, trip.ball)
    for (const m of [meadow.grass, meadow.flowers]) {
      m.visible = near > 0.01
      m.material.uniforms.uSet.value = near
      m.material.uniforms.uNear.value = dist - 4.6
    }
    for (const m of [meadow.grassBall, meadow.flowersBall]) {
      m.visible = ballOn > 0.01
      m.material.uniforms.uSet.value = ballOn
    }
    meadow.sparks.material.uniforms.uPx.value = focal * renderer.getPixelRatio()

    // Sky furniture
    const asp = w / h
    const s = sky.sky
    s.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio())
    s.uHorizon.value = mix(clamp(1 - (py - focal * Math.tan(rig.pitch)) / h, 0.05, 0.9), 0.12, trip.ball)
    const ox = asp * (w < h ? 0.78 : 0.86)
    s.uOrbs.value.set(ox, mix(0.86, 0.3, smooth(0.05, 0.6, n)), ox, mix(0.34, 0.865, smooth(0.45, 1, n)))
    s.uPivot.value.set(px / h, 1 - py / h)
    s.uSpin.value = -rig.x * 0.02 + now * 0.0016
    sky.cloud.uFade.value = 1

    // The pointer brushes through the grass.
    camera.updateMatrixWorld()
    camera.updateProjectionMatrix()
    if (lean) {
      hit.set(trip.mx, -trip.my, 0.5).unproject(camera).sub(cam).normalize()
      const oy = cam.y + R
      const b = hit.x * cam.x + hit.y * oy + hit.z * cam.z
      const q = b * b - (cam.x * cam.x + cam.z * cam.z + oy * oy - R * R)
      const t = q > 0 ? -b - Math.sqrt(q) : -1
      const T = U.uTouch.value
      if (t > 0 && t < 90) {
        const gx = Math.atan2(cam.x + hit.x * t, oy + hit.y * t) * R
        const gz = Math.asin(clamp((cam.z + hit.z * t) / R, -1, 1)) * R
        if (now - touchAt > 0.16) {
          touchAt = now
          T[2].copy(T[1])
          T[1].copy(T[0])
        }
        const speed = Math.hypot(gx - T[0].x, gz - T[0].y)
        T[0].set(gx, gz, clamp(T[0].z * Math.exp(-dt * 1.5) + speed * 0.7, 0, 1.15), 1.1)
      } else T[0].z *= Math.exp(-dt * 2)
      T[1].z *= Math.exp(-dt * 1.6)
      T[2].z *= Math.exp(-dt * 1.6)
    }

    // Letters: fall in once, hop when the pointer passes, ride the planet away.
    word.group.visible = rig.x < 24 && trip.ball < 0.97
    const shrink = 1 - smooth(0.2, 0.95, trip.ball)
    for (let k = 0; k < word.letters.length; k++) {
      const l = word.letters[k]
      const start = 0.16 + k * 0.022
      if (grown > start && (l.drop > 0 || Math.abs(l.vel) > 0.01)) {
        l.vel -= 46 * dt
        l.drop += l.vel * dt
        if (l.drop < 0) {
          l.drop = 0
          l.vel = Math.abs(l.vel) > 2.2 ? -l.vel * 0.3 : 0
        }
      }
      const jump = l.hop > 0 ? Math.sin(l.hop * Math.PI) : 0
      l.hop = Math.max(0, l.hop - dt * 1.7)
      place(l.spin, l.x - rig.x, l.y + l.drop + jump * 0.75, l.z, l.yaw)
      const land = l.drop === 0 ? 1 : 1.04
      l.spin.scale.set(1 / land, land + jump * 0.05, 1 / land).multiplyScalar(l.s * Math.max(0.001, shrink))
      if (lean && trip.hero > 0.9 && l.hop === 0 && l.drop === 0) {
        hit.copy(l.spin.position).addScaledVector(UP, l.h * 0.5).project(camera)
        if (Math.abs(hit.x - trip.mx) * w * 0.5 < 34 && Math.abs(-hit.y - trip.my) * h * 0.5 < 42 && moved) l.hop = 1
      }
    }
    moved = false

    marks.update({ dt, now, place, camera, night: nightK, day: dayK, wind: gustAt(now) })

    const timed = clock && !query
    if (timed) gl.beginQuery(clock.TIME_ELAPSED_EXT, (query = gl.createQuery()))
    renderer.render(scene, camera)
    if (timed) gl.endQuery(clock.TIME_ELAPSED_EXT)
    else if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      cost = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6 || Infinity
      gl.deleteQuery(query)
      query = null
    }

    if (first) {
      first = false
      onReady()
    }

    // When this device cannot keep up: a little less sharp, then less grass, then less sharp again.
    // Sharpness comes back when there is room for it. If the chip is idle most of the time, something else is
    // slowing the page down, and a worse picture would not help.
    const gap = now - last
    last = now
    if (gap > 1) seen = took = 0 // back from another tab
    else {
      seen++
      took += gap
    }
    if (seen === 75 || took > 1.5) {
      const fps = seen / took
      const most = Math.min(devicePixelRatio || 1, 2)
      if (now - born > 4.5 && fps < 42 && cost * fps > 600) {
        if (ratio > 1) ratio = Math.max(1, ratio * clamp(fps / 54, 0.6, 0.84))
        else if (LUSH.value > 0.5) LUSH.value -= 0.25
        else ratio = Math.max(0.75, ratio * 0.84)
      } else if (fps > 57 && ratio < most && raises < 3) {
        raises++
        ratio = Math.min(most, ratio / 0.84)
      }
      if (ratio !== renderer.getPixelRatio()) resize()
      seen = 0
      took = 0
    }
  }

  const sway = { x: 0, y: 0 }
  let moved = false
  const onMove = () => (moved = true)
  addEventListener('pointermove', onMove, { passive: true })
  /** One finished picture: grown, landed, and not moving. */
  function still() {
    settle(0)
    dark = goal
    grown = 1
    for (const l of word.letters) l.drop = l.vel = 0
    frame(0, 40)
  }
  const gustAt = (t: number) => Math.pow(0.5 + 0.5 * Math.sin(t * 0.85), 3)

  resize()
  // One frame straight away, so the scene is ready even while a story is open in front of it.
  if (!calm) {
    settle()
    frame(0.016, performance.now() / 1000)
  }
  const stop = calm ? () => {} : onFrame(frame)

  return {
    setNight(v) {
      goal = v ? 1 : 0
      if (calm) still()
    },
    cheer: () => marks.cheer(),
    dispose() {
      stop()
      watch.disconnect()
      removeEventListener('resize', resize)
      removeEventListener('pointermove', onMove)
      renderer.dispose()
    },
  }
}
