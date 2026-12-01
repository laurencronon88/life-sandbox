'use strict';

// Live data, published by the collector to a branch of this repo. If it is not
// there yet, the app falls back to the bundled sample so the layout is visible.
const LIVE_URL = 'https://raw.githubusercontent.com/laurencronon88/life-sandbox/loaf-data/visits.json';
const SAMPLE_URL = 'data/sample.json';
const STALE_MINUTES = 90;
const FIX_KEY = 'litter-watch-corrections';
const CARE_KEY = 'litter-watch-care';
const DAY = 864e5;
const TABS = ['today', 'trends', 'care', 'ask', 'devices'];
// Photos of the cats, matched by first name (case does not matter).
const PHOTOS = { walter: 'assets/walter.jpg', wylie: 'assets/wylie.jpg' };
const HERO_PHOTO = 'assets/walter-and-wylie.jpg';
// Photos come from profile data. Walter and Wylie's sample profiles carry theirs.
const photoFor = (cat) => cat.photo || (typeof profiles === 'function' && profiles()[cat.name]?.photo) || (LOCAL ? null : PHOTOS[(cat.name || '').trim().split(/\s+/)[0].toLowerCase()]);
const REPEATS = { 1: 'monthly', 3: 'every 3 months', 6: 'every 6 months', 12: 'yearly' };

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
function el(tag, cls, ...kids) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const kid of kids) if (kid != null && kid !== false) node.append(typeof kid === 'object' ? kid : String(kid));
  return node;
}
function svg(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}
function button(cls, label, onClick) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const timeFmt = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat([], { weekday: 'short', month: 'short', day: 'numeric' });
const dateFmt = new Intl.DateTimeFormat([], { year: 'numeric', month: 'short', day: 'numeric' });
const monthDay = new Intl.DateTimeFormat([], { month: 'short', day: 'numeric' });
const shortDate = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };

function ago(date, precise = false) {
  const mins = Math.max(0, Math.round((Date.now() - date) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return precise && mins % 60 ? `${h}h ${mins % 60}m ago` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return precise && h % 24 ? `${d}d ${h % 24}h ago` : `${d}d ago`;
}
function dayName(date) {
  const k = isoDay(date);
  if (k === isoDay(new Date())) return 'Today';
  if (k === isoDay(new Date(Date.now() - DAY))) return 'Yesterday';
  return dayFmt.format(date);
}
function lastDays(now, n) {
  return [...Array(n)].map((_, i) => { const d = new Date(now); d.setDate(d.getDate() - (n - 1 - i)); return d; });
}

// "Try Loaf" (the /try/ page): anyone's cats, everything kept on their own phone, no devices.
const LOCAL = /\/try\/?/.test(location.pathname) && !window.LITTER_WATCH_PREVIEW;
const CATS_KEY = 'loaf-cats';

// Words that follow each cat's sex: he, she, or they when it isn't set.
function P(cat) {
  const g = cat?.gender;
  if (g === 'male') return { he: 'he', him: 'him', his: 'his', He: 'He', His: 'His', himself: 'himself', is: 'is', boy: 'boy' };
  if (g === 'female') return { he: 'she', him: 'her', his: 'her', He: 'She', His: 'Her', himself: 'herself', is: 'is', boy: 'girl' };
  return { he: 'they', him: 'them', his: 'their', He: 'They', His: 'Their', himself: 'themselves', is: 'are', boy: 'cat' };
}
// "the boys" / "the girls" / "your cats", and "Both boys" / "All cats".
function crew(cats = data?.cats || []) {
  const g = new Set(cats.map((c) => c.gender));
  const kind = g.size === 1 && g.has('male') ? 'boys' : g.size === 1 && g.has('female') ? 'girls' : 'cats';
  return {
    the: cats.length === 1 ? cats[0].name : kind === 'cats' ? 'your cats' : `the ${kind}`,
    The: cats.length === 1 ? cats[0].name : kind === 'cats' ? 'Your cats' : `The ${kind}`,
    both: cats.length === 2 ? `Both ${kind}` : 'All cats',
  };
}

// Browser storage, with an in-memory fallback when it is blocked.
const memory = {};
// The demo lives on the same site as the real app, so it keeps its data under its own names.
const NS = window.LITTER_WATCH_PREVIEW ? 'demo:' : /\/try\/?/.test(location.pathname) ? 'try:' : '';
function load(key, fallback) {
  try { const raw = localStorage.getItem(NS + key); if (raw) return JSON.parse(raw); } catch { /* blocked */ }
  return memory[key] ?? fallback;
}
function save(key, value) {
  memory[key] = value;
  try { localStorage.setItem(NS + key, JSON.stringify(value)); return true; } catch { return false; }
}

// ---------- state ----------
let data = null;
const view = { tab: 'today', cat: null, shown: 40, allEvents: false };

// ---------- password lock: the published data can be encrypted (see collector/storage.py) ----------
const UNLOCK_KEY = 'litter-watch-unlock';
let sessionUnlock = null; // used when "remember on this device" is off
let locked = null;        // the encrypted file waiting for a password
const fromB64 = (text) => Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function deriveKey(password, raw) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(raw.salt), iterations: raw.iterations }, base, 256);
}
async function decrypt(raw, keyBytes) {
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(raw.iv) }, key, fromB64(raw.data));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function openData(raw) {
  if (!raw.encrypted) return raw;
  const saved = sessionUnlock || load(UNLOCK_KEY, null);
  if (saved && saved.salt === raw.salt) {
    try { return await decrypt(raw, fromB64(saved.key)); } catch { /* password changed */ }
  }
  locked = raw;
  showLock();
  return null;
}
async function showLock(message = '') {
  await splashGone; // let the splash finish first
  $('lock').hidden = false;
  $('lockMsg').textContent = message;
  setTimeout(() => $('lockForm').elements.password.focus(), 50);
}
async function unlock(password, remember) {
  const raw = locked;
  if (!raw) return;
  $('lockForm').elements.password.disabled = true;
  $('lockMsg').textContent = 'Unlocking…';
  try {
    const keyBytes = await deriveKey(password, raw);
    const opened = await decrypt(raw, keyBytes);
    const saved = { salt: raw.salt, key: toB64(keyBytes) };
    sessionUnlock = saved;
    if (remember) save(UNLOCK_KEY, saved);
    locked = null;
    $('lock').hidden = true;
    data = opened;
    data.demo = false;
    render();
  } catch {
    $('lockMsg').textContent = "That password didn't work. Try again.";
  } finally {
    $('lockForm').elements.password.disabled = false;
    $('lockForm').elements.password.value = '';
  }
}
function lockDevice() {
  if (!confirm('Lock the app on this device? You will need the password to open it again.')) return;
  try { localStorage.removeItem(NS + UNLOCK_KEY); } catch { /* blocked */ }
  delete memory[UNLOCK_KEY];
  sessionUnlock = null;
  location.reload();
}

// ---------- splash ----------
let splashGoneResolve;
const splashGone = new Promise((resolve) => { splashGoneResolve = resolve; });
function hideSplash() {
  const splash = $('splash');
  if (!splash || splash.classList.contains('done')) { splashGoneResolve(); return; }
  splash.classList.add('done');
  setTimeout(() => { splash.remove(); splashGoneResolve(); }, 450);
}

const localCats = () => load(CATS_KEY, []);
function localData() {
  return {
    local: true, updated: new Date().toISOString(), visits: [], robots: [], feeding: null, sources: {},
    cats: localCats().map((c) => ({ id: c.id, name: c.name, gender: c.gender || null, photo: c.photo || null, birthday: c.birthday || null })),
  };
}
// A square, small JPEG from whatever photo was picked, so it fits in browser storage.
async function photoData(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bmp = await createImageBitmap(file); }
  const side = Math.min(bmp.width, bmp.height);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 320;
  cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 3, side, side, 0, 0, 320, 320);
  return cv.toDataURL('image/jpeg', 0.82);
}
const ob = { photo: null };
function renderOnboard() {
  const cats = localCats();
  $('obCats').replaceChildren(...cats.map((c, i) => el('div', 'ob-cat', avatar({ ...c, color: `var(--c${i % 4})` }, 'sm'), el('b', '', c.name),
    el('small', '', c.gender === 'male' ? 'boy' : c.gender === 'female' ? 'girl' : ''),
    button('mini', 'Remove', () => { if (confirm(`Remove ${c.name} and keep nothing logged for them?`)) { save(CATS_KEY, localCats().filter((x) => x.id !== c.id)); renderOnboard(); } }))));
  $('obDone').disabled = !cats.length && !$('obForm').elements.name.value.trim();
  $('obDone').textContent = cats.length ? (data ? 'Done' : 'Start') : 'Add a cat to start';
  $('obTitle').textContent = data ? 'Your cats' : 'Better days for cats.';
}
function addOnboardCat() {
  const f = $('obForm').elements;
  const name = f.name.value.trim();
  if (!name) return false;
  const cat = { id: crypto.randomUUID(), name, gender: f.gender.value || null, birthday: f.birthday.value || null, photo: ob.photo };
  if (!save(CATS_KEY, [...localCats(), cat])) toast('This browser is not saving data, so your cats will be forgotten when the page closes.');
  $('obForm').reset();
  ob.photo = null;
  $('obPhotoPreview').replaceChildren('+');
  $('obPhotoPreview').style.backgroundImage = '';
  renderOnboard();
  return true;
}
function openOnboard() {
  hideSplash();
  $('onboard').hidden = false;
  renderOnboard();
}

async function loadData() {
  if (window.LITTER_WATCH_PREVIEW) { data = window.LITTER_WATCH_PREVIEW; return render(); }
  if (LOCAL) {
    if (!localCats().length) { openOnboard(); return; }
    data = localData();
    return render();
  }
  if (locked) return; // waiting for the password
  const custom = new URLSearchParams(location.search).get('data');
  for (const [url, demo] of [[custom || LIVE_URL, false], [SAMPLE_URL, true]]) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const opened = await openData(await res.json());
      if (!opened) return;
      data = opened;
      data.demo = demo;
      return render();
    } catch { /* try the next source */ }
  }
  if (!data) $('headline').textContent = 'Could not load any data';
}

// ---------- daily wellness score ----------
// A plain summary of three signals, scored 0-100 like a recovery score:
//   litter routine (40%): visits in the last 24 hours against the cat's usual,
//     with one visit either way allowed, and zero after a day with no visit
//   weight (40%): change against about a month earlier; 1% or less scores full, 5% scores zero
//   hydration (20%): household water on the last full day against the week before,
//     within 20% scores full, 60% off scores zero (the fountain can't tell cats apart)
// Signals without enough data are left out and the rest re-weighted.
const clamp = (x) => Math.min(1, Math.max(0, x));
// Cats who go outside may use the garden too, so a quiet litter box day is less of a signal.
const goesOutside = (cat) => /outdoor/.test(cat.environment || '');
function scoreAt(cat, end, water) {
  const seen = cat.visits.filter((v) => v.when <= end);
  const usual = seen.filter((v) => v.when > end - 8 * DAY && v.when <= end - DAY).length / 7;
  let litter = null;
  if (usual >= 0.5) {
    const last24 = seen.filter((v) => v.when > end - DAY).length;
    const quiet = goesOutside(cat) ? 0.4 : 0;
    litter = seen[0] && end - seen[0].when > DAY ? quiet : Math.max(last24 < usual ? quiet : 0, clamp(1 - Math.max(0, Math.abs(last24 - usual) - 1) / usual));
  }
  const sure = seen.filter((v) => !v.guess);
  const recent = sure.filter((v) => v.when > end - 7 * DAY).map((v) => v.weight);
  const before = sure.filter((v) => v.when > end - 35 * DAY && v.when <= end - 21 * DAY).map((v) => v.weight);
  const weight = recent.length >= 3 && before.length >= 3
    ? clamp(1 - Math.max(0, Math.abs(median(recent) / median(before) - 1) * 100 - 1) / 4) : null;
  let hydration = null;
  if (water) {
    const full = water.days.filter((d) => d.date < isoDay(new Date(end)));
    const latest = full[full.length - 1];
    const prior = full.slice(-8, -1);
    if (latest && prior.length >= 4) {
      const avg = prior.reduce((s, d) => s + d.ml, 0) / prior.length;
      if (avg > 0) hydration = clamp(1 - Math.max(0, Math.abs(latest.ml / avg - 1) - 0.2) / 0.4);
    }
  }
  const parts = { litter, weight, hydration };
  const weights = { litter: 0.4, weight: 0.4, hydration: 0.2 };
  const used = Object.keys(parts).filter((k) => parts[k] != null);
  if (!used.length) return { score: null, parts };
  const total = used.reduce((s, k) => s + weights[k], 0);
  return { score: Math.round((100 * used.reduce((s, k) => s + weights[k] * parts[k], 0)) / total), parts };
}
const zone = (score) => (score == null ? 'none' : score >= 67 ? 'green' : score >= 34 ? 'yellow' : 'red');
const ZONE_WORD = { green: 'On track', yellow: 'Some changes', red: 'Worth a look', none: 'Not enough data' };

// ---------- icons, drawn for this app ----------
// Each glyph is a list of [element, attributes] on a 24x24 grid, stroked in the current colour.
const GLYPHS = {
  paw: [['circle', { cx: 12, cy: 15.5, r: 4.2, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 6.3, cy: 10, r: 2, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 9.8, cy: 6.3, r: 2, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 14.2, cy: 6.3, r: 2, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 17.7, cy: 10, r: 2, fill: 'currentColor', stroke: 'none' }]],
  catface: [['path', { d: 'M5 9.5 6 3.5l4 3.6q2-.6 4 0l4-3.6 1 6q.8 9-7 9.5-7.8-.5-7-9.5Z' }], ['circle', { cx: 9.5, cy: 11.5, r: 0.9, fill: 'currentColor' }], ['circle', { cx: 14.5, cy: 11.5, r: 0.9, fill: 'currentColor' }], ['path', { d: 'M10 14.6q2 1.6 4 0' }]],
  flame: [['path', { d: 'M12 3c2 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4.5 3-6 .5 2 1.5 3 2.5 3-.5-3-.5-6 .5-8Z' }]],
  crown: [['path', { d: 'M4 18 5 8l4.5 4L12 6l2.5 6L19 8l1 10Z' }]],
  yarn: [['circle', { cx: 12, cy: 12, r: 8 }], ['path', { d: 'M6 8q6 3 12 1M4.5 13q7.5 2 15-1M7 18.5q5-5.5 9-13.5' }]],
  heart: [['path', { d: 'M12 20c-7-5-9-8.5-9-11.5a4.5 4.5 0 0 1 9-2 4.5 4.5 0 0 1 9 2c0 3-2 6.5-9 11.5Z' }]],
  comb: [['path', { d: 'M4 8h16v4H4ZM6 12v6M9 12v6M12 12v6M15 12v6M18 12v6' }]],
  rings: [['circle', { cx: 9, cy: 13, r: 5.5 }], ['circle', { cx: 15, cy: 13, r: 5.5 }], ['path', { d: 'M5 9 5.5 5l2.5 2.5M13 7.5 15.5 5l.5 4M11 9.5l.5-4 2 2M17.5 7.5 19 5l.5 4' }]],
  scale: [['path', { d: 'M12 4v15M7 19h10M5 7h14M5 7l-2.5 5h5ZM19 7l-2.5 5h5Z' }]],
  drop: [['path', { d: 'M12 3c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12Z' }]],
  trophy: [['path', { d: 'M8 4h8v5a4 4 0 0 1-8 0ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9.5 17h5' }]],
  cake: [['path', { d: 'M5 12h14v7H5ZM5 15.5q3.5 2 7 0t7 0M8 12V9.5M12 12V9.5M16 12V9.5' }], ['circle', { cx: 8, cy: 7.5, r: 1, fill: 'currentColor' }], ['circle', { cx: 12, cy: 7.5, r: 1, fill: 'currentColor' }], ['circle', { cx: 16, cy: 7.5, r: 1, fill: 'currentColor' }]],
  check: [['path', { d: 'M5 12.5 10 17 19 7' }]],
  play: [['path', { d: 'M8 5.5v13l10.5-6.5Z', fill: 'currentColor' }]],
  spark: [['path', { d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z', fill: 'currentColor' }]],
};
function icon(name, cls = 'icon') {
  const art = svg('svg', { viewBox: '0 0 24 24', class: cls, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  for (const [tag, attrs] of GLYPHS[name] || []) art.append(svg(tag, attrs));
  return art;
}
// A milestone medal: the glyph in a ring, coloured once earned.
function medal(name, earned = true, color = 'var(--green)') {
  const m = el('span', `medal${earned ? ' on' : ''}`);
  m.style.setProperty('--medal', earned ? color : 'var(--muted)');
  m.append(icon(name, 'medal-glyph'));
  return m;
}

// ---------- little interactions ----------
const introduced = new Set(); // cats whose ring and score have already animated in
const BOOP_KEY = 'litter-watch-boops'; // { [day]: { [cat name]: count } }
const boopsToday = (cat) => (load(BOOP_KEY, {})[isoDay(new Date())] || {})[cat.name] || 0;
const boopText = (n, cat) => (n ? `${plural(n, 'boop')} today` : `Tap ${cat.name}'s face to boop ${P(cat).him}`);
function boop(cat, box) {
  const all = load(BOOP_KEY, {});
  const today = isoDay(new Date());
  const day = (all[today] ||= {});
  day[cat.name] = (day[cat.name] || 0) + 1;
  const oldest = isoDay(new Date(Date.now() - 30 * DAY));
  for (const k of Object.keys(all)) if (k < oldest) delete all[k];
  save(BOOP_KEY, all);
  try { navigator.vibrate?.(25); } catch { /* not supported */ }
  box.classList.remove('booped');
  void box.offsetWidth; // restart the wiggle
  box.classList.add('booped');
  for (let i = 0; i < 6; i++) {
    const heart = el('i', 'heart', icon('heart', 'heart-glyph'));
    heart.style.color = ['#7B58B8', '#FF815E', '#D0B6F2', '#302338'][i % 4];
    heart.style.left = `${25 + Math.random() * 50}%`;
    heart.style.animationDelay = `${i * 0.07}s`;
    heart.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 70)}px`);
    box.append(heart);
    setTimeout(() => heart.remove(), 1600);
  }
  const counter = box.closest('.catcard')?.querySelector('.boops');
  if (counter) counter.textContent = boopText(day[cat.name], cat);
}
function countUp(node, to, suffix = '') {
  splashGone.then(() => {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 900);
      node.textContent = `${Math.round(to * (1 - (1 - t) ** 3))}${suffix}`;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function ring(score, cat, size = 128) {
  // The wellness ring drawn around the cat's own face.
  const stroke = Math.round(size * 0.075), r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const box = el('div', `ring ${zone(score)}`);
  box.style.width = box.style.height = `${size}px`;
  const art = svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' });
  art.append(svg('circle', { cx: size / 2, cy: size / 2, r, class: 'track', 'stroke-width': stroke, fill: 'none' }));
  const fill = svg('circle', {
    cx: size / 2, cy: size / 2, r, class: 'fill', 'stroke-width': stroke, fill: 'none', 'stroke-linecap': 'round',
    transform: `rotate(-90 ${size / 2} ${size / 2})`,
  });
  const final = `${(c * (score ?? 0)) / 100} ${c}`;
  if (introduced.has(cat.id)) fill.style.strokeDasharray = final;
  else {
    // First time this card appears: the ring fills up once the splash is gone.
    fill.style.strokeDasharray = `0 ${c}`;
    splashGone.then(() => requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.strokeDasharray = final; })));
  }
  art.append(fill);
  art.setAttribute('role', 'img');
  art.setAttribute('aria-label', score == null ? `${cat.name}: wellness score not available yet` : `${cat.name}: wellness score ${score} percent`);
  art.removeAttribute('aria-hidden');
  const face = avatar(cat, 'face');
  const inner = size - stroke * 2 - 10;
  face.style.width = face.style.height = `${inner}px`;
  face.removeAttribute('aria-hidden');
  face.setAttribute('role', 'button');
  face.setAttribute('tabindex', '0');
  face.setAttribute('aria-label', `Boop ${cat.name}`);
  face.addEventListener('click', () => boop(cat, box));
  face.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); boop(cat, box); } });
  box.append(art, face);
  return box;
}

// Birthdays and "gotcha days", from the Whisker pet profile when filled in.
function milestones(cat, now) {
  const start0 = new Date(now); start0.setHours(0, 0, 0, 0);
  const out = [];
  for (const [key, kind] of [['birthday', 'birthday'], ['adopted', 'gotcha']]) {
    if (!cat[key]) continue;
    const first = fromDay(cat[key]);
    const next = new Date(now.getFullYear(), first.getMonth(), first.getDate());
    if (next < start0) next.setFullYear(next.getFullYear() + 1);
    const years = next.getFullYear() - first.getFullYear();
    if (years < 1) continue;
    const days = Math.round((next - start0) / DAY);
    out.push({
      kind, date: next, days, years,
      text: kind === 'birthday' ? `${cat.name} turns ${years}` : `${plural(years, 'year')} since ${cat.name} came home`,
      now: kind === 'birthday' ? `${years - 1} years old` : `Home for ${plural(years - 1, 'year')}`,
    });
  }
  return out;
}

// ---------- your own log: play, treats, bonding, health notes ----------
const LOG_KEY = 'litter-watch-log';
const PLAY_GOAL = 15; // minutes a day
const KINDS = {
  play: { label: 'Play', group: 'play', amount: 'minutes', quick: [5, 10, 15, 20, 30] },
  brush: { label: 'Brushing', group: 'bond' },
  cuddle: { label: 'Cuddles', group: 'bond' },
  treat: { label: 'Treat', group: 'treat', amount: 'count', quick: [1, 2, 3] },
  vomit: { label: 'Hairball or vomit', group: 'health' },
  noeat: { label: "Didn't eat", group: 'health' },
  rest: { label: 'Rest', group: 'calm' },
  comfort: { label: 'Comfort', group: 'calm' },
  weigh: { label: 'Weigh-in', group: 'check', amount: 'lb' },
  litter: { label: 'Litter check', group: 'check' },
  note: { label: 'Note', group: 'note' },
};
const logItems = () => load(LOG_KEY, []);
function saveLog(items) {
  if (!save(LOG_KEY, items)) toast('This browser is not saving data, so the log will be lost when the page closes.');
  render();
}
const forCat = (entry, cat) => entry.cat === 'all' || entry.cat === cat.id || (entry.name != null && entry.name === cat.name);
function logText(e, who) {
  switch (e.kind) {
    case 'play': return `${who} played${e.minutes ? ` ${e.minutes} min` : ''}`;
    case 'brush': return `${who} got brushed`;
    case 'cuddle': return `Cuddles with ${who}`;
    case 'treat': return `${who} had ${plural(e.count || 1, 'treat')}`;
    case 'vomit': return `${who}: hairball or vomit`;
    case 'noeat': return `${who} didn't eat`;
    case 'rest': return `${who} settled for a good rest`;
    case 'comfort': return `${who}: comfort${e.note ? '' : ', a cosy spot'}`;
    case 'weigh': return `${who} weighed ${e.weightLb != null ? `${e.weightLb} lb` : 'in'}`;
    case 'litter': return `Litter check for ${who}: looked normal`;
    default: return `${who}: note`;
  }
}

// Happy Cat: a day where he played 15 minutes, got some one-on-one time, and scored 67+.
function dayGoals(cat, date, score) {
  const k = isoDay(date);
  const on = cat.logs.filter((e) => isoDay(e.when) === k);
  const play = on.filter((e) => e.kind === 'play').reduce((sum, e) => sum + (e.minutes || 0), 0);
  const bond = on.some((e) => KINDS[e.kind]?.group === 'bond');
  // Cats without a smart litter box: a quick litter check stands in for the wellness score.
  const well = cat.manual ? on.some((e) => e.kind === 'litter') : score != null && score >= 67;
  return { play, bond, well, happy: play >= PLAY_GOAL && bond && well };
}

// ---------- levels and milestones ----------
// Purr points only ever go up: they come from logged play and snuggles, Happy Cat days
// (remembered once seen) and unlocked milestones.
const PROGRESS_KEY = 'litter-watch-progress'; // { [cat name]: { happy: [days], milestones: { id: day } } }
const LEVELS = [[0, 'Kitten'], [100, 'Tabby'], [250, 'House Panther'], [500, 'Couch Lion'], [900, 'Purr Royalty'], [1500, 'Legendary Loaf']];
const MILESTONES = [
  { id: 'first-purr', icon: 'paw', color: '#9C7A45', name: 'First Purr', how: 'Log anything' },
  { id: 'happy-cat', icon: 'catface', color: '#7B58B8', name: 'Happy Cat', how: 'Hit all three goals in one day' },
  { id: 'on-a-roll', icon: 'flame', color: '#E8673F', name: 'On a Roll', how: '3 Happy Cat days in a row' },
  { id: 'happy-week', icon: 'crown', color: '#B9431F', name: 'Happy Week', how: '7 Happy Cat days in a row' },
  { id: 'zoomies', icon: 'yarn', color: '#E8673F', name: 'Zoomies Certified', how: '60 minutes of play in a week' },
  { id: 'snuggle-bug', icon: 'heart', color: '#7B58B8', name: 'Snuggle Bug', how: 'Cuddles on 5 days of a week' },
  { id: 'spa-day', icon: 'comb', color: '#7B58B8', name: 'Spa Day Regular', how: 'Brushed 3 times in a week' },
  { id: 'best-buds', icon: 'rings', color: '#302338', name: 'Best Buds', how: 'Every cat is a Happy Cat on the same day' },
  { id: 'steady-paws', icon: 'scale', color: '#7B58B8', name: 'Steady Paws', how: 'Weight steady for a month', fromData: true },
  { id: 'hydration-hero', icon: 'drop', color: '#5E74A6', name: 'Hydration Hero', how: 'A week of normal water drinking', fromData: true },
  { id: 'century-club', icon: 'trophy', color: '#9C7A45', name: 'Century Club', how: '100 litter box visits on record', fromData: true },
  { id: 'birthday-boy', icon: 'cake', color: '#E8673F', name: 'Birthday', how: 'Open the app on the birthday (add it in Care)' },
];
const levelFor = (points) => {
  let i = 0;
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1][0]) i++;
  const [floor, title] = LEVELS[i];
  const next = LEVELS[i + 1];
  return { n: i + 1, title, points, next: next ? { at: next[0], title: next[1] } : null, progress: next ? (points - floor) / (next[0] - floor) : 1 };
};
let celebrations = [];

const shownMilestones = () => (LOCAL ? MILESTONES.filter((ms) => ms.id !== 'hydration-hero' && ms.id !== 'century-club') : MILESTONES);
function milestoneChecks(cat, m) {
  const week = (e) => m.now - e.when < 7 * DAY;
  const playWeek = cat.logs.filter((e) => e.kind === 'play' && week(e)).reduce((s, e) => s + (e.minutes || 0), 0);
  const cuddleDays = new Set(cat.logs.filter((e) => e.kind === 'cuddle' && week(e)).map((e) => isoDay(e.when))).size;
  const brushes = cat.logs.filter((e) => e.kind === 'brush' && week(e)).length;
  const full = m.water ? m.water.days.filter((d) => d.date < isoDay(m.now)).slice(-7) : [];
  const steadyWater = m.water?.usual && full.length >= 7 && full.every((d) => Math.abs(d.ml / m.water.usual - 1) <= 0.2);
  return {
    'first-purr': cat.logs.length > 0,
    'happy-cat': cat.goals.happy,
    'on-a-roll': cat.streak >= 3,
    'happy-week': cat.streak >= 7,
    zoomies: playWeek >= 60,
    'snuggle-bug': cuddleDays >= 5,
    'spa-day': brushes >= 3,
    'best-buds': m.cats.length > 1 && m.cats.every((c) => c.goals.happy),
    'steady-paws': cat.weightChange != null && Math.abs(cat.weightChange) < 0.02,
    'hydration-hero': Boolean(steadyWater),
    'century-club': cat.visits.length >= 100,
    'birthday-boy': milestones(cat, m.now).some((x) => x.kind === 'birthday' && x.days === 0),
  };
}

// Remember new Happy Cat days and milestones, queue a celebration for each new one,
// and work out each cat's level. Sample data never unlocks anything that depends on it.
function updateProgress(m) {
  const all = load(PROGRESS_KEY, null);
  const firstRun = all == null;
  const progress = all || {};
  const sample = Boolean(data.demo || data.note);
  const today = isoDay(m.now);
  let changed = false;
  for (const cat of m.cats) {
    const mine = (progress[cat.name] ||= { happy: [], milestones: {} });
    if (cat.goals.happy && !sample && !mine.happy.includes(today)) {
      mine.happy.push(today);
      changed = true;
      if (!firstRun) celebrations.push({ icon: 'catface', color: '#7B58B8', title: `${cat.name} is a Happy Cat today!`, text: 'Play, connection and a steady routine today.' });
    }
    const checks = milestoneChecks(cat, m);
    for (const ms of MILESTONES) {
      if (!checks[ms.id] || mine.milestones[ms.id]) continue;
      if (sample && (ms.fromData || ms.id !== 'first-purr' && ms.id !== 'zoomies' && ms.id !== 'snuggle-bug' && ms.id !== 'spa-day')) continue;
      mine.milestones[ms.id] = today;
      changed = true;
      if (!firstRun) celebrations.push({ icon: ms.icon, color: ms.color, title: `${cat.name} unlocked ${ms.name}!`, text: ms.how });
    }
    const loggedDays = {};
    for (const e of cat.logs) {
      const d = (loggedDays[isoDay(e.when)] ||= { play: 0, bond: false });
      if (e.kind === 'play') d.play += e.minutes || 0;
      if (KINDS[e.kind]?.group === 'bond') d.bond = true;
    }
    const points = Object.values(loggedDays).reduce((s, d) => s + (d.play >= PLAY_GOAL ? 10 : d.play > 0 ? 5 : 0) + (d.bond ? 10 : 0), 0)
      + 15 * mine.happy.length + 25 * Object.keys(mine.milestones).length;
    cat.level = levelFor(points);
    cat.unlocked = mine.milestones;
    cat.checks = checks;
  }
  if (changed || firstRun) save(PROGRESS_KEY, progress);
  if (celebrations.length) setTimeout(showCelebration, 400);
}

function showCelebration() {
  const box = $('celebrate');
  if (!celebrations.length || !box.hidden) return;
  const c = celebrations.shift();
  const bits = [...Array(18)].map((_, i) => {
    const p = el('i', `confetti ${['dot', 'bar', 'paw'][i % 3]}`);
    if (i % 3 === 2) p.append(icon('paw', 'confetti-paw'));
    p.style.left = `${5 + Math.random() * 90}%`;
    p.style.animationDelay = `${Math.random() * 0.5}s`;
    p.style.color = ['#D0B6F2', '#FF815E', '#302338', '#7B58B8', '#F1C9B8'][i % 5];
    return p;
  });
  const art = c.cat ? c.cat : medal(c.icon, true, c.color);
  box.replaceChildren(...bits, el('div', 'celebrate-card', el('span', 'celebrate-icon', art), el('b', '', c.title), el('p', '', c.text), el('small', '', 'Tap to continue')));
  box.hidden = false;
  const close = () => { box.hidden = true; box.onclick = null; clearTimeout(box.timer); setTimeout(showCelebration, 250); };
  box.onclick = close;
  box.timer = setTimeout(close, 4200);
}

// ---------- Chonk Chart ----------
// Built on the 1-9 body condition score (BCS) vets use; 4-5 is ideal. A chonk check
// (three questions about ribs, waist and belly) sets the score and, with this week's
// weight, an ideal weight. After that, Litter-Robot weigh-ins move him along the chart:
// each BCS point above 5 is roughly 10% over ideal weight.
const CHONK_KEY = 'litter-watch-chonk'; // { [cat name]: { bcs, date, weight, ideal, vet } }
const CHONK_TIERS = [
  { id: 'noodle', max: 3.5, male: 'Smol Noodle', female: 'Smol Noodle', color: '#8F88B8', bcs: 'BCS 1–3', note: 'under ideal' },
  { id: 'fine', max: 5.5, male: 'A Fine Boi', female: 'A Fine Girl', other: 'A Fine Cat', color: '#7B58B8', bcs: 'BCS 4–5', note: 'ideal' },
  { id: 'chomnk', max: 6.5, male: 'He Chomnk', female: 'She Chomnk', other: 'They Chomnk', color: '#C79A5B', bcs: 'BCS 6', note: 'a little extra' },
  { id: 'heckin', max: 7.5, male: "A Heckin' Chonker", female: "A Heckin' Chonker", color: '#F0A06F', bcs: 'BCS 7', note: 'about 20% over' },
  { id: 'hefty', max: 8.5, male: 'Hefty Chonk', female: 'Hefty Chonk', color: '#FF815E', bcs: 'BCS 8', note: 'about 30% over' },
  { id: 'mega', max: 9.5, male: 'Mega Chonker', female: 'Mega Chonker', color: '#D9573A', bcs: 'BCS 9', note: 'about 40% over' },
  { id: 'lawd', max: Infinity, male: "Oh Lawd He Comin'", female: "Oh Lawd She Comin'", other: "Oh Lawd They Comin'", color: '#A8381C', bcs: 'BCS 9+', note: '50% or more over' },
];
const CHONK_QUESTIONS = [
  { name: 'ribs', q: 'Run your hands along his sides. His ribs…', options: [[3, 'Stick out, or feel very bony'], [5, 'Easy to feel under a light layer'], [7, 'Hard to feel under padding'], [9, "Can't feel them at all"]] },
  { name: 'waist', q: 'Looking down from above, his waist…', options: [[3, 'Deep hourglass, hips stick out'], [5, 'Gentle curve in behind the ribs'], [7, 'Barely there, sides fairly straight'], [9, 'Wider in the middle, round']] },
  { name: 'belly', q: 'From the side, his belly…', options: [[3, 'Tucked up tight'], [5, 'Slight tuck, little or no pouch'], [7, 'Rounded, a pouch that swings'], [9, 'Big and round, hangs low']] },
];
const chonkTier = (score) => CHONK_TIERS.find((t) => score < t.max) || CHONK_TIERS[CHONK_TIERS.length - 1];
const tierName = (tier, cat) => (cat?.gender === 'female' ? tier.female : cat?.gender === 'male' ? tier.male : tier.other || tier.male);

function chonkFor(cat) {
  const check = load(CHONK_KEY, {})[cat.name];
  if (!check) return null;
  let score = check.bcs;
  // Between checks, follow the scale: about one BCS point per 10% of ideal weight.
  if (check.ideal && cat.weightNow && cat.weightThisWeek) score = 5 + (cat.weightNow / check.ideal - 1) * 10;
  score = Math.max(1, Math.min(10, score));
  return { ...check, score, tier: chonkTier(score) };
}

// A cat silhouette that gets rounder with each tier (k = 0..6). Drawn for this app.
function chonkCat(k) {
  const rx = 22 + k * 3.4, ry = 10 + k * 2.5, cx = 50, cy = 37 + k * 0.6, ground = 63;
  const hx = cx + rx - 1, hy = cy - ry + 2 - k * 0.2, hr = 8.5 + k * 0.45;
  const art = svg('svg', { viewBox: '0 0 112 66', class: 'chonk-cat', 'aria-hidden': 'true' });
  const g = svg('g', { fill: 'currentColor' });
  const legTop = cy + ry * 0.2;
  for (const x of [cx - rx + 7, cx - rx + 15, cx + rx - 17, cx + rx - 9]) g.append(svg('rect', { x: x - 2.5, y: legTop, width: 5, height: ground - legTop, rx: 2.5 }));
  g.append(svg('ellipse', { cx, cy, rx, ry }));
  g.append(svg('circle', { cx: hx, cy: hy, r: hr }));
  g.append(svg('path', { d: `M${hx - hr * 0.85},${hy - hr * 0.35} L${hx - hr * 0.55},${hy - hr * 1.55} L${hx - hr * 0.05},${hy - hr * 0.8} Z` }));
  g.append(svg('path', { d: `M${hx + hr * 0.15},${hy - hr * 0.85} L${hx + hr * 0.65},${hy - hr * 1.6} L${hx + hr * 0.9},${hy - hr * 0.3} Z` }));
  g.append(svg('path', { d: `M${cx - rx + 3},${cy - 2} C${cx - rx - 12},${cy - 6} ${cx - rx - 10},${cy - 26} ${cx - rx - 2},${cy - 30}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 5, 'stroke-linecap': 'round' }));
  art.append(g);
  return art;
}

// ---------- model: everything the screens show, worked out once ----------
function careItems() { return load(CARE_KEY, []); }

function waterSummary(feeding, now) {
  const fountains = feeding.devices.filter((d) => d.kind === 'fountain');
  if (!fountains.length) return null;
  const ids = new Set(fountains.map((d) => d.id));
  const today = isoDay(now);
  const days = Object.entries(feeding.daily).map(([date, devs]) => ({
    date, ml: Object.entries(devs).reduce((sum, [id, t]) => sum + (ids.has(id) ? t.water_ml || 0 : 0), 0),
  }));
  const full = days.filter((d) => d.date < today);
  const prior = full.slice(-8, -1);
  const usual = prior.length >= 4 ? Math.round(prior.reduce((s, d) => s + d.ml, 0) / prior.length) : null;
  const last = full[full.length - 1];
  let change = null;
  if (usual && last) change = last.ml >= usual * 1.5 ? 'up' : last.ml <= usual * 0.6 ? 'down' : null;
  return { days, usual, last, change, todayMl: fountains.reduce((s, d) => s + (d.water_ml_today || 0), 0) };
}

function model() {
  const now = new Date();
  const today = isoDay(now);
  const fixes = load(FIX_KEY, {});
  const healthProfiles = profiles();
  const cats = data.cats.map((c, i) => {
    const p = healthProfiles[c.name] || {};
    return { ...c, birthday: p.birthday || c.birthday, adopted: p.adopted || c.adopted, color: `var(--c${i % 4})`, flags: [] };
  });
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  const visits = data.visits.map((v) => {
    const fixed = v.t in fixes;
    return { ...v, when: new Date(v.t), cat: byId[fixed ? fixes[v.t] : v.cat_id] || null, fixed, guess: !fixed && !v.confident };
  });
  const flags = [];
  const add = (cat, text) => { const f = { cat, text }; flags.push(f); if (cat) cat.flags.push(f); };

  const logs = logItems().map((e) => ({ ...e, when: new Date(e.t) })).sort((a, b) => b.when - a.when);
  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  for (const cat of cats) {
    cat.logs = logs.filter((e) => forCat(e, cat));
    cat.treatsToday = cat.logs.filter((e) => e.kind === 'treat' && isoDay(e.when) === today).reduce((sum, e) => sum + (e.count || 1), 0);
    const mine = visits.filter((v) => v.cat === cat);
    const sure = mine.filter((v) => !v.guess);
    const recent = sure.filter((v) => now - v.when < 7 * DAY).map((v) => v.weight);
    const before = sure.filter((v) => now - v.when > 21 * DAY && now - v.when < 35 * DAY).map((v) => v.weight);
    Object.assign(cat, {
      visits: mine,
      last: mine[0],
      today: mine.filter((v) => isoDay(v.when) === today).length,
      last24: mine.filter((v) => now - v.when < DAY).length,
      perDay: mine.filter((v) => v.when >= midnight - 7 * DAY && v.when < midnight).length / 7,
      weightNow: recent.length ? median(recent) : cat.typical_weight,
      weightThisWeek: recent.length > 0,
      weightBefore: before.length >= 5 ? median(before) : null,
    });
    cat.weightChange = recent.length >= 5 && cat.weightBefore ? (cat.weightNow - cat.weightBefore) / cat.weightBefore : null;
    cat.manual = mine.length === 0;
    if (cat.manual) {
      // No smart litter box: weight comes from weigh-ins logged by hand.
      cat.weighs = cat.logs.filter((e) => e.kind === 'weigh' && e.weightLb > 0);
      const wk = cat.weighs.filter((e) => now - e.when < 7 * DAY).map((e) => e.weightLb);
      const old = cat.weighs.filter((e) => now - e.when > 21 * DAY && now - e.when < 45 * DAY).map((e) => e.weightLb);
      cat.weightNow = wk.length ? median(wk) : cat.weighs[0]?.weightLb ?? cat.typical_weight ?? null;
      cat.weightThisWeek = wk.length > 0;
      cat.weightBefore = old.length ? median(old) : null;
      cat.weightChange = wk.length && old.length ? (cat.weightNow - cat.weightBefore) / cat.weightBefore : null;
    }
    cat.chonk = chonkFor(cat);
    if (cat.chonk && cat.chonk.score < 3.5) add(cat, `Looks under ${P(cat).his} ideal body condition on the Chonk Chart. Worth mentioning to your vet`);

    if (cat.last && now - cat.last.when > DAY) {
      add(cat, `No litter box visit since ${dayName(cat.last.when).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())} at ${timeFmt.format(cat.last.when)}` + (goesOutside(cat)
        ? `. ${P(cat).He} ${P(cat).he === 'they' ? 'go' : 'goes'} outside too, so this may be fine; keep an eye out, and call your vet if ${P(cat).he} ${P(cat).is === 'are' ? 'seem' : 'seems'} to be straining`
        : ''));
    }
    else if (cat.perDay >= 1 && cat.today >= Math.max(cat.perDay * 2, cat.perDay + 3)) {
      add(cat, `${cat.today} litter box visits today, about double the usual ${cat.perDay.toFixed(1)}` + (cat.gender === 'male'
        ? '. In male cats, frequent trips can mean a urinary blockage, which is an emergency: if he is straining or little comes out, call your vet now'
        : ''));
    }
    const vomits = cat.logs.filter((e) => e.kind === 'vomit' && now - e.when < 7 * DAY).length;
    if (vomits >= 2) add(cat, `${vomits} hairballs or vomits logged this week`);
    const skipped = cat.logs.find((e) => e.kind === 'noeat' && now - e.when < DAY);
    if (skipped) add(cat, `Logged as not eating ${dayName(skipped.when).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}. Cats shouldn't go a day without food; call your vet if he still isn't eating`);
    if (cat.weightChange != null && Math.abs(cat.weightChange) >= 0.05) {
      add(cat, `Weight ${cat.weightChange < 0 ? 'down' : 'up'} ${Math.abs(cat.weightChange * 100).toFixed(0)}% in about a month (${cat.weightBefore.toFixed(1)} → ${cat.weightNow.toFixed(1)} lb)`);
    }
  }

  for (const r of data.robots) {
    if (!r.online) add(null, `${r.name} is offline`);
    if (r.waste_drawer_level >= 80) add(null, `${r.name} waste drawer is ${r.waste_drawer_level}% full`);
  }
  const feeding = data.feeding;
  for (const d of feeding?.devices || []) {
    if (!d.online) add(null, `${d.name} is offline`);
    if (d.kind === 'fountain') {
      if (d.water_level != null && d.water_level <= 20) add(null, `${d.name} is down to ${d.water_level}% water`);
      if (d.filter_days != null && d.filter_days <= 0) add(null, `${d.name} filter is due for replacement`);
      if (d.cleaning_days != null && d.cleaning_days <= 0) add(null, `${d.name} is due for cleaning`);
    } else {
      if (d.food_ok === false) add(null, `${d.name} is low on food`);
      if (d.desiccant_days != null && d.desiccant_days <= 0) add(null, `${d.name} desiccant is due for replacement`);
    }
  }
  const water = feeding ? waterSummary(feeding, now) : null;
  if (water?.change) {
    const when = water.last.date === isoDay(new Date(now - DAY)) ? 'yesterday' : `on ${dayFmt.format(fromDay(water.last.date))}`;
    add(null, `Water drunk ${water.change === 'up' ? 'jumped' : 'dropped'} to ${water.last.ml} ml ${when}, against a usual ${water.usual} ml`);
  }

  for (const cat of cats) {
    cat.wellness = scoreAt(cat, now, water);
    cat.history = lastDays(now, 14).map((d) => {
      const end = new Date(d); end.setHours(23, 59, 59, 999);
      return { date: d, ...scoreAt(cat, Math.min(end, now), water) };
    });
    const days = cat.history.map((h) => dayGoals(cat, h.date, h.score));
    cat.goals = days[days.length - 1];
    if (cat.manual) {
      // Without devices the ring shows how much of today's Happy Cat goals are done.
      const pct = (g) => Math.round((100 * (Math.min(1, g.play / PLAY_GOAL) + (g.bond ? 1 : 0) + (g.well ? 1 : 0))) / 3);
      cat.history = cat.history.map((h, i) => ({ ...h, score: pct(days[i]) }));
      cat.wellness = { score: pct(cat.goals), parts: { play: Math.min(1, cat.goals.play / PLAY_GOAL), bond: cat.goals.bond ? 1 : 0, litter: cat.goals.well ? 1 : 0 } };
    }
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].happy) streak++;
      else if (i < days.length - 1) break; // today is still in progress
    }
    cat.streak = streak;
    const week = days.slice(-7);
    cat.happyWeek = week.filter((d) => d.happy).length;
  }

  const soon = isoDay(new Date(now.getTime() + 30 * DAY));
  const reminders = careItems().filter((x) => x.type === 'reminder').sort((a, b) => a.date.localeCompare(b.date));
  const care = { reminders, upcoming: reminders.filter((x) => x.date > today && x.date <= soon) };
  for (const cat of cats) {
    const due = clinicDue(cat);
    const pastDue = due && due.open ? due.items.filter((d) => d.date < today) : [];
    if (pastDue.length) {
      const first = pastDue.reduce((a, b) => (a.date < b.date ? a : b));
      const items = pastDue.map((d) => d.item);
      const what = items.length > 2 ? `${items.slice(0, 2).join(', ')} and ${plural(items.length - 2, 'more item')}` : items.join(' and ');
      add(cat, `${(due.reminder.clinic || 'The clinic').replace(/ Animal Hospital$/, '')} listed ${what} as due from ${fmtDay(first.date)} (${fmtDay(due.reminder.date)} reminder). No visit since is on record`);
    }
  }
  for (const item of reminders.filter((x) => x.date <= today)) {
    add(byId[item.cat] || null, item.date === today ? `${item.text} is due today` : `${item.text} was due ${dateFmt.format(fromDay(item.date))}`);
  }
  return { now, cats, byId, visits, flags, water, care, logs };
}

// ---------- shared pieces ----------
function avatar(cat, size = '') {
  const photo = photoFor(cat);
  const a = el('span', `avatar ${size}${photo ? ' photo' : ''}`);
  if (photo) { const img = el('img'); img.src = photo; img.alt = ''; a.append(img); }
  else a.append((cat.name || '?').trim()[0].toUpperCase());
  a.style.setProperty('--cat', cat.color);
  a.setAttribute('aria-hidden', 'true');
  return a;
}
function stats(rows) {
  return el('dl', 'stats', ...rows.map(([k, v, small]) => el('div', '', el('dt', '', k), el('dd', '', v, small ? el('small', '', small) : null))));
}
function trendWord(cat) {
  if (cat.weightChange == null) return cat.weightThisWeek ? 'this week' : 'typical';
  const pct = Math.abs(cat.weightChange * 100);
  return pct < 2 ? 'steady' : `${cat.weightChange < 0 ? '↓' : '↑'} ${pct.toFixed(0)}%/mo`;
}
function weightSentence(cat) {
  if (!cat.weightNow) return cat.manual ? 'Log a weigh-in to start the chart. A kitchen or bathroom scale works: weigh yourself holding the cat, then subtract your own weight.' : 'Not enough weigh-ins yet.';
  if (!cat.weightThisWeek) return `Typically ${cat.weightNow.toFixed(1)} lb. No confident weigh-in this week.`;
  const base = `${cat.weightNow.toFixed(1)} lb this week`;
  if (cat.weightChange == null) return `${base}.`;
  const pct = Math.abs(cat.weightChange * 100);
  if (pct < 2) return `${base}, steady over the past month.`;
  return `${base}, ${cat.weightChange < 0 ? 'down' : 'up'} ${pct.toFixed(0)}% from ${cat.weightBefore.toFixed(1)} lb a month ago.`;
}

// ---------- screens ----------
function render() {
  if (!data) return;
  const m = model();
  updateProgress(m);
  if (!m.byId[view.cat]) view.cat = m.cats[0]?.id ?? null;
  renderHeader(m);
  renderToday(m);
  renderTrends(m);
  renderCare(m);
  renderDevices(m);
  renderAsk(m);
  for (const tab of TABS) {
    $(`tab-${tab}`).hidden = view.tab !== tab;
    const b = document.querySelector(`[data-tab="${tab}"]`);
    if (view.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('fab').hidden = view.tab === 'ask';
  $('lockDevice').hidden = !(sessionUnlock || load(UNLOCK_KEY, null));
  $('badge').hidden = !m.flags.length;
  $('badge').textContent = m.flags.length;
}

const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`);

// What the data can't see right now, said plainly.
function gapsFor(m) {
  if (LOCAL || data.demo || data.note) return '';
  const gaps = [];
  const late = Object.entries(data.sources || {}).filter(([, at]) => (m.now - new Date(at)) / 60000 > STALE_MINUTES).map(([k]) => (k === 'whisker' ? 'Litter-Robot' : 'feeders and fountain'));
  if (late.length) gaps.push(`No fresh data from the ${late.join(' or ')}.`);
  if (!data.feeding) gaps.push('Meals and water are not connected, so they are not part of these reads.');
  return gaps.join(' ');
}

// Each cat's daily read: what was observed, where it came from, and anything worth a look.
function dailyRead(cat, m) {
  const today = isoDay(m.now);
  const lines = [];
  let source;
  if (cat.manual) {
    const logged = cat.logs.filter((e) => isoDay(e.when) === today);
    const play = logged.filter((e) => e.kind === 'play').reduce((t, e) => t + (e.minutes || 0), 0);
    const bits = [play ? `${play} minutes of play` : null, logged.some((e) => KINDS[e.kind]?.group === 'bond') ? 'some one-on-one time' : null,
      logged.some((e) => e.kind === 'litter') ? 'a litter check' : null, logged.some((e) => KINDS[e.kind]?.group === 'calm') ? 'rest' : null].filter(Boolean);
    lines.push(bits.length ? `You logged ${joinNames(bits).replace(' & ', ' and ')} today.` : 'Nothing logged yet today.');
    if (cat.weighs?.[0]) lines.push(`Last weigh-in ${cat.weighs[0].weightLb} lb, ${dayName(cat.weighs[0].when).toLowerCase()}.`);
    source = 'From your log';
  } else {
    if (!cat.visits.length) lines.push('No litter box visits on record yet.');
    else if (cat.last && m.now - cat.last.when > DAY) lines.push(`No litter box visit recorded since ${dayName(cat.last.when).toLowerCase()} at ${timeFmt.format(cat.last.when)}.`);
    else {
      const usual = cat.perDay;
      const n = cat.today;
      const pace = usual * Math.min(1, (m.now - new Date(today + 'T00:00:00')) / DAY + 0.15);
      // Say what was observed; only call it unusual when it clearly is.
      lines.push(n >= Math.max(usual * 2, usual + 3) ? `More litter box visits than usual today: ${n}, usually about ${usual.toFixed(1)} a day.`
        : n === 0 && pace >= 2 ? `No litter box visits yet today; usually about ${usual.toFixed(1)} a day.`
          : `${plural(n, 'litter box visit')} so far today, usually about ${usual.toFixed(1)} a day.`);
    }
    if (cat.weightNow && cat.weightThisWeek) {
      const pct = cat.weightChange == null ? null : cat.weightChange * 100;
      lines.push(pct != null && Math.abs(pct) >= 2 ? `Weight ${pct < 0 ? 'down' : 'up'} ${Math.abs(pct).toFixed(0)}% over about a month, ${cat.weightNow.toFixed(1)} lb this week.` : `Weight steady at ${cat.weightNow.toFixed(1)} lb.`);
    }
    const guesses = cat.visits.filter((v) => v.guess && m.now - v.when < DAY).length;
    source = `From the Litter-Robot${guesses ? `. ${plural(guesses, 'visit')} today matched by weight alone` : ''}`;
  }
  const latestLog = cat.logs.find((e) => e.note && m.now - e.when < 3 * DAY);
  return { lines, source, watch: cat.flags[0]?.text || null, noted: latestLog ? latestLog.note : null };
}

// One small, attainable next step, with an easy way to record how it went.
function nextStep(m) {
  const today = isoDay(m.now);
  for (const cat of m.cats) {
    const due = clinicDue(cat);
    if (due && due.open && due.items.some((d) => d.date < today)) {
      return { cat, title: `Book ${cat.name}'s overdue checkup`, text: `${due.reminder.clinic ? due.reminder.clinic.replace(/ Animal Hospital$/, '') : 'The clinic'} listed it as due. Add the visit in Care once it's done.`, action: 'Open Care →', go: () => { view.cat = cat.id; go('care'); } };
    }
  }
  for (const cat of m.cats) {
    const g = cat.goals || {};
    const noted = dailyRead(cat, m).noted;
    if ((g.play || 0) < PLAY_GOAL) {
      return { cat, title: `Try a short wand session with ${cat.name}`, text: noted ? `You noted: "${noted}".` : 'Five to ten minutes before a meal suits most cats.', action: 'Log how it went →', kind: 'play' };
    }
    if (!g.bond) return { cat, title: `Some quiet one-on-one time with ${cat.name}`, text: 'A lap session or a gentle brush both count.', action: 'Log how it went →', kind: 'cuddle' };
    if (cat.manual && !g.well) return { cat, title: `A quick look at ${cat.name}'s litter box`, text: 'Normal amount, shape and colour is what you are looking for.', action: 'Log it →', kind: 'litter' };
    if (cat.manual && !(cat.weighs || []).some((e) => m.now - e.when < 14 * DAY)) return { cat, title: `Weigh ${cat.name} this week`, text: 'Weigh yourself holding them, then subtract your own weight.', action: 'Log a weigh-in →', kind: 'weigh' };
  }
  const cat = m.cats[0];
  return cat ? { cat, title: 'Room for rest', text: "Today's goals are done. A warm, quiet spot is a good next thing.", action: 'Log rest →', kind: 'rest' } : null;
}

function storyFor(m, names) {
  const today = m.cats.flatMap((c) => milestones(c, m.now)).filter((x) => x.days === 0).map((x) => `${x.text} today!`);
  const since = m.now - DAY;
  const visits = m.visits.filter((v) => v.when >= since).length;
  const meals = new Set((data.feeding?.meals || []).filter((meal) => new Date(meal.t) >= since).map((meal) => meal.t.slice(0, 16))).size;
  const counts = [plural(visits, 'litter box visit'), meals ? plural(meals, 'meal') : null].filter(Boolean).join(' and ');
  if (m.flags.length) {
    const first = m.flags[0];
    const rest = m.flags.length > 1 ? ` Plus ${plural(m.flags.length - 1, 'other thing')} below.` : '';
    return [...today, `${first.cat ? `${first.cat.name}: ` : ''}${first.text}.${rest}`].join(' ');
  }
  if (LOCAL) {
    const logged = m.logs.filter((e) => m.now - e.when < DAY);
    const play = logged.filter((e) => e.kind === 'play').reduce((t, e) => t + (e.minutes || 0), 0);
    const happy = m.cats.filter((c) => c.goals?.happy).map((c) => c.name);
    if (!logged.length) return [...today, `Nothing logged yet today. Tap Log after playtime, cuddles, a weigh-in or a litter check.`].join(' ');
    return [...today, `${plural(logged.length, 'thing')} logged in the last day${play ? `, including ${play} minutes of play` : ''}.`, happy.length ? `${joinNames(happy)} ${happy.length > 1 ? 'are Happy Cats' : 'is a Happy Cat'} today.` : ''].filter(Boolean).join(' ');
  }
  const one = m.cats.length === 1 ? P(m.cats[0]) : null;
  return [...today, `${one ? `${one.He} ${one.is}` : "They're"} eating, drinking and using the litter box like ${one ? one.himself : 'themselves'}. ${counts} in the last day.`].join(' ');
}

function renderHeader(m) {
  const h = m.now.getHours();
  const names = joinNames(m.cats.map((c) => c.name));
  document.title = names ? `${names} · Loaf` : 'Loaf';
  $('greeting').textContent = h < 5 ? 'Late night check-in' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const flaggedCats = new Set(m.flags.map((f) => f.cat));
  const n = m.flags.length;
  $('headline').textContent = m.cats.length === 1 ? `How is ${m.cats[0].name} doing?` : `How are ${crew(m.cats).the} doing?`;
  $('story').textContent = gapsFor(m);
  const hero = $('hero');
  const heroPhoto = LOCAL ? m.cats.map(photoFor).find(Boolean) : HERO_PHOTO;
  hero.classList.toggle('nophoto', !heroPhoto);
  $('heroImg').hidden = !heroPhoto;
  if (heroPhoto && $('heroImg').getAttribute('src') !== heroPhoto) { $('heroImg').src = heroPhoto; $('heroImg').alt = names; }
  $('updated').textContent = `Updated ${ago(new Date(data.updated))}`;

  const sourceNames = { whisker: 'Litter-Robot', petlibro: 'feeders and fountain' };
  const late = Object.entries(data.sources || { whisker: data.updated })
    .filter(([, at]) => (m.now - new Date(at)) / 60000 > STALE_MINUTES)
    .map(([key, at]) => `${sourceNames[key] || key} (last update ${dayName(new Date(at))}, ${timeFmt.format(new Date(at))})`);
  const sample = data.note || data.demo;
  if (sample) $('updated').textContent = 'Sample numbers until the devices are connected';
  if (LOCAL) $('updated').textContent = 'Saved on this phone only';
  const banner = $('banner');
  banner.hidden = sample || !late.length;
  banner.textContent = `Out of date: ${late.join('; ')}.`;
}

function meter(label, value, detail) {
  const row = el('div', 'meter', el('span', 'meter-k', label), el('span', 'meter-v', detail));
  const bar = el('span', 'meter-bar', el('i'));
  bar.firstChild.style.width = value == null ? '0' : `${Math.max(4, Math.round(value * 100))}%`;
  bar.classList.add(value == null ? 'none' : zone(value * 100));
  row.append(bar);
  return row;
}
const MANUAL_WORD = (s) => (s >= 100 ? 'Happy Cat' : s >= 67 ? 'Almost there' : s > 0 ? 'Getting there' : 'Ready to play');
function catCard(cat, m) {
  const w = cat.wellness;
  const z = cat.manual ? (w.score >= 100 ? 'green' : w.score > 0 ? 'yellow' : 'none') : zone(w.score);
  const notes = milestones(cat, m.now).map((x) => (x.days === 0 ? `Today: ${x.text}!` : x.days <= 60 ? `${x.text} in ${plural(x.days, 'day')}` : x.now));
  const card = el('article', `catcard ${z}`,
    el('div', 'catcard-head', ring(w.score, cat),
      el('div', 'who',
        el('span', 'catname', cat.name),
        cat.breed || cat.environment ? el('span', 'breed', [cat.breed, cat.environment].filter(Boolean).join(' · ')) : null,
        el('span', 'score', el('b', 'scorenum', w.score == null ? '–' : `${w.score}%`), el('span', '', cat.manual ? 'Today' : 'Routine')),
        el('span', `zoneword ${z}`, cat.manual ? MANUAL_WORD(w.score) : ZONE_WORD[z]),
        notes.length ? el('span', 'milestone', notes.join(' · ')) : null)),
    cat.manual ? null : el('div', 'meters',
      meter('Litter routine', w.parts.litter, `${cat.last24} vs ${cat.perDay.toFixed(1)} usual`),
      meter('Weight', w.parts.weight, cat.weightNow ? `${cat.weightNow.toFixed(1)} lb · ${trendWord(cat)}` : 'no weigh-ins yet'),
      meter('Hydration', w.parts.hydration, m.water ? 'shared fountain' : 'no fountain data'),
      el('p', 'provenance', `From the Litter-Robot${m.water ? ' and the shared fountain' : ''}${cat.visits.some((v) => v.guess && m.now - v.when < 7 * DAY) ? '. Some visits this week were matched to him by weight alone' : ''}.`.replace(' to him ', ` to ${P(cat).him} `))),
    cat.manual
      ? stats([
        ['Logged today', cat.logs.filter((e) => isoDay(e.when) === isoDay(m.now)).length, 'entries'],
        ['Weight', cat.weightNow ? `${cat.weightNow.toFixed(1)} lb` : '–', cat.weighs?.[0] ? `weighed ${dayName(cat.weighs[0].when).toLowerCase()}` : 'log a weigh-in'],
        ['Last vet visit', lastVisits(cat).latest?.date ? fmtDay(lastVisits(cat).latest.date) : '–', 'from Care'],
      ])
      : stats([
        ['Last visit', cat.last ? ago(cat.last.when, true) : '–', cat.last ? `${timeFmt.format(cat.last.when)}${cat.last.guess ? ' · best guess' : ''}` : ''],
        ['Visits today', cat.today, `usual ${cat.perDay.toFixed(1)}`],
        ['Weight', cat.weightNow ? `${cat.weightNow.toFixed(1)} lb` : '–', trendWord(cat)],
      ]),
  );
  card.style.setProperty('--cat', cat.color);
  if (!introduced.has(cat.id) && w.score != null) {
    const num = card.querySelector('.scorenum');
    num.textContent = '0%';
    countUp(num, w.score, '%');
  }
  const g = cat.goals;
  const goal = (label, done, text) => el('span', `goal${done ? ' done' : ''}`, el('i', '', done ? icon('check') : ''), el('span', '', label), el('small', '', text));
  const lv = cat.level;
  const bar = el('span', 'lvbar', el('i'));
  bar.firstChild.style.width = `${Math.round(lv.progress * 100)}%`;
  {
    const tier = cat.chonk?.tier;
    const chip = button('chonkchip', '', () => (tier ? (view.cat = cat.id, go('trends'), setTimeout(() => $('chonkTitle').scrollIntoView({ block: 'start', behavior: 'smooth' }), 60)) : openChonk(cat)));
    chip.style.setProperty('--tier', tier ? tier.color : 'var(--muted)');
    chip.append(chonkCat(tier ? CHONK_TIERS.indexOf(tier) : 1), tier ? tierName(tier, cat) : 'Chonk check?');
    chip.title = tier ? 'See the Chonk Chart' : `Do ${cat.name}'s chonk check`;
    card.querySelector('.who').append(chip);
  }
  card.querySelector('.who').append(el('span', 'level', el('b', '', `Lv ${lv.n} · ${lv.title}`), bar,
    el('small', '', lv.next ? `${lv.next.at - lv.points} purr points to ${lv.next.title}` : `${lv.points} purr points`)));
  card.append(el('div', `happy${g.happy ? ' won' : ''}`,
    el('div', 'happy-head',
      el('span', 'happy-title', g.happy ? `${cat.name} is a Happy Cat today` : 'Happy Cat goals'),
      cat.streak ? el('span', 'streak', `${plural(cat.streak, 'day')} streak`) : el('span', 'streak dim', `${cat.happyWeek}/7 this week`)),
    el('div', 'goals',
      goal('Play', g.play >= PLAY_GOAL, `${Math.min(g.play, PLAY_GOAL)}/${PLAY_GOAL} min`),
      goal('Connection', g.bond, g.bond ? 'done' : 'cuddle or brush'),
      cat.manual ? goal('Litter check', g.well, g.well ? 'looked normal' : 'quick look') : goal('Routine', g.well, cat.wellness.score == null ? 'not enough data' : `on track: ${cat.wellness.score}%`)),
    cat.treatsToday ? el('p', 'treatnote', `${plural(cat.treatsToday, 'treat')} today${cat.treatsToday > 5 ? `. That is plenty: treats should stay under about a tenth of ${P(cat).his} food` : ''}`) : null,
    el('div', 'quicklog',
      (() => { const b = button('mini play-btn', '', () => openPlay(cat.id)); b.append(icon('play'), 'Play mode'); return b; })(),
      button('mini', '+ Play', () => openLog(cat.id, 'play')),
      button('mini', '+ Cuddles', () => openLog(cat.id, 'cuddle')),
      button('mini', '+ Treat', () => openLog(cat.id, 'treat')),
      cat.manual ? button('mini', '+ Litter check', () => openLog(cat.id, 'litter')) : null,
      cat.manual ? button('mini', '+ Weigh-in', () => openLog(cat.id, 'weigh')) : null,
      button('mini', '+ More', () => openLog(cat.id)))));
  card.querySelector('.who').append(el('span', 'boops', boopText(boopsToday(cat), cat)));
  {
    // Health at a glance, from the records on this device.
    const { latest, exact } = lastVisits(cat);
    const due = clinicDue(cat);
    const today = isoDay(m.now);
    const pastDue = due && due.open ? due.items.filter((d) => d.date < today) : [];
    if (latest || pastDue.length) {
      const visit = latest ? (latest.date ? fmtDay(latest.date) : (latest.knownBy ? `by ${fmtDay(latest.knownBy)}, exact date unknown` : 'date unknown')) : null;
      const line = button('healthline', '', () => { view.cat = cat.id; go('care'); });
      line.append(el('span', 'hl-k', 'Last vet visit'), el('span', 'hl-v', visit || 'none on record'));
      if (pastDue.length) line.append(el('span', 'tag', 'Checkup past due'));
      line.title = exact && latest && !latest.date ? `Latest exactly dated visit: ${fmtDay(exact.date)}` : `Open ${P(cat).his} health record`;
      card.append(line);
    }
  }
  if (cat.flags.length) card.append(el('ul', 'catflags', ...cat.flags.map((f) => el('li', '', f.text))));
  card.append(button('link', `${cat.name}'s trends →`, () => { view.cat = cat.id; go('trends'); }));
  introduced.add(cat.id);
  return card;
}

function tile(label, value, sub, warn) {
  const t = button(`tile${warn ? ' warn' : ''}`, '', () => go('devices'));
  t.replaceChildren(el('span', 'k', label), el('span', 'v', value), el('span', 's', sub));
  return t;
}

function renderToday(m) {
  $('reads').replaceChildren(...m.cats.map((cat) => {
    const r = dailyRead(cat, m);
    return el('article', 'read', avatar(cat, 'sm'), el('div', '', el('b', '', cat.name), ...r.lines.map((t) => el('p', '', t)),
      r.watch ? el('span', 'watch', 'Worth a look') : null, r.watch ? el('p', '', r.watch + '.') : null,
      el('p', 'source', r.source + '.')));
  }), ...(data.feeding && m.water ? [el('article', 'read household', el('div', '', el('b', '', 'Household'),
    el('p', '', `${plural(new Set((data.feeding.meals || []).filter((x) => isoDay(new Date(x.t)) === isoDay(m.now)).map((x) => x.t.slice(0, 16))).size, 'meal')} served and ${m.water.todayMl} ml of water so far today${m.water.usual ? `, against a usual ${m.water.usual} ml a day` : ''}.`),
    el('p', 'source', "From the feeders and fountain. They can't tell which cat ate or drank.")))] : []));
  const step = nextStep(m);
  $('nextStep').hidden = !step;
  if (step) {
    const act = button('link', step.action, step.go || (() => openLog(step.cat.id, step.kind)));
    $('nextStep').replaceChildren(el('b', '', step.title), el('p', '', step.text), act);
  }
  const note = data.ai;
  $('aiNote').hidden = !note?.text;
  if (note?.text) {
    $('aiDate').textContent = note.date === isoDay(m.now) ? 'today' : dayFmt.format(fromDay(note.date));
    $('aiText').textContent = note.text;
  }
  $('catCards').replaceChildren(...m.cats.map((c) => catCard(c, m)));

  const tiles = [];
  if (m.water) tiles.push(tile('Water today', `${m.water.todayMl} ml`, m.water.usual ? `usual ${m.water.usual} ml` : 'whole household', m.water.change));
  const feeders = (data.feeding?.devices || []).filter((d) => d.kind === 'feeder');
  if (feeders.length) {
    const low = feeders.filter((d) => d.food_ok === false);
    const upcoming = feeders.flatMap((d) => scheduleFor(d, data.feeding.meals || [], m.now)).filter((slot) => !slot.past && !slot.skipped).sort((a, b) => a.at - b.at)[0];
    tiles.push(tile('Meals today', feeders.reduce((s, d) => s + (d.meals_today || 0), 0),
      low.length ? `${low.length} feeder${low.length > 1 ? 's' : ''} low` : upcoming ? `next at ${timeFmt.format(upcoming.at)}` : 'food levels OK', low.length));
  }
  for (const r of data.robots) tiles.push(tile('Litter box', r.online ? r.status : 'Offline', `drawer ${r.waste_drawer_level}% full`, !r.online || r.waste_drawer_level >= 80));
  $('homeTiles').replaceChildren(...tiles);

  $('alerts').replaceChildren(...(m.flags.length
    ? m.flags.map((f) => el('li', 'alert', f.cat ? avatar(f.cat, 'sm') : el('span', 'avatar sm home', '!'), el('span', '', f.cat ? el('b', '', `${f.cat.name}: `) : null, f.text)))
    : [el('li', 'allclear', 'Nothing to worry about. Go give them a chin scratch.')]));

  const since = m.now - DAY;
  const deviceName = Object.fromEntries((data.feeding?.devices || []).map((d) => [d.id, d.name]));
  const events = [
    ...m.logs.filter((e) => e.when >= since).map((e) => {
      const who = m.byId[e.cat];
      return { when: e.when, cats: who ? [who] : m.cats, color: 'var(--green)', text: logText(e, who ? who.name : crew().both), detail: e.note || 'you logged this' };
    }),
    ...m.visits.filter((v) => v.when >= since).map((v) => ({
      when: v.when, cats: v.cat ? [v.cat] : null, color: v.cat ? v.cat.color : 'var(--unknown)',
      text: v.cat ? `${v.cat.name} visited the litter box` : 'Litter box visit, cat unknown',
      detail: `${v.weight.toFixed(1)} lb${v.guess && v.cat ? ' · best guess' : ''}`,
    })),
    ...Object.values((data.feeding?.meals || []).filter((meal) => new Date(meal.t) >= since).reduce((groups, meal) => {
      (groups[meal.t.slice(0, 16)] ||= []).push(meal);
      return groups;
    }, {})).map((group) => {
      const names = group.map((meal) => deviceName[meal.device] || 'Feeder');
      const portions = new Set(group.map((meal) => meal.portions));
      const amount = portions.size === 1 && group[0].portions != null ? plural(group[0].portions, 'portion') + (group.length > 1 ? ' each' : '') : 'a meal';
      return {
        when: new Date(group[0].t), color: 'var(--food)',
        text: `Mealtime: ${amount}`,
        detail: [names.join(' and '), ...group.map((meal) => meal.cat).filter(Boolean)].join(' · '),
      };
    }),
  ].sort((a, b) => b.when - a.when);
  const showAll = view.allEvents || events.length <= 8;
  $('moreEvents').hidden = showAll;
  $('moreEvents').textContent = `Show all ${events.length}`;
  $('timeline').replaceChildren(...(events.length ? events.slice(0, showAll ? undefined : 6).map((e) => {
    let lead;
    if (e.cats) lead = el('span', 'faces', ...e.cats.map((c) => avatar(c, 'xs')));
    else { lead = el('i', 'dot'); lead.style.background = e.color; }
    return el('li', 'row', el('span', 't', timeFmt.format(e.when)), lead, el('span', 'what', e.text, e.detail ? el('span', 'detail', e.detail) : null));
  }) : [el('li', 'empty', 'Nothing recorded in the last 24 hours.')]));

  const coming = [
    ...m.care.upcoming.map((item) => ({ date: fromDay(item.date), text: item.text, detail: m.byId[item.cat]?.name || item.name || crew().both })),
    ...m.cats.flatMap((c) => milestones(c, m.now)).filter((x) => x.days > 0 && x.days <= 30).map((x) => ({ date: x.date, text: x.text, detail: x.kind === 'birthday' ? 'Birthday' : 'Gotcha day', special: true })),
  ].sort((a, b) => a.date - b.date);
  $('upcoming').replaceChildren(...(coming.length
    ? coming.slice(0, 5).map((item) => el('div', `row${item.special ? ' special' : ''}`, el('span', 't wide', monthDay.format(item.date)), el('span', 'what', item.text, el('span', 'detail', item.detail))))
    : [el('p', 'empty', 'No reminders in the next 30 days. ', button('inline', 'Add one', () => go('care')))]));
}

function lineChart(box, points, color) {
  if (points.length < 2) { box.replaceChildren(el('p', 'empty', 'Not enough weigh-ins yet.')); return; }
  const W = Math.max(260, Math.min(848, document.querySelector('main').clientWidth) - 34);
  const H = 170, L = 38, R = 12, T = 10, B = 22;
  const ws = points.map((p) => p.w);
  let lo = Math.floor(Math.min(...ws) * 2) / 2;
  let hi = Math.ceil(Math.max(...ws) * 2) / 2;
  if (hi - lo < 1.5) { lo = Math.floor(((lo + hi) / 2 - 0.75) * 2) / 2; hi = Math.max(hi, lo + 1.5); }
  const t0 = points[0].date.getTime(), t1 = points[points.length - 1].date.getTime();
  const x = (d) => L + ((d - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (w) => T + (1 - (w - lo) / (hi - lo)) * (H - T - B);
  const chart = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Daily weight' });
  chart.style.color = color;
  for (const v of [lo, (lo + hi) / 2, hi]) {
    chart.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }));
    const label = svg('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' });
    label.textContent = v.toFixed(1);
    chart.append(label);
  }
  const line = points.map((p) => `${x(p.date).toFixed(1)},${y(p.w).toFixed(1)}`).join(' ');
  chart.append(svg('polygon', { points: `${L},${H - B} ${line} ${W - R},${H - B}`, fill: 'currentColor', opacity: 0.1 }));
  chart.append(svg('polyline', { points: line, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const last = points[points.length - 1];
  chart.append(svg('circle', { cx: x(last.date), cy: y(last.w), r: 4.5, fill: 'currentColor' }));
  for (const [p, anchor] of [[points[0], 'start'], [last, 'end']]) {
    const t = svg('text', { x: x(p.date), y: H - 5, 'text-anchor': anchor });
    t.textContent = monthDay.format(p.date);
    chart.append(t);
  }
  // Drag or hover to read any day's weight.
  const cursor = svg('g', { class: 'scrub', visibility: 'hidden' });
  const vline = svg('line', { y1: T, y2: H - B, class: 'scrub-line' });
  const dot = svg('circle', { r: 5.5, fill: 'currentColor', class: 'scrub-dot' });
  const tag = svg('text', { y: T + 12, class: 'scrub-text' });
  cursor.append(vline, dot, tag);
  chart.append(cursor);
  chart.style.touchAction = 'pan-y';
  const show = (e) => {
    const rect = chart.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const p = points.reduce((best, q) => (Math.abs(x(q.date) - px) < Math.abs(x(best.date) - px) ? q : best));
    const cx = x(p.date);
    vline.setAttribute('x1', cx); vline.setAttribute('x2', cx);
    dot.setAttribute('cx', cx); dot.setAttribute('cy', y(p.w));
    tag.textContent = `${monthDay.format(p.date)} · ${p.w.toFixed(1)} lb`;
    tag.setAttribute('x', cx > W / 2 ? cx - 8 : cx + 8);
    tag.setAttribute('text-anchor', cx > W / 2 ? 'end' : 'start');
    cursor.setAttribute('visibility', 'visible');
  };
  chart.addEventListener('pointerdown', show);
  chart.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) show(e); });
  chart.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') cursor.setAttribute('visibility', 'hidden'); });
  box.replaceChildren(chart);
}

function bars(box, rows, fixedMax) {
  const max = fixedMax || Math.max(1, ...rows.map((r) => r.parts.reduce((s, p) => s + p.n, 0)));
  box.replaceChildren(...rows.map((r) => {
    const total = r.parts.reduce((s, p) => s + p.n, 0);
    const stack = el('div', 'stack');
    for (const p of r.parts) {
      if (!p.n) continue;
      const i = el('i', p.faded ? 'faded' : '');
      i.style.height = `${(p.n / max) * 100}%`;
      i.style.background = p.color;
      stack.append(i);
    }
    const col = el('div', 'day', el('b', '', total || ''), stack, el('span', '', r.label));
    col.dataset.tip = r.tip || `${r.label}: ${total}`;
    col.tabIndex = 0;
    const pick = () => {
      const was = col.classList.contains('active');
      box.querySelectorAll('.day.active').forEach((d) => d.classList.remove('active'));
      if (!was) col.classList.add('active');
    };
    col.addEventListener('click', pick);
    col.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    return col;
  }));
}

function renderTrends(m) {
  const cat = m.byId[view.cat];
  $('trendCats').replaceChildren(...m.cats.map((c) => {
    const b = button('', '', () => { view.cat = c.id; render(); });
    b.append(avatar(c, 'sm'), c.name);
    b.setAttribute('aria-pressed', String(c === cat));
    return b;
  }));
  if (cat) {
    const byDay = {};
    for (const v of cat.visits) if (!v.guess && m.now - v.when < 60 * DAY) (byDay[isoDay(v.when)] ||= []).push(v.weight);
    for (const e of cat.weighs || []) if (m.now - e.when < 180 * DAY) (byDay[isoDay(e.when)] ||= []).push(e.weightLb);
    const points = Object.entries(byDay).map(([k, ws]) => ({ date: fromDay(k), w: median(ws) })).sort((a, b) => a.date - b.date);
    $('badgeTitle').textContent = `${cat.name}'s milestones`;
    const earned = shownMilestones().filter((ms) => cat.unlocked[ms.id]).length;
    const lv = cat.level;
    $('badgeSummary').textContent = `Level ${lv.n}, ${lv.title}: ${lv.points} purr points${lv.next ? `, ${lv.next.at - lv.points} to ${lv.next.title}` : ''}. ${earned} of ${shownMilestones().length} milestones unlocked. ${cat.streak ? `${plural(cat.streak, 'day')} Happy Cat streak.` : `${cat.happyWeek} Happy Cat ${cat.happyWeek === 1 ? 'day' : 'days'} this week.`}`;
    $('badges').replaceChildren(...shownMilestones().map((ms) => {
      const on = cat.unlocked[ms.id];
      return el('div', `badge-card${on ? ' earned' : ''}`, medal(ms.icon, Boolean(on), ms.color), el('b', '', ms.name),
        el('small', '', on ? `Unlocked ${dayName(fromDay(on)).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}` : ms.how));
    }));
    renderChonk(cat);
    $('scoreTitle').textContent = cat.manual ? `${cat.name}'s Happy Cat days` : `${cat.name}'s routine`;
    const scored = cat.history.filter((h) => h.score != null);
    $('scoreSummary').textContent = cat.manual
      ? `How much of each day's goals were met: ${PLAY_GOAL} minutes of play, snuggles, and a litter check. ${cat.happyWeek} Happy Cat ${cat.happyWeek === 1 ? 'day' : 'days'} this week.`
      : scored.length
      ? `${cat.wellness.score ?? '–'}% today, ${Math.round(scored.reduce((s, h) => s + h.score, 0) / scored.length)}% average over two weeks.`
      : 'Not enough data yet.';
    bars($('scoreChart'), cat.history.map((h) => ({ label: shortDate(h.date), tip: `${monthDay.format(h.date)}: ${h.score == null ? 'no score' : `${h.score}%`}`, parts: [{ n: h.score ?? 0, color: `var(--${zone(h.score)})` }] })), 100);
    $('weightTitle').textContent = `${cat.name}'s weight`;
    $('weightSummary').textContent = weightSentence(cat);
    lineChart($('weightChart'), points, cat.color);

    $('visitTitle').closest('.panel').hidden = cat.manual;
    $('scoreChart').parentElement.querySelector('.tiny').hidden = cat.manual;
    $('visitTitle').textContent = `${cat.name}'s litter box visits`;
    $('visitSummary').textContent = `About ${cat.perDay.toFixed(1)} a day over the past week. Lighter bars are best guesses.`;
    bars($('visitChart'), lastDays(m.now, 14).map((d) => {
      const on = cat.visits.filter((v) => isoDay(v.when) === isoDay(d));
      const guesses = on.filter((v) => v.guess).length;
      return { label: shortDate(d), tip: `${monthDay.format(d)}: ${plural(on.length, 'visit')}${guesses ? ` (${guesses} best guess)` : ''}`, parts: [{ n: on.length - guesses, color: cat.color }, { n: guesses, color: cat.color, faded: true }] };
    }));
  }
  $('waterPanel').hidden = !m.water;
  if (m.water) {
    $('waterSummary').textContent = `${m.water.usual ? `Usually about ${m.water.usual} ml a day. ` : ''}This is the whole household: the fountain can't tell which cat drank.`;
    bars($('waterChart'), m.water.days.slice(-14).map((r) => ({ label: shortDate(fromDay(r.date)), tip: `${monthDay.format(fromDay(r.date))}: ${r.ml} ml`, parts: [{ n: r.ml, color: 'var(--water)' }] })));
  }
  renderLog(m);
}

function renderChonk(cat) {
  const c = cat.chonk;
  $('chonkTitle').textContent = `${cat.name}'s Chonk Chart`;
  $('chonkSummary').replaceChildren(...(c
    ? [el('b', '', `${cat.name} is ${tierName(c.tier, cat)}`), ' ',
      `Chonk check ${dayName(fromDay(c.date)).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())}: BCS ${c.bcs}.`,
      c.ideal ? ` Ideal weight about ${c.ideal.toFixed(1)} lb${c.vet ? ' (from your vet)' : ''}${cat.weightNow && cat.weightThisWeek ? `, ${cat.weightNow.toFixed(1)} lb this week` : ''}.` : '']
    : [`Do a 30-second chonk check to see where ${cat.name} sits. After that, ${P(cat).his} ${LOCAL ? 'logged weigh-ins' : 'Litter-Robot weigh-ins'} keep it up to date.`]));
  $('chonkRows').replaceChildren(...CHONK_TIERS.map((t, i) => {
    const here = c && c.tier === t;
    const row = el('div', `chonk-row${here ? ' here' : ''}`,
      chonkCat(i),
      el('span', 'chonk-name', el('b', '', tierName(t, cat)), el('small', '', `${t.bcs} · ${t.note}`)),
      here ? el('span', 'chonk-here', avatar(cat, 'sm'), el('small', '', `${P(cat).he} ${P(cat).is} here`)) : null);
    row.style.setProperty('--tier', t.color);
    return row;
  }));
  $('chonkCheck').textContent = c ? `Redo ${cat.name}'s chonk check` : `Do ${cat.name}'s chonk check`;
  $('chonkCheck').onclick = () => openChonk(cat);
}

function openChonk(cat) {
  const form = $('chonkForm');
  $('chonkFor').textContent = `Chonk check for ${cat.name}`;
  $('chonkForm').querySelector('.sheet-actions .primary').textContent = `See where ${P(cat).he} ${P(cat).he === 'they' ? 'land' : 'lands'}`;
  $('chonkQuestions').replaceChildren(...CHONK_QUESTIONS.map((q) => el('fieldset', 'chonk-q',
    el('legend', '', q.q.replace('his', P(cat).his).replace('His', P(cat).His)),
    ...q.options.map(([value, label]) => {
      const input = el('input'); input.type = 'radio'; input.name = q.name; input.value = value;
      return el('label', 'chip radio', input, label);
    }))));
  form.elements.ideal.value = load(CHONK_KEY, {})[cat.name]?.vet ? load(CHONK_KEY, {})[cat.name].ideal : '';
  form.noValidate = true;
  $('chonkMsg').textContent = '';
  form.onchange = () => form.querySelectorAll('.chonk-q.missing').forEach((f) => { if (f.querySelector('input:checked')) f.classList.remove('missing'); });
  form.onsubmit = (e) => {
    e.preventDefault();
    const missing = CHONK_QUESTIONS.filter((q) => !form.elements[q.name].value);
    if (missing.length) {
      form.querySelectorAll('.chonk-q').forEach((f, i) => f.classList.toggle('missing', !form.elements[CHONK_QUESTIONS[i].name].value));
      $('chonkMsg').textContent = `Pick an answer for ${missing.length === 1 ? 'the highlighted question' : 'each highlighted question'}.`;
      form.querySelector('.chonk-q.missing')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    const scores = CHONK_QUESTIONS.map((q) => Number(form.elements[q.name].value));
    const bcs = Math.max(1, Math.min(9, Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)));
    const vetIdeal = parseFloat(form.elements.ideal.value);
    const weight = cat.weightNow && cat.weightThisWeek ? cat.weightNow : null;
    const ideal = vetIdeal > 0 ? vetIdeal : weight ? weight / (1 + 0.1 * (bcs - 5)) : null;
    const all = load(CHONK_KEY, {});
    all[cat.name] = { bcs, date: isoDay(new Date()), weight, ideal: ideal ? Math.round(ideal * 10) / 10 : null, vet: vetIdeal > 0 };
    save(CHONK_KEY, all);
    $('chonkSheet').close();
    const tier = chonkTier(bcs);
    const tierArt = chonkCat(CHONK_TIERS.indexOf(tier));
    tierArt.style.color = tier.color;
    celebrations.push({ cat: tierArt, title: `${cat.name} is ${tierName(tier, cat)}!`, text: tier.id === 'fine' ? 'Right in the ideal range. Purrfect.' : `Body condition score ${bcs} of 9. ${tier.id === 'noodle' ? 'A little lean: mention it to your vet.' : `Play and measured meals help; ask your vet about ${P(cat).his} ideal weight.`}` });
    render();
  };
  $('chonkSheet').showModal();
}

function reassign(v, cats) {
  // Each tap moves the visit to the next cat, then back to the robot's own answer.
  const fixes = load(FIX_KEY, {});
  const order = cats.map((c) => c.id);
  const next = order[order.indexOf(v.cat ? v.cat.id : null) + 1];
  if (next !== undefined) fixes[v.t] = next;
  else if (v.fixed) delete fixes[v.t];
  else fixes[v.t] = order[0];
  save(FIX_KEY, fixes);
  render();
}

function renderLog(m) {
  const log = $('log');
  log.replaceChildren();
  let lastDay = null;
  for (const v of m.visits.slice(0, view.shown)) {
    const k = isoDay(v.when);
    if (k !== lastDay) { lastDay = k; log.append(el('p', 'logday', dayName(v.when))); }
    let dot;
    if (v.cat) dot = avatar(v.cat, 'xs');
    else { dot = el('i', 'dot'); dot.style.background = 'var(--unknown)'; }
    const who = el('span', 'what strong', v.cat ? v.cat.name : 'Unassigned');
    if (v.guess && v.cat) who.append(el('span', 'tag', 'Best guess'));
    if (v.fixed) who.append(el('span', 'tag set', 'Set by you'));
    const row = button('row', '', () => reassign(v, m.cats));
    row.title = 'Change whose visit this was';
    row.replaceChildren(el('span', 't', timeFmt.format(v.when)), dot, who, el('span', 'n', `${v.weight.toFixed(1)} lb`));
    log.append(row);
  }
  $('more').hidden = m.visits.length <= view.shown;
}

function saveCare(items) {
  if (!save(CARE_KEY, items)) $('careMsg').textContent = 'This browser is not saving data, so entries will be lost when the page closes.';
  render();
}
function completeReminder(item) {
  // Log it as a record, then move a repeating reminder to its next date.
  const today = isoDay(new Date());
  const all = careItems().filter((x) => x.id !== item.id);
  all.push({ id: crypto.randomUUID(), type: 'Note', cat: item.cat, text: `Done: ${item.text}`, date: today });
  if (item.repeat) {
    const next = fromDay(item.date < today ? today : item.date);
    next.setMonth(next.getMonth() + item.repeat);
    all.push({ ...item, date: isoDay(next) });
  }
  saveCare(all);
}
function renderCare(m) {
  const catName = (id) => m.byId[id]?.name || crew(m.cats).both;
  const select = $('careForm').elements.cat;
  if ([...select.options].map((o) => o.value).join() !== ['all', ...m.cats.map((c) => c.id)].join()) {
    select.replaceChildren(new Option(crew(m.cats).both, 'all'), ...m.cats.map((c) => new Option(c.name, c.id)));
  }
  const today = isoDay(m.now);
  const remove = (item) => () => { if (confirm(`Delete "${item.text}"?`)) saveCare(careItems().filter((x) => x.id !== item.id)); };
  const row = (item, tag, actions) => el('div', 'row wrap',
    el('span', 't wide', dateFmt.format(fromDay(item.date))),
    el('span', 'what', el('b', '', item.text), el('span', 'detail', catName(item.cat)), tag ? el('span', tag[1], tag[0]) : null),
    el('span', 'actions', ...actions));
  $('reminders').replaceChildren(...(m.care.reminders.length ? m.care.reminders.map((item) => {
    const tag = item.date < today ? ['Overdue', 'tag'] : item.date === today ? ['Due today', 'tag'] : item.repeat ? [`Repeats ${REPEATS[item.repeat]}`, 'tag set'] : null;
    return row(item, tag, [button('mini', 'Done', () => completeReminder(item)), button('mini', 'Delete', remove(item))]);
  }) : [el('p', 'empty', 'No reminders yet.')]));
  $('myLog').replaceChildren(...(m.logs.length ? m.logs.slice(0, 40).map((e) => {
    const who = m.byId[e.cat];
    return el('div', 'row wrap',
      el('span', 't wide', `${dayName(e.when)} ${timeFmt.format(e.when)}`),
      el('span', 'what', el('b', '', logText(e, who ? who.name : crew().both)), e.note ? el('span', 'detail', e.note) : null),
      el('span', 'actions', button('mini', 'Delete', () => { if (confirm('Delete this log entry?')) saveLog(logItems().filter((x) => x.id !== e.id)); })));
  }) : [el('p', 'empty', 'Nothing logged yet. Tap Log to add play, treats, brushing and more.')]));
  renderHealth(m);
}

function deviceCard(kind, name, big, sub, rows, accent) {
  const card = el('article', 'card', el('p', 'kind', kind), el('h3', '', name), el('p', 'big', big), sub ? el('p', 'muted small', sub) : null, stats(rows));
  card.style.setProperty('--accent', accent);
  return card;
}
// Today's feeding schedule for one feeder: past times are matched to recorded meals.
function scheduleFor(d, meals, now) {
  const mine = meals.filter((meal) => meal.device === d.id).map((meal) => new Date(meal.t));
  return (d.schedule || []).map((slot) => {
    const [h, mi] = slot.time.split(':').map(Number);
    const at = new Date(now); at.setHours(h, mi, 0, 0);
    const served = mine.some((t) => Math.abs(t - at) <= 45 * 60000);
    return { ...slot, at, served, past: at <= now };
  });
}

function renderDevices() {
  $('catsPanel').hidden = !LOCAL;
  if (LOCAL) {
    document.querySelector('[data-tab="devices"] span').textContent = 'Cats';
    $('catsList').replaceChildren(...data.cats.map((c, i) => el('div', 'row', avatar({ ...c, color: `var(--c${i % 4})` }, 'sm'),
      el('span', 'what', el('b', '', c.name), el('span', 'detail', [c.gender === 'male' ? 'Boy' : c.gender === 'female' ? 'Girl' : null, c.birthday ? `born ${fmtDay(c.birthday)}` : null].filter(Boolean).join(' · '))))));
  }
  $('connect').hidden = !(data.demo || data.note);
  const days = (n) => (n == null ? '–' : plural(n, 'day'));
  const cards = data.robots.map((r) => deviceCard('Litter box', r.name, r.online ? r.status : 'Offline', null,
    [['Litter', `${r.litter_level}%`], ['Drawer', `${r.waste_drawer_level}% full`], ['Wi-Fi', r.online ? 'Online' : 'Offline']], 'var(--c0)'));
  const feeding = data.feeding;
  const lastMeal = {};
  for (const meal of feeding?.meals || []) lastMeal[meal.device] ??= new Date(meal.t);
  for (const d of feeding?.devices || []) {
    if (d.kind === 'fountain') {
      cards.push(deviceCard('Fountain', d.name, d.water_ml_today != null ? `${d.water_ml_today} ml` : '–', 'drunk today',
        [['Water level', d.water_level != null ? `${d.water_level}%` : '–'], ['Filter', days(d.filter_days)], ['Cleaning', days(d.cleaning_days)]], 'var(--water)'));
    } else {
      const last = lastMeal[d.id];
      const slots = scheduleFor(d, feeding.meals || [], new Date());
      const next = slots.find((slot) => !slot.past && !slot.skipped);
      const sub = [last ? `last meal at ${timeFmt.format(last)}` : null, next ? `next at ${timeFmt.format(next.at)}` : null].filter(Boolean).join(' · ');
      const card = deviceCard(d.camera ? 'Camera feeder' : 'Feeder', d.name, last ? ago(last) : 'No meals yet', sub || null,
        [['Meals today', d.meals_today ?? '–'], ['Portions', d.portions_today ?? '–'], ['Food', d.food_ok == null ? '–' : d.food_ok ? 'OK' : 'Low']], 'var(--food)');
      if (d.bowls_today) {
        card.append(el('div', 'bowls', ...d.bowls_today.map((n, i) => el('span', 'bowl', el('b', '', n), el('small', '', `bowl ${i + 1}`)))));
      }
      if (slots.length) {
        card.append(el('p', 'label', "Today's schedule"), el('div', 'slots', ...slots.map((slot) => el('span',
          `slot${slot.skipped ? ' skipped' : slot.served ? ' served' : slot === next ? ' next' : ''}`,
          el('b', '', timeFmt.format(slot.at)),
          el('small', '', slot.skipped ? 'skipped' : slot.served ? 'served' : slot === next ? 'next' : slot.past ? '' : 'later'),
          slot.portions != null ? el('small', '', plural(slot.portions, 'portion')) : null))));
      }
      if (d.camera) card.append(el('p', 'muted small appnote', 'Live video, photos, feeding now and schedule changes: open the PETLIBRO app.'));
      cards.push(card);
    }
  }
  $('devices').replaceChildren(...cards);
  $('mealsBlock').hidden = !feeding;
  if (!feeding) return;
  const deviceName = Object.fromEntries(feeding.devices.map((d) => [d.id, d.name]));
  $('meals').replaceChildren(...(feeding.meals.length ? feeding.meals.slice(0, 10).map((meal) => {
    const when = new Date(meal.t);
    return el('div', 'row', el('span', 't wide', `${dayName(when)} ${timeFmt.format(when)}`),
      el('span', 'what', deviceName[meal.device] || 'Feeder', meal.cat ? el('span', 'detail', meal.cat) : null),
      el('span', 'n', meal.portions != null ? plural(meal.portions, 'portion') : ''));
  }) : [el('p', 'empty', 'No meals recorded yet.')]));
}

// ---------- Play mode: a chase game on the screen that logs the Zoomies ----------
const TOYS = { dot: 'Dot', mouse: 'Mouse', bug: 'Bug', feather: 'Feather' };
function drawToy(ctx, toy, s, now) {
  ctx.lineCap = 'round';
  if (toy === 'dot') {
    // a laser-pointer style dot with a soft glow
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 26 * s);
    glow.addColorStop(0, 'rgba(255,60,60,1)'); glow.addColorStop(0.35, 'rgba(255,40,40,0.55)'); glow.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 26 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff2f2'; ctx.beginPath(); ctx.arc(0, 0, 4 * s, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (toy === 'mouse') {
    ctx.strokeStyle = '#b9b2a8'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(-24 * s, 0); ctx.quadraticCurveTo(-44 * s, Math.sin(now / 90) * 14 * s, -58 * s, 4 * s); ctx.stroke();
    ctx.fillStyle = '#9d968c'; ctx.beginPath(); ctx.ellipse(0, 0, 26 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(24 * s, 0, 12 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4a7b9';
    for (const y of [-11, 11]) { ctx.beginPath(); ctx.arc(18 * s, y * s, 6.5 * s, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(29 * s, -4 * s, 2 * s, 0, Math.PI * 2); ctx.arc(29 * s, 4 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4a7b9'; ctx.beginPath(); ctx.arc(36 * s, 0, 2.6 * s, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (toy === 'bug') {
    ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2.5 * s;
    const step = Math.sin(now / 50) * 4 * s;
    for (const x of [-10, 0, 10]) for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(x * s, side * 12 * s); ctx.lineTo(x * s + (x === 0 ? step : -step), side * 24 * s); ctx.stroke();
    }
    ctx.fillStyle = '#e8322f'; ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(19 * s, 0, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1a1a1a'; ctx.beginPath(); ctx.moveTo(-18 * s, 0); ctx.lineTo(16 * s, 0); ctx.stroke();
    for (const [x, y] of [[-8, -8], [-8, 8], [4, -10], [4, 10], [-2, 0]]) { ctx.beginPath(); ctx.arc(x * s, y * s, 3.2 * s, 0, Math.PI * 2); ctx.fill(); }
    return;
  }
  // feather
  ctx.rotate(Math.sin(now / 120) * 0.35);
  ctx.fillStyle = '#36d1c4';
  ctx.beginPath(); ctx.moveTo(-40 * s, 0); ctx.quadraticCurveTo(-5 * s, -22 * s, 36 * s, -2 * s); ctx.quadraticCurveTo(-5 * s, 18 * s, -40 * s, 0); ctx.fill();
  ctx.strokeStyle = '#f3d9b1'; ctx.lineWidth = 2 * s;
  for (const x of [-25, -12, 1, 14]) { ctx.beginPath(); ctx.moveTo(x * s, 0); ctx.lineTo((x + 7) * s, -10 * s); ctx.moveTo(x * s, 0); ctx.lineTo((x + 7) * s, 9 * s); ctx.stroke(); }
  ctx.strokeStyle = '#f6f2ea'; ctx.lineWidth = 2.5 * s; ctx.beginPath(); ctx.moveTo(-52 * s, 2 * s); ctx.lineTo(34 * s, -1 * s); ctx.stroke();
}
const play = { cat: 'all', toy: 'dot', start: 0, catches: 0, raf: 0, x: 0, y: 0, tx: 0, ty: 0, speed: 0, pauseUntil: 0, angle: 0, wake: null, audio: null, shownSecond: -1 };
function sizeCanvas() {
  const cv = $('playCanvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  return dpr;
}
function newTarget(fleeing) {
  const cv = $('playCanvas');
  const pad = 80 * (cv.width / innerWidth);
  const far = fleeing || Math.random() < 0.35;
  const reach = far ? 1 : 0.3;
  play.tx = Math.min(cv.width - pad, Math.max(pad, play.x + (Math.random() - 0.5) * cv.width * reach * 1.6));
  play.ty = Math.min(cv.height - pad, Math.max(pad * 1.6, play.y + (Math.random() - 0.5) * cv.height * reach * 1.6));
  play.speed = (fleeing ? 22 : far ? 11 : 5) * (cv.width / innerWidth);
}
function squeak() {
  try {
    play.audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const ctx = play.audio, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1500, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(2600, ctx.currentTime + 0.07);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.13);
  } catch { /* no sound */ }
}
function playFrame(now) {
  const cv = $('playCanvas'), ctx = cv.getContext('2d');
  const scale = cv.width / innerWidth;
  if (now > play.pauseUntil) {
    const dx = play.tx - play.x, dy = play.ty - play.y, dist = Math.hypot(dx, dy);
    if (dist < play.speed) {
      // Stop-and-go, the way prey moves: sometimes freeze, then dart.
      if (Math.random() < 0.45) play.pauseUntil = now + 300 + Math.random() * 1300;
      newTarget(false);
    } else {
      play.x += (dx / dist) * play.speed;
      play.y += (dy / dist) * play.speed;
      play.angle = Math.atan2(dy, dx);
    }
  }
  const wiggle = now < play.pauseUntil ? Math.sin(now / 60) * 0.12 : Math.sin(now / 45) * 0.25;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.translate(play.x, play.y);
  if (play.toy !== 'dot') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 28 * scale, 28 * scale, 7 * scale, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (play.toy === 'mouse' || play.toy === 'bug') ctx.rotate(play.angle); // face the way it runs
  ctx.rotate(wiggle * (play.toy === 'dot' ? 0 : 0.6));
  drawToy(ctx, play.toy, scale, now);
  ctx.restore();
  const secs = Math.floor((Date.now() - play.start) / 1000);
  if (secs !== play.shownSecond) {
    play.shownSecond = secs;
    $('playTime').textContent = `${Math.floor(secs / 60)}:${pad(secs % 60)}`;
  }
  play.raf = requestAnimationFrame(playFrame);
}
async function openPlay(catId = 'all') {
  play.cat = catId;
  play.catches = 0;
  play.start = Date.now();
  play.shownSecond = -1;
  $('playCatches').textContent = '0 catches';
  $('playToys').replaceChildren(...Object.entries(TOYS).map(([k, label]) => {
    const b = button(`toy${k === play.toy ? ' on' : ''}`, label, () => { play.toy = k; $('playToys').querySelectorAll('.toy').forEach((t) => t.classList.toggle('on', t === b)); });
    return b;
  }));
  const who = data.cats.find((c) => c.id === catId);
  $('playFor').textContent = who ? `Playing with ${who.name}` : `Playing with ${crew().the.replace(/^the /, 'the ')}`;
  $('play').hidden = false;
  sizeCanvas();
  const cv = $('playCanvas');
  play.x = cv.width / 2; play.y = cv.height / 2;
  newTarget(false);
  cancelAnimationFrame(play.raf);
  play.raf = requestAnimationFrame(playFrame);
  try { play.wake = await navigator.wakeLock?.request('screen'); } catch { /* keeps default sleep */ }
}
function closePlay(logIt) {
  cancelAnimationFrame(play.raf);
  $('play').hidden = true;
  try { play.wake?.release(); } catch { /* already released */ }
  play.wake = null;
  if (!logIt) return;
  const minutes = Math.round((Date.now() - play.start) / 60000);
  if (minutes < 1) { toast('Under a minute, so nothing was logged.'); return; }
  const who = data.cats.find((c) => c.id === play.cat);
  const entry = { id: crypto.randomUUID(), t: new Date().toISOString(), cat: play.cat, kind: 'play', minutes,
    note: `Play mode: ${plural(play.catches, 'catch').replace('catchs', 'catches')} of the ${TOYS[play.toy].toLowerCase()}` };
  if (who) entry.name = who.name;
  saveLog([...logItems(), entry]);
  toast(`Logged: ${logText(entry, who ? who.name : crew().both.toLowerCase())}`);
}

// ---------- health records: profiles and a sourced history ----------
// Kept on this device only (never published). A profile per cat, keyed by name:
//   { aliases, description, sex, neutered, neuterDate, birthday, birthdayNote, birthdaySources,
//     birthdayAlternates: [{ date, note, sources }], adopted, adoptedFrom, adoptionSources, profileSources, notes }
// A record per event:
//   { id, cats: [names], kind, date (YYYY-MM-DD or null), dateNote, knownBy (YYYY-MM-DD, sorting and
//     "confirmed by"), certainty, title, clinic, weightLb, vaccines: [], tests: [], results, details,
//     due: [{ item, date }], historical, sources: [{ label, date, url }] }
const PROFILE_KEY = 'litter-watch-profiles';
const RECORD_KEY = 'litter-watch-records';
const RECORD_KINDS = {
  visit: { label: 'Vet visit', color: '#D0B6F2', care: true },
  procedure: { label: 'Procedure', color: '#B79BE6', care: true },
  vaccine: { label: 'Vaccine', color: '#9FB3DD', care: true },
  test: { label: 'Test', color: '#C9B8E8', care: true },
  result: { label: 'Test result', color: '#C9B8E8' },
  symptom: { label: 'Symptom', color: '#FF815E' },
  scheduled: { label: 'Appointment', color: '#E6D3AE' },
  reminder: { label: 'Clinic reminder', color: '#F6B79F' },
  adoption: { label: 'Adoption', color: '#E8C6F0' },
  note: { label: 'Note', color: '#D8CFC2' },
};
const CERTAINTY = {
  documented: 'Documented',
  'date-unknown': 'Exact date unknown',
  unverified: 'Attendance unverified',
  'owner-report': 'Owner report',
  reported: 'Reported by others',
  estimate: 'Estimate',
};
const profiles = () => load(PROFILE_KEY, {});
const records = () => load(RECORD_KEY, []);
const recordSort = (r) => r.date || r.knownBy || '';
const fmtDay = (d) => (d ? dateFmt.format(fromDay(d)) : '');

// Paperwork may use a shelter name: map names and aliases to the cat's profile name.
function catFor(name, m) {
  const want = String(name || '').trim().toLowerCase();
  if (!want) return null;
  for (const c of m.cats) {
    const aliases = (profiles()[c.name]?.aliases || []).map((a) => a.toLowerCase());
    if (c.name.toLowerCase() === want || aliases.some((a) => a === want || a.startsWith(`${want} `) || a.split(/[\s()]+/).includes(want))) return c;
  }
  return null;
}
const recordsFor = (cat) => records().filter((r) => (r.cats || []).includes(cat.name)).sort((a, b) => recordSort(a).localeCompare(recordSort(b)));

// The latest vet visit on record, and the latest one with an exact date.
function lastVisits(cat) {
  const visits = recordsFor(cat).filter((r) => (r.kind === 'visit' || r.kind === 'procedure') && r.certainty !== 'unverified');
  const latest = visits[visits.length - 1] || null;
  const exact = [...visits].reverse().find((r) => r.date) || null;
  return { latest, exact };
}

// What the clinic last said is due, from the newest clinic reminder that lists due dates.
// An item stays open until a completed visit is recorded after that reminder.
function clinicDue(cat) {
  const mine = recordsFor(cat);
  const reminder = [...mine].reverse().find((r) => r.kind === 'reminder' && (r.due || []).length);
  if (!reminder) return null;
  const since = recordSort(reminder);
  const visitedSince = mine.some((r) => RECORD_KINDS[r.kind]?.care && r.date && r.date >= since && r.certainty !== 'unverified');
  return { reminder, items: reminder.due, open: !visitedSince };
}

function vaccineSummary(cat) {
  const latest = {};
  for (const r of recordsFor(cat)) {
    if (!r.date || !RECORD_KINDS[r.kind]?.care) continue;
    for (const v of r.vaccines || []) {
      const key = v.replace(/\s*\(.*\)/, '').trim().toLowerCase();
      latest[key] = { name: v, date: r.date, record: r };
    }
  }
  const due = clinicDue(cat);
  return Object.values(latest).map((v) => {
    const match = due?.items.find((d) => d.item.toLowerCase().includes(v.name.replace(/\s*\(.*\)/, '').toLowerCase()));
    return { ...v, due: match ? { date: match.date, source: due.reminder } : null };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function ageText(birthday, now = new Date()) {
  if (!birthday) return '';
  const b = fromDay(birthday);
  let months = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth() - (now.getDate() < b.getDate() ? 1 : 0);
  if (months < 0) return '';
  const years = Math.floor(months / 12);
  months %= 12;
  return years ? `${plural(years, 'year')}${months ? `, ${plural(months, 'month')}` : ''} old` : `${plural(months, 'month')} old`;
}

function sourceList(sources) {
  if (!sources?.length) return null;
  return el('details', 'sources', el('summary', '', `Source${sources.length > 1 ? 's' : ''} (${sources.length})`),
    el('ul', '', ...sources.map((src) => el('li', '', src.label || 'Source', src.date ? ` · ${fmtDay(src.date)}` : ''))));
}

function recordItem(r, m) {
  const kind = RECORD_KINDS[r.kind] || RECORD_KINDS.note;
  const when = r.date
    ? el('span', 'rec-date', el('b', '', fmtDay(r.date)), r.dateNote ? el('small', '', r.dateNote) : null)
    : el('span', 'rec-date', el('b', '', r.dateNote || 'Exact date unknown'), !r.dateNote && r.knownBy ? el('small', '', `By ${fmtDay(r.knownBy)}`) : null);
  const facts = [];
  if (r.vaccines?.length) facts.push(['Vaccines', r.vaccines.join(', ')]);
  if (r.tests?.length) facts.push(['Tests', r.tests.join(', ')]);
  if (r.results) facts.push(['Results', r.results]);
  if (r.weightLb != null && r.weightLb !== '') facts.push(['Weight', `${r.weightLb} lb`]);
  if (r.due?.length) facts.push(['Listed as due', r.due.map((d) => `${d.item}: ${fmtDay(d.date)}`).join('; ')]);
  const chip = el('span', 'kind-chip', kind.label);
  chip.style.setProperty('--kind', kind.color);
  const cert = r.certainty && r.certainty !== 'documented' && !(r.certainty === 'date-unknown' && !r.date) ? el('span', 'cert', CERTAINTY[r.certainty] || r.certainty) : null;
  const hist = r.historical ? el('span', 'cert', 'Historical') : null;
  const others = (r.cats || []).length > 1 ? el('span', 'cert', `Both: ${r.cats.join(' & ')}`) : null;
  const li = el('li', `rec kind-${r.kind}`, when,
    el('div', 'rec-body',
      el('div', 'rec-tags', chip, cert, hist, others),
      el('b', 'rec-title', r.title || kind.label),
      r.clinic ? el('span', 'rec-clinic', r.clinic) : null,
      r.details ? el('p', 'rec-details', r.details) : null,
      facts.length ? el('dl', 'rec-facts', ...facts.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)])) : null,
      el('div', 'rec-foot', sourceList(r.sources), button('mini', 'Edit', () => openRecord(r)))));
  li.style.setProperty('--kind', kind.color);
  return li;
}

function renderHealth(m) {
  const cat = m.byId[view.cat] || m.cats[0];
  $('careCats').replaceChildren(...m.cats.map((c) => {
    const b = button('', '', () => { view.cat = c.id; render(); });
    b.append(avatar(c, 'sm'), c.name);
    b.setAttribute('aria-pressed', String(c === cat));
    return b;
  }));
  if (!cat) return;
  const p = profiles()[cat.name] || {};
  const hasRecords = recordsFor(cat).length > 0 || Object.keys(p).length > 0;
  $('healthEmpty').hidden = hasRecords;

  // Profile
  const facts = [];
  if (p.aliases?.length) facts.push(['Shelter name', p.aliases.join(' · ')]);
  const who = [p.sex, p.neutered ? `neutered${p.neuterDate ? ` ${fmtDay(p.neuterDate)}` : ''}` : null, p.description].filter(Boolean).join(' · ');
  if (who) facts.push(['Profile', who]);
  const bday = p.birthday || cat.birthday;
  if (bday) {
    const alts = (p.birthdayAlternates || []).map((a) => `Also given as ${fmtDay(a.date)}${a.note ? ` (${a.note})` : ''}`);
    facts.push(['Birthday', [`${fmtDay(bday)} · ${ageText(bday, m.now)}`, p.birthdayNote, ...alts].filter(Boolean).join('\n'), p.birthdaySources]);
  }
  const adopted = p.adopted || cat.adopted;
  if (adopted) {
    const next = milestones({ ...cat, adopted, birthday: null }, m.now).find((x) => x.kind === 'gotcha');
    facts.push(['Adopted', [`${fmtDay(adopted)}${p.adoptedFrom ? ` · ${p.adoptedFrom}` : ''}`, next ? `${next.days === 0 ? 'Gotcha day today' : `Gotcha day in ${plural(next.days, 'day')}`} (${plural(next.years, 'year')})` : ''].filter(Boolean).join('\n'), p.adoptionSources]);
  }
  const { latest, exact } = lastVisits(cat);
  if (latest) {
    const lines = [latest.date ? `${fmtDay(latest.date)}${latest.clinic ? ` · ${latest.clinic}` : ''}` : `${latest.dateNote || 'Exact date unknown'}${latest.clinic ? ` · ${latest.clinic}` : ''}`];
    if (!latest.date && exact) lines.push(`Latest exactly dated visit: ${fmtDay(exact.date)}${exact.clinic ? ` · ${exact.clinic}` : ''}`);
    facts.push(['Last vet visit', lines.join('\n'), latest.sources]);
  }
  $('profileCard').replaceChildren(
    el('div', 'profile-head', avatar(cat), el('div', '', el('h3', '', cat.name), el('p', 'muted small', 'Health record · on this device only')), button('mini', 'Edit profile', () => openProfile(cat))),
    facts.length
      ? el('dl', 'profile-facts', ...facts.flatMap(([k, v, src]) => [el('dt', '', k), el('dd', '', ...v.split('\n').map((line, i) => (i ? el('small', '', line) : el('span', '', line))), src ? sourceList(src) : null)]))
      : el('p', 'empty', `Add ${cat.name}'s birthday, adoption day and shelter name with Edit profile, or import a records file.`),
    p.notes ? el('p', 'muted small', p.notes) : null);

  // Due: what the clinic last listed, plus your own reminders for him
  const due = clinicDue(cat);
  const today = isoDay(m.now);
  const dueRows = [];
  if (due) {
    for (const d of due.items) {
      const past = d.date < today;
      dueRows.push(el('div', 'row wrap', el('span', 't wide', fmtDay(d.date)),
        el('span', 'what', el('b', '', d.item), el('span', 'detail', `Per ${due.reminder.title || 'clinic reminder'}${due.reminder.date ? `, ${fmtDay(due.reminder.date)}` : ''}`),
          past && due.open ? el('span', 'tag', 'Past due · no visit since on record') : !due.open ? el('span', 'tag set', 'Visit recorded since') : null)));
    }
  }
  for (const r of m.care.reminders.filter((x) => x.cat === 'all' || x.cat === cat.id || x.name === cat.name)) {
    dueRows.push(el('div', 'row wrap', el('span', 't wide', fmtDay(r.date)), el('span', 'what', el('b', '', r.text), el('span', 'detail', 'Your reminder'), r.date < today ? el('span', 'tag', 'Overdue') : null),
      el('span', 'actions', button('mini', 'Done', () => completeReminder(r)))));
  }
  $('dueList').replaceChildren(...(dueRows.length ? dueRows : [el('p', 'empty', 'Nothing listed as due.')]));

  // Vaccines
  const vax = vaccineSummary(cat);
  $('vaccines').replaceChildren(...(vax.length ? vax.map((v) => el('div', 'row wrap', el('span', 't wide', fmtDay(v.date)),
    el('span', 'what', el('b', '', v.name), el('span', 'detail', [v.record.clinic, v.due ? `Clinic listed due ${fmtDay(v.due.date)} (${fmtDay(v.due.source.date)} reminder)` : ''].filter(Boolean).join(' · ')))))
    : [el('p', 'empty', 'No vaccines on record yet.')]));

  // History
  const list = recordsFor(cat);
  const ordered = view.oldestFirst ? list : [...list].reverse();
  $('histOrder').textContent = view.oldestFirst ? 'Oldest first' : 'Newest first';
  $('history').replaceChildren(...(ordered.length ? ordered.map((r) => recordItem(r, m)) : [el('li', 'empty', 'No history yet.')]));
}

// ---------- editing records and profiles ----------
let editing = null;
function openRecord(r = null) {
  editing = r;
  const f = $('recordForm');
  const m = model();
  f.elements.cats.replaceChildren(...m.cats.map((c) => new Option(c.name, c.name)), new Option('Both', '*'));
  const cur = m.byId[view.cat] || m.cats[0];
  f.elements.cats.value = r ? ((r.cats || []).length > 1 ? '*' : r.cats?.[0]) : cur?.name;
  f.elements.kind.replaceChildren(...Object.entries(RECORD_KINDS).map(([k, v]) => new Option(v.label, k)));
  f.elements.certainty.replaceChildren(...Object.entries(CERTAINTY).map(([k, v]) => new Option(v, k)));
  const v = (x) => (x == null ? '' : x);
  f.elements.kind.value = r?.kind || 'visit';
  f.elements.certainty.value = r?.certainty || 'documented';
  f.elements.date.value = v(r?.date);
  f.elements.knownBy.value = v(r?.knownBy);
  f.elements.dateNote.value = v(r?.dateNote);
  f.elements.title.value = v(r?.title);
  f.elements.clinic.value = v(r?.clinic);
  f.elements.weightLb.value = v(r?.weightLb);
  f.elements.vaccines.value = (r?.vaccines || []).join(', ');
  f.elements.tests.value = (r?.tests || []).join(', ');
  f.elements.results.value = v(r?.results);
  f.elements.details.value = v(r?.details);
  f.elements.due.value = (r?.due || []).map((d) => `${d.date} ${d.item}`).join('\n');
  f.elements.historical.checked = Boolean(r?.historical);
  const src = r?.sources?.[0] || {};
  f.elements.srcLabel.value = v(src.label); f.elements.srcDate.value = v(src.date);
  $('recordTitle').textContent = r ? 'Edit record' : 'Add a record';
  $('recordDelete').hidden = !r;
  $('recordMsg').textContent = '';
  $('recordSheet').showModal();
}
function saveRecordForm() {
  const f = $('recordForm').elements;
  const m = model();
  const list = (text) => text.split(',').map((x) => x.trim()).filter(Boolean);
  if (!f.date.value && !f.knownBy.value && !f.dateNote.value.trim()) {
    $('recordMsg').textContent = 'Add a date, or a "known by" date and a note such as "exact date unknown".';
    return false;
  }
  const due = f.due.value.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
    const [, date, item] = line.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/) || [];
    return date ? { date, item } : null;
  });
  if (due.includes(null)) { $('recordMsg').textContent = 'Write each due item as YYYY-MM-DD then what is due, one per line.'; return false; }
  const rec = {
    ...(editing || {}),
    id: editing?.id || crypto.randomUUID(),
    cats: f.cats.value === '*' ? m.cats.map((c) => c.name) : [f.cats.value],
    kind: f.kind.value, certainty: f.certainty.value,
    date: f.date.value || null, knownBy: f.knownBy.value || null, dateNote: f.dateNote.value.trim() || null,
    title: f.title.value.trim(), clinic: f.clinic.value.trim() || null,
    weightLb: f.weightLb.value ? Number(f.weightLb.value) : null,
    vaccines: list(f.vaccines.value), tests: list(f.tests.value),
    results: f.results.value.trim() || null, details: f.details.value.trim() || null,
    due, historical: f.historical.checked,
  };
  const first = { label: f.srcLabel.value.trim(), date: f.srcDate.value || null };
  const rest = (editing?.sources || []).slice(1);
  rec.sources = first.label ? [first, ...rest] : rest;
  save(RECORD_KEY, [...records().filter((x) => x.id !== rec.id), rec]);
  render();
  return true;
}
function openProfile(cat) {
  const f = $('profileForm');
  const p = profiles()[cat.name] || {};
  $('profileTitle').textContent = `${cat.name}'s profile`;
  f.dataset.cat = cat.name;
  const v = (x) => (x == null ? '' : x);
  f.elements.aliases.value = (p.aliases || []).join(', ');
  f.elements.sex.value = v(p.sex);
  f.elements.neutered.checked = Boolean(p.neutered);
  f.elements.description.value = v(p.description);
  f.elements.birthday.value = v(p.birthday || cat.birthday);
  f.elements.birthdayNote.value = v(p.birthdayNote);
  f.elements.altBirthday.value = v(p.birthdayAlternates?.[0]?.date);
  f.elements.altNote.value = v(p.birthdayAlternates?.[0]?.note);
  f.elements.adopted.value = v(p.adopted || cat.adopted);
  f.elements.adoptedFrom.value = v(p.adoptedFrom);
  f.elements.notes.value = v(p.notes);
  $('profileSheet').showModal();
}
function saveProfileForm() {
  const f = $('profileForm');
  const e = f.elements;
  const all = profiles();
  const old = all[f.dataset.cat] || {};
  const alts = old.birthdayAlternates || [];
  all[f.dataset.cat] = {
    ...old,
    aliases: e.aliases.value.split(',').map((x) => x.trim()).filter(Boolean),
    sex: e.sex.value.trim() || null, neutered: e.neutered.checked, description: e.description.value.trim() || null,
    birthday: e.birthday.value || null, birthdayNote: e.birthdayNote.value.trim() || null,
    birthdayAlternates: e.altBirthday.value ? [{ ...(alts[0] || {}), date: e.altBirthday.value, note: e.altNote.value.trim() || null }, ...alts.slice(1)] : alts.slice(1),
    adopted: e.adopted.value || null, adoptedFrom: e.adoptedFrom.value.trim() || null, notes: e.notes.value.trim() || null,
  };
  save(PROFILE_KEY, all);
  render();
}

// Bring in a records file (and its profiles). Entries with the same id are updated, so the
// same file can be imported again after you edit it.
const stripLinks = (sources) => (sources || []).map(({ label, date }) => ({ label: label || null, date: date || null }));
function dropSavedLinks() {
  const recs = records();
  if (recs.some((r) => (r.sources || []).some((x) => 'url' in x))) save(RECORD_KEY, recs.map((r) => ({ ...r, sources: stripLinks(r.sources) })));
  const all = profiles();
  let changed = false;
  for (const p of Object.values(all)) {
    for (const k of ['birthdaySources', 'adoptionSources', 'profileSources']) if ((p[k] || []).some((x) => 'url' in x)) { p[k] = stripLinks(p[k]); changed = true; }
    for (const a of p.birthdayAlternates || []) if ((a.sources || []).some((x) => 'url' in x)) { a.sources = stripLinks(a.sources); changed = true; }
  }
  if (changed) save(PROFILE_KEY, all);
}
function importHealth(file, m) {
  if (!file || typeof file !== 'object') return { profiles: 0, records: 0 };
  let n = 0, people = 0;
  if (file.profiles && typeof file.profiles === 'object') {
    const all = profiles();
    for (const [name, p] of Object.entries(file.profiles)) {
      const cat = catFor(name, m) || catFor((p.aliases || [])[0], m);
      const key = cat ? cat.name : name;
      const clean = { ...p };
      for (const k of ['birthdaySources', 'adoptionSources', 'profileSources']) if (clean[k]) clean[k] = stripLinks(clean[k]);
      if (clean.birthdayAlternates) clean.birthdayAlternates = clean.birthdayAlternates.map((a) => ({ ...a, sources: stripLinks(a.sources) }));
      all[key] = { ...(all[key] || {}), ...clean };
      people++;
    }
    save(PROFILE_KEY, all);
  }
  if (Array.isArray(file.records)) {
    const byId = Object.fromEntries(records().map((r) => [r.id, r]));
    for (const r of file.records) {
      if (!r || typeof r.id !== 'string' || !RECORD_KINDS[r.kind]) continue;
      const cats = (r.cats || []).map((c) => catFor(c, m)?.name || c);
      byId[r.id] = { ...r, cats, sources: stripLinks(r.sources) };
      n++;
    }
    save(RECORD_KEY, Object.values(byId));
  }
  return { profiles: people, records: n };
}

// ---------- the Log sheet ----------
const draft = { cat: 'all', kind: 'play', amount: null };
let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}
function localInput(date) {
  return `${isoDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function chip(label, pressed, onClick, lead) {
  const b = button('chip', '', onClick);
  if (lead) b.append(lead);
  b.append(label);
  b.setAttribute('aria-pressed', String(pressed));
  return b;
}
function renderLogSheet() {
  if (!data) return;
  const cats = data.cats.map((c, i) => ({ ...c, color: `var(--c${i % 4})` }));
  $('logCats').replaceChildren(
    ...cats.map((c) => chip(c.name, draft.cat === c.id, () => { draft.cat = c.id; renderLogSheet(); }, avatar(c, 'xs'))),
    chip('Both', draft.cat === 'all', () => { draft.cat = 'all'; renderLogSheet(); }, el('span', 'faces', ...cats.map((c) => avatar(c, 'xs')))));
  $('logKinds').replaceChildren(...Object.entries(KINDS).map(([k, v]) => chip(v.label, draft.kind === k, () => {
    draft.kind = k;
    draft.amount = v.quick ? v.quick[Math.min(2, v.quick.length - 1)] : null;
    renderLogSheet();
  })));
  const kind = KINDS[draft.kind];
  $('logAmount').hidden = !kind.quick && kind.amount !== 'lb';
  if (kind.amount === 'lb') {
    const input = el('input');
    Object.assign(input, { type: 'number', step: '0.1', min: '1', max: '40', inputMode: 'decimal', placeholder: 'Weight in lb', className: 'lb-input', value: draft.amount ?? '' });
    input.addEventListener('input', () => { draft.amount = input.value ? Number(input.value) : null; });
    $('logAmount').replaceChildren(input, el('span', 'muted small', 'lb'));
  } else if (kind.quick) {
    $('logAmount').replaceChildren(...kind.quick.map((n) => chip(kind.amount === 'minutes' ? `${n} min` : plural(n, 'treat'), draft.amount === n, () => { draft.amount = n; renderLogSheet(); })));
  }
  const who = cats.find((c) => c.id === draft.cat);
  $('logTitle').textContent = 'Log for';
  $('logSave').textContent = `Save for ${who ? who.name : 'both'}`;
}
function openLog(catId = 'all', kind) {
  draft.cat = catId;
  if (kind) { draft.kind = kind; draft.amount = KINDS[kind].quick ? KINDS[kind].quick[Math.min(2, KINDS[kind].quick.length - 1)] : null; }
  $('logForm').elements.note.value = '';
  $('logForm').elements.when.value = localInput(new Date());
  renderLogSheet();
  $('logSheet').showModal();
}
function saveDraft() {
  const f = $('logForm').elements;
  const when = new Date(f.when.value);
  const entry = { id: crypto.randomUUID(), t: (Number.isNaN(when.getTime()) ? new Date() : when).toISOString(), cat: draft.cat, kind: draft.kind };
  const named = data.cats.find((c) => c.id === draft.cat);
  if (named) entry.name = named.name;
  const kind = KINDS[draft.kind];
  if (kind.amount === 'minutes') entry.minutes = draft.amount || 0;
  if (kind.amount === 'count') entry.count = draft.amount || 1;
  if (kind.amount === 'lb') {
    if (!(draft.amount > 0)) { toast('Enter the weight in lb first.'); return false; }
    entry.weightLb = Math.round(draft.amount * 10) / 10;
  }
  if (f.note.value.trim()) entry.note = f.note.value.trim();
  const who = data.cats.find((c) => c.id === draft.cat);
  saveLog([...logItems(), entry]);
  toast(`Logged: ${logText(entry, who ? who.name : crew().both.toLowerCase())}`);
}

// ---------- Ask: a conversation with Claude about the boys ----------
// Runs in the browser with the owner's own API key, kept on this device only.
const KEY_KEY = 'litter-watch-anthropic-key';
const CHAT_MODEL = 'claude-opus-5-5';
const SDK_URL = new URL('vendor/anthropic-sdk.js', document.currentScript?.src || location.href).href;
let sdk = null;
let chat = [];      // the conversation as sent to the API
let chatView = [];  // what the screen shows: {role: 'user' | 'assistant' | 'note', text}
let chatBusy = false;

async function loadSdk() {
  if (window.LITTER_WATCH_PREVIEW) throw new Error('preview');
  if (!sdk) sdk = (await import(SDK_URL)).default;
  return sdk;
}

const TOOLS = [
  {
    name: 'log_activity',
    description: "Add an entry to the owner's log for one cat or both: play (minutes), brushing, cuddles, a treat (count), a hairball or vomit, not eating, or a note. Use it when the owner says something happened. Use 0 for minutes or count when they don't apply, and an empty note when there is none.",
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['cat', 'kind', 'minutes', 'count', 'note'],
      properties: {
        cat: { type: 'string', description: 'The cat\'s name, or "both"' },
        kind: { type: 'string', enum: Object.keys(KINDS) },
        minutes: { type: 'integer', description: 'Minutes of play; 0 otherwise' },
        count: { type: 'integer', description: 'Number of treats; 0 otherwise' },
        note: { type: 'string', description: 'Short detail, or ""' },
      },
    },
  },
  {
    name: 'add_reminder',
    description: 'Add a care reminder (vet visit, vaccine, medication, flea treatment, nail trim and so on) on a date. Use it when the owner asks for a reminder or agrees to one you suggested.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false, required: ['cat', 'text', 'date', 'repeat_months'],
      properties: {
        cat: { type: 'string', description: 'The cat\'s name, or "both"' },
        text: { type: 'string' },
        date: { type: 'string', description: 'Due date as YYYY-MM-DD' },
        repeat_months: { type: 'integer', description: '0 for no repeat, or 1, 3, 6 or 12' },
      },
    },
  },
];

function runTool(name, input, m) {
  const pick = (who) => {
    const w = String(who || '').trim().toLowerCase();
    if (!w || w === 'both' || w === 'all') return 'all';
    return m.cats.find((c) => c.name.toLowerCase() === w || c.name.toLowerCase().startsWith(w))?.id;
  };
  const cat = pick(input?.cat);
  if (!cat) return { ok: false, text: `No cat called "${input?.cat}". The cats are ${joinNames(m.cats.map((c) => c.name))}.` };
  const who = m.byId[cat]?.name || crew(m.cats).both.toLowerCase();
  if (name === 'log_activity') {
    if (!KINDS[input.kind]) return { ok: false, text: `Unknown kind "${input.kind}".` };
    const entry = { id: crypto.randomUUID(), t: new Date().toISOString(), cat, kind: input.kind };
    if (m.byId[cat]) entry.name = m.byId[cat].name;
    if (input.kind === 'play') entry.minutes = Math.max(0, Math.min(600, input.minutes | 0));
    if (input.kind === 'treat') entry.count = Math.max(1, Math.min(50, input.count | 0));
    if (input.note) entry.note = String(input.note).slice(0, 200);
    save(LOG_KEY, [...logItems(), entry]);
    return { ok: true, text: `Logged: ${logText(entry, who)}` };
  }
  if (name === 'add_reminder') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '') || Number.isNaN(fromDay(input.date).getTime())) return { ok: false, text: 'The date must be YYYY-MM-DD.' };
    const item = { id: crypto.randomUUID(), type: 'reminder', cat, text: String(input.text || '').slice(0, 200), date: input.date };
    if (m.byId[cat]) item.name = m.byId[cat].name;
    if ([1, 3, 6, 12].includes(input.repeat_months)) item.repeat = input.repeat_months;
    if (!item.text) return { ok: false, text: 'The reminder needs a description.' };
    save(CARE_KEY, [...careItems(), item]);
    return { ok: true, text: `Reminder set: ${item.text} for ${who}, ${dateFmt.format(fromDay(item.date))}${item.repeat ? `, repeating ${REPEATS[item.repeat]}` : ''}` };
  }
  return { ok: false, text: `Unknown tool ${name}.` };
}

function snapshot(m) {
  const days14 = lastDays(m.now, 14).map(isoDay);
  const dailyWeights = (cat) => {
    const byDay = {};
    for (const v of cat.visits) if (!v.guess && m.now - v.when < 35 * DAY) (byDay[isoDay(v.when)] ||= []).push(v.weight);
    return Object.fromEntries(Object.entries(byDay).sort().map(([k, ws]) => [k, +median(ws).toFixed(2)]));
  };
  return {
    now: m.now.toString(),
    sample_data: Boolean(data.demo || data.note),
    cats: m.cats.map((c) => ({
      name: c.name, gender: c.gender ?? null, breed: c.breed ?? null, lives: c.environment ?? null, neutered: c.fixed ?? null, birthday: c.birthday ?? null, came_home: c.adopted ?? null,
      wellness_today: c.wellness, wellness_last_14_days: c.history.map((h) => h.score),
      happy_cat: { goals_today: c.goals, streak_days: c.streak, happy_days_this_week: c.happyWeek, level: c.level ? `${c.level.n} ${c.level.title}` : null, purr_points: c.level?.points ?? null, milestones_unlocked: MILESTONES.filter((ms) => c.unlocked?.[ms.id]).map((ms) => ms.name), treats_today: c.treatsToday },
      litter: { last_visit: c.last?.t ?? null, visits_last_24h: c.last24, usual_per_day: +c.perDay.toFixed(1), visits_per_day_last_14: Object.fromEntries(days14.map((k) => [k, c.visits.filter((v) => isoDay(v.when) === k).length])) },
      weight_lb: { this_week: c.weightNow ? +c.weightNow.toFixed(2) : null, about_a_month_ago: c.weightBefore ? +c.weightBefore.toFixed(2) : null, change_pct: c.weightChange == null ? null : +(c.weightChange * 100).toFixed(1), daily_median_last_35_days: dailyWeights(c) },
      chonk_chart: c.chonk ? { tier: tierName(c.chonk.tier, c), body_condition_score_at_check: c.chonk.bcs, checked: c.chonk.date, estimated_score_now: +c.chonk.score.toFixed(1), ideal_weight_lb: c.chonk.ideal, ideal_from_vet: c.chonk.vet } : null,
      flags: c.flags.map((f) => f.text),
    })),
    household: {
      water_ml_per_day: m.water ? m.water.days.slice(-14) : null, water_usual_ml: m.water?.usual ?? null, water_today_ml: m.water?.todayMl ?? null,
      feeders_and_fountain: data.feeding?.devices ?? [], meals_last_7_days: (data.feeding?.meals || []).filter((meal) => m.now - new Date(meal.t) < 7 * DAY).length,
      litter_robots: data.robots, other_flags: m.flags.filter((f) => !f.cat).map((f) => f.text),
    },
    health_records: Object.fromEntries(m.cats.map((c) => {
      const p = profiles()[c.name] || {};
      const strip = stripLinks;
      return [c.name, {
        profile: { shelter_names: p.aliases || [], sex: p.sex, neutered: p.neutered, description: p.description, birthday: p.birthday || c.birthday || null, birthday_note: p.birthdayNote || null,
          alternate_birthdays: (p.birthdayAlternates || []).map((a) => ({ date: a.date, note: a.note })), adopted: p.adopted || c.adopted || null, adopted_from: p.adoptedFrom || null },
        records: recordsFor(c).map((r) => ({ kind: r.kind, certainty: r.certainty, date: r.date, known_by: r.knownBy, date_note: r.dateNote, title: r.title, clinic: r.clinic,
          weight_lb: r.weightLb, vaccines: r.vaccines, tests: r.tests, results: r.results, details: r.details, listed_due: r.due, historical: r.historical || false, sources: strip(r.sources) })),
      }];
    })),
    owner_log_last_30_days: m.logs.filter((e) => m.now - e.when < 30 * DAY).map((e) => ({ when: e.t, for: m.byId[e.cat]?.name || 'both', kind: e.kind, minutes: e.minutes, count: e.count, note: e.note })),
    reminders: m.care.reminders.map((r) => ({ text: r.text, due: r.date, for: m.byId[r.cat]?.name || 'both', repeat_months: r.repeat || 0 })),
    claude_daily_note: data.ai ?? null,
  };
}

function systemPrompt(m) {
  const names = joinNames(m.cats.map((c) => c.name));
  return [
    {
      type: 'text',
      text: `You are the care companion inside Loaf, a personal wellness app for ${names}. Their owner loves them and checks in from wherever they are. Be warm and personal, and use the cats' names.

${LOCAL ? 'This owner has no devices connected: everything comes from what they log by hand (play, snuggles, treats, weigh-ins, litter checks, symptoms) and their health records. There is no litter box, feeder or fountain data. ' : ''}What you can see, as JSON after these instructions: a Litter-Robot 4 that weighs each cat on every visit (visits and weights per cat; "best guess" visits are ones the weight could not settle), PETLIBRO feeders (meals dispensed for the whole household, not per cat), a PETLIBRO fountain (water drunk by the household, not per cat), and the owner's own log (play, brushing, cuddles, treats, hairballs, not eating, notes) and care reminders. There is no activity, sleep or location sensor; say so if asked about those rather than guessing. If a cat lives indoors and outdoors, he may also go to the toilet outside, so fewer litter box visits are a weaker signal for him; still take straining or crying in the box seriously.

The app's wellness score (0-100) combines litter routine (40%), weight steadiness over a month (40%) and household water (20%). A Happy Cat day means 15 minutes of logged play (Zoomies), some bonding (Snuggles: cuddles or brushing) and a wellness score of 67 or more (Feeling good). Purr points from logged play, snuggles, Happy Cat days and milestones raise each cat's level (Kitten, Tabby, House Panther, Couch Lion, Purr Royalty, Legendary Loaf). Cheer the owner on about these, warmly and briefly. The Chonk Chart is a playful scale on top of the vet body condition score (BCS 1-9, 4-5 ideal): Smol Noodle (1-3), A Fine Boi (4-5), He Chomnk (6), A Heckin' Chonker (7), Hefty Chonk (8), Mega Chonker (9), Oh Lawd He Comin' (beyond 9). Keep it kind; never shame. For extra weight, suggest more play and measured meals and checking with the vet before any diet change; cats must never crash-diet.

How to answer:
- Keep it short: two to five sentences unless the owner asks for more. Lead with the answer, then the numbers that support it.
- Point out patterns and what might explain them, what to watch, and practical ideas (play, enrichment, grooming, hydration, litter box care).
- You are not a vet and do not diagnose. Say when a vet visit makes sense.
- Tell the owner to call a vet or emergency clinic right away for: a male cat straining in the litter box, crying while trying to pee, or producing little or no urine (a urinary blockage can be fatal within a day or two); no eating for more than a day; trouble breathing; repeated vomiting; collapse or hiding with lethargy.
- When the owner says something happened ("Wylie played 20 minutes", "gave them treats"), log it with log_activity and say what you logged. Set reminders with add_reminder when asked or when they agree to one. Do not log things they did not tell you about.
- If the data is marked as sample data, say that the numbers are samples until their devices are connected.
- Health records come from the owner's paperwork. Respect their certainty: say "exact date unknown", "unverified" or "owner report" where the record does, never fill in missing dates, results or diagnoses, and name the source when it matters. Clinic due dates belong to the reminder they came from.
- Lead with each cat's day and one small, attainable next step. Say what you know and what is uncertain, and where it comes from (devices, the owner's log, records). Device numbers describe routines, not mood. Keep jokes for good days.
- Do not use emoji.`,
    },
    { type: 'text', text: `Current data:\n${JSON.stringify(snapshot(m))}` },
  ];
}

function chatError(err) {
  if (err?.message === 'preview') return 'Ask works in the installed app, not in this preview file.';
  if (sdk && err instanceof sdk.AuthenticationError) return "That API key didn't work. Use Forget key and save it again.";
  if (sdk && err instanceof sdk.PermissionDeniedError) return "That API key isn't allowed to use this model. Check your Anthropic account.";
  if (sdk && err instanceof sdk.RateLimitError) return 'Claude is busy right now. Try again in a minute.';
  if (sdk && err instanceof sdk.APIConnectionError) return "Couldn't reach Anthropic. Check your connection.";
  if (sdk && err instanceof sdk.APIError) return `Something went wrong (${err.status ?? 'error'}). Try again.`;
  return "Couldn't reach Claude. Try again.";
}

async function ask(text) {
  if (chatBusy || !text.trim()) return;
  chatBusy = true;
  const before = chat.length;
  chat.push({ role: 'user', content: text });
  chatView.push({ role: 'user', text });
  renderChat(true);
  try {
    const Anthropic = await loadSdk();
    const client = new Anthropic({ apiKey: load(KEY_KEY, ''), dangerouslyAllowBrowser: true });
    for (let step = 0; step < 6; step++) {
      const m = model();
      const res = await client.beta.messages.create({
        model: CHAT_MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        system: systemPrompt(m),
        tools: TOOLS,
        messages: chat,
      });
      chat.push({ role: 'assistant', content: res.content });
      const said = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n\n').trim();
      if (said) chatView.push({ role: 'assistant', text: said });
      if (res.stop_reason === 'refusal') { chatView.push({ role: 'note', text: "Claude couldn't help with that one. Try asking another way." }); break; }
      if (res.stop_reason !== 'tool_use') break;
      const results = res.content.filter((b) => b.type === 'tool_use').map((b) => {
        const out = runTool(b.name, b.input, m);
        chatView.push({ role: 'note', text: out.text });
        return { type: 'tool_result', tool_use_id: b.id, content: out.text, is_error: !out.ok };
      });
      chat.push({ role: 'user', content: results });
      render();
    }
  } catch (err) {
    chat.length = before; // drop the unanswered turn so the next question starts clean
    chatView.push({ role: 'note', text: chatError(err) });
  } finally {
    chatBusy = false;
    render();
    renderChat(true);
  }
}

function renderChat(scroll) {
  const log = $('chatLog');
  log.replaceChildren(...chatView.map((msg) => el('div', `bubble ${msg.role}`, msg.text)));
  if (chatBusy) log.append(el('div', 'bubble assistant typing', el('i'), el('i'), el('i')));
  $('chatForm').elements.q.disabled = chatBusy;
  if (scroll) log.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'smooth' });
}

function renderAsk(m) {
  $('askTitle').textContent = `Talk to Claude about ${m.cats.length === 1 ? m.cats[0].name : crew(m.cats).the}`;
  const hasKey = Boolean(load(KEY_KEY, ''));
  $('askSetup').hidden = hasKey;
  $('chat').hidden = !hasKey;
  if (!hasKey) return;
  if (!chatView.length) {
    chatView.push({ role: 'assistant', text: `Hi! I'm keeping an eye on ${joinNames(m.cats.map((c) => c.name))}. Ask me how they're doing, what a change might mean, or tell me what they got up to and I'll log it.` });
  }
  const flagged = m.cats.find((c) => c.flags.length);
  const [a, b] = m.cats;
  const ideas = [
    flagged ? `What's going on with ${flagged.name}?` : `How ${m.cats.length === 1 ? `is ${m.cats[0].name}` : `are ${crew(m.cats).the}`} doing this week?`,
    a && `How can ${a.name} become a Happy Cat today?`,
    b && `${b.name} played 15 minutes with the feather wand`,
    'What should I watch for in male cats?',
  ].filter(Boolean);
  $('suggestions').replaceChildren(...ideas.map((q) => button('chip', q, () => { go('ask'); ask(q); })));
  renderChat(false);
}

// ---------- navigation and setup ----------
function go(tab) {
  // Switch directly, then mirror it in the address so Back and links work where allowed.
  view.tab = TABS.includes(tab) ? tab : 'today';
  render();
  window.scrollTo(0, 0);
  try { if (location.hash !== `#${view.tab}`) history.pushState(null, '', `#${view.tab}`); } catch { /* sandboxed viewer */ }
}
function syncTab() {
  const t = location.hash.slice(1);
  view.tab = TABS.includes(t) ? t : 'today';
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', syncTab);
window.addEventListener('popstate', syncTab);
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$('refresh').addEventListener('click', loadData);
$('obForm').addEventListener('submit', (e) => { e.preventDefault(); addOnboardCat(); });
$('obForm').elements.name.addEventListener('input', () => { $('obDone').disabled = !localCats().length && !$('obForm').elements.name.value.trim(); });
$('obForm').elements.photo.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    ob.photo = await photoData(file);
    $('obPhotoPreview').replaceChildren();
    $('obPhotoPreview').style.backgroundImage = `url("${ob.photo}")`;
  } catch { toast("That photo couldn't be read. Try another one."); }
});
$('obDone').addEventListener('click', () => {
  if ($('obForm').elements.name.value.trim()) addOnboardCat();
  if (!localCats().length) return;
  $('onboard').hidden = true;
  data = localData();
  render();
});
$('editCats').addEventListener('click', openOnboard);
$('startOver').addEventListener('click', () => {
  if (!confirm('Start over? This removes your cats and everything logged for them on this phone.')) return;
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(NS)) localStorage.removeItem(k); } catch { /* blocked */ }
  for (const k of Object.keys(memory)) delete memory[k];
  location.reload();
});
document.querySelectorAll('.close-sheet').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('addRecord').addEventListener('click', () => openRecord());
$('histOrder').addEventListener('click', () => { view.oldestFirst = !view.oldestFirst; render(); });
$('healthImport').addEventListener('click', () => $('importFile').click());
$('recordForm').addEventListener('submit', (e) => { e.preventDefault(); if (saveRecordForm()) $('recordSheet').close(); });
$('recordDelete').addEventListener('click', () => {
  if (!editing || !confirm('Delete this record from this device?')) return;
  save(RECORD_KEY, records().filter((r) => r.id !== editing.id));
  $('recordSheet').close();
  render();
});
$('profileForm').addEventListener('submit', (e) => { e.preventDefault(); saveProfileForm(); $('profileSheet').close(); });
$('playCanvas').addEventListener('pointerdown', (e) => {
  const cv = $('playCanvas');
  const scale = cv.width / innerWidth;
  const px = e.clientX * scale, py = e.clientY * scale;
  if (Math.hypot(px - play.x, py - play.y) < 75 * scale) {
    play.catches++;
    $('playCatches').textContent = plural(play.catches, 'catch').replace('catchs', 'catches');
    squeak();
    try { navigator.vibrate?.(40); } catch { /* not supported */ }
    play.pauseUntil = 0;
    newTarget(true);
  }
});
$('playDone').addEventListener('click', () => closePlay(true));
$('playQuit').addEventListener('click', () => closePlay(false));
window.addEventListener('resize', () => { if (!$('play').hidden) sizeCanvas(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('play').hidden) closePlay(false); });
$('lockForm').addEventListener('submit', (e) => { e.preventDefault(); unlock(e.target.elements.password.value, e.target.elements.remember.checked); });
$('lockDevice').addEventListener('click', lockDevice);
(function splash() {
  // Plays once per visit; skipped for people who prefer less motion.
  let seen = false;
  try { seen = sessionStorage.getItem('loaf-splash') === '1'; sessionStorage.setItem('loaf-splash', '1'); } catch { /* blocked */ }
  if (seen || matchMedia('(prefers-reduced-motion: reduce)').matches) hideSplash();
  else setTimeout(hideSplash, 1900);
})();
$('fab').addEventListener('click', () => openLog(view.tab === 'trends' ? view.cat : 'all'));
$('logCancel').addEventListener('click', () => $('logSheet').close());
$('logForm').addEventListener('submit', (e) => { e.preventDefault(); if (saveDraft() !== false) $('logSheet').close(); });
$('aiFollow').addEventListener('click', () => go('ask'));
$('keyForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const key = e.target.elements.key.value.trim();
  if (!key.startsWith('sk-ant-')) { $('askMsg').textContent = 'That does not look like an Anthropic API key. It starts with sk-ant-.'; return; }
  e.target.elements.key.value = '';
  if (!save(KEY_KEY, key)) $('askMsg').textContent = 'This browser is not saving data, so the key will be forgotten when the page closes.';
  render();
});
$('forgetKey').addEventListener('click', () => {
  if (!confirm('Forget the API key on this device?')) return;
  try { localStorage.removeItem(NS + KEY_KEY); } catch { /* blocked */ }
  delete memory[KEY_KEY];
  chat = []; chatView = [];
  render();
});
$('newChat').addEventListener('click', () => { chat = []; chatView = []; render(); });
$('chatForm').addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.elements.q.value; e.target.elements.q.value = ''; ask(q); });
$('moreEvents').addEventListener('click', () => { view.allEvents = true; render(); });
$('more').addEventListener('click', () => { view.shown += 100; render(); });
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 150); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadData(); });

(function setUpCare() {
  const form = $('careForm');
  const sync = () => {
    const reminder = form.elements.type.value === 'reminder';
    $('repeatField').hidden = !reminder;
    $('dateLabel').textContent = reminder ? 'Due' : 'Date';
  };
  form.elements.type.addEventListener('change', sync);
  form.elements.date.value = isoDay(new Date());
  sync();
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const item = { id: crypto.randomUUID(), type: f.type.value, cat: f.cat.value, text: f.text.value.trim(), date: f.date.value };
    const named = data.cats.find((c) => c.id === item.cat);
    if (named) item.name = named.name;
    if (!item.text) return;
    if (item.type === 'reminder' && +f.repeat.value) item.repeat = +f.repeat.value;
    f.text.value = '';
    $('careMsg').textContent = '';
    saveCare([...careItems(), item]);
  });
  const valid = (x) => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.type === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date);
  $('export').addEventListener('click', () => {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ care: careItems(), log: logItems(), chonk: load(CHONK_KEY, {}), profiles: profiles(), records: records() }, null, 1)], { type: 'application/json' }));
    a.download = `cat-care-records-${isoDay(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('import').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed) && (parsed.records || parsed.profiles) && !parsed.care) {
        const got = importHealth(parsed, model());
        render();
        $('careMsg').textContent = got.profiles || got.records ? `Imported ${[got.profiles ? plural(got.profiles, 'profile') : '', got.records ? plural(got.records, 'record') : ''].filter(Boolean).join(' and ')}.` : 'Nothing to import in that file.';
        return;
      }
      const incoming = Array.isArray(parsed) ? { care: parsed, log: [] } : parsed;
      const validLog = (x) => x && typeof x.id === 'string' && KINDS[x.kind] && !Number.isNaN(Date.parse(x.t));
      if (!Array.isArray(incoming.care) || !incoming.care.every(valid) || !Array.isArray(incoming.log || []) || !(incoming.log || []).every(validLog)) throw new Error('bad file');
      const haveCare = new Set(careItems().map((x) => x.id));
      const haveLog = new Set(logItems().map((x) => x.id));
      const freshCare = incoming.care.filter((x) => !haveCare.has(x.id));
      const freshLog = (incoming.log || []).filter((x) => !haveLog.has(x.id));
      save(LOG_KEY, [...logItems(), ...freshLog]);
      if (incoming.records || incoming.profiles) importHealth(incoming, model());
      if (incoming.chonk && typeof incoming.chonk === 'object' && !Array.isArray(incoming.chonk)) save(CHONK_KEY, { ...incoming.chonk, ...load(CHONK_KEY, {}) });
      saveCare([...careItems(), ...freshCare]);
      $('careMsg').textContent = `Imported ${freshCare.length + freshLog.length} new ${freshCare.length + freshLog.length === 1 ? 'entry' : 'entries'}.`;
    } catch {
      $('careMsg').textContent = 'That file is not a Loaf export, so nothing was imported.';
    }
  });
})();

dropSavedLinks();
for (const [key, value] of Object.entries(window.LITTER_WATCH_SEED || {})) {
  if (load(key, null) == null) save(key, value);
}
view.tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
loadData();
setInterval(loadData, 5 * 60 * 1000);
