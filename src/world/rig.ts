import { clamp, mix, smooth, smoother, trip } from '../trip'

// Where the camera is at every point of the trip, and where the wheel stands. Metres, y up, looking towards -z.

export type View = { x: number; y: number; z: number; pitch: number; yaw: number; sx: number; sy: number }

export const R = 4.6 // hub to the middle of a card
export const CARD = { w: 2.33, h: 3.1 }
export const FROM = 13 // home camera to the big word

const lerp = (a: View, b: View, t: number): View => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t), pitch: mix(a.pitch, b.pitch, t), yaw: mix(a.yaw, b.yaw, t), sx: mix(a.sx, b.sx, t), sy: mix(a.sy, b.sy, t) })

export type Layout = {
  tall: boolean
  home: View
  work: View
  story: View
  about: View
  mail: View
  dist: number
  /** Where the thing of the top project comes out of the water. */
  prop: { x: number; z: number }
  /** Where a card floats while its story is open. */
  free: { x: number; y: number; z: number; turn: number }
  /** The message in a bottle, at Mail. */
  bottle: { x: number; z: number }
}

export function layout(w: number, h: number, focal: number): Layout {
  const tall = w < h * 0.9
  // The top card: as big as fits, with its neighbours still in the picture.
  const card = Math.min(h * (tall ? 0.42 : 0.44), (tall ? 0.66 * w : 0.3 * w) * (CARD.h / CARD.w))
  const dist = (focal * CARD.h) / card
  const line = tall ? 0.6 : 0.645
  const home: View = { x: 0, y: 1.5, z: 0, pitch: 0, yaw: 0, sx: 0.5, sy: line }
  const top = (tall ? 0.375 : 0.395) * h // where the middle of the top card goes
  const eye = 1.7
  const work: View = { x: 0, y: eye, z: -27 + dist, pitch: 0, yaw: 0, sx: 0.5, sy: (top + (focal * (3.0 - eye)) / dist) / h }
  const prop = { x: tall ? 0.15 : 2.45, z: work.z - (tall ? 4.4 : 7.3) }
  // A story: the words take one side, the thing and the card the other.
  const d = (1.87 * focal) / ((tall ? 0.33 : 0.56) * h)
  const across = (sx: number, far: number) => ((sx - 0.5) * w * far) / focal
  const story: View = { x: prop.x - across(tall ? 0.37 : 0.65, d), y: 0.78, z: prop.z + d, pitch: 0, yaw: 0, sx: 0.5, sy: tall ? 0.405 : 0.64 }
  const free = { x: story.x + across(tall ? 0.72 : 0.845, d + 3.5), y: 2.0, z: story.z - d - 3.5, turn: tall ? -0.12 : -0.2 }
  const about: View = { x: tall ? 0 : 3, y: 7.5, z: -13, pitch: tall ? 0.74 : 0.62, yaw: tall ? 0 : 0.12, sx: 0.5, sy: 0.5 }
  const mail: View = { x: -12, y: tall ? 1.8 : 0.95, z: -3, pitch: -0.05, yaw: 0, sx: 0.5, sy: tall ? 0.34 : 0.4 }
  const near = tall ? 2.7 : 3.1
  const bottle = { x: mail.x + across(tall ? 0.5 : 0.775, near), z: mail.z - near }
  return { tall, home, work, story, about, mail, dist, prop, free, bottle }
}

/** The camera now. */
export const view = (l: Layout, hole: { x: number; y: number; z: number }): View => (trip.story > 0 ? lerp(along(l, hole), l.story, smoother(trip.story)) : along(l, hole))

/** On the way in it flies through the hole of an O. */
function along(l: Layout, hole: { x: number; y: number; z: number }): View {
  const { into, open, last } = trip
  if (open > 0) return last > 0 ? lerp(l.about, l.mail, smoother(last)) : lerp(l.work, l.about, smoother(open))
  const a = l.home
  const b = l.work
  const k = smoother(into)
  const v = lerp(a, b, k)
  const z = mix(a.z, b.z, k)
  v.z = z
  // Line up with the hole well before reaching it, go straight through, then drift back to the middle.
  const near = smooth(a.z - 1, hole.z + 4.2, z)
  const past = smooth(hole.z - 0.9, b.z - 0.2, z)
  const in1 = near * (1 - past)
  v.x = mix(v.x, hole.x, in1)
  v.y = mix(v.y, hole.y, in1)
  v.sy = mix(v.sy, 0.5, in1 * 0.55)
  return v
}

/** The wheel waits close behind the word, and backs away as the camera comes through. */
export function wheelAt(l: Layout) {
  const k = smooth(0.1, 0.85, trip.into)
  return { y: mix(l.tall ? 1.4 : -0.35, -1.6, k), z: mix(l.tall ? -19 : -20.5, -27, k) }
}

export const wrap = (a: number, n: number) => ((((a + n / 2) % n) + n) % n) - n / 2
export { clamp }
