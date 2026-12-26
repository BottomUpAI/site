// The generic player: stands the theatre, lets the lines down on cards on two cords, and gives the reader Back, Hold and Sound (or, under reduced motion, each beat as a still
// with Back / Next). It knows nothing of any one play: the piece gives it { scene, end, cuts, cutFor, cards, stills, cues, backTo, manifest, aliases } (see ../README.md);
// the words are the page's own (each line in the text under the stage is read from there, so the cards and the text are one source). The stage is hidden from a screen reader.
import { Theatre } from '../engine/theatre.js';
import { sharedArt } from '../engine/art.js';
import { stageNoise, stageNoiseOn, stageNoiseHush, stageNoiseState } from '../engine/noise.js';
import engineCss from '../engine/theatre.css?url';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (label, cls = '') => { const b = el('button', cls, label); b.type = 'button'; return b; };
const sheet = (href) => new Promise((ok) => { const l = el('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = ok; document.head.append(l); }); // the stage's rules come with the stage, not with the page
const loaded = (src) => new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = src; }); // (fetched, not decoded: a decoded copy is held for as long as the page lives)

export async function begin({ root, begin: beginBtn, piece }) {
  const { scene: make, end: END, cuts: CUTS, cutFor, cards: CARDS, stills: STILLS, cues: CUES, backTo, manifest, aliases = {}, marks = [] } = piece.scene;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const set = root.querySelector('.op-set'), bar = root.querySelector('.op-bar'), poster = set.querySelector('.op-poster');
  // the pictures: the engine's boards, this piece's, and the names the theatre asks for that are other pictures
  const art = sharedArt();
  for (const [n, m] of Object.entries(manifest)) art[n] = { ...m, src: piece.art[n] };
  for (const [n, a] of Object.entries(aliases)) art[n] = { ...art[a], ...(art[n] ?? {}) };
  await Promise.all([...[engineCss, ...(piece.scene.css ?? [])].map(sheet), ...[...new Set(Object.values(art).map((a) => a.src))].map(loaded)]);
  // the words, read from the text on the page: one source for the cards and for the reader
  const words = {};
  for (const e of root.ownerDocument.querySelectorAll('[data-line]')) words[e.dataset.line] = { who: e.dataset.who, text: e.querySelector('.op-say').textContent, note: 'card' in e.dataset, loud: 'loud' in e.dataset };

  const S = { t: still ? STILLS[0] : 0, playing: !still, held: false, sound: false }; let beat = 0, out = false; // out: the stage scrolled out of sight
  const box0 = set.getBoundingClientRect(); S.cut = cutFor(box0.width / Math.max(1, box0.height));
  const T = new Theatre(set, art, { still, n: 1 });
  T.box.setAttribute('aria-hidden', 'true');
  // the card: a board on two cords, let down from above the valance
  const card = el('div', 'op-card'); card.innerHTML = '<div class="pg"><i></i><i></i><b></b><p></p></div>'; card.addEventListener('pointerdown', (e) => e.stopPropagation()); T.box.append(card); // a tap on the card is a click on it, not also a tap on the stage
  const pat = marks.length ? new RegExp(`(${marks.join('|')})`) : null, lineEl = card.querySelector('p');
  let shown = '', tf = '';
  S.card = (cd) => {
    if (!cd) { if (shown) { card.style.visibility = 'hidden'; shown = ''; } return; }
    const w = words[cd.c.id];
    if (shown !== cd.c.id) {
      shown = cd.c.id; card.classList.toggle('note', w.note); card.classList.toggle('loud', w.loud); card.querySelector('b').textContent = w.who;
      lineEl.replaceChildren(...(pat ? w.text.split(pat) : [w.text]).map((s, i) => (i % 2 ? el('em', '', s) : document.createTextNode(s)))); card.style.visibility = 'visible';
    }
    const age = S.t - cd.c.in, sw = age > 0.3 && S.t < cd.c.out && !still ? (w.loud ? 5 : 2.4) * Math.exp(-(age - 0.3) * 2.2) * Math.sin(age * 7) : 0, v = `translateY(${(-(1 - cd.p) * 140).toFixed(1)}%) rotate(${sw.toFixed(2)}deg)`;
    if (v !== tf) { tf = v; card.style.transform = v; }
  };
  S.cue = (a, b) => { if (S.sound && !still) for (const c of CUES) if (c.t > a && c.t <= b) stageNoise(c.k); };
  const view = (cut) => { const [x0, x1, y0, y1] = CUTS[cut].view, st = T.box.style; T.box.dataset.cut = cut; st.setProperty('--vw', x1 - x0); st.setProperty('--vh', y1 - y0); st.setProperty('--cx', (x0 + x1) / 2); st.setProperty('--cy', (y0 + y1) / 2); };
  view(S.cut); const scene = make(S); T.mount(scene); T.plate(CUTS[S.cut].plate);
  new ResizeObserver(() => { const r = T.box.getBoundingClientRect(), c = cutFor(r.width / Math.max(1, r.height)); if (c !== S.cut) { view(c); scene.recut(T, c); scene.render(T, true); T.drawRopes(); } }).observe(T.box);

  // the controls
  const back = button('Back'), hold = button('Hold'), snd = button('Sound'), cred = button('Credits'); snd.setAttribute('aria-pressed', 'false'); cred.setAttribute('aria-haspopup', 'dialog');
  const label = () => { hold.textContent = still ? (beat === STILLS.length - 1 ? 'Again' : 'Next') : S.held ? 'Go on' : S.t >= END ? 'Again' : 'Hold'; };
  const go = (t) => { S.t = t; tf = ''; label(); T.step(0); if (!still) T.start(); };
  const toggle = () => { if (still) { beat = beat === STILLS.length - 1 ? 0 : beat + 1; return go(STILLS[beat]); } if (S.t >= END) { S.held = false; S.playing = true; return go(0); } S.held = !S.held; S.playing = !S.held && !out; if (out && !S.held) paused = true; hush(); label(); T.start(); };
  back.onclick = () => { if (still) { beat = Math.max(0, beat - 1); return go(STILLS[beat]); } go(backTo(S.t, S.held)); if (!S.held && !out) S.playing = true; T.start(); label(); }; // back one line: held stays held, running keeps running
  hold.onclick = toggle; card.onclick = () => { if (!still && S.t < END) toggle(); };
  snd.onclick = async () => { S.sound = !S.sound; snd.setAttribute('aria-pressed', String(S.sound)); if (S.sound) { await stageNoiseOn(); hush(); } else stageNoiseHush(true); };
  // the left button on the stage holds or goes on at once; a finger only when it is lifted where it came down (a swipe to scroll is not a tap)
  let tap = null; const far = (e) => Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10;
  T.scene.poke = (_, e) => { if (!e.isPrimary || still || S.t >= END) return; if (e.pointerType === 'mouse') { if (e.button === 0) toggle(); } else tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  T.box.addEventListener('pointermove', (e) => { if (tap && e.pointerId === tap.id && far(e)) tap = null; });
  T.box.addEventListener('pointercancel', () => { tap = null; });
  T.box.addEventListener('pointerup', (e) => { const ok = tap && e.pointerId === tap.id && !far(e); tap = null; if (ok && !still && S.t < END) toggle(); });
  const sceneTick = T.scene.tick.bind(T.scene); T.scene.tick = (Tt, dt) => { const p0 = S.t, was = S.playing; sceneTick(Tt, dt); if (S.t > p0) S.cue(p0, S.t); if (was && !S.playing) label(); };
  // a hidden tab asks for no frames and makes no sound; shown again, the sound comes back only if it is on and the play is going
  const hush = () => { if (S.sound) stageNoiseHush(!S.playing || S.held || document.hidden || out); };
  document.addEventListener('visibilitychange', () => { if (!T.box.isConnected) return; hush(); if (document.hidden) T.stop(); else if (S.playing) T.start(); });

  // the credits, in a dialog; the play waits behind them
  const dlg = el('dialog', 'op-credits'), h = el('h2', '', 'Credits'), body = el('div'), form = el('form'), close = button('Close'); dlg.setAttribute('aria-labelledby', 'op-credits-h'); h.id = 'op-credits-h'; form.method = 'dialog'; form.append(close); dlg.append(h, body, form); root.append(dlg);
  let wasPlaying = false;
  cred.onclick = () => { wasPlaying = S.playing; S.playing = false; stageNoiseHush(true); const src = root.ownerDocument.querySelector('[data-credits]').cloneNode(true); src.querySelector('h2')?.remove(); body.replaceChildren(...src.childNodes); dlg.showModal(); };
  dlg.onclose = () => { S.playing = wasPlaying && !S.held && !out; hush(); if (S.playing) T.start(); cred.focus(); };
  close.onclick = () => dlg.close();

  // a play nobody sees waits: scrolled out of sight (under 5 percent of the stage showing) it pauses as Hold does, and goes on by itself when it is back; a hold stays a hold
  let paused = false;
  if (!still) new IntersectionObserver(([e]) => {
    out = e.intersectionRatio < 0.05;
    if (out && S.playing) { paused = true; S.playing = false; T.stop(); }
    else if (!out && paused) { paused = false; if (!S.held && !dlg.open && S.t < END) { S.playing = true; T.start(); } }
    hush();
  }, { threshold: [0, 0.05, 0.1] }).observe(T.box);

  if (still) { snd.hidden = true; go(STILLS[0]); }
  const mine = [beginBtn, root.ownerDocument.body, null].includes(root.ownerDocument.activeElement); // focus goes to Hold only if the reader has not moved it while the play loaded
  beginBtn.replaceWith(back, hold, snd, cred); label();
  if (!still) T.start();
  requestAnimationFrame(() => requestAnimationFrame(() => poster?.remove())); // the first frame is drawn under it before it goes
  if (mine) hold.focus();
  globalThis.__opera = { T, S, go, END, STILLS, CARDS, audio: stageNoiseState }; // for the tests and the memory tool
}
