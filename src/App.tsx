import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { more, projects } from './projects'
import { asked, calm, jump, measure, scrollFor, travel } from './trip'
import { Story } from './ui/Story'
import { Wheel } from './ui/Wheel'
import type { World } from './world'

const root = document.documentElement
// Closing a story uses Back. Without this the browser would also put the old scroll position back.
history.scrollRestoration = 'manual'
// Joined here, so the address is not sitting in the page source for spam bots to collect.
const MAIL = ['misterblistro', 'gmail.com'].join('@')

/** The project named in the address (#/sat, and #sat from the old site), or null. */
const route = () => {
  const id = location.hash.replace(/^#\/?/, '')
  return projects.some((p) => p.id === id) ? id : null
}

/** Is there a working graphics chip? Without one the scene would be a slideshow, so those visitors get the plain grid. */
const canDraw = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  } catch {
    return false
  }
}

const top = (id: string) => document.getElementById(id)!.offsetTop
const go = (id: string) => (e: MouseEvent) => {
  e.preventDefault()
  if (id === 'home') travel(0)
  else if (id === 'work' && !root.classList.contains('flat')) travel(scrollFor(0))
  else travel(top(id))
}

export function App() {
  const [dark, setDark] = useState(root.dataset.theme === 'dark')
  const [story, setStory] = useState(route)
  const [draws, setDraws] = useState(canDraw)
  const [ready, setReady] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World>(null)
  const flat = calm || !draws

  // ---------------------------------------------------------------- the 3D world
  useEffect(() => {
    root.classList.toggle('flat', flat)
    root.classList.toggle('plain', !draws)
    if (!draws) return
    let gone = false
    import('./world')
      .then(({ createWorld }) => {
        if (gone || !canvas.current) return
        world.current = createWorld(canvas.current, root.dataset.theme === 'dark', () => setReady(true))
      })
      .catch((e) => {
        console.error(e)
        setDraws(false)
      })
    return () => {
      gone = true
      world.current?.dispose()
      world.current = null
    }
  }, [draws, flat])

  // ---------------------------------------------------------------- day and night
  useEffect(() => {
    root.dataset.theme = dark ? 'dark' : 'light'
    world.current?.setNight(dark)
  }, [dark])

  useEffect(() => {
    // Follow the device until the visitor picks for themselves.
    const system = matchMedia('(prefers-color-scheme: dark)')
    const follow = () => {
      if (!localStorage.getItem('theme')) setDark(system.matches)
    }
    system.addEventListener('change', follow)
    return () => system.removeEventListener('change', follow)
  }, [])

  const flip = () => {
    localStorage.setItem('theme', dark ? 'light' : 'dark')
    setDark(!dark)
  }

  // ---------------------------------------------------------------- opening and closing a story
  const current = useRef(story)
  const line = useCallback(
    (id: string) => {
      // The wheel waits behind the story with the right project on top.
      if (!flat) jump(scrollFor(projects.findIndex((p) => p.id === id)))
    },
    [flat],
  )
  useEffect(() => {
    measure()
    if (current.current) line(current.current)
  }, [line])
  const show = useCallback(
    (id: string | null) => {
      const before = current.current
      if (id === before) return
      current.current = id
      const pic = document.querySelector<HTMLElement>(`[data-card="${id ?? before}"] .film`)
      const swap = () => {
        flushSync(() => setStory(id))
        if (id) line(id)
      }
      if (calm || !document.startViewTransition || !pic) return swap()
      if (id && !before) pic.style.viewTransitionName = 'pic'
      const t = document.startViewTransition(() => {
        pic.style.viewTransitionName = id ? '' : 'pic'
        swap()
      })
      t.finished.finally(() => (pic.style.viewTransitionName = ''))
    },
    [line],
  )
  const pushed = useRef(false)
  const open = (id: string) => {
    if (story) history.replaceState(null, '', '#/' + id)
    else {
      history.pushState(null, '', '#/' + id)
      pushed.current = true
    }
    show(id)
  }
  const close = () => {
    if (pushed.current) history.back()
    else {
      history.replaceState(null, '', location.pathname + location.search)
      show(null)
    }
  }
  useEffect(() => {
    const on = () => {
      if (!route()) pushed.current = false
      show(route())
    }
    addEventListener('popstate', on)
    return () => removeEventListener('popstate', on)
  }, [show])

  const project = projects.find((p) => p.id === story)

  return (
    <>
      <div id="stage" data-ready={ready}>
        {draws && <canvas ref={canvas} aria-hidden="true" />}
      </div>

      <nav aria-label="Main">
        <a className="me" href="#home" onClick={go('home')}>
          Salar
        </a>
        <a href="#work" onClick={go('work')}>
          Work
        </a>
        <a href="#about" onClick={go('about')}>
          About
        </a>
        <a href="#mail" onClick={go('mail')}>
          Mail
        </a>
        <button className="sky" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={flip}>
          <span className="orb" />
        </button>
      </nav>

      <main>
        <section id="home">
          <div className="opening">
            <h1 aria-label="Muhammad Salar Khan’s Portfolio Website">
              {['Muhammad', 'Salar', 'Khan’s'].map((word, w) => (
                <span className="word" key={word} aria-hidden="true">
                  {[...word].map((ch, i) => (
                    <span key={i} style={{ animationDelay: `${0.15 + w * 0.12 + i * 0.045}s` }}>
                      {ch}
                    </span>
                  ))}
                </span>
              ))}
              <span className="rest" aria-hidden="true">
                Portfolio Website
              </span>
            </h1>
            <p>I design the screens and write the code, so what I draw is what ships.</p>
            <div className="begin">
              <a className="start" href="#work" onClick={go('work')} aria-label="Start: see my projects">
                Start
              </a>
              {asked && draws && (
                <button
                  className="pill motion"
                  data-calm={calm}
                  onClick={() => {
                    localStorage.setItem('motion', calm ? 'on' : 'off')
                    location.reload()
                  }}
                >
                  {calm ? 'Play the animation' : 'Stop the animation'}
                </button>
              )}
            </div>
          </div>
        </section>

        <section id="work" aria-labelledby="work-title">
          <h2 id="work-title">My projects</h2>
          <Wheel flat={flat} open={open} />
        </section>

        <section id="about" aria-labelledby="about-title">
          <div className="sheet">
            <h2 id="about-title">Hi, I’m Salar.</h2>
            <p className="big">I’m a builder, product designer and creator from Pakistan.</p>
            <p>
              I make things for people who are using something for the first time: students sitting their first SAT, families looking for a blood donor
              at 2 a.m., people in Faisalabad looking for clean drinking water.
            </p>
            <p>
              I graduated from BCP Margalla. Now I build tools for students, non-profits and small businesses. More than 200 students use One for All
              SAT, and next I want to bring it to more schools.
            </p>
            <h3>Also made</h3>
            <ul>
              {more.map((m) => (
                <li key={m.name}>
                  {m.href ? (
                    <a href={m.href} target="_blank" rel="noreferrer">
                      {m.name}
                    </a>
                  ) : (
                    <strong>{m.name}</strong>
                  )}
                  <span>{m.line}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="mail" aria-labelledby="mail-title">
          <div className="sheet">
            <h2 id="mail-title">Write to me</h2>
            <p className="big">If you have an idea, a job or a question, I’d like to hear it.</p>
            <Address onCopy={() => world.current?.cheer()} />
            <p className="links">
              <a className="pill" href="https://github.com/dev-flowstate" target="_blank" rel="noreferrer">
                GitHub
              </a>
              <a className="pill" href="https://www.instagram.com/salars_catalogue/" target="_blank" rel="noreferrer">
                Instagram
              </a>
            </p>
          </div>
        </section>
      </main>

      {project && <Story key={project.id} p={project} close={close} open={open} />}
    </>
  )
}

function Address({ onCopy }: { onCopy: () => void }) {
  const [done, setDone] = useState(false)
  const line = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 2400)
    return () => clearTimeout(t)
  }, [done])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(MAIL)
      setDone(true)
      onCopy()
    } catch {
      // No clipboard access: select the address, so it can be copied by hand.
      getSelection()?.selectAllChildren(line.current!)
    }
  }
  return (
    <p className="address">
      <a ref={line} href={'mailto:' + MAIL}>
        {MAIL}
      </a>
      <button onClick={copy} data-done={done}>
        <span aria-hidden={done}>Copy</span>
        <span aria-hidden={!done}>Copied</span>
      </button>
      <span className="heard" role="status">
        {done ? 'Email address copied' : ''}
      </span>
    </p>
  )
}
