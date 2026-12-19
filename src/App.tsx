import {useCallback, useEffect, useRef, useState} from 'react';
import {ABOUT, CONTACT, PERSON, PROJECTS, type PartId, type Project} from './content';
import {Controls} from './Controls';
import type {Stage, StopId} from './scene/stage';

const ORDER: StopId[] = ['top', ...PROJECTS.map((p) => p.id), 'about', 'contact'];

const HINTS: Record<PartId, string> = {
  bloom: 'The gold keys are bits already set by four words, “kernel” among them.',
  ksm: 'Pages with the same colour hold the same data.',
  kube: 'Traffic is flowing between all three nodes.',
  market: 'A simplified version of the experiment. Each bar is a seller’s price.',
  portal: 'Watch a question travel from student to answer.',
};

// Where each part sits on the small map, in board units
const MAP: [StopId, string, number, number, number, number][] = [
  ['kube', 'Self-healing Kubernetes', 1.1, 2.2, 10, 6.8],
  ['portal', 'Academic doubt portal', 11.8, 1.5, 8.4, 3.8],
  ['ksm', 'Page merging in xv6', 20.9, 2.2, 10, 6.4],
  ['about', 'About', 12.7, 7.3, 6.6, 6.6],
  ['bloom', 'Learned Bloom filter', 2, 12.5, 7.4, 7.4],
  ['market', 'Weaponizing the watchdog', 21.8, 13.7, 8.8, 5.4],
  ['contact', 'Contact', 14.5, 18.6, 3, 3],
];

const isList = () => location.hash.toLowerCase().includes('project');

function Links({items}: {items: {label: string; href: string}[]}) {
  return (
    <p className="links">
      {items.map((l) => (
        <a key={l.href} href={l.href} target="_blank" rel="noreferrer">{l.label}</a>
      ))}
    </p>
  );
}

function Details({p}: {p: Project}) {
  return (
    <>
      <ul>{p.details.map((d) => <li key={d}>{d}</li>)}</ul>
      <p>{p.stack}</p>
    </>
  );
}

function About() {
  return (
    <>
      <p>{ABOUT.text}</p>
      <dl>
        {ABOUT.facts.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </>
  );
}

function Contact() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the address is on the button beside this one
    }
  };
  return (
    <>
      <p>{CONTACT.text}</p>
      <div className="row">
        <a className="button" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <Links items={CONTACT.links} />
    </>
  );
}

function List() {
  return (
    <main className="list">
      <h1>Everything, without the 3D</h1>
      <p className="intro">{PERSON.intro}</p>
      {PROJECTS.map((p) => (
        <article key={p.id}>
          <h2>{p.title}</h2>
          <div>
            <p>{p.summary}</p>
            <p className="result">{p.result}</p>
            <Details p={p} />
            <Links items={p.links} />
          </div>
        </article>
      ))}
      <article><h2>About</h2><div><About /></div></article>
      <article><h2>Contact</h2><div><Contact /></div></article>
    </main>
  );
}

export default function App() {
  const [list, setList] = useState(isList);
  const [here, setHere] = useState<StopId>('top');
  const [scene, setScene] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [status, setStatus] = useState<Partial<Record<PartId, string>>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);

  const measure = useCallback(() => {
    const vh = innerHeight;
    let p = 0;
    // Hold while a section fills the screen, travel while the next one arrives
    ORDER.forEach((id, i) => {
      const top = document.getElementById(id)?.getBoundingClientRect().top;
      if (i && top !== undefined && top <= vh) p = i - 1 + Math.min(1, (vh - top) / vh);
    });
    stage.current?.setProgress(p);
    setHere(ORDER[Math.round(p)]);
  }, []);

  useEffect(() => {
    let dead = false;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('./scene/stage')
      .then((m) => m.createStage(canvas.current!, ORDER, calm))
      .then((s) => {
        if (dead) return s.dispose();
        stage.current = s;
        s.setActive(!isList());
        measure();
        setScene('ready');
      })
      .catch((e) => {
        console.warn('3D view unavailable', e);
        if (!dead) setScene('failed');
      });
    return () => {
      dead = true;
      stage.current?.dispose();
      stage.current = null;
    };
  }, [measure]);

  useEffect(() => {
    const onHash = () => setList(isList());
    addEventListener('hashchange', onHash);
    addEventListener('scroll', measure, {passive: true});
    addEventListener('resize', measure);
    return () => {
      removeEventListener('hashchange', onHash);
      removeEventListener('scroll', measure);
      removeEventListener('resize', measure);
    };
  }, [measure]);

  useEffect(() => {
    stage.current?.setActive(!list);
    const target = list ? null : document.getElementById(location.hash.replace(/^#\/?/, ''));
    if (target) target.scrollIntoView({behavior: 'instant'});
    else scrollTo({top: 0, behavior: 'instant'});
    measure();
  }, [list, measure]);

  const run = (id: PartId) => (action: string, arg?: string) =>
    stage.current?.run(id, action, arg, (s) => setStatus((old) => ({...old, [id]: s})));

  return (
    <div className={scene}>
      <canvas ref={canvas} className="stage" aria-hidden="true" hidden={list || scene === 'failed'} />
      <header>
        <a className="name" href="#top">{PERSON.name}</a>
        <nav>
          <a href={list ? '#top' : '#/projects'}>{list ? 'Back to the board' : 'List view'}</a>
          {!list && <a href="#about">About</a>}
          {!list && <a href="#contact">Contact</a>}
        </nav>
      </header>

      {list ? (
        <List />
      ) : (
        <main>
          <section id="top" className="hero">
            <div>
              <h1>{PERSON.name}</h1>
              <p className="intro">{PERSON.intro}</p>
              <p className="hint">{PERSON.hint}</p>
            </div>
          </section>
          {PROJECTS.map((p) => (
            <section id={p.id} key={p.id} aria-labelledby={`${p.id}-h`}>
              <div className="card">
                <h2 id={`${p.id}-h`}>{p.title}</h2>
                <p>{p.summary}</p>
                <p className="result">{p.result}</p>
                {scene === 'ready' && <Controls id={p.id} run={run(p.id)} status={status[p.id] ?? HINTS[p.id]} />}
                <details>
                  <summary>How it works</summary>
                  <Details p={p} />
                </details>
                <Links items={p.links} />
              </div>
            </section>
          ))}
          <section id="about" aria-labelledby="about-h">
            <div className="card">
              <h2 id="about-h">{ABOUT.title}</h2>
              <About />
            </div>
          </section>
          <section id="contact" aria-labelledby="contact-h">
            <div className="card">
              <h2 id="contact-h">{CONTACT.title}</h2>
              <Contact />
            </div>
          </section>
        </main>
      )}

      {!list && (
        <nav className="map" aria-label="Board map">
          <svg viewBox="0 0 32 22">
            <rect className="pcb" width="32" height="22" rx="1.6" />
            {MAP.map(([id, name, x, y, w, h]) => (
              <a key={id} href={`#${id}`} aria-label={name} aria-current={here === id ? 'true' : undefined}>
                <title>{name}</title>
                <rect x={x} y={y} width={w} height={h} rx=".6" />
              </a>
            ))}
          </svg>
        </nav>
      )}
    </div>
  );
}
