import '@fontsource/inter-tight/latin-500.css';
import '@fontsource/inter-tight/latin-700.css';
import '@fontsource/sacramento/latin-400.css';
import './style.css';
import {STOPS, type StopId} from './content';
import {weave} from './label';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

const main = document.querySelector('main')!;
const nav = document.querySelector('nav')!;
const notes = new Map<StopId, HTMLElement>();

// Labels are woven one at a time so they never hold up the sewing
const due = new Set<HTMLElement>();
function paintNext() {
  const note = [...due].find((n) => n.classList.contains('on')) ?? [...due][0];
  if (!note) return;
  due.delete(note);
  if (note.offsetWidth) weave(note.querySelector('canvas')!, note.offsetWidth, note.offsetHeight);
  if (due.size) setTimeout(paintNext, 60);
}
const sized = new ResizeObserver((all) => {
  const idle = !due.size;
  for (const e of all) due.add(e.target as HTMLElement);
  if (idle) paintNext();
});

for (const s of STOPS) {
  const note = el('section', undefined, 'note');
  note.id = s.id;
  note.style.setProperty('--turn', `${[-1.2, 0.9, -0.8, 1.1, -1, 1.2][notes.size % 6]}deg`);
  const label = el('div', undefined, 'label');
  const cloth = el('canvas');
  cloth.setAttribute('aria-hidden', 'true');
  const page = el('div', undefined, 'page');
  // A stitch in each corner
  label.append(cloth, page, ...Array.from({length: 4}, () => el('i')));
  note.append(label);
  page.append(el(s.id === 'hem' ? 'h1' : 'h2', s.title), el('p', s.text));
  if (s.result) page.append(el('p', s.result, 'result'));
  if (s.details) {
    const d = el('details');
    const ul = el('ul');
    ul.append(...s.details.map((t) => el('li', t)));
    d.append(el('summary', 'How it works'), ul);
    page.append(d);
  }
  if (s.links) {
    const p = el('p', undefined, 'links');
    for (const l of s.links) {
      const a = el('a', l.label);
      a.href = l.href;
      if (l.href.startsWith('http')) a.target = '_blank';
      p.append(a);
    }
    page.append(p);
  }
  main.append(note);
  notes.set(s.id, note);
  sized.observe(note);
  if (s.menu) {
    const a = el('a', s.menu);
    a.href = `#${s.id}`;
    nav.append(a);
  }
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

async function start() {
  // The stage needs this font: fetch both at once
  document.fonts.load('60px Sacramento', 'Hem').catch(() => {});
  const {createStage, LENGTH, SEAT} = await import('./stage');
  const stage = await createStage(document.querySelector('canvas')!, calm);
  document.querySelector<HTMLElement>('#track')!.style.height = `${(LENGTH + 1) * 100}vh`;
  root.classList.add('sewn');
  // The first label waits for the name to be written
  const begin = () => root.classList.add('begun');
  if (calm) begin();
  setTimeout(begin, 4400);
  addEventListener('scroll', begin, {once: true, passive: true});

  const room = () => root.scrollHeight - innerHeight;
  const go = (id: StopId) => scrollTo({top: SEAT[id] * room(), behavior: 'instant'});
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

  stage.onRead((id, u) => notes.get(id)!.style.setProperty('--read', u.toFixed(3)));

  nav.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    if (!a) return;
    e.preventDefault();
    history.replaceState(null, '', a.hash);
    const id = a.hash.slice(1) as StopId;
    // The page jumps there; the camera glides straight across
    stage.fly(SEAT[id]);
    go(id);
  });

  const hash = location.hash.slice(1);
  if (hash in SEAT) go(hash as StopId);
  stage.to(at(), true);
}

start().catch((e) => {
  // No WebGL, or something failed: the same words as an ordinary page
  console.error(e);
  document.querySelector<HTMLElement>('#track')!.style.height = '';
  root.classList.remove('sewn');
  root.classList.add('plain');
});
