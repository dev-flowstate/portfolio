import { useEffect, useRef, type PointerEvent } from 'react'
import { projects, type Project } from '../projects'
import { hold, measure, N, onFrame, scrollFor, travel, trip } from '../trip'

type Props = { open: (id: string) => void }

/** Every project as a reel, fanned out on the water wheel. Scrolling turns it. */
export function Wheel({ open }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const count = useRef<HTMLElement>(null)
  const kind = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const cards = [...root.current!.querySelectorAll<HTMLAnchorElement>('.card')]
    let shown = -1
    measure()
    return onFrame(() => {
      const on = trip.into > 0.85 && trip.veil < 0.2 && !trip.read
      root.current!.dataset.on = String(on)
      trip.over = on ? cards.findIndex((c) => c.matches(':hover, :focus-visible')) : -1
      cards.forEach((card, i) => {
        const s = trip.spots[i]
        const near = Math.abs(((i - trip.p + N * 1.5) % N) - N / 2)
        const live = on && s.seen > 0
        card.style.visibility = live ? 'visible' : 'hidden'
        if (!live) return
        card.style.width = s.w.toFixed(1) + 'px'
        card.style.height = s.h.toFixed(1) + 'px'
        card.style.transform = `translate3d(${(s.x - s.w / 2).toFixed(2)}px, ${(s.y - s.h / 2).toFixed(2)}px, 0) rotate(${s.turn.toFixed(5)}rad)`
        card.style.zIndex = String(i === trip.over ? 30 : 20 - Math.round(near * 2))
        card.dataset.top = String(near < 0.5)
      })
      const now = Math.min(N, Math.max(1, Math.round(trip.p) + 1))
      if (now !== shown) {
        shown = now
        count.current!.textContent = String(now).padStart(2, '0')
        kind.current!.textContent = projects[now - 1].kind
      }
    })
  }, [])

  // Left and right arrows, and dragging sideways, turn the wheel too.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || trip.into < 0.85 || trip.veil > 0.2 || document.querySelector('dialog[open]')) return
      const to = Math.round(trip.p) + (e.key === 'ArrowRight' ? 1 : -1)
      if (to >= 0 && to < N) travel(scrollFor(to))
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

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
    const step = trip.spots[0].h * 0.87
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
      className="wheel"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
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
        <Card key={p.id} p={p} i={i} open={open} />
      ))}
      <p className="count" aria-hidden="true">
        <strong ref={count}>01</strong>
        <span className="tiny">of {N}</span>
        <span className="tiny" ref={kind} />
      </p>
    </div>
  )
}

function Card({ p, i, open }: { p: Project; i: number; open: (id: string) => void }) {
  return (
    <a
      className="card"
      data-card={p.id}
      href={'#/' + p.id}
      draggable={false}
      aria-label={`${p.name}. ${p.line}`}
      onFocus={(e) => {
        if (e.currentTarget.matches(':focus-visible')) travel(scrollFor(i))
      }}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        open(p.id)
      }}
    >
      <span className="tag">
        <strong>{p.name}</strong>
        <span>{p.line}</span>
      </span>
    </a>
  )
}
