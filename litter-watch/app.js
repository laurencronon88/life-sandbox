'use strict';

// Live data, published by the collector to a branch of this repo. If it is not
// there yet, the app falls back to the bundled sample so the layout is visible.
const LIVE_URL = 'https://raw.githubusercontent.com/laurencronon88/life-sandbox/litter-watch-data/visits.json';
const SAMPLE_URL = 'data/sample.json';
const STALE_MINUTES = 90;
const FIX_KEY = 'litter-watch-corrections';
const CARE_KEY = 'litter-watch-care';
const DAY = 864e5;
const TABS = ['today', 'trends', 'care', 'devices'];
// Photos of the cats, matched by first name (case does not matter).
const PHOTOS = { walter: 'assets/walter.jpg', wylie: 'assets/wylie.jpg' };
const HERO_PHOTO = 'assets/walter-and-wylie.jpg';
const photoFor = (cat) => PHOTOS[(cat.name || '').trim().split(/\s+/)[0].toLowerCase()];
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

// Browser storage, with an in-memory fallback when it is blocked.
const memory = {};
function load(key, fallback) {
  try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch { /* blocked */ }
  return memory[key] ?? fallback;
}
function save(key, value) {
  memory[key] = value;
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

// ---------- state ----------
let data = null;
const view = { tab: 'today', cat: null, shown: 40, allEvents: false };

async function loadData() {
  if (window.LITTER_WATCH_PREVIEW) { data = window.LITTER_WATCH_PREVIEW; return render(); }
  const custom = new URLSearchParams(location.search).get('data');
  for (const [url, demo] of [[custom || LIVE_URL, false], [SAMPLE_URL, true]]) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      data = await res.json();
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
function scoreAt(cat, end, water) {
  const seen = cat.visits.filter((v) => v.when <= end);
  const usual = seen.filter((v) => v.when > end - 8 * DAY && v.when <= end - DAY).length / 7;
  let litter = null;
  if (usual >= 0.5) {
    const last24 = seen.filter((v) => v.when > end - DAY).length;
    litter = seen[0] && end - seen[0].when > DAY ? 0 : clamp(1 - Math.max(0, Math.abs(last24 - usual) - 1) / usual);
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
const ZONE_WORD = { green: 'Thriving', yellow: 'Fair', red: 'Low', none: 'Not enough data' };

function ring(score, cat, size = 128) {
  // The wellness ring drawn around the cat's own face.
  const stroke = Math.round(size * 0.075), r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const box = el('div', `ring ${zone(score)}`);
  box.style.width = box.style.height = `${size}px`;
  const art = svg('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, 'aria-hidden': 'true' });
  art.append(svg('circle', { cx: size / 2, cy: size / 2, r, class: 'track', 'stroke-width': stroke, fill: 'none' }));
  art.append(svg('circle', {
    cx: size / 2, cy: size / 2, r, class: 'fill', 'stroke-width': stroke, fill: 'none', 'stroke-linecap': 'round',
    'stroke-dasharray': `${(c * (score ?? 0)) / 100} ${c}`, transform: `rotate(-90 ${size / 2} ${size / 2})`,
  }));
  const face = avatar(cat, 'face');
  const inner = size - stroke * 2 - 10;
  face.style.width = face.style.height = `${inner}px`;
  box.append(art, face);
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', score == null ? `${cat.name}: wellness score not available yet` : `${cat.name}: wellness score ${score} percent`);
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
  const cats = data.cats.map((c, i) => ({ ...c, color: `var(--c${i % 4})`, flags: [] }));
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  const visits = data.visits.map((v) => {
    const fixed = v.t in fixes;
    return { ...v, when: new Date(v.t), cat: byId[fixed ? fixes[v.t] : v.cat_id] || null, fixed, guess: !fixed && !v.confident };
  });
  const flags = [];
  const add = (cat, text) => { const f = { cat, text }; flags.push(f); if (cat) cat.flags.push(f); };

  const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
  for (const cat of cats) {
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

    if (cat.last && now - cat.last.when > DAY) add(cat, `No litter box visit since ${dayName(cat.last.when).replace(/^(Today|Yesterday)$/, (w) => w.toLowerCase())} at ${timeFmt.format(cat.last.when)}`);
    else if (cat.perDay >= 1 && cat.today >= Math.max(cat.perDay * 2, cat.perDay + 3)) add(cat, `${cat.today} litter box visits today, about double the usual ${cat.perDay.toFixed(1)}`);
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
  }

  const soon = isoDay(new Date(now.getTime() + 30 * DAY));
  const reminders = careItems().filter((x) => x.type === 'reminder').sort((a, b) => a.date.localeCompare(b.date));
  const care = { reminders, upcoming: reminders.filter((x) => x.date > today && x.date <= soon) };
  for (const item of reminders.filter((x) => x.date <= today)) {
    add(byId[item.cat] || null, item.date === today ? `${item.text} is due today` : `${item.text} was due ${dateFmt.format(fromDay(item.date))}`);
  }
  return { now, cats, byId, visits, flags, water, care };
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
  if (!cat.weightNow) return 'Not enough weigh-ins yet.';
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
  if (!m.byId[view.cat]) view.cat = m.cats[0]?.id ?? null;
  renderHeader(m);
  renderToday(m);
  renderTrends(m);
  renderCare(m);
  renderDevices(m);
  for (const tab of TABS) {
    $(`tab-${tab}`).hidden = view.tab !== tab;
    const b = document.querySelector(`[data-tab="${tab}"]`);
    if (view.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  $('badge').hidden = !m.flags.length;
  $('badge').textContent = m.flags.length;
}

const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`);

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
  const pronoun = m.cats.length === 1 ? 'He is' : "They're";
  return [...today, `${pronoun} eating, drinking and using the litter box like ${m.cats.length === 1 ? 'himself' : 'themselves'}. ${counts} in the last day.`].join(' ');
}

function renderHeader(m) {
  const h = m.now.getHours();
  const names = joinNames(m.cats.map((c) => c.name));
  document.title = names ? `${names} · Cat Check-in` : 'Cat Check-in';
  $('greeting').textContent = h < 5 ? 'Late night check-in' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const flaggedCats = new Set(m.flags.map((f) => f.cat));
  const n = m.flags.length;
  $('headline').textContent = !n ? `${names} ${m.cats.length === 1 ? 'is' : 'are'} doing well`
    : flaggedCats.size === 1 && [...flaggedCats][0] ? `${[...flaggedCats][0].name} could use a little attention`
      : `${plural(n, 'thing')} to check on`;
  $('story').textContent = storyFor(m, names);
  const hero = $('hero');
  hero.classList.toggle('nophoto', !HERO_PHOTO);
  if (HERO_PHOTO && $('heroImg').getAttribute('src') !== HERO_PHOTO) { $('heroImg').src = HERO_PHOTO; $('heroImg').alt = `${names} together`; }
  $('updated').textContent = `Updated ${ago(new Date(data.updated))}`;

  const sourceNames = { whisker: 'Litter-Robot', petlibro: 'feeders and fountain' };
  const late = Object.entries(data.sources || { whisker: data.updated })
    .filter(([, at]) => (m.now - new Date(at)) / 60000 > STALE_MINUTES)
    .map(([key, at]) => `${sourceNames[key] || key} (last update ${dayName(new Date(at))}, ${timeFmt.format(new Date(at))})`);
  const sample = data.note || data.demo;
  if (sample) $('updated').textContent = 'Sample numbers until the devices are connected';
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
function catCard(cat, m) {
  const w = cat.wellness;
  const z = zone(w.score);
  const notes = milestones(cat, m.now).map((x) => (x.days === 0 ? `Today: ${x.text}!` : x.days <= 60 ? `${x.text} in ${plural(x.days, 'day')}` : x.now));
  const card = el('article', `catcard ${z}`,
    el('div', 'catcard-head', ring(w.score, cat),
      el('div', 'who',
        el('span', 'catname', cat.name),
        el('span', 'score', el('b', '', w.score == null ? '–' : `${w.score}%`), el('span', '', 'Wellness')),
        el('span', `zoneword ${z}`, ZONE_WORD[z]),
        notes.length ? el('span', 'milestone', notes.join(' · ')) : null)),
    el('div', 'meters',
      meter('Litter routine', w.parts.litter, `${cat.last24} vs ${cat.perDay.toFixed(1)} usual`),
      meter('Weight', w.parts.weight, cat.weightNow ? `${cat.weightNow.toFixed(1)} lb · ${trendWord(cat)}` : 'no weigh-ins yet'),
      meter('Hydration', w.parts.hydration, m.water ? 'shared fountain' : 'no fountain data')),
    stats([
      ['Last visit', cat.last ? ago(cat.last.when, true) : '–', cat.last ? `${timeFmt.format(cat.last.when)}${cat.last.guess ? ' · best guess' : ''}` : ''],
      ['Visits today', cat.today, `usual ${cat.perDay.toFixed(1)}`],
      ['Weight', cat.weightNow ? `${cat.weightNow.toFixed(1)} lb` : '–', trendWord(cat)],
    ]),
  );
  card.style.setProperty('--cat', cat.color);
  if (cat.flags.length) card.append(el('ul', 'catflags', ...cat.flags.map((f) => el('li', '', f.text))));
  card.append(button('link', `${cat.name}'s trends →`, () => { view.cat = cat.id; go('trends'); }));
  return card;
}

function tile(label, value, sub, warn) {
  const t = button(`tile${warn ? ' warn' : ''}`, '', () => go('devices'));
  t.replaceChildren(el('span', 'k', label), el('span', 'v', value), el('span', 's', sub));
  return t;
}

function renderToday(m) {
  $('catCards').replaceChildren(...m.cats.map((c) => catCard(c, m)));

  const tiles = [];
  if (m.water) tiles.push(tile('Water today', `${m.water.todayMl} ml`, m.water.usual ? `usual ${m.water.usual} ml` : 'whole household', m.water.change));
  const feeders = (data.feeding?.devices || []).filter((d) => d.kind === 'feeder');
  if (feeders.length) {
    const low = feeders.filter((d) => d.food_ok === false);
    tiles.push(tile('Meals today', feeders.reduce((s, d) => s + (d.meals_today || 0), 0), low.length ? `${low.length} feeder${low.length > 1 ? 's' : ''} low` : 'food levels OK', low.length));
  }
  for (const r of data.robots) tiles.push(tile('Litter box', r.online ? r.status : 'Offline', `drawer ${r.waste_drawer_level}% full`, !r.online || r.waste_drawer_level >= 80));
  $('homeTiles').replaceChildren(...tiles);

  $('alerts').replaceChildren(...(m.flags.length
    ? m.flags.map((f) => el('li', 'alert', f.cat ? avatar(f.cat, 'sm') : el('span', 'avatar sm home', '!'), el('span', '', f.cat ? el('b', '', `${f.cat.name}: `) : null, f.text)))
    : [el('li', 'allclear', 'Nothing to worry about. Go give them a chin scratch.')]));

  const since = m.now - DAY;
  const deviceName = Object.fromEntries((data.feeding?.devices || []).map((d) => [d.id, d.name]));
  const events = [
    ...m.visits.filter((v) => v.when >= since).map((v) => ({
      when: v.when, color: v.cat ? v.cat.color : 'var(--unknown)',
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
    const dot = el('i', 'dot'); dot.style.background = e.color;
    return el('li', 'row', el('span', 't', timeFmt.format(e.when)), dot, el('span', 'what', e.text, e.detail ? el('span', 'detail', e.detail) : null));
  }) : [el('li', 'empty', 'Nothing recorded in the last 24 hours.')]));

  const coming = [
    ...m.care.upcoming.map((item) => ({ date: fromDay(item.date), text: item.text, detail: m.byId[item.cat]?.name || 'Both boys' })),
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
    return el('div', 'day', el('b', '', total || ''), stack, el('span', '', r.label));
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
    const points = Object.entries(byDay).map(([k, ws]) => ({ date: fromDay(k), w: median(ws) })).sort((a, b) => a.date - b.date);
    $('scoreTitle').textContent = `${cat.name}'s wellness`;
    const scored = cat.history.filter((h) => h.score != null);
    $('scoreSummary').textContent = scored.length
      ? `${cat.wellness.score ?? '–'}% today, ${Math.round(scored.reduce((s, h) => s + h.score, 0) / scored.length)}% average over two weeks.`
      : 'Not enough data yet.';
    bars($('scoreChart'), cat.history.map((h) => ({ label: shortDate(h.date), parts: [{ n: h.score ?? 0, color: `var(--${zone(h.score)})` }] })), 100);
    $('weightTitle').textContent = `${cat.name}'s weight`;
    $('weightSummary').textContent = weightSentence(cat);
    lineChart($('weightChart'), points, cat.color);

    $('visitTitle').textContent = `${cat.name}'s litter box visits`;
    $('visitSummary').textContent = `About ${cat.perDay.toFixed(1)} a day over the past week. Lighter bars are best guesses.`;
    bars($('visitChart'), lastDays(m.now, 14).map((d) => {
      const on = cat.visits.filter((v) => isoDay(v.when) === isoDay(d));
      return { label: shortDate(d), parts: [{ n: on.filter((v) => !v.guess).length, color: cat.color }, { n: on.filter((v) => v.guess).length, color: cat.color, faded: true }] };
    }));
  }
  $('waterPanel').hidden = !m.water;
  if (m.water) {
    $('waterSummary').textContent = `${m.water.usual ? `Usually about ${m.water.usual} ml a day. ` : ''}This is the whole household: the fountain can't tell which cat drank.`;
    bars($('waterChart'), m.water.days.slice(-14).map((r) => ({ label: shortDate(fromDay(r.date)), parts: [{ n: r.ml, color: 'var(--water)' }] })));
  }
  renderLog(m);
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
    const dot = el('i', 'dot'); dot.style.background = v.cat ? v.cat.color : 'var(--unknown)';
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
  const catName = (id) => m.byId[id]?.name || 'Both boys';
  const select = $('careForm').elements.cat;
  if ([...select.options].map((o) => o.value).join() !== ['all', ...m.cats.map((c) => c.id)].join()) {
    select.replaceChildren(new Option('Both boys', 'all'), ...m.cats.map((c) => new Option(c.name, c.id)));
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
  const records = careItems().filter((x) => x.type !== 'reminder').sort((a, b) => b.date.localeCompare(a.date));
  $('records').replaceChildren(...(records.length
    ? records.map((item) => row(item, [item.type, 'tag set'], [button('mini', 'Delete', remove(item))]))
    : [el('p', 'empty', 'No records yet.')]));
}

function deviceCard(kind, name, big, sub, rows, accent) {
  const card = el('article', 'card', el('p', 'kind', kind), el('h3', '', name), el('p', 'big', big), sub ? el('p', 'muted small', sub) : null, stats(rows));
  card.style.setProperty('--accent', accent);
  return card;
}
function renderDevices() {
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
      cards.push(deviceCard('Feeder', d.name, last ? ago(last) : 'No meals yet', last ? `last meal at ${timeFmt.format(last)}` : null,
        [['Meals today', d.meals_today ?? '–'], ['Portions', d.portions_today ?? '–'], ['Food', d.food_ok == null ? '–' : d.food_ok ? 'OK' : 'Low']], 'var(--food)'));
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

// ---------- navigation and setup ----------
function go(tab) {
  if (location.hash !== `#${tab}`) location.hash = tab;
  else { view.tab = tab; render(); }
}
function syncTab() {
  const t = location.hash.slice(1);
  view.tab = TABS.includes(t) ? t : 'today';
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', syncTab);
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
$('refresh').addEventListener('click', loadData);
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
    if (!item.text) return;
    if (item.type === 'reminder' && +f.repeat.value) item.repeat = +f.repeat.value;
    f.text.value = '';
    $('careMsg').textContent = '';
    saveCare([...careItems(), item]);
  });
  const valid = (x) => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.type === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date);
  $('export').addEventListener('click', () => {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(careItems(), null, 1)], { type: 'application/json' }));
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
      const incoming = JSON.parse(await file.text());
      if (!Array.isArray(incoming) || !incoming.every(valid)) throw new Error('bad file');
      const have = new Set(careItems().map((x) => x.id));
      const fresh = incoming.filter((x) => !have.has(x.id));
      saveCare([...careItems(), ...fresh]);
      $('careMsg').textContent = `Imported ${plural(fresh.length, 'new entry').replace('entrys', 'entries')}.`;
    } catch {
      $('careMsg').textContent = 'That file is not a Cat Check-in export, so nothing was imported.';
    }
  });
})();

view.tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
loadData();
setInterval(loadData, 5 * 60 * 1000);
