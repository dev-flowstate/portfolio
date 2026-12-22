import { projects } from './projects'

// One trip: the page starts in a flat meadow, the ground curls into a small planet, every project
// passes over the top of it, and it unrolls again for About and Mail. Everything on screen is read
// from the (smoothed) scroll position below, so the 3D world and the cards can never drift apart.

export const N = projects.length
export const BALL = 10 // planet radius, in world units
export const STEP = (27 * Math.PI) / 180 // angle between two cards
export const GAP = STEP * BALL // the same step, measured along the ground
export const FIRST = 11 // where project 1 stands. The big letters stand at 0.
export const ABOUT = FIRST + GAP * (N - 1) + 17
export const MAIL = ABOUT + 17

/** This visitor's device asks websites to hold still. */
export const asked = matchMedia('(prefers-reduced-motion: reduce)').matches
/** For them: a still picture of the meadow and the projects in a plain grid, until they press Play. Set in index.html. */
export const calm = document.documentElement.classList.contains('calm')

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Where the camera is, described from the spot of ground that is "here" (trip.x). */
export type Rig = {
  R: number // how curved the ground is
  dist: number // camera distance from "here"
  rise: number // camera angle above the ground
  pitch: number
  sx: number // where "here" sits on screen, 0..1
  sy: number
  x: number
}

export const trip = {
  w: 1,
  h: 1,
  focal: 1000, // focal length in pixels
  y: -1, // smoothed scroll position
  p: -5, // which card is on top, 0..N-1, with fractions between
  ball: 0, // 0 flat, 1 planet
  wheel: 0, // 0 cards hidden, 1 cards out
  rig: { R: 4000, dist: 19, rise: 0.15, pitch: 0, sx: 0.5, sy: 0.7, x: 0 } as Rig,
  hero: 1, // how much of the opening scene is still there
  end: 0, // 0 at the planet, 1 at About, 2 at Mail
  mx: 0, // pointer, -1..1
  my: 0,
}

export type Wheel = { cardW: number; cardH: number; radius: number; cx: number; cy: number; ball: number; top: number }

/** Shared by the cards (page) and the planet (3D), so the planet sits exactly inside the fan. */
export function wheel(w: number, h: number): Wheel {
  const cardH = Math.min(h * 0.43, w * (w < h ? 0.64 : 0.25) * (4 / 3), 580)
  const cardW = cardH * 0.75
  const radius = (cardW * 1.11) / (2 * Math.sin(STEP / 2))
  const middle = (h < 520 ? 78 : 92) + cardH / 2
  const cy = middle + radius
  const ball = (radius - cardH / 2) * 0.655
  return { cardW, cardH, radius, cx: w / 2, cy, ball, top: cy - ball }
}

const VIEW = (75 * Math.PI) / 180 // the planet is seen from a little above its middle

function planetRig(w: number, h: number, focal: number, x: number): Rig {
  const l = wheel(w, h)
  const D = BALL * Math.hypot(1, focal / l.ball)
  const y = D * Math.cos(VIEW) - BALL
  const z = D * Math.sin(VIEW)
  return { R: BALL, dist: Math.hypot(y, z), rise: Math.atan2(y, z), pitch: VIEW - Math.PI / 2, sx: 0.5, sy: l.top / h, x }
}

let marks = { work: 1, workEnd: 2, about: 3, mail: 4, end: 5 }

export function measure() {
  const top = (id: string) => document.getElementById(id)?.offsetTop ?? 0
  const stage = document.getElementById('stage')
  const h = stage?.clientHeight || innerHeight
  trip.w = stage?.clientWidth || innerWidth
  trip.h = h
  trip.focal = 1.38 * Math.sqrt(trip.w * h)
  const about = top('about')
  marks = {
    work: top('work') + h * 0.3,
    workEnd: about - h * 1.45,
    about: about,
    mail: Math.max(about + 1, Math.min(top('mail'), document.documentElement.scrollHeight - h)),
    end: document.documentElement.scrollHeight - h,
  }
}

/** Scroll position that puts project i on top. */
export const scrollFor = (i: number) => marks.work + ((marks.workEnd - marks.work) * i) / (N - 1)

// Each card rests on top for a while before the next one comes over.
const dwell = (v: number) => {
  const i = Math.floor(v)
  return i + smoother(clamp((v - i - 0.2) / 0.6))
}

let heroDist = 19
let loose = 0 // while a finger drags the wheel, cards follow it exactly
let held = false
export const hold = (v: boolean) => (held = v)
export const setHeroDist = (d: number) => (heroDist = d)

const mixRig = (a: Rig, b: Rig, t: number): Rig => ({
  R: Math.exp(mix(Math.log(a.R), Math.log(b.R), t)),
  dist: Math.exp(mix(Math.log(a.dist), Math.log(b.dist), t)),
  rise: mix(a.rise, b.rise, t),
  pitch: mix(a.pitch, b.pitch, t),
  sx: mix(a.sx, b.sx, t),
  sy: mix(a.sy, b.sy, t),
  x: mix(a.x, b.x, t),
})

function solve() {
  const { w, h, focal, y } = trip
  const tall = w < h * 0.9
  const hero: Rig = { R: 4000, dist: heroDist, rise: 0.15, pitch: 0, sx: 0.5, sy: tall ? 0.72 : 0.715, x: 0 }
  const about: Rig = { R: 70, dist: tall ? 17 : 15, rise: 0.12, pitch: -0.02, sx: tall ? 0.42 : 0.74, sy: tall ? 0.47 : 0.83, x: ABOUT }
  const mail: Rig = { ...about, sx: tall ? 0.42 : 0.2, sy: tall ? 0.9 : 0.83, x: MAIL }

  const curl = clamp((y - h * 0.04) / (marks.work - h * 0.04))
  const open = clamp((y - marks.workEnd) / (marks.about - marks.workEnd))
  const last = clamp((y - marks.about) / (marks.mail - marks.about))
  const v = clamp((y - marks.work) / (marks.workEnd - marks.work)) * (N - 1)

  trip.p = curl < 1 ? mix(-5.2, 0, smooth(0.25, 1, curl)) : open > 0 ? N - 1 + 4.6 * smooth(0, 0.72, open) : mix(dwell(v), v, loose)
  const x = FIRST + GAP * clamp(trip.p, 0, N - 1)
  const planet = planetRig(w, h, focal, x)

  if (curl < 1) trip.rig = { ...mixRig(hero, planet, smoother(curl)), x: mix(0, planet.x, smooth(0.42, 1, curl)) }
  else if (open < 1) trip.rig = mixRig(planet, about, smoother(open))
  else trip.rig = mixRig(about, mail, smoother(last))

  trip.ball = curl < 1 ? smooth(0.64, 0.9, curl) : 1 - smooth(0.1, 0.36, open)
  trip.wheel = curl < 1 ? smooth(0.2, 0.5, curl) : 1 - smooth(0.55, 0.75, open)
  trip.hero = 1 - smooth(0.1, 0.7, curl)
  trip.end = open < 1 ? smooth(0.35, 1, open) : 1 + last
}

type Frame = (dt: number, now: number) => void
const frames = new Set<Frame>()
let raf = 0
let before = 0
let paused = false

function tick(now: number) {
  raf = requestAnimationFrame(tick)
  const dt = Math.min(0.05, (now - before) / 1000 || 0.016)
  before = now
  const goal = scrollY
  // A page jump (a link, a reload) should not make people watch the whole trip go by.
  if (trip.y < 0 || Math.abs(goal - trip.y) > trip.h * 9) trip.y = goal
  loose = clamp(loose + (held ? dt : -dt) * 5)
  trip.y += (goal - trip.y) * (1 - Math.exp(-dt * (held ? 20 : 7.5)))
  if (Math.abs(goal - trip.y) < 0.05) trip.y = goal
  solve()
  frames.forEach((f) => f(dt, now / 1000))
}

const run = () => {
  const on = frames.size > 0 && !paused && !document.hidden
  if (on && !raf) {
    before = performance.now()
    raf = requestAnimationFrame(tick)
  } else if (!on && raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
}

export function onFrame(f: Frame) {
  frames.add(f)
  run()
  return () => {
    frames.delete(f)
    run()
  }
}

/** Nothing behind an open story needs to move. */
export function pause(v: boolean) {
  paused = v
  run()
}

/** Works everything out once for one scroll position, without waiting for a frame. */
export function settle(y = scrollY) {
  trip.y = y
  solve()
}

// ---------------------------------------------------------------- moving the page

let glide = 0
const drop = () => cancelAnimationFrame(glide)
for (const e of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(e, drop, { passive: true })

/** Lands somewhere at once. */
export function jump(to: number) {
  drop()
  scrollTo({ top: to, behavior: 'instant' })
  settle()
}

/** Goes there slowly enough to watch, or cuts softly when it is far. */
export function travel(to: number) {
  const from = scrollY
  const far = Math.abs(to - from) / trip.h
  if (calm) return jump(to)
  if (far > 3.2) {
    if (document.startViewTransition) document.startViewTransition(() => jump(to))
    else jump(to)
    return
  }
  drop()
  const ms = 650 + far * 900
  const t0 = performance.now()
  const step = (now: number) => {
    const k = clamp((now - t0) / ms)
    scrollTo({ top: mix(from, to, smoother(k)), behavior: 'instant' })
    if (k < 1) glide = requestAnimationFrame(step)
  }
  glide = requestAnimationFrame(step)
}

document.addEventListener('visibilitychange', run)
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return
  trip.mx = (e.clientX / innerWidth) * 2 - 1
  trip.my = (e.clientY / innerHeight) * 2 - 1
}, { passive: true })
