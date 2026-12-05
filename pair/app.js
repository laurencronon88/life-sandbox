(function () {
  'use strict';
  var TRACKS = window.PAIR_TRACKS, LESSONS = window.PAIR_LESSONS;
  var STAGES = window.PAIR_STAGES, RECIPES = window.PAIR_RECIPES;
  var KEY = 'pair.v1';
  var main = document.getElementById('main');
  var toastEl = document.querySelector('.toast');
  var stageFilter = 'All';

  // ---------- state (kept on this device only) ----------
  var S = load();
  function blank() { return { done: {}, notes: {}, saved: [], rules: [] }; }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === 'object') return Object.assign(blank(), s);
    } catch (e) {}
    return blank();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  // ---------- helpers ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function promptHtml(p) { return esc(p).replace(/\[[^\]]+\]/g, '<mark>$&</mark>'); }
  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function niceDate(key) {
    var p = key.split('-');
    return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  }
  function track(id) { return TRACKS.filter(function (t) { return t.id === id; })[0]; }
  function inTrack(id) { return LESSONS.filter(function (l) { return l.track === id; }); }
  function lessonNo(l) { return inTrack(l.track).indexOf(l) + 1; }
  function doneCount() { return LESSONS.filter(function (l) { return S.done[l.id]; }).length; }
  // The suggested path weaves the four tracks: first lesson of each, then the second, and so on.
  function path() {
    var out = [], n = 0, added = true;
    while (added) {
      added = false;
      TRACKS.forEach(function (t) { var l = inTrack(t.id)[n]; if (l) { out.push(l); added = true; } });
      n++;
    }
    return out;
  }
  function nextLesson() { return path().filter(function (l) { return !S.done[l.id]; })[0] || null; }
  function activeDays() { var d = {}; Object.keys(S.done).forEach(function (k) { d[S.done[k]] = true; }); return d; }
  function streak() {
    var days = activeDays(), d = new Date(), n = 0;
    if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }
  function copy(text) {
    var ok = function () { toast('Copied'); };
    var fallback = function () {
      var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('Copy did not work. Select the text and copy it by hand.'); }
      t.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
    else fallback();
  }
  var HANDLES = '<i class="handle tl"></i><i class="handle tr"></i><i class="handle bl"></i><i class="handle br"></i>';

  // ---------- views ----------
  function weekHtml() {
    var days = activeDays(), now = new Date(), start = new Date(now);
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    var names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], h = '';
    for (var i = 0; i < 7; i++) {
      var d = new Date(start); d.setDate(start.getDate() + i);
      var k = dayKey(d), cls = (days[k] ? 'hit ' : '') + (k === dayKey(now) ? 'now' : '');
      h += '<span class="' + cls + '"><i></i>' + names[i] + (days[k] ? '<span class="sr"> done</span>' : '') + '</span>';
    }
    return '<div class="week" aria-label="This week">' + h + '</div>';
  }

  function viewToday() {
    var l = nextLesson(), n = doneCount(), st = streak();
    var didToday = activeDays()[dayKey(new Date())];
    var recipe = RECIPES[(new Date().getDate() + new Date().getMonth()) % RECIPES.length];
    var head = n === 0 ? 'Five minutes a day, with your hands on the tools.'
      : didToday ? 'Done for today. Use what you learned on real work.'
      : 'Ready for today’s five minutes?';
    var lessonHtml;
    if (l) {
      var t = track(l.track);
      lessonHtml =
        '<span class="frame-name is-selected-name">' + esc(t.name) + ' / Lesson ' + lessonNo(l) + ' of ' + inTrack(l.track).length + '</span>' +
        '<div class="frame selected today-frame">' + HANDLES +
          '<h2>' + esc(l.title) + '</h2>' +
          '<div class="read"><p>' + esc(l.idea[0]) + '</p></div>' +
          '<div class="row"><a class="btn" href="#/lesson/' + l.id + '">' + (didToday ? 'Start the next lesson' : n ? 'Start today’s lesson' : 'Start the first lesson') + '</a>' +
          '<span class="small">About 5 minutes, plus a prompt to try</span></div>' +
        '</div>';
    } else {
      lessonHtml =
        '<span class="frame-name is-selected-name">All 24 lessons done</span>' +
        '<div class="frame selected today-frame">' + HANDLES +
          '<h2>You have finished every lesson.</h2>' +
          '<div class="read"><p>The practice carries on in the playbook and in your weekly review. Your notes and rules are in My practice.</p></div>' +
          '<div class="row"><a class="btn" href="#/playbook">Open the playbook</a><a class="btn quiet" href="#/lesson/life-6">Do the weekly review</a></div>' +
        '</div>';
    }
    main.innerHTML =
      '<h1>' + esc(head) + '</h1>' +
      '<p class="lede">Pair teaches designers to work with AI: how to brief it, where it fits in the design process, and when to leave it out.</p>' +
      '<div class="today-grid"><div>' + lessonHtml + '</div>' +
      '<div class="side">' +
        '<span class="frame-name">This week</span><div class="frame">' +
          '<h3>' + (st > 1 ? st + ' days in a row' : st === 1 ? 'One day so far' : 'No lessons yet this week') + '</h3>' +
          weekHtml() +
          '<p class="small">' + n + ' of ' + LESSONS.length + ' lessons done. <a href="#/lessons">See all lessons</a></p>' +
        '</div>' +
        '<span class="frame-name" style="margin-top:2.2rem">From the playbook / ' + esc(recipe.stage) + '</span><div class="frame recipe-teaser">' +
          '<h3><a href="#/playbook/' + recipe.id + '">' + esc(recipe.title) + '</a></h3>' +
          '<p class="small">' + esc(recipe.when) + '</p>' +
        '</div>' +
      '</div></div>';
  }

  function viewLessons() {
    var next = nextLesson();
    var h = '<h1>Lessons</h1><p class="lede">Four tracks, six lessons each. Today picks the next one for you, moving between tracks. You can also take them in any order.</p>';
    TRACKS.forEach(function (t) {
      var ls = inTrack(t.id), d = ls.filter(function (l) { return S.done[l.id]; }).length;
      h += '<section class="track"><div class="track-head"><h2>' + esc(t.name) + '</h2><p>' + esc(t.blurb) + '</p><span class="count">' + d + ' of ' + ls.length + ' done</span></div><div class="thumbs">';
      ls.forEach(function (l, i) {
        var cls = S.done[l.id] ? ' is-done' : (next && next.id === l.id ? ' is-next' : '');
        var tag = S.done[l.id] ? 'Done' : (next && next.id === l.id ? 'Up next' : 'Lesson ' + (i + 1));
        h += '<a class="thumb' + cls + '" href="#/lesson/' + l.id + '"><span class="frame-name">' + tag + '</span><span class="card">' + esc(l.title) + '</span></a>';
      });
      h += '</div></section>';
    });
    main.innerHTML = h;
  }

  function viewLesson(id) {
    var l = LESSONS.filter(function (x) { return x.id === id; })[0];
    if (!l) return viewLessons();
    var t = track(l.track), h = '';
    h += '<article class="lesson"><a class="back" href="#/lessons">All lessons</a>' +
      '<span class="frame-name">' + esc(t.name) + ' / Lesson ' + lessonNo(l) + ' of ' + inTrack(l.track).length + '</span>' +
      '<h1>' + esc(l.title) + '</h1>' +
      '<div class="read">' + l.idea.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>';
    if (l.compare) {
      h += '<section><h2>Side by side</h2><div class="compare">' +
        '<figure class="weak"><figcaption>A thin ask</figcaption><blockquote>' + esc(l.compare.weak) + '</blockquote></figure>' +
        '<figure class="better"><figcaption>A fuller one</figcaption><blockquote>' + esc(l.compare.better) + '</blockquote></figure>' +
        '</div><p class="why">' + esc(l.compare.why) + '</p></section>';
    }
    h += '<section><h2>Try it</h2><p>' + esc(l.tryIt.intro) + ' Copy the prompt into the AI tool you use and replace the highlighted parts.</p>' +
      '<div class="prompt" id="prompt">' + promptHtml(l.tryIt.prompt) + '</div>' +
      '<button class="btn quiet sm" data-copy="lesson">Copy prompt</button></section>' +
      '<section><label class="q" for="note">' + esc(l.reflect) + '</label>' +
      '<textarea id="note" placeholder="A line or two is enough. Saved on this device as you type.">' + esc(S.notes[l.id] || '') + '</textarea></section>' +
      '<section><p class="keep">' + esc(l.keep) + '</p></section>' +
      '<div class="finish row" id="finish"></div></article>';
    main.innerHTML = h;

    document.getElementById('note').addEventListener('input', function (e) {
      var v = e.target.value; if (v.trim()) S.notes[l.id] = v; else delete S.notes[l.id]; save();
    });
    main.querySelector('[data-copy]').addEventListener('click', function () { copy(l.tryIt.prompt); });
    drawFinish(l);
  }
  function drawFinish(l) {
    var f = document.getElementById('finish'), nx = nextLesson();
    if (S.done[l.id]) {
      f.innerHTML = '<span class="btn done" aria-live="polite">Done on ' + esc(niceDate(S.done[l.id])) + '</span>' +
        (nx ? '<a class="btn quiet" href="#/lesson/' + nx.id + '">Next: ' + esc(nx.title) + '</a>' : '<a class="btn quiet" href="#/practice">See my practice</a>') +
        '<button class="btn quiet sm" id="undo">Mark as not done</button>';
      document.getElementById('undo').addEventListener('click', function () { delete S.done[l.id]; save(); drawFinish(l); });
    } else {
      f.innerHTML = '<button class="btn" id="finishBtn">Mark lesson done</button><span class="small">Best after you have tried the prompt.</span>';
      document.getElementById('finishBtn').addEventListener('click', function () {
        S.done[l.id] = dayKey(new Date()); save(); drawFinish(l); toast('Lesson done');
      });
    }
  }

  function viewPlaybook(openId) {
    var filters = ['All'].concat(STAGES).concat(['Saved']);
    var list = RECIPES.filter(function (r) {
      return stageFilter === 'All' || (stageFilter === 'Saved' ? S.saved.indexOf(r.id) > -1 : r.stage === stageFilter);
    });
    var h = '<h1>Playbook</h1><p class="lede">Prompts for specific design tasks. Open one, copy it, fill in the highlighted parts, and read the check before you rely on the result.</p>' +
      '<div class="chips" role="group" aria-label="Filter by stage">' + filters.map(function (f) {
        return '<button class="chip" aria-pressed="' + (f === stageFilter) + '" data-filter="' + f + '">' + f + '</button>';
      }).join('') + '</div><div class="recipes">';
    if (!list.length) h += '<p class="empty">Nothing saved yet. Open a recipe and choose Save to keep it here.</p>';
    list.forEach(function (r) {
      var saved = S.saved.indexOf(r.id) > -1;
      h += '<details class="recipe" id="' + r.id + '"' + (r.id === openId ? ' open' : '') + '><summary>' +
        '<span class="stage">' + esc(r.stage) + '</span>' +
        '<span><h3>' + esc(r.title) + '</h3><span class="when">' + esc(r.when) + '</span></span>' +
        '<span>' + (saved ? '<span class="saved-flag">Saved</span>' : '') + '</span></summary>' +
        '<div class="body"><div class="prompt">' + promptHtml(r.prompt) + '</div>' +
        '<div class="row"><button class="btn sm" data-copy="' + r.id + '">Copy prompt</button>' +
        '<button class="btn quiet sm" data-save="' + r.id + '">' + (saved ? 'Remove from saved' : 'Save') + '</button></div>' +
        '<p class="check"><strong>Check first.</strong> ' + esc(r.check) + '</p></div></details>';
    });
    main.innerHTML = h + '</div>';
    if (openId) { var el = document.getElementById(openId); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  function viewPractice() {
    var n = doneCount(), bars = '';
    path().forEach(function (l) { bars += '<i class="' + (S.done[l.id] ? 'on' : '') + '" title="' + esc(l.title) + '"></i>'; });
    var notes = LESSONS.filter(function (l) { return S.notes[l.id]; });
    var h = '<h1>My practice</h1><p class="lede">Your progress, the rules you set for yourself, and what you noticed along the way. Everything here stays on this device.</p>' +
      '<div class="progress" role="img" aria-label="' + n + ' of ' + LESSONS.length + ' lessons done">' + bars + '</div>' +
      '<p class="small">' + n + ' of ' + LESSONS.length + ' lessons done' + (streak() > 1 ? ', ' + streak() + ' days in a row' : '') + '</p>' +
      '<div class="two"><div><h2>My rules</h2><p class="small">Your own lines for working with AI. Add them as you form opinions.</p>' +
      '<ul class="rules">' + (S.rules.length ? S.rules.map(function (r, i) {
        return '<li><span>' + esc(r) + '</span><button data-del="' + i + '" aria-label="Remove rule: ' + esc(r) + '">Remove</button></li>';
      }).join('') : '<li><span style="color:var(--soft)">No rules yet. For example: I write my own view down before I ask for one.</span></li>') + '</ul>' +
      '<form class="add-rule" id="ruleForm"><input type="text" id="ruleInput" aria-label="New rule" placeholder="Add a rule" maxlength="200"><button class="btn sm">Add rule</button></form></div>' +
      '<div><h2>My notes</h2><p class="small">What you wrote at the end of each lesson.</p>' +
      (notes.length ? notes.map(function (l) {
        return '<div class="note"><a href="#/lesson/' + l.id + '">' + esc(l.title) + '</a><p>' + esc(S.notes[l.id]) + '</p></div>';
      }).join('') : '<p style="color:var(--soft)">No notes yet. Each lesson ends with one question; your answers collect here.</p>') +
      '</div></div>' +
      '<div class="data"><h3>Your data</h3><p class="small" style="max-width:36rem">Progress is stored in this browser only. Download a backup to move it to another device or keep a copy.</p>' +
      '<div class="row"><button class="btn quiet sm" id="export">Download backup</button>' +
      '<label class="btn quiet sm" style="cursor:pointer">Restore from backup<input type="file" id="import" accept="application/json,.json" hidden></label>' +
      '<button class="btn quiet sm" id="reset">Erase everything</button></div></div>';
    main.innerHTML = h;

    document.getElementById('ruleForm').addEventListener('submit', function (e) {
      e.preventDefault(); var v = document.getElementById('ruleInput').value.trim();
      if (!v) return; S.rules.push(v); save(); viewPractice(); document.getElementById('ruleInput').focus();
    });
    document.getElementById('export').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
      a.download = 'pair-backup-' + dayKey(new Date()) + '.json'; a.click(); URL.revokeObjectURL(a.href);
    });
    document.getElementById('import').addEventListener('change', function (e) {
      var file = e.target.files[0]; if (!file) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = JSON.parse(r.result);
          if (!d || typeof d.done !== 'object' || !Array.isArray(d.rules)) throw 0;
          S = Object.assign(blank(), { done: d.done, notes: d.notes || {}, saved: d.saved || [], rules: d.rules });
          save(); viewPractice(); toast('Backup restored');
        } catch (err) { toast('That file is not a Pair backup.'); }
      };
      r.readAsText(file);
    });
    document.getElementById('reset').addEventListener('click', function () {
      if (confirm('Erase all progress, notes and rules on this device? This cannot be undone.')) { S = blank(); save(); viewPractice(); toast('Erased'); }
    });
  }

  // one listener for the playbook and rule buttons
  main.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.filter) { stageFilter = b.dataset.filter; viewPlaybook(); }
    else if (b.dataset.copy && b.dataset.copy !== 'lesson') {
      copy(RECIPES.filter(function (r) { return r.id === b.dataset.copy; })[0].prompt);
    } else if (b.dataset.save) {
      var i = S.saved.indexOf(b.dataset.save);
      if (i > -1) S.saved.splice(i, 1); else S.saved.push(b.dataset.save);
      save(); toast(i > -1 ? 'Removed from saved' : 'Saved'); viewPlaybook(b.dataset.save);
    } else if (b.dataset.del) { S.rules.splice(+b.dataset.del, 1); save(); viewPractice(); }
  });

  // ---------- routing ----------
  function route() {
    var parts = location.hash.replace(/^#\/?/, '').split('/'), tab = parts[0] || 'today';
    if (tab === 'lesson') { viewLesson(parts[1]); tab = 'lessons'; }
    else if (tab === 'lessons') viewLessons();
    else if (tab === 'playbook') { if (parts[1]) stageFilter = 'All'; viewPlaybook(parts[1]); }
    else if (tab === 'practice') viewPractice();
    else { tab = 'today'; viewToday(); }
    document.querySelectorAll('.tabs a').forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (!(tab === 'playbook' && parts[1])) window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
