import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { projects, type Project, type Shot } from '../projects'
import { calm, pause, trip } from '../trip'

const base = import.meta.env.BASE_URL

/** One project's whole story. Its first screen is a window onto the lake, where the card and the project's thing are. */
export function Story({ p, flat, close, open }: { p: Project; flat: boolean; close: () => void; open: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const told = useRef<HTMLDivElement>(null)
  const next = projects[(projects.indexOf(p) + 1) % projects.length]

  useLayoutEffect(() => {
    const box = ref.current!
    box.showModal()
    document.documentElement.classList.add('reading')
    trip.read = true
    return () => {
      document.documentElement.classList.remove('reading')
      trip.read = false
    }
  }, [])
  useLayoutEffect(() => {
    const box = ref.current!
    box.scrollTop = 0
    trip.spin = trip.twist = 0
    // Nothing behind the pages needs to move once they cover the lake.
    const watch = new IntersectionObserver(([e]) => pause(!e.isIntersecting), { root: box })
    watch.observe(box.querySelector('header')!)
    return () => {
      watch.disconnect()
      pause(false)
    }
  }, [p])

  // Dragging turns the thing on the water.
  const grab = useRef({ id: -1, x: 0, at: 0 })
  const down = (e: PointerEvent) => {
    if (e.button === 0 && !(e.target as Element).closest('a, button')) grab.current = { id: e.pointerId, x: e.clientX, at: e.timeStamp }
  }
  const move = (e: PointerEvent) => {
    const g = grab.current
    if (g.id !== e.pointerId) return
    const dx = (e.clientX - g.x) * 0.009
    trip.spin += dx
    trip.twist = trip.twist * 0.6 + (dx / Math.max(0.008, (e.timeStamp - g.at) / 1000)) * 0.4
    g.x = e.clientX
    g.at = e.timeStamp
  }
  const up = () => (grab.current.id = -1)

  const go = (e: MouseEvent, f: () => void) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    f()
  }

  return (
    <dialog
      ref={ref}
      className="story"
      aria-labelledby="story-name"
      style={{ '--frame': p.frame, '--on': p.ink } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <button className="close" onClick={close} aria-label="Close and go back to the projects">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <header key={p.id} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="words">
          <p className="kind">{p.kind}</p>
          <h2 id="story-name">{p.name}</h2>
          <p className="line">{p.line}</p>
          <p className="links">
            {p.links.map((l) => (
              <a key={l.href} className="pill" href={l.href} target="_blank" rel="noreferrer">
                {l.label}
              </a>
            ))}
            <button className="pill quiet" onClick={() => told.current!.scrollIntoView({ behavior: calm ? 'instant' : 'smooth' })}>
              Why I made it
            </button>
          </p>
        </div>
        {flat && <img className="film" src={`${base}cards/${p.id}.webp`} alt="" />}
      </header>

      <div className="pages" ref={told}>
        <div className="told">
          <section className="why">
            <h3>Why I made it</h3>
            <p>{p.why}</p>
            {p.fact && <p className="fact">{p.fact}</p>}
          </section>
          <section>
            <h3>What it does</h3>
            <ul>
              {p.does.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </section>
          <section>
            <h3>How it’s built</h3>
            <p>{p.how}</p>
            <p className="stack">{p.stack.join(', ')}</p>
          </section>
        </div>

        <div className="shots">
          {p.shots.map((s) => (
            <Picture key={s.id} s={s} name={p.name} />
          ))}
        </div>
        {p.note && <p className="note">{p.note}</p>}

        <a className="next" href={'#/' + next.id} style={{ '--frame': next.frame, '--on': next.ink } as CSSProperties} onClick={(e) => go(e, () => open(next.id))}>
          <span>Next</span>
          <strong>{next.name}</strong>
        </a>
      </div>
    </dialog>
  )
}

function Picture({ s, name }: { s: Shot; name: string }) {
  const tall = s.h > s.w
  const small = tall ? 900 : 1600
  return (
    <figure className={tall ? 'tall' : 'wide'}>
      <a href={`${base}shots/${s.id}.webp`} target="_blank" rel="noreferrer" aria-label={`${name}: ${s.cap} Open the full picture`}>
        <img
          src={`${base}shots/${s.id}-s.webp`}
          srcSet={`${base}shots/${s.id}-s.webp ${Math.min(small, s.w)}w, ${base}shots/${s.id}.webp ${s.w}w`}
          sizes={tall ? '(max-width: 700px) 46vw, 380px' : '(max-width: 900px) 94vw, 1200px'}
          width={s.w}
          height={s.h}
          alt=""
          loading="lazy"
          decoding="async"
        />
      </a>
      <figcaption>{s.cap}</figcaption>
    </figure>
  )
}
