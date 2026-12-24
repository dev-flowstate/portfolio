import { useEffect, useRef, type CSSProperties } from 'react'
import { projects } from '../projects'
import { clamp, onFrame, trip } from '../trip'

const base = import.meta.env.BASE_URL
const two = (n: number) => String(n).padStart(2, '0')

type Props = { flat: boolean; open: (id: string) => void; mail: (e: React.MouseEvent) => void }

/** Every project on one ruled sheet. The paper covers the lake, then the lines are drawn, then the pictures land. */
export function Index({ flat, open, mail }: Props) {
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    if (flat) return
    const s = root.current!
    const said: Record<string, string> = {}
    const say = (k: string, v: number) => {
      const t = v.toFixed(3)
      if (said[k] !== t) s.style.setProperty(k, (said[k] = t))
    }
    return onFrame(() => {
      const v = trip.veil
      say('--veil', v)
      say('--lines', clamp((v - 0.35) / 0.5))
      say('--pics', clamp((v - 0.6) / 0.4))
      s.dataset.on = String(v > 0.75)
    })
  }, [flat])

  return (
    <section id="index" ref={root} aria-labelledby="index-title">
      <div className="leaf">
        <header>
          <h2 id="index-title">
            <span>Every</span> <span>project</span>
          </h2>
          <p className="tiny">Ten things I made</p>
          <p className="tiny">And why each one exists</p>
        </header>
        <ol className="cells">
          {projects.map((p, i) => (
            <li key={p.id} style={{ '--frame': p.frame, '--on': p.ink, '--i': i % 3 } as CSSProperties}>
              <a
                href={'#/' + p.id}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return
                  e.preventDefault()
                  open(p.id)
                }}
              >
                <img src={`${base}shots/${p.shots[0].id}-s.webp`} srcSet={`${base}shots/${p.shots[0].id}-s.webp 1x, ${base}shots/${p.shots[0].id}.webp 2x`} width={410} height={287} alt="" loading="lazy" decoding="async" />
                <span className="cap">
                  <strong>{p.name}</strong>
                  <span>{two(i + 1)}</span>
                </span>
                <span className="kind">{p.kind}</span>
              </a>
            </li>
          ))}
          <li className="say">
            <a href="https://github.com/dev-flowstate" target="_blank" rel="noreferrer">
              More on GitHub
            </a>
          </li>
          <li className="say">
            <a href="#mail" onClick={mail}>
              Write to me
            </a>
          </li>
        </ol>
      </div>
    </section>
  )
}
