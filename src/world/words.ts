import { LinearFilter, Matrix4, NoColorSpace, RedFormat, Texture, Vector2, Vector3, Vector4 } from 'three'
import { projects } from '../projects'
import { clamp, mix, smooth, trip } from '../trip'

// Type that stands in the sky: my name at home, each project's name at the wheel. The sky draws it behind the
// mountains, so everything else in the scene overlaps it and the lake mirrors it.

const FACE = "800 100px 'Syne Variable'"
const TIGHT = -0.035 // letter spacing in ems, the same as in styles.css
const SLOTS = 5 // three for my name, two for a project's

export const WORDS = /* glsl */ `
uniform sampler2D uWords; uniform vec4 uBox[${SLOTS}], uCut[${SLOTS}]; uniform vec3 uSet[${SLOTS}]; uniform mat4 uSee; uniform vec2 uPage;
float words(vec3 d){
  vec4 q=uSee*vec4(d,0.); if(q.w<=0.) return 0.; vec2 s=vec2(q.x/q.w*.5+.5,.5-q.y/q.w*.5)*uPage; float a=0.;
  for(int i=0;i<${SLOTS};i++){ vec3 k=uSet[i]; if(k.z<=0.) continue; vec2 e=s-uBox[i].xy; e=vec2(e.x*k.x+e.y*k.y,e.y*k.x-e.x*k.y)/uBox[i].zw; if(max(abs(e.x),abs(e.y))<1.) a=max(a,textureLod(uWords,uCut[i].xy+uCut[i].zw*(e*.5+.5),0.).r*k.z); }
  return a;
}`

/** One word: its size on the page, where its middle goes, how it is turned, and where it lies on the picture of all words. */
type Word = { text: string; px: number; w: number; h: number; x: number; y: number; turn: number; cut: Vector4 }

export function createWords() {
  const S = {
    uWords: { value: null as Texture | null },
    uBox: { value: Array.from({ length: SLOTS }, () => new Vector4(0, 0, 1, 1)) },
    uCut: { value: Array.from({ length: SLOTS }, () => new Vector4()) },
    uSet: { value: Array.from({ length: SLOTS }, () => new Vector3()) },
    uSee: { value: new Matrix4() },
    uPage: { value: new Vector2(1, 1) },
  }
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')!
  let name: Word[] = []
  let pairs: Word[][] = []
  let size = ''

  const long = (text: string) => {
    g.font = FACE
    return g.measureText(text).width / 100 + text.length * TIGHT
  }
  const word = (text: string, px: number, x: number, y: number, turn: number): Word => ({ text, px, w: (long(text) + 0.16) * px, h: 1.1 * px, x, y, turn, cut: new Vector4() })

  /** Draws every word at the size it will have on this screen. */
  function build(w: number, h: number) {
    const now = `${w}x${h}`
    if (now === size) return
    size = now
    // my name stands exactly where the page has it
    name = [...document.querySelectorAll<HTMLElement>('h1 .word')].map((el) => {
      const css = getComputedStyle(el)
      const px = parseFloat(css.fontSize)
      const deg = parseFloat(css.rotate) || 0
      const p = el.offsetParent as HTMLElement
      const [x, y] = [el.offsetLeft + (p.id ? 0 : p.offsetLeft), el.offsetTop + (p.id ? 0 : p.offsetTop)]
      return word(el.textContent!.toUpperCase(), px, x + ((long(el.textContent!.toUpperCase())) * px) / 2, y + el.offsetHeight / 2, (deg * Math.PI) / 180)
    })
    pairs =
      w < h * 0.9
        ? []
        : projects.map((q, i) => {
            const fit = (t: string) => Math.min((0.33 * w) / long(t), (0.155 * h) / 0.7)
            const [a, b] = q.sky.map(fit)
            const [m, high, low] = [0.032 * w, 0.085 * h, 0.125 * h]
            const tilt = ((i * 7) % 5) - 2
            return [
              word(q.sky[0], a, m + (long(q.sky[0]) * a) / 2, (i % 2 ? low : high) + a * 0.37, tilt * 0.012),
              word(q.sky[1], b, w - m - (long(q.sky[1]) * b) / 2, (i % 2 ? high : low) + b * 0.37, -tilt * 0.009),
            ]
          })
    // side by side on one picture, tallest first
    const all = [...name, ...pairs.flat()].sort((a, b) => b.h - a.h)
    const wide = Math.max(...all.map((o) => o.w))
    const k = Math.min(devicePixelRatio || 1, 2, 4000 / wide)
    const W = Math.ceil(Math.max(wide * k, Math.min(4000, 1.6 * w * k)) + 4)
    let [x, y, row] = [2, 2, 0]
    const at = all.map((o) => {
      const [ow, oh] = [Math.ceil(o.w * k), Math.ceil(o.h * k)]
      if (x + ow + 2 > W) [x, y, row] = [2, y + row + 4, 0]
      const spot = [x, y]
      x += ow + 4
      row = Math.max(row, oh)
      return spot
    })
    canvas.width = W
    canvas.height = y + row + 2
    g.fillStyle = '#000'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = '#fff'
    all.forEach((o, i) => {
      const [l, t] = at[i]
      g.font = FACE.replace('100px', `${o.px * k}px`)
      const m = g.measureText(o.text)
      const [up, down] = [m.fontBoundingBoxAscent, m.fontBoundingBoxDescent]
      const base = t + (o.h * k) / 2 + (up - down) / 2
      ;[...o.text].forEach((c, n) => g.fillText(c, l + 0.08 * o.px * k + g.measureText(o.text.slice(0, n + 1)).width - g.measureText(c).width + n * TIGHT * o.px * k, base))
      o.cut.set(l / W, t / canvas.height, (o.w * k) / W, (o.h * k) / canvas.height)
    })
    S.uWords.value?.dispose()
    const map = new Texture(canvas)
    map.format = RedFormat
    map.colorSpace = NoColorSpace
    map.flipY = map.generateMipmaps = false
    map.minFilter = map.magFilter = LinearFilter
    map.needsUpdate = true
    S.uWords.value = map
    S.uPage.value.set(w, h)
  }

  const put = (slot: number, o: Word | undefined, dx: number, dy: number, alpha: number) => {
    S.uSet.value[slot].z = 0
    if (!o || alpha < 0.004) return
    S.uBox.value[slot].set(o.x + dx, o.y + dy, o.w / 2, o.h / 2)
    S.uCut.value[slot].copy(o.cut)
    S.uSet.value[slot].set(Math.cos(o.turn), Math.sin(o.turn), alpha)
  }

  /** My name parts sideways when the trip begins. A project's name sets behind the mountains and the next one rises. */
  function move(see: Matrix4, sx: number, sy: number) {
    S.uSee.value.copy(see)
    const { w, h, into, p, story, veil } = trip
    const go = smooth(0.02, 0.34, into)
    const way = [0.34, -0.42, 0.46]
    name.forEach((o, i) => put(i, o, way[i] * w * go - sx * (5 + i * 4), -sy * 4, (1 - go) * (1 - story)))
    const i = Math.round(p)
    const off = smooth(0.05, 0.5, Math.abs(p - i))
    const late = 1 - smooth(0.78, 1, into)
    const alpha = (1 - off) * (1 - late) * (1 - clamp(veil * 1.6)) * (1 - smooth(0, 0.4, story))
    const down = (Math.max(off, late) * 0.24 + 0.1 * veil) * h
    pairs[i]?.forEach((o, n) => put(3 + n, o, mix(0, n ? 0.05 : -0.05, off) * w - sx * (6 + n * 4), down - sy * 4, alpha))
    if (!pairs[i]) S.uSet.value[3].z = S.uSet.value[4].z = 0
  }
  return { S, build, move, ready: document.fonts.load(FACE, 'SALAR') }
}
