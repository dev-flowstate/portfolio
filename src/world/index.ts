import { Color, DirectionalLight, Group, LinearSRGBColorSpace, Matrix4, NoToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, Vector3, WebGLRenderer, type WebGLRenderTarget } from 'three'
import { advance, calm, clamp, measure, mix, N, onFrame, pause, settle, smooth, smoother, trip } from '../trip'
import { createAir } from './air'
import { U } from './base'
import { createLetters } from './letters'
import { CARD, FROM, layout, R, view, wheelAt, wrap, type Layout } from './rig'
import { createSky, hour } from './sky'
import { createCast, samples } from './things'
import { createWater } from './water'
import { createWheel, STEP } from './wheel'
import { createWords } from './words'

export type World = { setNight: (v: boolean) => void; dispose: () => void; cheer: () => void }

/** The key light through an evening, as strength per colour: day, golden hour, dusk, night. */
const KEY = [[2.45, 2.32, 2.1], [2.5, 1.45, 0.72], [0.34, 0.16, 0.2], [0.17, 0.23, 0.36]].map((c) => new Color(c[0], c[1], c[2]))
const DEEP = [[0.016, 0.2, 0.235], [0.03, 0.12, 0.13], [0.02, 0.045, 0.075], [0.0035, 0.016, 0.03]].map((c) => new Color(c[0], c[1], c[2]))
const step = (out: Color, k: Color[], t: number) => {
  const at = clamp(t * 3, 0, 2.9999)
  const i = Math.floor(at)
  return out.copy(k[i]).lerp(k[i + 1], at - i)
}

/** onPart hears how much of the loading is done, from 0 to 1. */
export async function createWorld(canvas: HTMLCanvasElement, night: boolean, onPart: (k: number) => void, onReady: () => void): Promise<World> {
  const base = import.meta.env.BASE_URL
  const small = Math.min(screen.width, screen.height) < 560
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = LinearSRGBColorSpace // shaders finish their own colours, see base.ts
  renderer.toneMapping = NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false // every other frame is enough
  renderer.autoClear = false
  renderer.setClearColor(0, 0.0001) // in the lake's mirror this means: far away
  const scene = new Scene()
  scene.matrixWorldAutoUpdate = false // once per frame, not once per pass
  const camera = new PerspectiveCamera(38, 1, 0.05, 9000)

  const words = createWords()
  const sky = createSky(!small, base, words.S)
  const water = createWater(renderer)
  const wheel = createWheel(base, !small)
  const air = createAir(small)
  scene.add(sky.dome, water.bed, water.top, wheel.group, air.group)
  water.S.uMoonAt.value.copy(sky.S.uMoonAt.value)

  const DAY = U.uSun.value.clone()
  const NIGHT = sky.dir(68, 38)
  const sun = new DirectionalLight('#ffffff', 1)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(small ? 1024 : 1536)
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  sun.shadow.radius = 3
  scene.add(sun, sun.target)

  // ---------------------------------------------------------------- what shiny things reflect
  const pmrem = new PMREMGenerator(renderer)
  let env: WebGLRenderTarget | null = null
  const reflectSky = () => {
    U.uMirror.value = 1
    const next = pmrem.fromScene(sky.around, 0, 1, 1000)
    U.uMirror.value = 0
    env?.dispose()
    env = next
    scene.environment = next.texture
  }

  // ---------------------------------------------------------------- time of day
  let goal = night ? 1 : 0
  let t = goal
  let litAt = -1
  const light = () => {
    sky.setHour(t)
    step(U.uSunCol.value, KEY, t)
    step(U.uDeep.value, DEEP, t)
    hour(U.uAmb.value, 'amb', t)
    U.uNight.value = smooth(0.62, 1, t)
    U.uSun.value.lerpVectors(DAY, NIGHT, smooth(0.6, 0.74, t)).normalize()
    U.uGain.value = mix(1, 1.25, smooth(0.6, 1, t))
    sun.color.copy(U.uSunCol.value)
    sun.intensity = Math.PI
    wheel.lights(U.uNight.value)
    water.S.uGlint.value.setRGB(1, 0.96, 0.86).multiplyScalar(U.uNight.value * 0.55)
    if (Math.abs(t - litAt) > 0.045 || (t === goal && litAt !== t)) {
      litAt = t
      reflectSky()
    }
  }

  // ---------------------------------------------------------------- loading
  // The graphics chip prepares its programs while the files are still on their way.
  let parts = 0
  const part = <T>(p: Promise<T>) => p.then((v) => (onPart(++parts / 9), v))
  const files = Promise.all([part(sky.load('bed', true)), part(createCast(base, water.touch)), part(createLetters(base, sky.load('relief'), water.touch)), part(wheel.ready), part(words.ready), ...sky.ready.map(part)] as const)
  const warm = new Group()
  warm.visible = false
  warm.add(wheel.sample, ...samples())
  scene.add(warm)
  light()
  const programs = part(renderer.compileAsync(scene, camera))
  const [bed, cast, word] = await files
  scene.add(cast.all, word.group)
  bed.wrapS = bed.wrapT = 1000
  water.S.uBed.value = bed
  await programs
  await renderer.compileAsync(scene, camera)
  litAt = -1

  // ---------------------------------------------------------------- size and sharpness
  let ratio = Math.min(devicePixelRatio || 1, 2)
  let l: Layout = layout(1, 1, 1)
  let hole = new Vector3()
  const resize = () => {
    measure()
    const { w, h, focal } = trip
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    const m = Math.min(1, 1400 / (w * ratio * 0.5))
    water.resize(w * ratio * 0.5 * m, h * ratio * 0.5 * m)
    stale = true
    l = layout(w, h, focal)
    hole = word.arrange(w, h, focal, FROM).hole
    air.arrange(l, w, h, focal)
    words.build(w, h)
    sky.S.uAngle.value = 1 / (focal * ratio)
    if (calm) still()
  }
  addEventListener('resize', resize)
  const watch = new ResizeObserver(measure)
  watch.observe(document.body)

  // ---------------------------------------------------------------- one frame
  const sway = { x: 0, y: 0 }
  const ray = new Vector3()
  const see = new Matrix4() // which way every pixel looks
  let idle = 0
  let angle = 0
  let first = true
  let stale = true // the mirrored picture is empty or of another place
  let odd = 0
  let hx = 0
  let hz = 0
  let push = 0
  let px = 0
  let py = 0
  let born0 = 0
  let blind = false // test photos only, see run()
  const toScreen = (v: Vector3) => v.project(camera)

  const frame = (dt: number, now: number) => {
    // Changing the size empties the canvas, so only do it when a new picture follows at once.
    if (ratio !== renderer.getPixelRatio()) resize()
    const { w, h, focal } = trip
    if (t !== goal) t += clamp(goal - t, -dt / 3.6, dt / 3.6)
    if (t !== litAt || first) light()
    U.uTime.value = now % 7200
    U.uLamp.value.set(l.prop.x - 1.7, 1.9, l.prop.z + 1.6, U.uNight.value)

    // Camera
    const v = view(l, hole)
    sway.x += (trip.mx * (l.tall ? 0 : 1) - sway.x) * (1 - Math.exp(-dt * 2.2))
    sway.y += (trip.my * (l.tall ? 0 : 1) - sway.y) * (1 - Math.exp(-dt * 2.2))
    const loose = 1 - 0.85 * smooth(0.2, 0.45, trip.into) * (1 - smooth(0.62, 0.95, trip.into))
    const dx = (sway.x * 0.42 + Math.sin(now * 0.23) * 0.05) * loose
    const dy = (-sway.y * 0.16 + Math.sin(now * 0.31) * 0.025) * loose
    camera.position.set(v.x + dx, Math.max(0.25, v.y + dy), v.z)
    camera.rotation.set(v.pitch, v.yaw + dx * 0.012, 0, 'YXZ')
    camera.fov = (2 * Math.atan(h / 2 / focal) * 180) / Math.PI
    camera.aspect = w / h
    camera.setViewOffset(w, h, (0.5 - v.sx) * w, (0.5 - v.sy) * h, w, h)
    camera.updateMatrixWorld()

    see.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix)
    words.move(see, l.tall ? 0 : sway.x, l.tall ? 0 : sway.y)

    // The wheel: turns by itself behind the word, then follows the scroll.
    const free = 1 - smooth(0, 0.75, trip.into)
    if (free > 0.98) idle = wrap(idle + dt * 0.11, N)
    const want = (trip.p + idle * free) * STEP
    const speed = (want - angle) / Math.max(dt, 0.001)
    angle = want
    const at = wheelAt(l)
    const before = wheel.group.position.y
    wheel.group.position.set(0, at.y - smooth(0, 0.92, trip.story) * 8, at.z) // it sinks out of the way when a story opens
    wheel.spin.rotation.z = angle
    const churn = Math.abs(wheel.group.position.y - before) / Math.max(dt, 0.001)
    if (churn > 0.4 && trip.story > 0 && Math.random() < dt * 40) water.touch((Math.random() - 0.5) * 6.4, at.z + (Math.random() - 0.5), 0.4, 0.05)
    const topOne = Math.round(trip.p)
    wheel.cards.forEach((c, i) => {
      const near = 1 - smooth(0.25, 0.8, Math.abs(wrap(i - trip.p, N)))
      const up = near * smooth(0.7, 1, trip.into) * (1 - trip.open)
      const over = trip.over === i ? 1 : 0
      c.lift += (over - c.lift) * (1 - Math.exp(-dt * 9))
      c.out = clamp(c.out + (trip.read && i === topOne ? dt / 1.25 : -dt / 0.95))
      const phi = i * STEP - angle // how far round from the top it is
      const [x, y] = [Math.sin(phi) * R, wheel.group.position.y + Math.cos(phi) * R]
      const e = smoother(c.out)
      const [mx, my] = [(l.free.x - x) * e, (l.free.y + Math.sin(now * 0.9) * 0.05 - y) * e]
      c.tilt.position.set(mx * Math.cos(phi) - my * Math.sin(phi), mx * Math.sin(phi) + my * Math.cos(phi), (l.free.z - at.z) * e + (up * 0.75 + c.lift * 0.35) * (1 - e))
      c.tilt.rotation.set(c.lift * sway.y * 0.16, c.lift * sway.x * 0.2 + (l.free.turn + Math.sin(now * 0.6) * 0.03 + sway.x * 0.08) * e, phi * e)
      // rings where a card cuts the water
      if (e === 0 && Math.abs(y) < CARD.h * 0.5 && Math.abs(speed) > 0.02 && Math.random() < dt * 26) water.touch(x + (Math.random() - 0.5) * 2, at.z + 0.2, 0.34, clamp(Math.abs(speed) * 0.025, 0, 0.05))
    })
    wheel.play(trip.over >= 0 && trip.spots[trip.over].seen ? trip.over : topOne, trip.into > 0.35 && trip.veil < 0.9)

    if (trip.read) trip.spin += trip.twist * dt
    else trip.spin -= wrap(trip.spin, Math.PI * 2) * (1 - Math.exp(-dt * 4))
    trip.twist *= Math.exp(-dt * 1.7)
    cast.drift(dt, now, trip.last > 0.02, l.bottle.x, l.bottle.z)
    cast.update(dt, now, topOne, trip.into > 0.86 && trip.veil < 0.35, l.prop.x, l.prop.z, trip.spin)
    air.fly(dt, now, t)

    word.group.visible = trip.open < 0.9 && camera.position.z > -FROM - 1.5
    if (word.group.visible) {
      const v2 = Math.hypot(trip.mx - px, trip.my - py) / Math.max(dt, 0.004)
      push += (Math.min(v2, 8) - push) * (1 - Math.exp(-dt * 14))
      word.eye.copy(camera.position)
      word.float(dt, now, now - born0, toScreen, push)
      word.badge(dt, now, toScreen)
    }
    px = trip.mx
    py = trip.my

    // Light follows the part of the lake we look at.
    const c = mix(-FROM - 2.5, -27, smooth(0.3, 0.9, trip.into))
    const s = mix(12, 8, smooth(0.3, 0.9, trip.into))
    sun.target.position.set(0, 1, c)
    sun.position.copy(U.uSun.value).multiplyScalar(40).add(sun.target.position)
    const sc = sun.shadow.camera
    if (sc.right !== s) {
      sc.left = sc.bottom = -s
      sc.right = sc.top = s
      sc.near = 10
      sc.far = 70
      sc.updateProjectionMatrix()
    }

    // The pointer trails its finger through the water.
    water.center(camera.position.x, camera.position.z - 10)
    if (!l.tall || moved) {
      ray.set(trip.mx, -trip.my, 0.5).unproject(camera).sub(camera.position).normalize()
      if (ray.y < -0.012) {
        const d = Math.min(-camera.position.y / ray.y, 40)
        const x = camera.position.x + ray.x * d
        const z = camera.position.z + ray.z * d
        const run = Math.hypot(x - hx, z - hz)
        if (run > 0.12 && moved && d < 26) water.touch(x, z, 0.24 + d * 0.014, clamp(run * 0.035, 0, 0.04))
        hx = x
        hz = z
      }
    }
    moved = false
    // Shadows and the mirrored picture take turns.
    renderer.shadowMap.needsUpdate = first || calm || ++odd % 2 === 0
    sky.S.uDrift.value = [Math.sin(now * 0.004) * 6, 0]
    wheel.report(camera)
    if (import.meta.env.DEV && blind) return void (stale = true)
    // The gallery covers everything: nobody would see this picture.
    if (trip.covered && !first) {
      stale = true
      return void (last = 0)
    }
    scene.updateMatrixWorld()
    water.move(dt)
    if (stale || calm || odd % 2) water.reflect(scene, camera)
    stale = false
    renderer.clear()
    renderer.render(scene, camera)

    if (first) {
      first = false
      born0 = now
      document.documentElement.classList.add('inked') // from now on the name stands in the sky
      onReady()
    }
    adapt(now)
  }

  // ---------------------------------------------------------------- keeping up
  // When this device cannot keep up the picture gets a little less sharp, and sharpens again when there is room.
  // If the chip is idle most of the time something else is slowing the page down, and a worse picture would not help.
  let took = 0
  let seen = 0
  let last = 0
  let fixed = false
  let ceiling = 9 // known to be too much, until a later try
  let retry = 0
  let wait = 20
  const born = performance.now() / 1000
  const adapt = (now: number) => {
    const gap = now - last
    last = now
    if (gap > 0.45) seen = took = 0
    else {
      seen++
      took += gap
    }
    if (fixed || (seen < 75 && took < 1.5)) return
    const fps = seen / took
    const most = Math.min(devicePixelRatio || 1, 2)
    if (now - born > 5 && fps < 42) {
      ceiling = ratio
      retry = now + (wait *= 2)
      ratio = Math.min(ratio, Math.max(fps < 24 ? 0.5 : 0.7, ratio * clamp(fps / 54, 0.62, 0.84)))
    } else if (fps > 56 && ratio < most) {
      const more = Math.min(most, ratio / 0.84)
      if (more < ceiling || now > retry) ratio = more
    }
    seen = took = 0
  }

  let moved = false
  const onMove = () => (moved = true)
  addEventListener('pointermove', onMove, { passive: true })

  /** One finished picture that does not move. */
  function still() {
    settle(0)
    t = goal
    word.oval.visible = false // the page shows its own START
    frame(0, 40)
  }

  resize()
  if (!calm) {
    settle()
    frame(0.016, performance.now() / 1000)
  }
  const stop = calm ? () => {} : onFrame(frame)
  let clock = 0
  /** For test photos: plays this many seconds at once and draws only the last moment. */
  const run = (s: number) => {
    pause(true)
    blind = true
    clock = Math.max(clock, last)
    for (let i = 0; i < s * 30; i++) advance(1 / 30, (clock += 1 / 30))
    blind = false
    advance(1 / 60, (clock += 1 / 60))
  }
  if (import.meta.env.DEV) Object.assign(window, { W: { run, renderer, scene, camera, sky, water, word, wheel, words, cast, air, U, trip, hour: (v: number) => (t = goal = v), pause, light: () => (litAt = -1), sharp: (n: number) => ((ratio = n), (fixed = true), resize()) } })

  return {
    setNight(v) {
      goal = v ? 1 : 0
      if (calm) still()
    },
    cheer: cast.cheer,
    dispose() {
      stop()
      watch.disconnect()
      removeEventListener('resize', resize)
      removeEventListener('pointermove', onMove)
      water.dispose()
      env?.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}
