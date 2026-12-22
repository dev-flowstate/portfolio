import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent } from 'react'
import { projects, type Project, type Shot } from '../projects'
import { calm, pause } from '../trip'

const base = import.meta.env.BASE_URL

/** One project's whole story, over the page. */
export function Story({ p, close, open }: { p: Project; close: () => void; open: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const next = projects[(projects.indexOf(p) + 1) % projects.length]

  useLayoutEffect(() => {
    ref.current!.showModal()
    ref.current!.scrollTop = 0
    document.documentElement.classList.add('reading')
    pause(true)
    return () => {
      document.documentElement.classList.remove('reading')
      pause(false)
    }
  }, [])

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

      <header>
        <div className="words">
          <p className="kind">{p.kind}</p>
          <h2 id="story-name">{p.name}</h2>
          <p className="line">{p.line}</p>
          {p.links.length > 0 && (
            <p className="links">
              {p.links.map((l) => (
                <a key={l.href} className="pill" href={l.href} target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              ))}
            </p>
          )}
        </div>
        <video className="film" src={`${base}cards/${p.id}.mp4`} poster={`${base}cards/${p.id}.webp`} muted loop playsInline autoPlay={!calm} controls={calm} />
      </header>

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
