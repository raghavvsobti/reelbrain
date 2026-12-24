import { REELS, back, front } from './art.js';
// The same starting prompts the app ships with.
import { DEFAULT_STYLES } from '../../app/src/styles.ts';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const near = (el, fn, margin = '0px') => new IntersectionObserver(es => es.forEach(e => fn(e.isIntersecting)), { rootMargin: margin }).observe(el);

/* ---------- Hero ---------- */
const hero = $('#hero'), host = $('#wheel'), c1 = $('#copy1'), c2 = $('#copy2'), hint = $('#hint');
let wheel = null, lastY = scrollY;
const say = (i, on) => { $('#live').textContent = on ? `${REELS[i].title}. ${REELS[i].take} ${REELS[i].head}: ${REELS[i].items.join(', ')}.` : ''; hint.textContent = on ? 'Tap the note to put it back' : 'Tap a reel to flip it'; };
function onScroll() {
  const p = clamp((scrollY - hero.offsetTop) / Math.max(1, hero.offsetHeight - innerHeight));
  $('.bar').classList.toggle('on', scrollY > hero.offsetHeight - 100);
  const a = 1 - clamp((p - 0.14) / 0.12), b = clamp((p - 0.42) / 0.14);
  for (const [el, v, dir] of [[c1, a, -1], [c2, b, 1]]) { el.style.opacity = v; el.style.visibility = v < 0.01 ? 'hidden' : 'visible'; el.style.transform = still ? '' : `translateY(${dir * (1 - v) * 40}px)`; }
  hint.style.opacity = a; wheel?.scroll(p, scrollY - lastY); lastY = scrollY;
}
addEventListener('scroll', onScroll, { passive: true });
async function startHero() {
  try { await document.fonts.load('condensed 650 84px "Instrument Sans"'); await document.fonts.ready; } catch {}
  try {
    const { createWheel } = await import('./wheel.js');
    wheel = createWheel(host, { onChange: say }); near(host, wheel.play);
    $('#another').onclick = () => wheel.flip((wheel.pick + 5) % REELS.length);
    window.reelwheel = wheel;
  } catch (e) {
    let i = 0; const card = document.createElement('div'); card.className = 'card back'; host.className = 'wheel flat'; host.replaceChildren(card);
    const show = () => card.replaceChildren(front(REELS[i]), back(REELS[i], 1.5)); show();
    card.onclick = () => card.classList.toggle('back'); $('#another').onclick = () => { i = (i + 5) % REELS.length; show(); say(i, true); };
  }
  onScroll();
}
startHero(); onScroll();

/* ---------- The sample reel ---------- */
const LINES = [
  [1, '1/2 cup rolled oats', 'On screen', '1/2 cup oats'], [4.6, '3/4 cup milk', 'On screen', '3/4 cup milk'], [8, '1/2 cup Greek yogurt', 'Said aloud', 'Yogurt next'], [11, '1 scoop protein powder', 'Said aloud', 'One scoop'],
  [13.5, '1 tbsp chia seeds', 'On screen', '1 tbsp chia'], [16, 'Stir for 30 seconds, down to the corners', 'Shown', 'Stir it well'], [17.9, 'Close the lid and chill for 6 hours', 'Said aloud', 'See you at 7 am'], [19.2, 'Skip the yogurt? Use 1 cup of milk', 'Creator, in comments', null],
];
const lines = $('#lines'), scrub = $('#scrub'), cap = $('#cap');
lines.innerHTML = LINES.map(([t, x, w]) => `<li><button data-t="${t}"><span>${x}</span><em>${w}</em></button></li>`).join('');
let jar = null, T = 0, playing = false, shown = false, frame = 0, tick = 0, asked = false, touched = false;
function paint() {
  scrub.value = T; scrub.style.setProperty('--v', T / 20 * 100 + '%'); $('#clock').textContent = '0:' + String(Math.floor(T)).padStart(2, '0');
  let now = -1; LINES.forEach(([t], i) => { if (T >= t + 0.05) now = i; });
  [...lines.children].forEach((li, i) => { li.classList.toggle('in', i <= now); li.classList.toggle('now', i === now); });
  const text = now < 0 ? 'Breakfast while you sleep' : LINES[Math.min(now, 6)][3]; if (cap.textContent !== text) cap.textContent = text;
  cap.style.color = T > 18.4 ? '#fff' : ''; jar?.render(T);
}
function run(t) { if (!playing || !shown) { frame = 0; return; } T += Math.min(0.05, (t - tick) / 1000); tick = t; if (T >= 20) { T = 20; setPlay(false); } paint(); frame = requestAnimationFrame(run); }
function setPlay(on) { playing = on; $('#playicon').setAttribute('d', on ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'); $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play'); if (on) { if (T >= 20) T = 0; if (!frame) { tick = performance.now(); frame = requestAnimationFrame(run); } } }
const seek = t => { touched = true; setPlay(false); T = t; paint(); };
scrub.oninput = () => seek(+scrub.value);
$('#play').onclick = () => { touched = true; setPlay(!playing); };
lines.onclick = e => { const b = e.target.closest('button'); if (b) seek(Math.min(20, +b.dataset.t + 0.9)); };
near($('#try'), async on => {
  if (!on || asked) return; asked = true;
  try { const { createJar } = await import('./jar.js'); jar = await createJar($('#jar')); $('#wait').remove(); paint(); }
  catch { $('#wait').textContent = 'This browser will not play the video. The slider still writes the note.'; }
}, '900px');
near($('.player'), on => { shown = on; if (on && !touched && !still && T === 0) setPlay(true); else if (on && playing) setPlay(true); });
addEventListener('resize', () => jar && paint()); if (still) T = 20; paint();

/* ---------- Parts of a note ---------- */
$('#parts').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#parts button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const pic = $('#notepic'), box = pic.parentElement, k = pic.clientWidth / 390;
  pic.style.transform = `translateY(${-Math.min(b.dataset.y * k, pic.clientHeight - box.clientHeight)}px)`;
};

/* ---------- Versions ---------- */
const ways = $('#ways'), wayPic = $('#waypic');
ways.innerHTML = DEFAULT_STYLES.map(s => `<button data-id="${s.id}"><b>${s.name}</b><span>${s.about}</span></button>`).join('');
function way(id) {
  const s = DEFAULT_STYLES.find(x => x.id === id);
  [...ways.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));
  wayPic.src = `img/v-${id}.webp`; wayPic.alt = `The ${s.name} version of a note in the app`; $('#wayprompt').textContent = s.prompt;
}
ways.onclick = e => { const b = e.target.closest('button'); if (b) { way(b.dataset.id); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still ? 'auto' : 'smooth' }); } };
near($('#versions'), on => { if (on) DEFAULT_STYLES.forEach(s => { new Image().src = `img/v-${s.id}.webp`; }); }, '600px');
way('kid');

/* ---------- Search ---------- */
const rows = $('#rows'), q = $('#q'), folders = $('#folders'); let folder = 'All', sort = ['day', -1];
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lit = (s, w) => { const i = w ? s.toLowerCase().indexOf(w) : -1; return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + w.length)) + '</mark>' + esc(s.slice(i + w.length)); };
function list() {
  const w = q.value.trim().toLowerCase(), names = ['All', ...new Set(REELS.map(r => r.folder))];
  folders.innerHTML = names.map(n => `<button aria-pressed="${n === folder}">${n}</button>`).join('');
  const hit = REELS.filter(r => (folder === 'All' || r.folder === folder) && [r.title, r.take, r.head, r.folder, ...r.items, ...r.tags].join('\n').toLowerCase().includes(w)).sort((a, b) => (a[sort[0]] > b[sort[0]] ? 1 : a[sort[0]] < b[sort[0]] ? -1 : 0) * sort[1]);
  rows.innerHTML = hit.map(r => { const line = (w && !r.title.toLowerCase().includes(w) && [r.take, ...r.items].find(x => x.toLowerCase().includes(w))) || r.take; return `<tr><td><i style="background:${r.bg}"></i><div><b>${lit(r.title, w)}</b><small>${lit(line, w)}</small></div></td><td>${lit(r.folder, w)}</td><td class="opt">${r.from}</td><td class="num">${r.day} Dec</td></tr>`; }).join('');
  $('#count').textContent = hit.length ? `${hit.length} of 12 sample notes` : 'No note has that. Try "coffee".';
  $$('th button').forEach(b => { const on = b.dataset.k === sort[0], th = b.parentElement; on ? th.setAttribute('aria-sort', sort[1] > 0 ? 'ascending' : 'descending') : th.removeAttribute('aria-sort'); });
}
q.oninput = list; folders.onclick = e => { if (e.target.tagName === 'BUTTON') { folder = e.target.textContent; list(); [...folders.children].find(b => b.textContent === folder).focus(); } };
$$('th button').forEach(b => { b.onclick = () => { const k = b.dataset.k; sort = sort[0] === k ? [k, -sort[1]] : [k, k === 'day' ? -1 : 1]; list(); }; });
list();
