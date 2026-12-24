import { projects } from './projects'

// One trip: the page starts on a lake in front of the big word, flies through one of its letters, stops at a
// wheel that lifts every project out of the water, then looks up at the sky and lands by a floating bottle.
// Everything on screen is read from the (smoothed) scroll position below.

export const N = projects.length

/** This visitor's device asks websites to hold still. */
export const asked = matchMedia('(prefers-reduced-motion: reduce)').matches
/** For them: a still picture of the lake and only the gallery of projects. Set in index.html. */
export const calm = document.documentElement.classList.contains('calm')

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Where one card is on screen, for the link that lies over it. */
export type Spot = { x: number; y: number; w: number; h: number; turn: number; seen: number }

export const trip = {
  w: 1,
  h: 1,
  focal: 1000, // focal length in pixels
  y: -1, // smoothed scroll position
  p: 0, // which card is on top, 0..N-1, with fractions between
  into: 0, // 0 in front of the word, 1 at the wheel
  veil: 0, // 0 at the wheel, 1 when the gallery's paper has covered it
  covered: false, // nothing of the lake can be seen
  open: 0, // 0 at the wheel, 1 at About
  last: 0, // 0 at About, 1 at Mail
  rise: 0, // how far a long About has scrolled up under the still camera, in pixels
  mx: 0, // pointer, -1..1
  my: 0,
  over: -1, // the card under the pointer
  read: false, // a story is open
  story: 0, // 0 at the wheel, 1 at the open story's view
  spin: 0, // how far the visitor has turned the thing in the story, and how fast it still turns
  twist: 0,
  start: { x: 0, y: 0, w: 0, k: 1, turn: 0, over: false }, // the inflatable START badge
  spots: projects.map((): Spot => ({ x: 0, y: 0, w: 0, h: 0, turn: 0, seen: 0 })),
}

let marks = { work: 1, lastCard: 2, workEnd: 2, look: 2, about: 3, leave: 3, mail: 4, end: 5 }

export function measure() {
  const top = (id: string) => document.getElementById(id)?.offsetTop ?? 0
  const stage = document.getElementById('stage')
  const h = stage?.clientHeight || innerHeight
  trip.w = stage?.clientWidth || innerWidth
  trip.h = h
  trip.focal = 1.15 * Math.sqrt(trip.w * h)
  const about = top('about')
  // On a phone About is longer than the screen: stay with the sky until its last line is in view.
  const leave = about + Math.max(0, (document.getElementById('about')?.offsetHeight ?? 0) - h)
  const index = top('index')
  marks = {
    work: top('work') + h * 0.75,
    lastCard: index - h * 0.35,
    workEnd: index, // the gallery sticks to the top of the screen from here on
    look: index + h, // under the paper the camera looks up at the kites
    about,
    leave,
    mail: Math.max(leave + 1, Math.min(top('mail'), document.documentElement.scrollHeight - h)),
    end: document.documentElement.scrollHeight - h,
  }
}

/** Scroll position that puts project i on top. */
export const scrollFor = (i: number) => marks.work + ((marks.lastCard - marks.work) * i) / (N - 1)

// Each card rests on top for a while before the next one comes over.
const dwell = (v: number) => {
  const i = Math.floor(v)
  return i + smoother(clamp((v - i - 0.2) / 0.6))
}

let loose = 0 // while a finger drags the wheel, cards follow it exactly
let held = false
export const hold = (v: boolean) => (held = v)

function solve() {
  const { h, y } = trip
  trip.into = clamp((y - h * 0.03) / (marks.work - h * 0.03))
  trip.veil = smooth(0.04, 0.55, (y - marks.workEnd) / h)
  trip.covered = trip.veil === 1 && scrollY > marks.workEnd + h * 0.6 && scrollY < marks.about - h - 2
  trip.open = clamp((y - marks.look) / (marks.about - h - marks.look))
  trip.last = clamp((y - marks.leave) / (marks.mail - marks.leave))
  trip.rise = clamp(y - marks.about, 0, marks.leave - marks.about)
  const v = clamp((y - marks.work) / (marks.lastCard - marks.work)) * (N - 1)
  trip.p = mix(dwell(v), v, loose)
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
  advance(dt, now / 1000)
}

export function advance(dt: number, now: number) {
  const goal = scrollY
  // A page jump (a link, a reload) should not make people watch the whole trip go by.
  if (trip.y < 0 || Math.abs(goal - trip.y) > trip.h * 9) trip.y = goal
  loose = clamp(loose + (held ? dt : -dt) * 5)
  trip.y += (goal - trip.y) * (1 - Math.exp(-dt * (held ? 20 : 7.5)))
  if (Math.abs(goal - trip.y) < 0.05) trip.y = goal
  trip.story = clamp(trip.story + (trip.read ? dt / 1.25 : -dt / 0.95))
  solve()
  frames.forEach((f) => f(dt, now))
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

/** Nothing needs to move while nobody can see it. */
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
