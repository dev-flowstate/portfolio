import { BufferAttribute, BufferGeometry, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshPhysicalMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Texture, Vector3, VideoTexture, type PerspectiveCamera } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { projects } from '../projects'
import { N, trip } from '../trip'
import { glow } from './air'
import { BRASS, open, rgb, TIMBER, wet } from './base'
import { unpack } from './pack'
import { CARD, R, wrap } from './rig'

export const STEP = (2 * Math.PI) / N

/** Ten turned copies of one tenth of the wheel, as one shape. */
function around(g: BufferGeometry) {
  const n = g.attributes.position.count
  const [p, m, a, ix] = [g.attributes.position.array, g.attributes.normal.array, g.attributes.aAo.array, g.index!.array]
  const [pos, nor, ao, index] = [new Float32Array(n * 30), new Float32Array(n * 30), new Uint8Array(n * 20), new Uint32Array(ix.length * 10)]
  for (let k = 0; k < 10; k++) {
    const [c, s] = [Math.cos(k * STEP), Math.sin(k * STEP)]
    for (let i = 0; i < n; i++) {
      const [f, o] = [i * 3, (k * n + i) * 3]
      pos.set([p[f] * c + p[f + 1] * s, p[f + 1] * c - p[f] * s, p[f + 2]], o)
      nor.set([m[f] * c + m[f + 1] * s, m[f + 1] * c - m[f] * s, m[f + 2]], o)
    }
    ao.set(a, k * n * 2)
    for (let i = 0; i < ix.length; i++) index[k * ix.length + i] = ix[i] + k * n
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(pos, 3))
  out.setAttribute('normal', new BufferAttribute(nor, 3))
  out.setAttribute('aAo', new BufferAttribute(ao, 2, true))
  out.setIndex(new BufferAttribute(index, 1))
  return out
}

export type Card = { at: Group; tilt: Group; lift: number; out: number; frame: MeshPhysicalMaterial; screen: MeshPhysicalMaterial; poster: Texture | null; film: HTMLVideoElement | null; map: VideoTexture | null; y: number }

/** A water wheel of old timber. Where it should have buckets, it has the projects. */
export function createWheel(base: string, fine: boolean) {
  const group = new Group()
  const spin = new Group()
  group.add(spin)

  const lip = 0.075
  const fw = CARD.w - lip * 2
  const fh = CARD.h - lip * 2
  const face = open(new PlaneGeometry(fw, fh, 10, 16))
  const round = `vec2 rc=abs(vOP.xy)-vec2(${(fw / 2 - 0.105).toFixed(4)},${(fh / 2 - 0.105).toFixed(4)}); if(length(max(rc,0.))>.105) discard;`

  const lit = () =>
    wet(new MeshPhysicalMaterial({ color: '#000000', emissive: '#ffffff', roughness: 0.12, specularIntensity: 0.7 }), {
      key: 'screen',
      start: round,
      // shows the picture in its own colours
      end: 'if(uMirror<.5) gl_FragColor.rgb=unlook(totalEmissiveRadiance)+totalSpecular;',
    })

  const cards: Card[] = projects.map((q, i) => {
    const at = new Group()
    const a = i * STEP
    at.position.set(Math.sin(a) * R, Math.cos(a) * R, i % 2 ? 0.1 : -0.1)
    at.rotation.z = -a
    const tilt = new Group()
    at.add(tilt)
    const tint = rgb(q.frame).multiplyScalar(0.72)
    const frame = wet(new MeshPhysicalMaterial({ color: tint, roughness: 0.16, ior: 1.65, emissive: tint }), { rough: 0.006, play: 0.3 })
    const screen = lit()
    const glass = new Mesh(face, screen)
    glass.position.z = 0.067
    glass.renderOrder = -6
    tilt.add(glass)
    spin.add(at)
    return { at, tilt, lift: 0, out: 0, frame, screen, poster: null, film: null, map: null, y: 0 }
  })
  const timber = wet(new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.6 }), { key: 'timber', dress: TIMBER, play: 0.5 })
  const brass = wet(new MeshPhysicalMaterial({ color: '#c08a3a', roughness: 0.3, metalness: 1 }), { pat: BRASS, rough: 0.05, grain: 3 })

  // Fairy lights round both rims, lit when it gets dark
  const lamps = Array.from({ length: 100 }, (_, i) => {
    const a = ((i >> 1) + (i % 2) * 0.5) * (Math.PI / 25)
    return [Math.sin(a) * 2.945, Math.cos(a) * 2.945, i % 2 ? 0.42 : -0.42]
  })
  const bulb = wet(new MeshPhysicalMaterial({ color: '#fff1d6', roughness: 0.15, emissive: '#ffb052' }))
  const bulbs = new Mesh(open(mergeGeometries(lamps.map(([x, y, z]) => new SphereGeometry(0.03, 8, 5).deleteAttribute('uv').translate(x, y, z)))!), bulb)
  const shine = { value: 0 }
  const halo = glow(lamps.map(([x, y, z]) => [x, y, z, 0.3]), '#ffa040', shine)
  spin.add(bulbs, halo)
  const lights = (night: number) => {
    halo.visible = night > 0.01
    shine.value = night * 0.75
    bulb.emissiveIntensity = night * 4
    for (const c of cards) c.frame.emissiveIntensity = night * 0.42
  }

  /** The timber, made and shaded ahead of time by tools/wheel.ts. */
  const ready = unpack(`${base}world/wheel.bin`).then(([wood, iron, card]) => {
    for (const [g, m] of [[wood.g, timber], [iron.g, brass]] as const) {
      const mesh = new Mesh(around(g), m)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.renderOrder = -7
      spin.add(mesh)
    }
    for (const c of cards) {
      const mesh = new Mesh(card.g, c.frame)
      mesh.castShadow = true
      mesh.renderOrder = -5
      c.tilt.add(mesh)
    }
  })

  // ---------------------------------------------------------------- pictures and films
  const wide = fine ? 1080 : 540
  const blank = new Texture()
  for (const c of cards) c.screen.emissiveMap = blank
  /** Colours of a film are stored differently, so the card needs another program when it changes from picture to film. */
  const put = (c: Card, t: Texture) => {
    if (c.screen.emissiveMap === t) return
    c.screen.needsUpdate = c.screen.emissiveMap instanceof VideoTexture !== t instanceof VideoTexture
    c.screen.emissiveMap = t
  }
  projects.forEach(async (q, i) => {
    const r = await fetch(`${base}cards/${q.id}.webp`)
    const t = new Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', resizeWidth: wide, resizeHeight: (wide * 4) / 3, resizeQuality: 'high' }))
    t.flipY = false
    t.colorSpace = SRGBColorSpace
    t.minFilter = LinearMipmapLinearFilter
    t.magFilter = LinearFilter
    t.anisotropy = 8
    t.needsUpdate = true
    const c = cards[i]
    c.poster = t
    if (c.screen.emissiveMap === blank) put(c, t)
  })

  /** One film plays at a time. With two, browsers slow the whole page down to the speed of the films. */
  const play = (live: number, on: boolean) => {
    cards.forEach((c, i) => {
      const go = on && i === live
      if (go) {
        if (!c.film) {
          const v = document.createElement('video')
          v.muted = v.loop = v.playsInline = true
          v.crossOrigin = 'anonymous'
          v.src = `${base}cards/${projects[i].id}.mp4`
          c.film = v
          c.map = new VideoTexture(v)
          c.map.colorSpace = SRGBColorSpace
        }
        if (c.film.paused) c.film.play().catch(() => {})
        if (c.film.readyState >= 3) put(c, c.map!)
      } else if (c.film) {
        if (!c.film.paused) c.film.pause()
        // Keep the last picture on the card while it is still near the top, then go back to the still one.
        if (Math.abs(wrap(i - live, N)) > 1 || !on) {
          put(c, c.poster ?? blank)
          c.film.removeAttribute('src')
          c.film.load()
          c.map?.dispose()
          c.film = c.map = null
        }
      }
    })
  }

  const v = new Vector3()
  /** Tells the page where every card is, so real links can lie over them. */
  const report = (camera: PerspectiveCamera) => {
    cards.forEach((c, i) => {
      const s = trip.spots[i]
      c.tilt.getWorldPosition(v)
      c.y = v.y
      const d = camera.position.z - v.z
      v.project(camera)
      s.x = (v.x * 0.5 + 0.5) * trip.w
      s.y = (0.5 - v.y * 0.5) * trip.h
      s.h = (trip.focal * CARD.h) / Math.max(d, 0.1)
      s.w = (s.h * CARD.w) / CARD.h
      s.turn = -spin.rotation.z - c.at.rotation.z
      s.seen = d > 1 && c.y > -0.6 ? 1 : 0
    })
  }
  /** A card with a film on it, only there so that its program is ready before the first film starts. */
  const sample = new Mesh(face, lit())
  const reel = new VideoTexture(document.createElement('video'))
  reel.colorSpace = SRGBColorSpace
  ;(sample.material as MeshPhysicalMaterial).emissiveMap = reel
  return { group, spin, cards, ready, play, report, lights, sample }
}
