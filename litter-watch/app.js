// Where the collector publishes live data (a branch of this repo). If it is
// not there yet, the page shows the bundled sample so the layout is visible.
const LIVE_URL = 'https://raw.githubusercontent.com/laurencronon88/life-sandbox/litter-watch-data/visits.json';
const SAMPLE_URL = 'data/sample.json';
const STALE_MINUTES = 90;
const KEY = 'litter-watch-corrections';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const timeFmt = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat([], { weekday: 'long', month: 'short', day: 'numeric' });

let data = null;
let shown = 60;

function corrections() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function saveCorrection(t, catId) {
  const all = corrections();
  if (catId === undefined) delete all[t]; else all[t] = catId;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ }
}

function ago(date) {
  const mins = Math.max(0, Math.round((Date.now() - date) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h ago`;
}

async function load() {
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
  $('updated').textContent = 'Could not load any visit data.';
}

function render() {
  const fixes = corrections();
  const cats = data.cats.map((c, i) => ({ ...c, color: `var(--c${i % 4})` }));
  const byId = Object.fromEntries(cats.map((c) => [c.id, c]));
  const visits = data.visits.map((v) => {
    const fixed = v.t in fixes;
    const catId = fixed ? fixes[v.t] : v.cat_id;
    return { ...v, when: new Date(v.t), cat: byId[catId] || null, fixed, guess: !fixed && !v.confident };
  });
  const now = new Date();
  const updated = new Date(data.updated);

  $('updated').textContent = `Updated ${ago(updated)} · ${timeFmt.format(updated)}`;
  const banner = $('banner');
  const stale = (now - updated) / 60000 > STALE_MINUTES;
  banner.hidden = !(data.demo || stale);
  banner.textContent = data.demo
    ? 'Sample data. Your own visits appear here once the collector has run with your Whisker login (see the README).'
    : `No update from the collector since ${dayFmt.format(updated)}, ${timeFmt.format(updated)}. The visits below may be out of date.`;

  $('robot').replaceChildren(...data.robots.flatMap((r) => [
    el('span', 'chip', `${r.name}: ${r.online ? r.status : 'offline'}`),
    el('span', 'chip', `Litter ${r.litter_level}%`),
    el('span', 'chip', `Drawer ${r.waste_drawer_level}% full`),
  ]));

  // Cat cards
  const today = dayKey(now);
  const weekAgo = now - 7 * 864e5;
  $('cats').replaceChildren(...cats.map((cat) => {
    const mine = visits.filter((v) => v.cat === cat);
    const last = mine[0];
    const todayCount = mine.filter((v) => dayKey(v.when) === today).length;
    const perDay = mine.filter((v) => v.when >= weekAgo && dayKey(v.when) !== today).length / 7;
    const card = el('article', 'cat');
    card.style.setProperty('--cat', cat.color);
    card.append(el('h3', '', cat.name));
    card.append(el('p', 'ago', last ? ago(last.when) : 'No visits yet'));
    if (last) card.append(el('p', 'muted small', `Last visit ${dayKey(last.when) === today ? 'today' : dayFmt.format(last.when)} at ${timeFmt.format(last.when)}${last.guess ? ' (best guess)' : ''}`));
    const dl = el('dl');
    for (const [k, v] of [['Today', todayCount], ['Daily average', perDay.toFixed(1)], ['Typical weight', cat.typical_weight ? `${cat.typical_weight} lb` : '–']]) {
      const cell = el('div'); cell.append(el('dt', '', k), el('dd', '', v)); dl.append(cell);
    }
    card.append(dl);
    if (last && now - last.when > 24 * 36e5) card.append(el('p', 'note', 'No visit recorded in over 24 hours.'));
    else if (perDay >= 1 && todayCount >= Math.max(perDay * 2, perDay + 3)) card.append(el('p', 'note', `${todayCount} visits today, about double the usual.`));
    return card;
  }));

  // 14-day chart
  const days = [...Array(14)].map((_, i) => { const d = new Date(now); d.setDate(d.getDate() - (13 - i)); return d; });
  const series = [...cats, { id: null, name: 'Unassigned', color: 'var(--unknown)' }];
  const counts = days.map((d) => series.map((s) => visits.filter((v) => dayKey(v.when) === dayKey(d) && (v.cat ? v.cat.id : null) === s.id).length));
  const max = Math.max(1, ...counts.map((c) => c.reduce((a, b) => a + b, 0)));
  $('chart').replaceChildren(...days.map((d, i) => {
    const col = el('div', 'day');
    const total = counts[i].reduce((a, b) => a + b, 0);
    const stack = el('div', 'stack');
    counts[i].forEach((n, s) => {
      if (!n) return;
      const bar = el('i');
      bar.style.height = `${(n / max) * 92}px`;
      bar.style.setProperty('--cat', series[s].color);
      bar.title = `${series[s].name}: ${n}`;
      stack.append(bar);
    });
    col.append(el('b', '', total || ''), stack, el('span', '', `${d.getMonth() + 1}/${d.getDate()}`));
    return col;
  }));
  $('legend').replaceChildren(...series.filter((s, i) => s.id || counts.some((c) => c[i])).map((s) => {
    const item = el('span');
    const dot = el('i', 'dot'); dot.style.setProperty('--cat', s.color);
    item.append(dot, s.name);
    return item;
  }));

  // Visit log
  const log = $('log');
  log.replaceChildren();
  let lastDay = null;
  for (const v of visits.slice(0, shown)) {
    if (dayKey(v.when) !== lastDay) {
      lastDay = dayKey(v.when);
      log.append(el('p', 'logday', lastDay === today ? 'Today' : dayFmt.format(v.when)));
    }
    const row = el('button', 'visit');
    row.type = 'button';
    const dot = el('i', 'dot'); dot.style.setProperty('--cat', v.cat ? v.cat.color : 'var(--unknown)');
    const who = el('span', 'who', v.cat ? v.cat.name : 'Unassigned');
    if (v.guess && v.cat) who.append(el('span', 'tag', 'Best guess'));
    if (v.fixed) who.append(el('span', 'tag set', 'Set by you'));
    row.append(el('span', 'time', timeFmt.format(v.when)), dot, who, el('span', 'lbs', `${v.weight.toFixed(1)} lb`));
    row.title = 'Change whose visit this was';
    row.addEventListener('click', () => {
      // Cycle: each cat in turn, then back to the robot's own answer.
      const order = cats.map((c) => c.id);
      const next = order[order.indexOf(v.cat ? v.cat.id : null) + 1];
      if (next !== undefined) saveCorrection(v.t, next);
      else if (v.fixed) saveCorrection(v.t, undefined);
      else saveCorrection(v.t, order[0]);
      render();
    });
    log.append(row);
  }
  $('more').hidden = visits.length <= shown;
}

$('more').addEventListener('click', () => { shown += 100; render(); });
load();
setInterval(load, 5 * 60 * 1000);
