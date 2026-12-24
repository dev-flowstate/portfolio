import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { more, projects } from './projects'
import { asked, calm, measure, onFrame, scrollFor, smooth, travel, trip } from './trip'
import { Index } from './ui/Index'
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
  else if (id === 'work') travel(root.classList.contains('flat') ? top('index') : scrollFor(0))
  else travel(top(id))
}

export function App() {
  const [dark, setDark] = useState(root.dataset.theme === 'dark')
  const [story, setStory] = useState(route)
  const [draws, setDraws] = useState(canDraw)
  const [part, setPart] = useState(0) // how much of the 3D world is here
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
      .then(({ createWorld }) => (gone || !canvas.current ? null : createWorld(canvas.current, root.dataset.theme === 'dark', setPart, () => setReady(true))))
      .then((w) => {
        if (gone) w?.dispose()
        else if (w) {
          world.current = w
          w.setNight(root.dataset.theme === 'dark')
        }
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
  // The wheel turns until the right project is on top. A story opened from the gallery leads back to the gallery.
  const from = useRef(-1)
  const show = useCallback(
    (id: string | null) => {
      setStory(id)
      if (flat) return
      if (id) scrollTo({ top: scrollFor(projects.findIndex((p) => p.id === id)), behavior: 'instant' })
      else if (from.current >= 0) travel(from.current)
    },
    [flat],
  )
  useEffect(() => {
    measure()
    if (route()) show(route())
  }, [show])
  const pushed = useRef(false)
  const open = (id: string) => {
    if (story) history.replaceState(null, '', '#/' + id)
    else {
      history.pushState(null, '', '#/' + id)
      pushed.current = true
      from.current = trip.veil > 0.5 ? scrollY : -1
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

  // ---------------------------------------------------------------- the words around the scene
  // The bio fades and sinks as soon as the trip begins, the small labels drift off after it.
  const opening = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (flat) return
    return onFrame(() => {
      const s = opening.current!.style
      s.setProperty('--go', smooth(0, 0.13, trip.into).toFixed(3))
      s.visibility = trip.into < 0.2 ? 'visible' : 'hidden'
      root.dataset.over = trip.veil > 0.5 && trip.y < document.getElementById('about')!.offsetTop - 30 ? 'paper' : trip.open === 1 ? 'words' : 'lake'
    })
  }, [flat])

  const project = projects.find((p) => p.id === story)

  return (
    <>
      <div id="stage" data-ready={ready}>
        {draws && <canvas ref={canvas} aria-hidden="true" />}
      </div>

      <nav aria-label="Main">
        <a href="#home" onClick={go('home')}>
          Home
        </a>
        <a href="#work" onClick={go('work')}>
          Work
        </a>
        <a href="#about" onClick={go('about')}>
          About
        </a>
        <a href="#mail" onClick={go('mail')}>
          Contact
        </a>
        <button className="sky" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={flip}>
          <span className="orb" />
        </button>
      </nav>

      <main>
        <section id="home">
          <div className="opening" ref={opening}>
            <h1 aria-label="Muhammad Salar Khan’s Portfolio Website">
              {['Muhammad', 'Salar', 'Khan’s'].map((word) => (
                <span className="word" key={word} aria-hidden="true">
                  {word}
                </span>
              ))}
              <span className="rest" aria-hidden="true">
                Portfolio Website
              </span>
            </h1>
            <div className="bio">
              <p className="tiny">
                Product designer and builder
                <br />
                Based in Pakistan
              </p>
              <p>I design the screens and write the code, so what I draw is what ships.</p>
            </div>
            <p className="tiny fact-tag">200+ students use One for All SAT</p>
            {draws && !calm && <p className="filling">Filling the letters with air, {Math.round(part * 100)}%</p>}
            <Start afloat={draws && !calm} />
            {asked && draws && (
              <button
                className="pill motion"
                onClick={() => {
                  localStorage.setItem('motion', calm ? 'on' : 'off')
                  location.reload()
                }}
              >
                {calm ? 'Play the animation' : 'Stop the animation'}
              </button>
            )}
          </div>
        </section>

        {!flat && (
          <section id="work" aria-labelledby="work-title">
            <h2 id="work-title">My projects on the wheel</h2>
            <Wheel open={open} />
          </section>
        )}

        <Index flat={flat} open={open} mail={go('mail')} />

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

      {project && <Story p={project} flat={flat} close={close} open={open} />}
    </>
  )
}

/** The word on the inflatable badge. Follows it as it bobs. */
function Start({ afloat }: { afloat: boolean }) {
  const link = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    const { start } = trip
    const put = () => {
      const s = link.current!.style
      s.visibility = trip.into < 0.45 && start.k < 5 ? 'visible' : 'hidden'
      s.width = start.w + 'px'
      s.fontSize = start.w * 0.165 + 'px'
      s.transform = `translate(${start.x.toFixed(2)}px, ${start.y.toFixed(2)}px) translate(-50%, -50%) rotate(${start.turn.toFixed(4)}rad) scale(${start.k.toFixed(3)})`
    }
    if (afloat) return onFrame(put)
  }, [afloat])
  const over = (v: boolean) => () => void (trip.start.over = v)
  return (
    <a ref={link} className="start" data-afloat={afloat} href="#work" onClick={go('work')} onPointerEnter={over(true)} onPointerLeave={over(false)} onFocus={over(true)} onBlur={over(false)} aria-label="Start: see my projects">
      Start
    </a>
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
