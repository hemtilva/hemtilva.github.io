import '@fontsource/gloock/latin-400.css';
import '@fontsource/sacramento/latin-400.css';
import './style.css';
import {STOPS, type StopId} from './content';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

const main = document.querySelector('main')!;
const nav = document.querySelector('nav')!;
const notes = new Map<StopId, HTMLElement>();

for (const s of STOPS) {
  const note = el('section', undefined, 'note');
  note.id = s.id;
  note.append(el(s.id === 'hem' ? 'h1' : 'h2', s.title), el('p', s.text));
  if (s.result) note.append(el('p', s.result, 'result'));
  if (s.details) {
    const d = el('details');
    const ul = el('ul');
    ul.append(...s.details.map((t) => el('li', t)));
    d.append(el('summary', 'How it works'), ul);
    note.append(d);
  }
  if (s.links) {
    const p = el('p', undefined, 'links');
    for (const l of s.links) {
      const a = el('a', l.label);
      a.href = l.href;
      p.append(a);
    }
    note.append(p);
  }
  main.append(note);
  notes.set(s.id, note);
  if (s.menu) {
    const a = el('a', s.menu);
    a.href = `#${s.id}`;
    nav.append(a);
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

async function start() {
  const {createStage, LENGTH, REST} = await import('./stage');
  const stage = await createStage(document.querySelector('canvas')!, calm);
  document.querySelector<HTMLElement>('#track')!.style.height = `${(LENGTH + 1) * 100}vh`;
  root.classList.add('sewn');

  const room = () => root.scrollHeight - innerHeight;
  const go = (id: StopId, smooth = true) =>
    scrollTo({top: REST[id] * room(), behavior: smooth && !calm ? 'smooth' : 'instant'});
  const at = () => Math.min(1, Math.max(0, scrollY / room()));
  const onScroll = () => stage.to(at());
  addEventListener('scroll', onScroll, {passive: true});
  addEventListener('resize', onScroll);

  stage.onStop((id) => {
    for (const [key, note] of notes) note.classList.toggle('on', key === id);
    if (!id) return;
    let menu = '';
    for (const s of STOPS) {
      if (s.menu) menu = `#${s.id}`;
      if (s.id === id) break;
    }
    for (const a of nav.querySelectorAll('a')) {
      if (a.hash === menu) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    root.dataset.stop = id;
  });

  nav.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    if (!a) return;
    e.preventDefault();
    history.replaceState(null, '', a.hash);
    go(a.hash.slice(1) as StopId);
  });

  const hash = location.hash.slice(1);
  if (hash in REST) go(hash as StopId, false);
  stage.to(at(), true);
}

start().catch((e) => {
  // No WebGL, or something failed: the same words as an ordinary page
  console.error(e);
  document.querySelector<HTMLElement>('#track')!.style.height = '';
  root.classList.remove('sewn');
  root.classList.add('plain');
});
