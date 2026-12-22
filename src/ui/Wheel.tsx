import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { projects, type Project } from '../projects'
import { calm, hold, measure, N, onFrame, scrollFor, STEP, travel, trip, wheel } from '../trip'

const base = import.meta.env.BASE_URL

type Props = { flat: boolean; open: (id: string) => void }

/** Every project as a reel, fanned over the planet. Scrolling turns the wheel. */
export function Wheel({ flat, open }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const count = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (flat) return
    const cards = [...root.current!.querySelectorAll<HTMLAnchorElement>('.card')]
    const films = cards.map((c) => c.querySelector('video')!)
    let size = ''
    let shown = -1
    measure()
    return onFrame(() => {
      const l = wheel(trip.w, trip.h)
      const key = `${l.cardW}|${l.cardH}`
      if (key !== size) {
        size = key
        root.current!.style.setProperty('--cw', l.cardW + 'px')
        root.current!.style.setProperty('--ch', l.cardH + 'px')
        cards.forEach((c, i) => c.style.setProperty('--lip', c.querySelector<HTMLElement>('.label')!.offsetHeight - films[i].offsetTop + 'px'))
      }
      const out = 1 - trip.wheel
      root.current!.dataset.on = String(trip.wheel > 0.5)
      // One reel plays at a time: the one under the pointer, or the one on top. With two playing,
      // browsers slow the whole page down to the speed of the videos.
      const over = cards.findIndex((c) => c.matches(':hover'))
      const live = over >= 0 ? over : Math.round(trip.p)
      cards.forEach((card, i) => {
        const d = i - trip.p
        const near = Math.abs(d)
        const seen = near < 3.6 && trip.wheel > 0.001
        card.style.opacity = seen ? String(trip.wheel) : '0'
        card.style.pointerEvents = seen && trip.wheel > 0.5 ? 'auto' : 'none'
        const film = films[i]
        const play = seen && trip.wheel > 0.5 && i === live
        if (play && film.paused) {
          if (!film.src) film.src = `${base}cards/${projects[i].id}.mp4`
          film.play().catch(() => {})
        } else if (!play && !film.paused) film.pause()
        // Only the reels near the top keep their video in memory. The rest show their first picture.
        if (near > 1.7 && film.src && !play) {
          film.removeAttribute('src')
          film.load()
        }
        if (!seen) return
        const a = d * STEP
        const r = l.radius * (1 + out * 0.22)
        const x = l.cx + Math.sin(a) * r - l.cardW / 2
        const y = l.cy - Math.cos(a) * r - l.cardH / 2
        card.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${a.toFixed(5)}rad)`
        card.style.zIndex = String(i === over ? 30 : 20 - Math.round(near * 2))
        card.dataset.top = String(near < 0.5)
      })
      const now = Math.min(N, Math.max(1, Math.round(trip.p) + 1))
      if (now !== shown) count.current!.textContent = String((shown = now))
    })
  }, [flat])

  // Left and right arrows, and dragging sideways, turn the wheel too.
  useEffect(() => {
    if (flat) return
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || trip.wheel < 0.5 || document.querySelector('dialog[open]')) return
      const to = Math.round(trip.p) + (e.key === 'ArrowRight' ? 1 : -1)
      if (to >= 0 && to < N) travel(scrollFor(to))
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [flat])

  const drag = useRef({ id: -1, x: 0, y: 0, from: 0, on: false })
  const down = (e: PointerEvent) => {
    if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: scrollY, on: false }
  }
  const move = (e: PointerEvent) => {
    const g = drag.current
    if (g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    if (!g.on) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return
      g.on = true
      hold(true)
      root.current!.setPointerCapture(e.pointerId)
    }
    const step = wheel(trip.w, trip.h).radius * Math.sin(STEP)
    scrollTo({ top: g.from - (dx / step) * (scrollFor(1) - scrollFor(0)), behavior: 'instant' })
  }
  const up = (e: PointerEvent) => {
    const g = drag.current
    if (g.id !== e.pointerId) return
    g.id = -1
    if (!g.on) return
    hold(false)
    travel(scrollFor(Math.min(N - 1, Math.max(0, Math.round(trip.p - Math.sign(e.clientX - g.x) * 0.2)))))
  }

  return (
    <div
      ref={root}
      className={flat ? 'grid' : 'wheel'}
      onPointerDown={flat ? undefined : down}
      onPointerMove={flat ? undefined : move}
      onPointerUp={flat ? undefined : up}
      onPointerCancel={flat ? undefined : up}
      onClickCapture={(e) => {
        // Letting go after a drag is not a click.
        if (drag.current.on) {
          e.preventDefault()
          e.stopPropagation()
          drag.current.on = false
        }
      }}
    >
      {projects.map((p, i) => (
        <Card key={p.id} p={p} i={i} flat={flat} open={open} />
      ))}
      {!flat && (
        <p className="count" aria-hidden="true">
          <span ref={count}>1</span>/{N}
        </p>
      )}
    </div>
  )
}

function Card({ p, i, flat, open }: { p: Project; i: number; flat: boolean; open: (id: string) => void }) {
  const tilt = (e: PointerEvent<HTMLElement>) => {
    if (calm || e.pointerType === 'touch') return
    const el = e.currentTarget
    const r = el.getBoundingClientRect()
    el.style.setProperty('--rx', (((e.clientY - r.top) / r.height - 0.5) * -9).toFixed(2) + 'deg')
    el.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 11).toFixed(2) + 'deg')
  }
  const level = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--rx', '0deg')
    e.currentTarget.style.setProperty('--ry', '0deg')
  }
  return (
    <a
      className="card"
      data-card={p.id}
      href={'#/' + p.id}
      draggable={false}
      style={{ '--frame': p.frame, '--on': p.ink } as CSSProperties}
      aria-label={`${p.name}. ${p.line}`}
      onPointerMove={tilt}
      onPointerLeave={level}
      onFocus={(e) => {
        if (!flat && e.currentTarget.matches(':focus-visible')) travel(scrollFor(i))
      }}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        open(p.id)
      }}
    >
      <span className="frame">
        <video className="film" poster={`${base}cards/${p.id}.webp`} muted loop playsInline preload="none" tabIndex={-1} />
        <span className="label">
          <strong>{p.name}</strong>
          <span>{p.line}</span>
        </span>
      </span>
    </a>
  )
}
