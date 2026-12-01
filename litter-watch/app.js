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
  if (window.LITTER_WATCH_PREVIEW) {  // single-file preview with built-in sample data
    data = window.LITTER_WATCH_PREVIEW;
    return render();
  }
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
  const names = { whisker: 'Litter-Robot', petlibro: 'feeders and fountain' };
  const late = Object.entries(data.sources || { whisker: data.updated })
    .filter(([, at]) => (now - new Date(at)) / 60000 > STALE_MINUTES)
    .map(([key, at]) => `${names[key] || key} (last update ${dayFmt.format(new Date(at))}, ${timeFmt.format(new Date(at))})`);
  banner.hidden = !(data.note || data.demo || late.length);
  banner.textContent = data.note ? data.note : data.demo
    ? 'Sample data. Your own cats appear here once the collector has run with your logins (see the README).'
    : `Out of date: ${late.join('; ')}.`;

  $('robot').replaceChildren(...data.robots.flatMap((r) => [
    el('span', 'chip', `${r.name}: ${r.online ? r.status : 'offline'}`),
    el('span', 'chip', `Litter ${r.litter_level}%`),
    el('span', 'chip', `Drawer ${r.waste_drawer_level}% full`),
  ]));

  // Cat cards
  const health = [];
  const median = (xs) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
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
    if (last && now - last.when > 24 * 36e5) health.push(`${cat.name} has no litter box visit recorded in over 24 hours.`);
    else if (perDay >= 1 && todayCount >= Math.max(perDay * 2, perDay + 3)) health.push(`${cat.name} has used the litter box ${todayCount} times today, about double the usual ${perDay.toFixed(1)}.`);
    // Weight trend: this week against about a month ago, using only visits we are sure of.
    const sure = mine.filter((v) => !v.guess);
    const recent = sure.filter((v) => now - v.when < 7 * 864e5).map((v) => v.weight);
    const before = sure.filter((v) => now - v.when > 21 * 864e5 && now - v.when < 35 * 864e5).map((v) => v.weight);
    if (recent.length >= 5 && before.length >= 5) {
      const change = (median(recent) - median(before)) / median(before);
      if (Math.abs(change) >= 0.05) health.push(`${cat.name}'s weight is ${change < 0 ? 'down' : 'up'} ${Math.abs(change * 100).toFixed(0)}% in about a month (${median(before).toFixed(1)} to ${median(recent).toFixed(1)} lb).`);
    }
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

  for (const r of data.robots) {
    if (!r.online) health.push(`${r.name} is offline.`);
    if (r.waste_drawer_level >= 80) health.push(`${r.name}'s waste drawer is ${r.waste_drawer_level}% full.`);
  }
  renderFeeding(health);
  renderCare(cats, health);
  $('health').replaceChildren(...(health.length ? health.map((t) => el('li', 'flag', t)) : [el('li', 'clear', 'Nothing unusual right now.')]));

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

function renderFeeding(health) {
  const feeding = data.feeding;
  $('feeding').hidden = !feeding;
  if (!feeding) return;
  const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
  const lastMeal = {};
  for (const m of feeding.meals) lastMeal[m.device] ??= new Date(m.t);

  $('devices').replaceChildren(...feeding.devices.map((d) => {
    const card = el('article', 'cat');
    card.style.setProperty('--cat', d.kind === 'fountain' ? 'var(--c1)' : 'var(--c3)');
    card.append(el('h3', '', d.name));
    let stats;
    if (d.kind === 'fountain') {
      card.append(el('p', 'ago', d.water_ml_today != null ? `${d.water_ml_today} ml` : '–'), el('p', 'muted small', 'drunk today'));
      stats = [['Water level', d.water_level != null ? `${d.water_level}%` : '–'], ['Filter', d.filter_days != null ? days(d.filter_days) : '–'], ['Cleaning', d.cleaning_days != null ? days(d.cleaning_days) : '–']];
      if (d.water_level != null && d.water_level <= 20) health.push(`${d.name} is down to ${d.water_level}% water.`);
      if (d.filter_days != null && d.filter_days <= 0) health.push(`${d.name}'s filter is due for replacement.`);
      if (d.cleaning_days != null && d.cleaning_days <= 0) health.push(`${d.name} is due for cleaning.`);
    } else {
      const last = lastMeal[d.id];
      card.append(el('p', 'ago', last ? ago(last) : 'No meals yet'), el('p', 'muted small', last ? `Last meal dispensed at ${timeFmt.format(last)}` : 'No dispensed meal on record'));
      stats = [['Meals today', d.meals_today ?? '–'], ['Portions today', d.portions_today ?? '–'], ['Food', d.food_ok == null ? '–' : d.food_ok ? 'OK' : 'Low']];
      if (d.food_ok === false) health.push(`${d.name} is low on food.`);
      if (d.desiccant_days != null && d.desiccant_days <= 0) health.push(`${d.name}'s desiccant is due for replacement.`);
    }
    if (!d.online) health.push(`${d.name} is offline.`);
    const dl = el('dl');
    for (const [k, v] of stats) { const cell = el('div'); cell.append(el('dt', '', k), el('dd', '', v)); dl.append(cell); }
    card.append(dl);
    return card;
  }));

  // Water per day. The newest row is the day still in progress.
  const fountains = new Set(feeding.devices.filter((d) => d.kind === 'fountain').map((d) => d.id));
  const rows = Object.entries(feeding.daily).map(([date, devs]) => [date, Object.entries(devs).reduce((sum, [id, t]) => sum + (fountains.has(id) ? t.water_ml || 0 : 0), 0)]);
  const shownRows = rows.slice(-14);
  const max = Math.max(1, ...shownRows.map((r) => r[1]));
  $('water').replaceChildren(...shownRows.map(([date, ml]) => {
    const col = el('div', 'day');
    const stack = el('div', 'stack');
    const bar = el('i'); bar.style.height = `${(ml / max) * 92}px`; bar.style.setProperty('--cat', 'var(--c1)');
    stack.append(bar);
    const [, m, d] = date.split('-');
    col.append(el('b', '', ml || ''), stack, el('span', '', `${+m}/${+d}`));
    return col;
  }));
  const full = rows.slice(0, -1);
  if (fountains.size && full.length >= 5) {
    const [, latest] = full[full.length - 1];
    const prior = full.slice(-8, -1).map((r) => r[1]);
    const usual = prior.reduce((a, b) => a + b, 0) / prior.length;
    if (usual > 0 && latest >= usual * 1.5) health.push(`Water intake jumped: ${latest} ml on the last full day against a usual ${Math.round(usual)} ml.`);
    else if (usual > 0 && latest <= usual * 0.6) health.push(`Water intake dropped: ${latest} ml on the last full day against a usual ${Math.round(usual)} ml.`);
  }

  const deviceName = Object.fromEntries(feeding.devices.map((d) => [d.id, d.name]));
  $('meals').replaceChildren(...feeding.meals.slice(0, 8).map((m) => {
    const when = new Date(m.t);
    const row = el('div', 'visit plain');
    const who = el('span', 'who', deviceName[m.device] || 'Feeder');
    if (m.cat) who.append(el('span', 'tag set', m.cat));
    row.append(el('span', 'time wide', `${dayKey(when) === dayKey(new Date()) ? 'Today' : `${when.getMonth() + 1}/${when.getDate()}`} ${timeFmt.format(when)}`), who,
      el('span', 'lbs', m.portions != null ? `${m.portions} portion${m.portions === 1 ? '' : 's'}` : ''));
    return row;
  }));
}

// ---- Vet records and reminders (stored in this browser only) ----
const CARE_KEY = 'litter-watch-care';
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dateFmt = new Intl.DateTimeFormat([], { year: 'numeric', month: 'short', day: 'numeric' });
const REPEATS = { 1: 'monthly', 3: 'every 3 months', 6: 'every 6 months', 12: 'yearly' };
let careMemory = [];

function careItems() {
  try { return JSON.parse(localStorage.getItem(CARE_KEY)) || []; } catch { return careMemory; }
}
function saveCare(items) {
  careMemory = items;
  try { localStorage.setItem(CARE_KEY, JSON.stringify(items)); } catch { $('careMsg').textContent = 'This browser is not saving data, so entries will be lost when the page closes.'; }
  render();
}
function validCare(x) {
  return x && typeof x.id === 'string' && typeof x.text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && typeof x.type === 'string';
}

function renderCare(cats, health) {
  const items = careItems();
  const catName = (id) => (cats.find((c) => c.id === id) || {}).name || 'All cats';
  const select = $('careForm').elements.cat;
  if (select.options.length !== cats.length + 1) {
    select.replaceChildren(new Option('All cats', 'all'), ...cats.map((c) => new Option(c.name, c.id)));
  }
  const today = isoDay(new Date());
  const soon = isoDay(new Date(Date.now() + 7 * 864e5));
  const row = (item, label, tag, actions) => {
    const div = el('div', 'visit plain');
    const who = el('span', 'who', `${catName(item.cat)}: ${item.text}`);
    if (tag) who.append(el('span', tag[1], tag[0]));
    div.append(el('span', 'time wide', label), who, ...actions.map(([text, fn]) => {
      const b = el('button', 'mini', text); b.type = 'button'; b.addEventListener('click', fn); return b;
    }));
    return div;
  };
  const remove = (item) => () => { if (confirm(`Delete "${item.text}"?`)) saveCare(careItems().filter((x) => x.id !== item.id)); };

  const reminders = items.filter((x) => x.type === 'reminder').sort((a, b) => a.date.localeCompare(b.date));
  $('reminders').replaceChildren(...(reminders.length ? reminders.map((item) => {
    const overdue = item.date < today;
    if (overdue) health.push(`Overdue since ${dateFmt.format(fromDay(item.date))}: ${item.text} (${catName(item.cat)}).`);
    else if (item.date <= soon) health.push(`Due ${item.date === today ? 'today' : dateFmt.format(fromDay(item.date))}: ${item.text} (${catName(item.cat)}).`);
    const tag = overdue ? ['Overdue', 'tag'] : item.repeat ? [`Repeats ${REPEATS[item.repeat]}`, 'tag set'] : null;
    return row(item, dateFmt.format(fromDay(item.date)), tag, [['Done', () => {
      // Log it as a record, then move a repeating reminder to its next date.
      const all = careItems().filter((x) => x.id !== item.id);
      all.push({ id: crypto.randomUUID(), type: 'Note', cat: item.cat, text: `Done: ${item.text}`, date: today });
      if (item.repeat) {
        const next = fromDay(item.date < today ? today : item.date);
        next.setMonth(next.getMonth() + item.repeat);
        all.push({ ...item, date: isoDay(next) });
      }
      saveCare(all);
    }], ['Delete', remove(item)]]);
  }) : [el('p', 'muted small', 'No reminders yet.')]));

  const records = items.filter((x) => x.type !== 'reminder').sort((a, b) => b.date.localeCompare(a.date));
  $('records').replaceChildren(...(records.length ? records.map((item) =>
    row(item, dateFmt.format(fromDay(item.date)), [item.type, 'tag set'], [['Delete', remove(item)]])) : [el('p', 'muted small', 'No records yet.')]));
}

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
    if (item.type === 'reminder' && +f.repeat.value) item.repeat = +f.repeat.value;
    if (!item.text) return;
    f.text.value = '';
    saveCare([...careItems(), item]);
  });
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
      if (!Array.isArray(incoming) || !incoming.every(validCare)) throw new Error('bad file');
      const have = new Set(careItems().map((x) => x.id));
      const fresh = incoming.filter((x) => !have.has(x.id));
      saveCare([...careItems(), ...fresh]);
      $('careMsg').textContent = `Imported ${fresh.length} new entr${fresh.length === 1 ? 'y' : 'ies'}.`;
    } catch {
      $('careMsg').textContent = 'That file is not a Litter Watch export, so nothing was imported.';
    }
  });
})();

$('more').addEventListener('click', () => { shown += 100; render(); });
load();
setInterval(load, 5 * 60 * 1000);
