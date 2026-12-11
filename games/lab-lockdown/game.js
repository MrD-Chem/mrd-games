/* Lab Lockdown - game.js
   Part 1 (top): pure functions with no page code: reading numbers, checking every kind of answer,
   starting a run (picking puzzle variants and the door code), timing, stars, saving. verify.js and
   test.js load this part too (no page needed).
   Part 2 (bottom): the screens, the lab scene, the puzzle dialog and the door keypad. */
(function (root) {
  'use strict';

  var D = root.LL_DATA;
  var STORE_KEY = 'mrd-lab-lockdown';
  var HINT_PEN = [60, 120];      // seconds added for hint 1 and hint 2
  var SOL_PEN = 300;             // seconds added for "Show solution"
  var TRIES_FOR_SOLUTION = 3;    // wrong tries before "Show solution" appears
  var STAR_TIMES = [40 * 60, 55 * 60];   // final time (clock + penalties) for 3 and 2 stars

  /* ================= PART 1: PURE FUNCTIONS ================= */

  var STATIONS = D.STATIONS, PUZZLES = D.PUZZLES;
  var LOCKS = [];                 // [{id, station, puzzles}] in station order (7 locks)
  STATIONS.forEach(function (s) { s.locks.forEach(function (l) { LOCKS.push({ id: l.id, name: l.name, station: s.id, puzzles: l.puzzles }); }); });
  var PUZZLE_IDS = [];
  LOCKS.forEach(function (l) { l.puzzles.forEach(function (p) { PUZZLE_IDS.push(p); }); });

  function stationById(id) { for (var i = 0; i < STATIONS.length; i++) if (STATIONS[i].id === id) return STATIONS[i]; return null; }
  function stationPuzzles(s) { var a = []; s.locks.forEach(function (l) { a = a.concat(l.puzzles); }); return a; }

  // mulberry32: small seeded random numbers (same seed -> same pictures)
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function shuffle(arr, rnd) {
    var a = arr.slice(), i, j, t;
    rnd = rnd || Math.random;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = b; b = a % b; a = t; } return a; }

  /* ---- reading a typed number ----
     Accepts 2.67, 2.67 g/mL, 1,204, 6.02e23, 6.02E+23, 6.02 x 10^23, 6.02×10^23, 6.02*10^23, 6.02 x 10²³, 6.02 x 10 23, 39.2 %.
     Returns NaN when it can't read a number. */
  var SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };
  function parseNum(str) {
    if (str == null) return NaN;
    var s = String(str).trim().toLowerCase();
    if (!s) return NaN;
    s = s.replace(/[−–—]/g, '-');
    // superscript exponent right after "10" (6.02 x 10²³); any other superscript belongs to a unit (cm³) and is dropped
    s = s.replace(/(10\s*)([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)/g, function (m, ten, sup) { return ten + '^' + sup.split('').map(function (c) { return SUPER[c]; }).join(''); });
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]/g, '');
    s = s.replace(/\s+/g, ' ');
    // thousands commas like 1,204 or 12,345.6 ; otherwise a comma is a decimal point
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?(\D|$)/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(/,/g, '.');
    var m = /^([-+]?(?:\d+\.?\d*|\.\d+))\s*(?:e\s*([-+]?\d+)|(?:x|×|\*|·)\s*10\s*(?:\^|\*\*)?\s*\(?\s*([-+]?\d+)\s*\)?)?\s*(.*)$/.exec(s);
    if (!m) return NaN;
    var rest = m[4] || '';
    if (/^[\d.,]/.test(rest) || /^[x×*·]\s*10/.test(rest)) return NaN;   // "12 34", "2.6.7", "6.02 x 10" (no power): can't be sure what was meant
    var v = parseFloat(m[1]);
    var ex = m[2] != null ? m[2] : m[3];
    if (ex != null) v = v * Math.pow(10, parseInt(ex, 10));
    return isFinite(v) ? v : NaN;
  }

  function checkNumber(f, raw) {
    var v = parseNum(raw);
    if (raw == null || String(raw).trim() === '') return { ok: false, empty: true };
    if (isNaN(v)) return { ok: false, bad: true, msg: 'nan' };
    var a = f.answer, ok;
    if (f.int) ok = Math.abs(v - a) < 1e-9;
    else if (f.abs) ok = Math.abs(v - a) <= f.abs + 1e-12;
    else ok = Math.abs(v - a) <= (f.tol == null ? 0.015 : f.tol) * Math.abs(a) + 1e-12;
    if (ok) return { ok: true };
    var res = { ok: false };
    if (v !== 0 && a !== 0 && !f.int) {
      var r = v / a, k = Math.round(Math.log(Math.abs(r)) / Math.LN10);
      if (k !== 0 && Math.abs(r / Math.pow(10, k) - 1) <= (f.tol || 0.015) + 0.005 && r > 0) res.msg = 'power';
    }
    return res;
  }

  // coefficient lock: tally atoms with the student's coefficients
  function tally(species, nR, coefs) {
    var left = {}, right = {}, els = [];
    species.forEach(function (sp, i) {
      Object.keys(sp.counts).forEach(function (e) {
        if (els.indexOf(e) < 0) els.push(e);
        var side = i < nR ? left : right;
        side[e] = (side[e] || 0) + sp.counts[e] * (coefs[i] || 0);
      });
    });
    var off = els.filter(function (e) { return (left[e] || 0) !== (right[e] || 0); });
    return { left: left, right: right, elements: els, off: off };
  }
  function checkCoef(f, coefs) {
    if (!coefs || coefs.some(function (c) { return !(c >= 1) || c !== Math.floor(c); })) return { ok: false, empty: true };
    var t = tally(f.species, f.nR, coefs);
    if (t.off.length) return { ok: false, msg: 'unbalanced', off: t.off, tally: t };
    var same = coefs.every(function (c, i) { return c === f.answer[i]; });
    if (same) return { ok: true, tally: t };
    return { ok: false, msg: 'notLowest', tally: t };
  }

  function sameList(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }

  // Check one field. value shapes: number -> string; choice/ptable -> id; coef -> [ints]; order/tiles -> [ids];
  // build -> {cat, an, n:[a,b]}; name -> [ids]
  function checkField(f, val) {
    switch (f.type) {
      case 'number': return checkNumber(f, val);
      case 'choice': case 'ptable':
        if (val == null || val === '') return { ok: false, empty: true };
        return { ok: val === f.answer };
      case 'coef': return checkCoef(f, val);
      case 'order':
        if (!val || !val.length) return { ok: false, empty: true };
        return { ok: sameList(val, f.answer), msg: val.length !== f.answer.length ? 'length' : null };
      case 'tiles':
        if (!val || !val.length) return { ok: false, empty: true };
        return { ok: sameList(val.slice().sort(), f.answer.slice().sort()) };
      case 'name':
        if (!val || val.some(function (x) { return x == null; })) return { ok: false, empty: true };
        return { ok: sameList(val, f.answer) };
      case 'build':
        if (!val || !val.cat || !val.an) return { ok: false, empty: true };
        var A = f.answer;
        if (val.cat !== A.cat || val.an !== A.an) return { ok: false, msg: 'ions' };
        if (val.n[0] === A.n[0] && val.n[1] === A.n[1]) return { ok: true };
        if (val.n[0] * A.n[1] === val.n[1] * A.n[0]) return { ok: false, msg: 'reduce' };
        return { ok: false, msg: 'subs' };
    }
    return { ok: false };
  }
  function checkAll(fields, vals) {
    var res = fields.map(function (f, i) { return checkField(f, vals[i]); });
    return {
      results: res,
      empty: res.some(function (r) { return r.empty; }),
      ok: res.every(function (r) { return r.ok; }),
      right: res.filter(function (r) { return r.ok; }).length
    };
  }

  // Build a formula like Fe2(SO4)3 from two ion tiles and subscripts (for the Swap and Drop preview)
  function buildFormula(cat, an, n) {
    function part(t, k) { if (!t) return ''; if (k === 1) return t.f; return t.poly ? '(' + t.f + ')' + k : t.f + k; }
    return part(cat, n[0]) + part(an, n[1]);
  }

  /* ---- runs ---- */
  // Pick a variant for every puzzle (a different one from last time where possible) and a 6-digit door code.
  function newRun(prevPick, rnd) {
    rnd = rnd || Math.random;
    var pick = {};
    PUZZLE_IDS.forEach(function (id) {
      var p = PUZZLES[id];
      if (p.same) return;
      var n = p.variants.length, choices = [];
      for (var i = 0; i < n; i++) if (!(prevPick && n > 1 && prevPick[id] === i)) choices.push(i);
      pick[id] = choices[Math.floor(rnd() * choices.length)];
    });
    PUZZLE_IDS.forEach(function (id) { var p = PUZZLES[id]; if (p.same) pick[id] = Math.min(pick[p.same], p.variants.length - 1); });
    var digits;
    do { digits = STATIONS.map(function () { return Math.floor(rnd() * 10); }); }
    while (digits.every(function (d) { return d === digits[0]; }));
    return { v: 1, seed: Math.floor(rnd() * 1e9), pick: pick, done: {}, stats: {}, digits: digits, elapsed: 0, penalty: 0, escaped: false };
  }
  function statOf(run, id) { return run.stats[id] || (run.stats[id] = { w: 0, h: 0, s: false }); }
  function lockOpen(run, lock) { return lock.puzzles.every(function (p) { return !!run.done[p]; }); }
  function stationOpen(run, s) { return s.locks.every(function (l) { return lockOpen(run, l); }); }
  function counts(run) {
    var locks = LOCKS.filter(function (l) { return lockOpen(run, l); }).length;
    var stations = STATIONS.filter(function (s) { return stationOpen(run, s); }).length;
    var hints = 0, sols = 0;
    Object.keys(run.stats).forEach(function (k) { hints += run.stats[k].h; if (run.stats[k].s) sols++; });
    return { locks: locks, stations: stations, hints: hints, solutions: sols, solved: Object.keys(run.done).length };
  }
  function nextPuzzle(run, s) { var list = stationPuzzles(s); for (var i = 0; i < list.length; i++) if (!run.done[list[i]]) return list[i]; return null; }
  function variantOf(run, id) { var p = PUZZLES[id]; return p.variants[Math.min(run.pick[id] || 0, p.variants.length - 1)]; }
  function codeOf(run) { return run.digits.join(''); }

  // Penalty bookkeeping (pure: returns seconds added)
  function useHint(run, id) {
    var st = statOf(run, id);
    if (st.h >= 2) return 0;
    var add = HINT_PEN[st.h];
    st.h += 1; run.penalty += add;
    return add;
  }
  function useSolution(run, id) {
    var st = statOf(run, id);
    if (st.s) return 0;
    st.s = true; run.penalty += SOL_PEN; run.done[id] = true;
    return SOL_PEN;
  }
  function wrongTry(run, id) { var st = statOf(run, id); st.w += 1; return st.w; }
  function solve(run, id) { run.done[id] = true; }

  function finalTime(run) { return Math.round(run.elapsed) + run.penalty; }
  function starsFor(t) { return t <= STAR_TIMES[0] ? 3 : t <= STAR_TIMES[1] ? 2 : 1; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = h ? (m < 10 ? '0' : '') + m : String(m);
    return (h ? h + ':' : '') + mm + ':' + (s < 10 ? '0' : '') + s;
  }

  // "What to review" list: per unit, the puzzles where the student used a hint, the solution, or missed 2+ times.
  function reviewList(run) {
    var out = [];
    STATIONS.forEach(function (s) {
      var items = [];
      stationPuzzles(s).forEach(function (id) {
        var st = run.stats[id]; if (!st) return;
        var tags = [];
        if (st.s) tags.push('needed the solution');
        if (st.h) tags.push(st.h === 1 ? '1 hint' : '2 hints');
        if (st.w >= 2) tags.push(st.w + ' misses');
        if (st.s || st.h || st.w >= 2) items.push({ id: id, topic: PUZZLES[id].topic, tags: tags, weight: (st.s ? 4 : 0) + st.h + (st.w >= 2 ? 1 : 0) });
      });
      if (items.length) out.push({ unit: s.unit, unitName: s.unitName, items: items.sort(function (a, b) { return b.weight - a.weight; }) });
    });
    return out;
  }

  /* ---- saving ---- */
  function cardText(save) {
    var r = save.run, best = save.best;
    if (r && !r.escaped) {
      var n = counts(r).locks;
      return best ? n + ' of 7 locks · best ' + fmtTime(best.t) : n + ' of 7 locks open';
    }
    if (best) return 'Escaped in ' + fmtTime(best.t) + ' ' + '★★★'.slice(0, best.stars) + '☆☆☆'.slice(0, 3 - best.stars);
    return '';
  }
  function validRun(r) {
    if (!r || typeof r !== 'object' || !r.pick || !r.done || !r.stats || !Array.isArray(r.digits) || r.digits.length !== STATIONS.length) return false;
    for (var i = 0; i < PUZZLE_IDS.length; i++) {
      var id = PUZZLE_IDS[i], k = r.pick[id];
      if (typeof k !== 'number' || k < 0 || k >= PUZZLES[id].variants.length) return false;
    }
    return r.digits.every(function (d) { return d >= 0 && d <= 9 && d === Math.floor(d); });
  }
  function cleanSave(raw) {
    var out = { v: 1, run: null, best: null, last: null, card: '' };
    if (raw && typeof raw === 'object') {
      if (validRun(raw.run) && !raw.run.escaped) {
        var r = raw.run;
        r.elapsed = Math.max(0, Number(r.elapsed) || 0);
        r.penalty = Math.max(0, Number(r.penalty) || 0);
        Object.keys(r.done).forEach(function (k) { if (!PUZZLES[k]) delete r.done[k]; });
        Object.keys(r.stats).forEach(function (k) {
          var st = r.stats[k];
          if (!PUZZLES[k] || !st || typeof st !== 'object') { delete r.stats[k]; return; }
          r.stats[k] = { w: Math.max(0, Math.floor(Number(st.w) || 0)), h: Math.min(2, Math.max(0, Math.floor(Number(st.h) || 0))), s: !!st.s };
        });
        out.run = r;
      }
      if (raw.best && Number(raw.best.t) > 0) out.best = { t: Math.round(Number(raw.best.t)), stars: Math.min(3, Math.max(1, Math.floor(Number(raw.best.stars) || 1))) };
      if (raw.last && typeof raw.last === 'object') out.last = raw.last;
    }
    out.card = cardText(out);
    return out;
  }
  function createStore(getStorage) {
    function storage() { try { return getStorage(); } catch (e) { return null; } }
    function load() {
      try { var s = storage(), raw = s && s.getItem(STORE_KEY); return cleanSave(raw ? JSON.parse(raw) : null); }
      catch (e) { return cleanSave(null); }
    }
    var data = load();
    return {
      data: data,
      save: function () {
        data.card = cardText(data);
        try { var s = storage(); if (s) s.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* keep playing */ }
      }
    };
  }

  var LL = {
    LOCKS: LOCKS, PUZZLE_IDS: PUZZLE_IDS, HINT_PEN: HINT_PEN, SOL_PEN: SOL_PEN, STAR_TIMES: STAR_TIMES,
    rng: rng, shuffle: shuffle, parseNum: parseNum, checkNumber: checkNumber, checkCoef: checkCoef, tally: tally,
    checkField: checkField, checkAll: checkAll, buildFormula: buildFormula, newRun: newRun, counts: counts,
    lockOpen: lockOpen, stationOpen: stationOpen, nextPuzzle: nextPuzzle, variantOf: variantOf, codeOf: codeOf,
    useHint: useHint, useSolution: useSolution, wrongTry: wrongTry, solve: solve, statOf: statOf,
    finalTime: finalTime, starsFor: starsFor, fmtTime: fmtTime, reviewList: reviewList,
    cardText: cardText, cleanSave: cleanSave, createStore: createStore, stationById: stationById, stationPuzzles: stationPuzzles
  };
  root.LL_GAME = LL;
  if (typeof document === 'undefined' || !document.getElementById || !document.getElementById('ll-play')) return;

  /* ================= PART 2: THE PAGE ================= */

  var SVGNS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function hh(tag, cls, html) { var n = h(tag, cls); n.innerHTML = html; return n; }   // our own trusted data.js HTML only
  function btn(cls, text, onClick) {
    var b = h('button', cls, text); b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function svg(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function svgText(parent, x, y, text, cls, anchor) {
    var t = svg('text', { x: x, y: y, 'class': cls || 'll-vt', 'text-anchor': anchor || 'middle' }, parent);
    t.textContent = text; return t;
  }
  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }

  /* ---------- main-group periodic table for the grid lock ---------- */
  var PT_GROUPS = [1, 2, 13, 14, 15, 16, 17, 18];
  var PT_ROWS = [
    [['H', 1, 'Hydrogen'], null, null, null, null, null, null, ['He', 2, 'Helium']],
    [['Li', 3, 'Lithium'], ['Be', 4, 'Beryllium'], ['B', 5, 'Boron'], ['C', 6, 'Carbon'], ['N', 7, 'Nitrogen'], ['O', 8, 'Oxygen'], ['F', 9, 'Fluorine'], ['Ne', 10, 'Neon']],
    [['Na', 11, 'Sodium'], ['Mg', 12, 'Magnesium'], ['Al', 13, 'Aluminum'], ['Si', 14, 'Silicon'], ['P', 15, 'Phosphorus'], ['S', 16, 'Sulfur'], ['Cl', 17, 'Chlorine'], ['Ar', 18, 'Argon']],
    [['K', 19, 'Potassium'], ['Ca', 20, 'Calcium'], ['Ga', 31, 'Gallium'], ['Ge', 32, 'Germanium'], ['As', 33, 'Arsenic'], ['Se', 34, 'Selenium'], ['Br', 35, 'Bromine'], ['Kr', 36, 'Krypton']],
    [['Rb', 37, 'Rubidium'], ['Sr', 38, 'Strontium'], ['In', 49, 'Indium'], ['Sn', 50, 'Tin'], ['Sb', 51, 'Antimony'], ['Te', 52, 'Tellurium'], ['I', 53, 'Iodine'], ['Xe', 54, 'Xenon']]
  ];
  var PT_FAMILY = ['alk', 'ae', 'b13', 'b14', 'b15', 'b16', 'hal', 'nob'];

  var ATOM_COLORS = { a: '#2dd4bf', b: '#fbbf24', c: '#a78bfa', H: '#f1f5f9', O: '#fb7185', N: '#60a5fa', C: '#475569', Cl: '#4ade80' };
  var ATOM_R = { H: 9, a: 11, b: 11, c: 11 };
  var SWATCH = { 656: '#ef4444', 486: '#22d3ee', 434: '#3b82f6', 410: '#8b5cf6' };

  function init() {
    var store = createStore(function () { return window.localStorage; });
    var S = store.data;
    var screens = { start: $('ll-start'), play: $('ll-play'), end: $('ll-end') };
    var current = 'start';
    var dlg = $('ll-dlg'), dlgBody = $('ll-dlg-body'), dlgTitle = $('ll-dlg-title'), dlgKicker = $('ll-dlg-kicker'), pips = $('ll-pips');
    var openStationId = null, lastOpener = null, pendingPop = null;
    var tickTimer = null, lastTick = 0;

    /* ----- static text ----- */
    $('ll-intro').textContent = D.TEXT.intro;
    D.TEXT.how.forEach(function (t) { $('ll-how').appendChild(h('li', null, t)); });
    $('ll-star-rule').textContent = D.TEXT.starRule;
    $('ll-end-rule').textContent = D.TEXT.starRule;
    drawPoster();

    function show(name) {
      current = name;
      Object.keys(screens).forEach(function (k) { screens[k].hidden = k !== name; });
      window.scrollTo(0, 0);
    }
    function save() { store.save(); }

    /* ----- start screen ----- */
    function renderStart() {
      var r = S.run;
      $('ll-continue').hidden = !r;
      $('ll-new').textContent = r ? 'Start a new escape' : 'Start the escape';
      $('ll-new').className = r ? 'btn btn-ghost btn-lg' : 'btn btn-primary btn-lg';
      $('ll-resume').hidden = !r;
      if (r) {
        var c = counts(r);
        $('ll-resume').textContent = 'Saved escape: ' + c.locks + ' of 7 locks open, clock ' + fmtTime(r.elapsed) + ' (+' + fmtTime(r.penalty) + ' penalty).';
      }
      $('ll-best').hidden = !S.best;
      if (S.best) $('ll-best').textContent = 'Best escape: ' + fmtTime(S.best.t) + ' (' + S.best.stars + ' of 3 stars).';
      show('start');
      $('ll-title').focus();
    }
    $('ll-continue').addEventListener('click', function () { startPlay(); });
    $('ll-new').addEventListener('click', function () {
      if (S.run && counts(S.run).solved > 0 && !window.confirm('Start over? Your saved escape will be replaced.')) return;
      S.last = S.run ? { pick: S.run.pick } : S.last;
      S.run = newRun(S.last && S.last.pick);
      save();
      startPlay();
    });
    $('ll-again').addEventListener('click', function () {
      S.run = newRun(S.last && S.last.pick);
      save();
      startPlay();
    });
    $('ll-menu').addEventListener('click', function () { stopClock(); save(); renderStart(); });

    /* ----- clock ----- */
    function startClock() {
      stopClock();
      lastTick = Date.now();
      tickTimer = window.setInterval(tick, 1000);
    }
    function stopClock() { if (tickTimer) { tick(); window.clearInterval(tickTimer); tickTimer = null; } }
    function tick() {
      var now = Date.now(), dt = (now - lastTick) / 1000;
      lastTick = now;
      if (!S.run || current !== 'play' || document.hidden) return;
      S.run.elapsed += Math.min(dt, 5);       // a sleeping laptop doesn't add hours
      renderHud();
      if (Math.floor(S.run.elapsed) % 15 === 0) save();
    }
    document.addEventListener('visibilitychange', function () { lastTick = Date.now(); if (document.hidden) save(); });
    window.addEventListener('pagehide', save);

    /* ----- lab screen ----- */
    function startPlay() {
      show('play');
      renderLab();
      startClock();
      $('ll-play-title').focus();
    }
    function renderHud() {
      var r = S.run; if (!r) return;
      var c = counts(r);
      $('ll-hud-time').textContent = fmtTime(r.elapsed);
      $('ll-hud-pen').textContent = '+' + fmtTime(r.penalty);
      $('ll-hud-st').textContent = c.stations + '/6';
      $('ll-hud-locks').textContent = c.locks + '/7';
      $('ll-hud-hints').textContent = String(c.hints);
    }
    function renderLab() {
      var r = S.run;
      renderHud();
      STATIONS.forEach(function (s, i) {
        var g = $('ll-g-' + s.id), open = stationOpen(r, s);
        g.classList.toggle('is-open', open);
        $('ll-led-' + s.id).textContent = open ? String(r.digits[i]) : '?';
        s.locks.forEach(function (l) { var pl = $('ll-lock-' + l.id); if (pl) pl.classList.toggle('is-open', lockOpen(r, l)); });
      });
      var all = counts(r).stations === STATIONS.length;
      $('ll-g-door').classList.toggle('is-ready', all);
      var list = $('ll-stations');
      list.textContent = '';
      STATIONS.forEach(function (s, i) {
        var open = stationOpen(r, s), ids = stationPuzzles(s), done = ids.filter(function (id) { return r.done[id]; }).length;
        var li = h('li');
        var b = btn('ll-stcard' + (open ? ' is-open' : ''), null, function () { openStation(s.id, b); });
        b.dataset.station = s.id;
        b.appendChild(h('span', 'll-stnum', String(s.num)));
        var mid = h('span', 'll-stmid');
        mid.appendChild(h('span', 'll-stname', s.name));
        mid.appendChild(h('span', 'll-stunit', 'Unit ' + s.unit + ' · ' + s.unitName));
        var prog = h('span', 'll-stprog');
        var bar = h('span', 'll-bar'); var fill = h('span', 'll-bar-fill'); fill.style.width = Math.round(done / ids.length * 100) + '%'; bar.appendChild(fill);
        prog.appendChild(bar);
        var lockTxt = s.locks.length > 1 ? ' · ' + s.locks.filter(function (l) { return lockOpen(r, l); }).length + '/2 padlocks' : '';
        prog.appendChild(h('span', 'll-stcount', done + '/' + ids.length + ' puzzles' + lockTxt));
        mid.appendChild(prog);
        b.appendChild(mid);
        var right = h('span', 'll-stdigit' + (open ? ' is-open' : ''));
        right.textContent = open ? String(r.digits[i]) : '🔒';
        right.setAttribute('aria-hidden', 'true');
        b.appendChild(right);
        b.setAttribute('aria-label', 'Station ' + s.num + ', ' + s.name + ', Unit ' + s.unit + '. ' +
          (open ? 'Unlocked. Door digit ' + r.digits[i] + '.' : done + ' of ' + ids.length + ' puzzles solved' + lockTxt.replace(' · ', ', ') + '.'));
        hoverLink(b, s.id);
        li.appendChild(b);
        list.appendChild(li);
      });
      var li = h('li', 'll-doorli');
      var db = btn('ll-stcard ll-doorcard' + (all ? ' is-ready' : ''), null, function () { openDoor(db); });
      db.appendChild(h('span', 'll-stnum', '⌂'));
      var m2 = h('span', 'll-stmid');
      m2.appendChild(h('span', 'll-stname', 'Exit door'));
      m2.appendChild(h('span', 'll-stunit', all ? 'All six digits found. Enter the code!' : 'Keypad: 6 digits, in station order 1 to 6'));
      db.appendChild(m2);
      var code = h('span', 'll-doorcode');
      code.textContent = r.digits.map(function (d, i) { return stationOpen(r, STATIONS[i]) ? d : '·'; }).join(' ');
      code.setAttribute('aria-hidden', 'true');
      db.appendChild(code);
      db.setAttribute('aria-label', 'Exit door keypad. Digits found: ' + r.digits.map(function (d, i) { return stationOpen(r, STATIONS[i]) ? d : 'unknown'; }).join(', ') + '.');
      hoverLink(db, 'door');
      li.appendChild(db);
      list.appendChild(li);
      if (pendingPop) {
        var g2 = $('ll-g-' + pendingPop);
        if (g2 && !reduceMotion) { g2.classList.remove('ll-pop'); void g2.getBBox(); g2.classList.add('ll-pop'); window.setTimeout(function () { g2.classList.remove('ll-pop'); }, 1600); }
        pendingPop = null;
      }
    }
    function hoverLink(b, id) {
      var g = $('ll-g-' + id);
      ['mouseenter', 'focus'].forEach(function (ev) { b.addEventListener(ev, function () { g.classList.add('is-hot'); }); });
      ['mouseleave', 'blur'].forEach(function (ev) { b.addEventListener(ev, function () { g.classList.remove('is-hot'); }); });
    }
    Array.prototype.forEach.call(document.querySelectorAll('.ll-hot'), function (b) {
      var id = b.getAttribute('data-station');
      b.addEventListener('click', function () {
        var card = document.querySelector('.ll-stcard[data-station="' + id + '"]') || document.querySelector('.ll-doorcard');
        if (id === 'door') openDoor(card); else openStation(id, card);
      });
      var g = $('ll-g-' + id);
      b.addEventListener('mouseenter', function () { g.classList.add('is-hot'); });
      b.addEventListener('mouseleave', function () { g.classList.remove('is-hot'); });
    });

    /* ----- dialog ----- */
    function openDialog(opener) {
      lastOpener = opener || null;
      if (!dlg.open) {
        if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      }
      dlg.scrollTop = 0;
      $('ll-dlg-inner').scrollTop = 0;
      dlgTitle.focus();
    }
    function closeDialog() {
      if (dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    }
    dlg.addEventListener('close', function () {
      openStationId = null;
      save();
      if (current === 'play' && S.run) {
        renderLab();
        var target = lastOpener && lastOpener.dataset ? document.querySelector('.ll-stcard[data-station="' + lastOpener.dataset.station + '"]') : null;
        if (!target && lastOpener && /ll-doorcard/.test(lastOpener.className)) target = document.querySelector('.ll-doorcard');
        if (target) target.focus();
      }
    });
    $('ll-back').addEventListener('click', closeDialog);
    // a click on the dark backdrop (outside the panel) also goes back to the lab
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeDialog(); });

    function setPips(s, curId) {
      pips.textContent = '';
      if (!s) { pips.hidden = true; return; }
      pips.hidden = false;
      s.locks.forEach(function (l, li) {
        l.puzzles.forEach(function (id, k) {
          var p = h('li', 'll-pip' + (S.run.done[id] ? ' is-done' : '') + (id === curId ? ' is-cur' : '') + (li > 0 && k === 0 ? ' is-gap' : ''));
          pips.appendChild(p);
        });
      });
    }

    /* ----- station / puzzle ----- */
    function openStation(sid, opener) {
      var s = stationById(sid);
      openStationId = sid;
      var id = nextPuzzle(S.run, s);
      if (id) renderPuzzle(s, id); else renderStationDone(s, false);
      openDialog(opener);
    }
    function lockOf(id) { for (var i = 0; i < LOCKS.length; i++) if (LOCKS[i].puzzles.indexOf(id) >= 0) return LOCKS[i]; return null; }

    function renderPuzzle(s, id) {
      var p = PUZZLES[id], v = variantOf(S.run, id), st = statOf(S.run, id);
      var list = stationPuzzles(s), k = list.indexOf(id) + 1;
      var lock = lockOf(id);
      dlgKicker.textContent = 'Station ' + s.num + ' · Unit ' + s.unit + ' · ' + (s.locks.length > 1 ? lock.name + ' · ' : '') + 'Puzzle ' + k + ' of ' + list.length;
      dlgTitle.textContent = s.name;
      setPips(s, id);
      dlgBody.textContent = '';
      dlgBody.appendChild(h('p', 'll-topic', p.topic));
      dlgBody.appendChild(hh('p', 'll-prompt', v.prompt));
      if (v.visual) dlgBody.appendChild(renderVisual(v.visual, id));
      var rnd = rng(hashStr(id + ':' + S.run.seed));
      var getters = [];
      var fieldsBox = h('div', 'll-fields');
      v.fields.forEach(function (f, i) { var w = renderField(f, i, id, rnd); fieldsBox.appendChild(w.node); getters.push(w); });
      dlgBody.appendChild(fieldsBox);

      var fb = h('div', 'll-feedback'); fb.setAttribute('role', 'status'); fb.setAttribute('aria-live', 'polite');
      var actions = h('div', 'll-actions');
      var check = btn('btn btn-primary ll-check', 'Check');
      var hintBtn = btn('btn btn-ghost ll-hintbtn');
      var solBtn = btn('btn btn-ghost ll-solbtn', 'Show solution (+' + fmtTime(SOL_PEN) + ')');
      actions.appendChild(check); actions.appendChild(hintBtn); actions.appendChild(solBtn);
      var hintsBox = h('div', 'll-hints');
      var solBox = h('div', 'll-solution'); solBox.hidden = true;
      dlgBody.appendChild(actions);
      dlgBody.appendChild(fb);
      dlgBody.appendChild(hintsBox);
      dlgBody.appendChild(solBox);

      function refreshHelp() {
        hintsBox.textContent = '';
        for (var j = 0; j < st.h; j++) {
          var hb = h('div', 'll-hint');
          hb.appendChild(h('span', 'll-hint-tag', 'Hint ' + (j + 1)));
          hb.appendChild(hh('span', 'll-hint-text', v.hints[j]));
          hintsBox.appendChild(hb);
        }
        hintBtn.hidden = st.h >= 2;
        hintBtn.textContent = 'Hint ' + (st.h + 1) + ' (+' + fmtTime(HINT_PEN[Math.min(st.h, 1)]) + ')';
        solBtn.hidden = st.w < TRIES_FOR_SOLUTION;
      }
      refreshHelp();

      hintBtn.addEventListener('click', function () {
        var add = useHint(S.run, id);
        if (add) bumpPenalty(add);
        save(); renderHud(); refreshHelp();
        var last = hintsBox.lastChild; if (last) { last.setAttribute('tabindex', '-1'); last.focus(); }
      });
      solBtn.addEventListener('click', function () {
        var add = useSolution(S.run, id);
        if (add) bumpPenalty(add);
        save(); renderHud();
        finish(false);
      });
      check.addEventListener('click', function () {
        var vals = getters.map(function (g) { return g.get(); });
        var res = checkAll(v.fields, vals);
        getters.forEach(function (g, i) { if (g.mark) g.mark(res.results[i]); });
        fb.className = 'll-feedback';
        if (res.empty) { fb.textContent = 'Fill in every part first.'; fb.classList.add('ll-fb-warn'); return; }
        if (res.ok) { solve(S.run, id); save(); finish(true); return; }
        var w = wrongTry(S.run, id);
        save();
        fb.classList.add('ll-fb-bad');
        fb.textContent = '';
        fb.appendChild(h('p', 'll-fb-head', 'The lock buzzes. Not yet.' + (v.fields.length > 1 ? ' ' + res.right + ' of ' + v.fields.length + ' parts right.' : '')));
        res.results.forEach(function (r2, i) {
          var msg = explain(v.fields[i], r2);
          if (msg) fb.appendChild(hh('p', null, msg));
        });
        if (w >= TRIES_FOR_SOLUTION) fb.appendChild(h('p', null, 'Still stuck? You can now see the worked solution.'));
        else if (st.h < 2) fb.appendChild(h('p', null, 'Try again, or take a hint.'));
        refreshHelp();
        if (!reduceMotion) { fb.classList.remove('ll-shake'); void fb.offsetWidth; fb.classList.add('ll-shake'); }
      });

      function finish(byStudent) {
        getters.forEach(function (g) { if (g.lock) g.lock(); });
        actions.hidden = true;
        fb.className = 'll-feedback ' + (byStudent ? 'll-fb-good' : 'll-fb-info');
        fb.textContent = '';
        var lockNowOpen = lockOpen(S.run, lock), stationNowOpen = stationOpen(S.run, s);
        fb.appendChild(h('p', 'll-fb-head', byStudent ? pickCheer(id) : 'Here is the worked solution. Study it, then carry on.'));
        if (lockNowOpen && s.locks.length > 1 && !stationNowOpen) fb.appendChild(h('p', 'll-fb-unlock', '🔓 ' + lock.name + ' clicks open! One more padlock to go.'));
        solBox.hidden = false;
        solBox.textContent = '';
        var det = byStudent ? h('details', 'll-sol-details') : h('div', 'll-sol-open');
        if (byStudent) det.appendChild(h('summary', null, 'See the worked solution'));
        else det.appendChild(h('p', 'll-sol-head', 'Worked solution'));
        var ol = h('ol', 'll-steps');
        v.solution.forEach(function (stp) { ol.appendChild(hh('li', null, stp)); });
        det.appendChild(ol);
        solBox.appendChild(det);
        setPips(s, id);
        var nav = h('div', 'll-actions');
        var nxt = nextPuzzle(S.run, s);
        var go;
        if (nxt) go = btn('btn btn-primary', 'Next puzzle →', function () { renderPuzzle(s, nxt); dlgTitle.focus(); dlg.scrollTop = 0; $('ll-dlg-inner').scrollTop = 0; });
        else go = btn('btn btn-primary', 'Unlock the station →', function () { renderStationDone(s, true); dlgTitle.focus(); });
        nav.appendChild(go);
        if (nxt) nav.appendChild(btn('btn btn-ghost', 'Back to lab', closeDialog));
        dlgBody.appendChild(nav);
        renderHud();
        fb.setAttribute('tabindex', '-1');
        fb.focus();
      }
    }
    var CHEERS = ['Click! The lock gives way.', 'Correct! Something inside whirs.', 'Yes! A light turns green.', 'Nailed it. The lab hums approvingly.', 'Correct! One step closer to the door.'];
    function pickCheer(id) { return CHEERS[hashStr(id) % CHEERS.length]; }
    function bumpPenalty() {
      var pen = $('ll-hud-pen');
      if (reduceMotion) return;
      pen.classList.remove('ll-bump'); void pen.offsetWidth; pen.classList.add('ll-bump');
    }
    function explain(f, r) {
      if (r.ok || r.empty) return '';
      var lab = f.label ? '<b>' + f.label + ':</b> ' : '';
      if (f.type === 'number') {
        if (r.msg === 'nan') return lab + 'I can\'t read that number. Try 2.67 or 1.20e24 or 1.20 x 10^24.';
        if (r.msg === 'power') return lab + 'the digits look right, but check the power of ten.';
        return lab + 'not quite.';
      }
      if (f.type === 'coef') {
        if (r.msg === 'notLowest') return 'It balances, but it is not the lowest whole-number ratio. Divide every coefficient by the same number.';
        return 'Not balanced yet: check ' + r.off.join(', ') + '.';
      }
      if (f.type === 'build') {
        if (r.msg === 'ions') return 'Check your ions: look at the name again (Roman numeral = charge; -ide, -ite, -ate).';
        if (r.msg === 'reduce') return 'Right ions and the right ratio, but reduce the subscripts.';
        return 'Right ions! Now check the subscripts: Swap and Drop the charges.';
      }
      if (f.type === 'order' && r.msg === 'length') return 'Check the number of steps in your path.';
      if (f.type === 'choice' && f.compact) return '';
      return f.label && f.type !== 'tiles' ? lab + 'not quite.' : '';
    }

    function renderStationDone(s, fresh) {
      var i = STATIONS.indexOf(s), r = S.run;
      dlgKicker.textContent = 'Station ' + s.num + ' · Unit ' + s.unit + ' · Unlocked';
      dlgTitle.textContent = s.name + ' unlocked!';
      setPips(s, null);
      dlgBody.textContent = '';
      var box = h('div', 'll-reveal' + (fresh && !reduceMotion ? ' ll-reveal-anim' : ''));
      box.appendChild(h('p', 'll-reveal-label', 'Door digit ' + s.num + ' of 6'));
      box.appendChild(h('p', 'll-reveal-digit', String(r.digits[i])));
      box.appendChild(h('p', 'll-reveal-note', 'The code is the six station digits in order, station 1 to station 6.'));
      dlgBody.appendChild(box);
      var c = counts(r);
      dlgBody.appendChild(h('p', 'll-center', c.stations === 6 ? 'All six stations are open. Head for the door!' : c.stations + ' of 6 stations open. Keep going!'));
      var ul = h('ul', 'll-donelist');
      stationPuzzles(s).forEach(function (id) {
        var st = r.stats[id];
        ul.appendChild(h('li', null, '✓ ' + PUZZLES[id].topic + (st && st.s ? ' (solution shown)' : st && st.h ? ' (' + st.h + ' hint' + (st.h > 1 ? 's' : '') + ')' : '')));
      });
      dlgBody.appendChild(ul);
      var nav = h('div', 'll-actions ll-center-actions');
      nav.appendChild(btn('btn btn-primary', c.stations === 6 ? 'Go to the door →' : 'Back to lab', function () {
        if (c.stations === 6) { renderDoor(); dlgTitle.focus(); } else closeDialog();
      }));
      dlgBody.appendChild(nav);
      if (fresh) { pendingPop = s.id; save(); }
    }

    /* ----- door ----- */
    var entry = '';
    function openDoor(opener) { renderDoor(); openDialog(opener); }
    function renderDoor() {
      var r = S.run, c = counts(r);
      entry = '';
      dlgKicker.textContent = 'Exit door · keypad';
      dlgTitle.textContent = 'Enter the door code';
      setPips(null);
      dlgBody.textContent = '';
      dlgBody.appendChild(h('p', 'll-prompt', c.stations === 6 ?
        'Six digits, in station order 1 → 6. Type them on the keypad (or your keyboard).' :
        'The keypad wants six digits, one from each station, in order 1 → 6. You have found ' + c.stations + ' of 6 so far.'));
      var clues = h('ol', 'll-clues');
      STATIONS.forEach(function (s, i) {
        var open = stationOpen(r, s);
        var li = h('li', 'll-clue' + (open ? ' is-open' : ''));
        li.appendChild(h('span', 'll-clue-st', s.num + ' · ' + s.name));
        li.appendChild(h('span', 'll-clue-d', open ? String(r.digits[i]) : '?'));
        clues.appendChild(li);
      });
      dlgBody.appendChild(clues);
      var pad = h('div', 'll-keypad');
      var screen = h('div', 'll-kscreen'); screen.setAttribute('role', 'status'); screen.setAttribute('aria-live', 'polite');
      pad.appendChild(screen);
      var keys = h('div', 'll-keys');
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '↵'].forEach(function (k) {
        var b = btn('ll-key' + (k === '↵' ? ' ll-key-go' : k === '⌫' ? ' ll-key-del' : ''), k, function () { press(k); });
        if (k === '⌫') b.setAttribute('aria-label', 'Delete');
        if (k === '↵') b.setAttribute('aria-label', 'Enter code');
        keys.appendChild(b);
      });
      pad.appendChild(keys);
      dlgBody.appendChild(pad);
      var msg = h('p', 'll-doormsg'); msg.setAttribute('role', 'alert');
      dlgBody.appendChild(msg);
      function draw() {
        screen.textContent = '';
        for (var i = 0; i < 6; i++) screen.appendChild(h('span', 'll-kslot' + (i < entry.length ? ' is-set' : ''), i < entry.length ? entry[i] : '_'));
        screen.setAttribute('aria-label', 'Entered ' + entry.length + ' of 6 digits' + (entry ? ': ' + entry.split('').join(' ') : ''));
      }
      function press(k) {
        if (k === '⌫') entry = entry.slice(0, -1);
        else if (k === '↵') { tryCode(); return; }
        else if (entry.length < 6) entry += k;
        msg.textContent = '';
        msg.className = 'll-doormsg';
        draw();
      }
      function tryCode() {
        if (entry.length < 6) { msg.textContent = 'The code has 6 digits.'; msg.className = 'll-doormsg ll-fb-warn'; return; }
        if (entry === codeOf(r)) { escape(); return; }
        msg.textContent = 'ACCESS DENIED. ' + (c.stations < 6 ? 'You still need digits from ' + (6 - c.stations) + ' station' + (6 - c.stations > 1 ? 's' : '') + '.' : 'Check the order: station 1 first, station 6 last.');
        msg.className = 'll-doormsg ll-fb-bad';
        if (!reduceMotion) { pad.classList.remove('ll-shake'); void pad.offsetWidth; pad.classList.add('ll-shake'); }
        entry = ''; draw();
      }
      pad.addEventListener('keydown', function (e) {
        if (/^[0-9]$/.test(e.key)) { press(e.key); e.preventDefault(); }
        else if (e.key === 'Backspace') { press('⌫'); e.preventDefault(); }
        else if (e.key === 'Enter' && e.target === pad) { press('↵'); e.preventDefault(); }
      });
      pad.setAttribute('tabindex', '-1');
      draw();
    }
    // digits typed anywhere in the door dialog go to the keypad
    dlg.addEventListener('keydown', function (e) {
      var pad = dlgBody.querySelector('.ll-keypad');
      if (!pad || e.target.closest && e.target.closest('.ll-keypad')) return;
      if (/^[0-9]$/.test(e.key) || e.key === 'Backspace') {
        var ev = new KeyboardEvent('keydown', { key: e.key, bubbles: true });
        pad.dispatchEvent(ev); e.preventDefault();
      }
    });

    function escape() {
      var r = S.run;
      stopClock();
      r.escaped = true;
      var t = finalTime(r), stars = starsFor(t), c = counts(r);
      var isBest = !S.best || t < S.best.t;
      if (isBest) S.best = { t: t, stars: stars };
      S.last = { pick: r.pick };
      var review = reviewList(r);
      S.run = null;
      save();
      closeDialog();
      show('end');
      $('ll-end-stars').textContent = '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
      $('ll-end-stars').setAttribute('aria-label', stars + ' of 3 stars');
      $('ll-end-clock').textContent = fmtTime(r.elapsed);
      $('ll-end-pen').textContent = '+' + fmtTime(r.penalty);
      $('ll-end-final').textContent = fmtTime(t);
      $('ll-end-help').textContent = c.hints + ' / ' + c.solutions;
      $('ll-end-best').hidden = !isBest;
      var box = $('ll-review-list');
      box.textContent = '';
      if (!review.length) box.appendChild(h('p', 'll-review-none', 'Clean escape: no hints, no solutions, no repeated misses. You are ready. Skim the Survival Guide once more and get some sleep!'));
      review.forEach(function (u) {
        var sec = h('div', 'll-review-unit');
        sec.appendChild(h('h3', null, 'Unit ' + u.unit + ': ' + u.unitName));
        var ul = h('ul');
        u.items.forEach(function (it) {
          var li = h('li');
          li.appendChild(h('span', 'll-review-topic', it.topic));
          li.appendChild(h('span', 'll-review-tags', ' · ' + it.tags.join(', ')));
          ul.appendChild(li);
        });
        sec.appendChild(ul);
        box.appendChild(sec);
      });
      if (!reduceMotion) $('ll-end').classList.add('ll-end-anim');
      $('ll-end-title').focus();
    }

    /* ---------- fields ---------- */
    function fieldBox(f, cls) {
      var box = h('div', 'll-field ' + cls);
      return box;
    }
    function markBox(box) {
      return function (r) {
        box.classList.remove('is-right', 'is-wrong');
        if (r.empty) return;
        box.classList.add(r.ok ? 'is-right' : 'is-wrong');
      };
    }
    function renderField(f, i, pid, rnd) {
      var uid = 'll-f-' + pid + '-' + i;
      switch (f.type) {
        case 'number': return numberField(f, uid);
        case 'choice': return choiceField(f, uid, pid + i);
        case 'coef': return coefField(f, uid);
        case 'order': return orderField(f, uid, rnd);
        case 'ptable': return ptableField(f, uid);
        case 'build': return buildField(f, uid);
        case 'name': return nameField(f, uid);
        case 'tiles': return tilesField(f, uid, rnd);
      }
      return { node: h('div'), get: function () { return null; } };
    }
    function numberField(f, uid) {
      var box = fieldBox(f, 'll-num');
      var lab = hh('label', 'll-flabel', f.label); lab.htmlFor = uid;
      var row = h('div', 'll-numrow');
      var inp = h('input', 'll-input'); inp.id = uid; inp.type = 'text'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('inputmode', f.int ? 'numeric' : 'decimal');
      inp.setAttribute('autocapitalize', 'off');
      row.appendChild(inp);
      if (f.unit) row.appendChild(hh('span', 'll-unit', f.unit));
      box.appendChild(lab); box.appendChild(row);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var c = dlgBody.querySelector('.ll-check'); if (c && !c.closest('[hidden]')) c.click(); } });
      return { node: box, get: function () { return inp.value; }, mark: markBox(box), lock: function () { inp.readOnly = true; } };
    }
    function choiceField(f, uid, key) {
      var box = fieldBox(f, 'll-choice ll-layout-' + (f.layout || 'row') + (f.compact ? ' ll-compact' : '') + (f.pic ? ' ll-haspic' : ''));
      var sel = null, buttons = [];
      var lab = hh('div', 'll-flabel', f.label); lab.id = uid + '-l';
      if (f.pic) {
        var top = h('div', 'll-picrow');
        top.appendChild(lab);
        top.appendChild(renderParticles([{ mols: f.pic }], null, hashStr(key), true));
        box.appendChild(top);
      } else box.appendChild(lab);
      var group = h('div', 'll-opts'); group.setAttribute('role', 'group'); group.setAttribute('aria-labelledby', uid + '-l');
      f.options.forEach(function (o) {
        var b = btn('ll-opt');
        if (o.swatch) { var sw = h('span', 'll-swatch'); sw.style.background = SWATCH[o.swatch] || '#999'; b.appendChild(sw); }
        b.appendChild(hh('span', null, o.html));
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          if (box.classList.contains('is-locked')) return;
          sel = o.id; buttons.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          box.classList.remove('is-right', 'is-wrong');
        });
        buttons.push(b); group.appendChild(b);
      });
      box.appendChild(group);
      return { node: box, get: function () { return sel; }, mark: markBox(box), lock: function () { box.classList.add('is-locked'); buttons.forEach(function (b) { b.disabled = true; }); } };
    }
    function stepper(label, min, max, start, onChange) {
      var wrap = h('div', 'll-stepper');
      var minus = btn('ll-step', '−'); minus.setAttribute('aria-label', 'Decrease ' + label);
      var inp = h('input', 'll-stepval'); inp.type = 'text'; inp.setAttribute('inputmode', 'numeric'); inp.value = String(start);
      inp.setAttribute('aria-label', label);
      var plus = btn('ll-step', '+'); plus.setAttribute('aria-label', 'Increase ' + label);
      function val() { var v = parseInt(inp.value, 10); return isNaN(v) ? 0 : v; }
      function set(v) { v = Math.max(min, Math.min(max, v)); inp.value = String(v); onChange(v); }
      minus.addEventListener('click', function () { set(val() - 1); });
      plus.addEventListener('click', function () { set(val() + 1); });
      inp.addEventListener('input', function () { var v = parseInt(inp.value.replace(/\D/g, ''), 10); if (!isNaN(v)) onChange(Math.min(max, v)); else onChange(0); });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowUp') { set(val() + 1); e.preventDefault(); }
        if (e.key === 'ArrowDown') { set(val() - 1); e.preventDefault(); }
      });
      wrap.appendChild(minus); wrap.appendChild(inp); wrap.appendChild(plus);
      return { node: wrap, lock: function () { minus.disabled = plus.disabled = true; inp.readOnly = true; } };
    }
    function coefField(f, uid) {
      var box = fieldBox(f, 'll-coef');
      box.appendChild(h('div', 'll-flabel', 'Set the coefficients (1 to 20):'));
      var eq = h('div', 'll-coefrow');
      var vals = f.species.map(function () { return 1; });
      var steps = [];
      var tallyBox = h('div', 'll-tally');
      f.species.forEach(function (sp, i) {
        if (i === f.nR) eq.appendChild(h('span', 'll-arrow', '→'));
        else if (i > 0) eq.appendChild(h('span', 'll-plus', '+'));
        var cell = h('div', 'll-coefcell');
        var st = stepper('coefficient of ' + sp.f, 1, 20, 1, function (v) { vals[i] = v; box.classList.remove('is-right', 'is-wrong'); tallyBox.textContent = ''; });
        steps.push(st);
        cell.appendChild(st.node);
        cell.appendChild(hh('div', 'll-species', sp.html));
        eq.appendChild(cell);
      });
      box.appendChild(eq);
      box.appendChild(tallyBox);
      function showTally(r) {
        tallyBox.textContent = '';
        if (!r || !r.tally) return;
        var t = r.tally;
        var tbl = h('table', 'll-tally-table');
        var cap = h('caption', null, 'Atom count with your coefficients'); tbl.appendChild(cap);
        var hr = h('tr'); ['Element', 'Left', 'Right'].forEach(function (x) { hr.appendChild(h('th', null, x)); }); tbl.appendChild(hr);
        t.elements.forEach(function (e) {
          var tr = h('tr', (t.left[e] || 0) === (t.right[e] || 0) ? 'is-even' : 'is-off');
          tr.appendChild(h('td', null, e)); tr.appendChild(h('td', null, String(t.left[e] || 0))); tr.appendChild(h('td', null, String(t.right[e] || 0)));
          tbl.appendChild(tr);
        });
        tallyBox.appendChild(tbl);
      }
      return {
        node: box, get: function () { return vals.slice(); },
        mark: function (r) { markBox(box)(r); showTally(r); },
        lock: function () { steps.forEach(function (s) { s.lock(); }); }
      };
    }
    function orderField(f, uid, rnd) {
      var box = fieldBox(f, 'll-order');
      var path = [];
      var items = f.shuffle ? shuffle(f.items, rnd) : f.items;
      box.appendChild(h('div', 'll-flabel', f.label + ':'));
      var shown = h('ol', 'll-path'); shown.setAttribute('aria-live', 'polite');
      box.appendChild(shown);
      var pool = h('div', 'll-pool');
      var buttons = {};
      items.forEach(function (it) {
        var b = btn('ll-tile ll-ordtile');
        b.appendChild(hh('span', 'll-tile-main', it.html));
        if (it.sub) b.appendChild(h('span', 'll-tile-sub', it.sub));
        b.addEventListener('click', function () { if (path.indexOf(it.id) < 0) { path.push(it.id); draw(); } });
        buttons[it.id] = b; pool.appendChild(b);
      });
      box.appendChild(pool);
      var tools = h('div', 'll-tools');
      var undo = btn('btn btn-ghost btn-sm', 'Undo', function () { path.pop(); draw(); });
      var clear = btn('btn btn-ghost btn-sm', 'Clear', function () { path = []; draw(); });
      tools.appendChild(undo); tools.appendChild(clear);
      box.appendChild(tools);
      function label(id) { for (var i = 0; i < f.items.length; i++) if (f.items[i].id === id) return f.items[i].html; return id; }
      function draw() {
        shown.textContent = '';
        if (!path.length) shown.appendChild(h('li', 'll-path-empty', 'Tap the steps below, in order.'));
        path.forEach(function (id) { shown.appendChild(hh('li', 'll-path-step', label(id))); });
        Object.keys(buttons).forEach(function (id) { buttons[id].disabled = path.indexOf(id) >= 0 || box.classList.contains('is-locked'); });
        box.classList.remove('is-right', 'is-wrong');
      }
      draw();
      return { node: box, get: function () { return path.slice(); }, mark: markBox(box), lock: function () { box.classList.add('is-locked'); undo.disabled = clear.disabled = true; draw(); } };
    }
    function ptableField(f, uid) {
      var box = fieldBox(f, 'll-ptable');
      box.appendChild(h('div', 'll-flabel', f.label + ' (tap one):'));
      var scroller = h('div', 'll-pt-scroll');
      var grid = h('div', 'll-pt');
      grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Main-group elements, periods 1 to 5');
      var sel = null, all = [];
      grid.appendChild(h('span', 'll-pt-corner', ''));
      PT_GROUPS.forEach(function (g) { grid.appendChild(h('span', 'll-pt-head', String(g))); });
      PT_ROWS.forEach(function (row, ri) {
        grid.appendChild(h('span', 'll-pt-period', String(ri + 1)));
        row.forEach(function (cell, ci) {
          if (!cell) { grid.appendChild(h('span', 'll-pt-gap')); return; }
          var b = btn('ll-pt-el ll-fam-' + PT_FAMILY[ci]);
          b.appendChild(h('span', 'll-pt-num', String(cell[1])));
          b.appendChild(h('span', 'll-pt-sym', cell[0]));
          b.setAttribute('aria-label', cell[2] + ', ' + cell[0] + ', period ' + (ri + 1) + ', group ' + PT_GROUPS[ci]);
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', function () {
            sel = cell[0];
            all.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            box.classList.remove('is-right', 'is-wrong');
            note.textContent = 'Selected: ' + cell[2] + ' (' + cell[0] + ')';
          });
          all.push(b); grid.appendChild(b);
        });
      });
      scroller.appendChild(grid);
      box.appendChild(scroller);
      var note = h('p', 'll-pt-note', 'Columns = groups, rows = periods.');
      box.appendChild(note);
      return { node: box, get: function () { return sel; }, mark: markBox(box), lock: function () { all.forEach(function (b) { b.disabled = true; }); } };
    }
    function buildField(f, uid) {
      var box = fieldBox(f, 'll-build');
      var st = { cat: null, an: null, n: [1, 1] };
      var catT = null, anT = null;
      function group(title, tiles, key) {
        var wrap = h('div', 'll-bgroup');
        var lid = uid + '-' + key;
        var l = h('div', 'll-flabel', title); l.id = lid;
        wrap.appendChild(l);
        var g = h('div', 'll-opts'); g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', lid);
        var bs = [];
        tiles.forEach(function (t) {
          var b = btn('ll-opt ll-ion');
          b.appendChild(hh('span', 'll-ion-f', t.html));
          b.appendChild(h('span', 'll-ion-name', t.name));
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', function () {
            st[key] = t.id; if (key === 'cat') catT = t; else anT = t;
            bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            draw();
          });
          bs.push(b); g.appendChild(b);
        });
        wrap.appendChild(g);
        return { node: wrap, buttons: bs };
      }
      var gc = group('1. Cation (positive ion)', f.cations, 'cat');
      var ga = group('2. Anion (negative ion)', f.anions, 'an');
      box.appendChild(gc.node); box.appendChild(ga.node);
      var sub = h('div', 'll-bgroup');
      sub.appendChild(h('div', 'll-flabel', '3. Subscripts (Swap and Drop)'));
      var srow = h('div', 'll-subrow');
      var s1 = stepper('number of cations', 1, 6, 1, function (v) { st.n[0] = v; draw(); });
      var s2 = stepper('number of anions', 1, 6, 1, function (v) { st.n[1] = v; draw(); });
      var c1 = h('div', 'll-subcell'); var l1 = h('span', 'll-sublabel', 'cation ×'); c1.appendChild(l1); c1.appendChild(s1.node);
      var c2 = h('div', 'll-subcell'); var l2 = h('span', 'll-sublabel', 'anion ×'); c2.appendChild(l2); c2.appendChild(s2.node);
      srow.appendChild(c1); srow.appendChild(c2);
      sub.appendChild(srow);
      box.appendChild(sub);
      var prev = h('div', 'll-preview'); prev.setAttribute('aria-live', 'polite');
      box.appendChild(prev);
      function draw() {
        box.classList.remove('is-right', 'is-wrong');
        var fstr = buildFormula(catT, anT, st.n);
        prev.textContent = '';
        prev.appendChild(h('span', 'll-preview-l', 'Your formula: '));
        var out = h('span', 'll-preview-f');
        out.innerHTML = fstr ? fstr.replace(/(\)|[A-Za-z])(\d+)/g, '$1<sub>$2</sub>') : '…';
        prev.appendChild(out);
      }
      draw();
      return {
        node: box, get: function () { return { cat: st.cat, an: st.an, n: st.n.slice() }; }, mark: markBox(box),
        lock: function () { s1.lock(); s2.lock(); gc.buttons.concat(ga.buttons).forEach(function (b) { b.disabled = true; }); }
      };
    }
    function nameField(f, uid) {
      var box = fieldBox(f, 'll-name');
      var val = f.rows.map(function () { return null; }), all = [];
      var prev = h('div', 'll-preview'); prev.setAttribute('aria-live', 'polite');
      f.rows.forEach(function (row, ri) {
        var wrap = h('div', 'll-bgroup');
        var lid = uid + '-' + ri;
        var l = h('div', 'll-flabel', (ri + 1) + '. ' + row.label); l.id = lid;
        wrap.appendChild(l);
        var g = h('div', 'll-opts'); g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', lid);
        var bs = [];
        row.options.forEach(function (o) {
          var b = btn('ll-opt', o.html);
          b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', function () {
            val[ri] = o.id; bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); draw();
          });
          bs.push(b); all.push(b); g.appendChild(b);
        });
        wrap.appendChild(g);
        box.appendChild(wrap);
      });
      box.appendChild(prev);
      function draw() {
        box.classList.remove('is-right', 'is-wrong');
        var parts = [];
        f.rows.forEach(function (row, ri) {
          if (val[ri] == null) { parts.push('…'); return; }
          if (val[ri] === '') return;
          var o = row.options.filter(function (x) { return x.id === val[ri]; })[0];
          parts.push(o.html);
        });
        prev.textContent = 'Your name: ' + parts.join(' ');
      }
      draw();
      return { node: box, get: function () { return val.slice(); }, mark: markBox(box), lock: function () { all.forEach(function (b) { b.disabled = true; }); } };
    }
    function tilesField(f, uid, rnd) {
      var box = fieldBox(f, 'll-tiles');
      var sel = [], all = [];
      var lid = uid + '-l';
      var l = h('div', 'll-flabel', f.label + ' (pick up to ' + f.max + ')'); l.id = lid;
      box.appendChild(l);
      var g = h('div', 'll-opts ll-tilegrid'); g.setAttribute('role', 'group'); g.setAttribute('aria-labelledby', lid);
      var tiles = shuffle(f.tiles, rnd);
      if (f.nr) tiles = tiles.concat([{ id: 'NR', html: 'No reaction', nr: true }]);
      tiles.forEach(function (t) {
        var b = btn('ll-opt ll-ptile' + (t.nr ? ' ll-nr' : ''));
        b.innerHTML = t.html;
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          var i = sel.indexOf(t.id);
          if (i >= 0) sel.splice(i, 1);
          else if (t.id === 'NR') sel = ['NR'];
          else {
            sel = sel.filter(function (x) { return x !== 'NR'; });
            if (sel.length >= f.max) sel.shift();
            sel.push(t.id);
          }
          all.forEach(function (x) { x.setAttribute('aria-pressed', sel.indexOf(x.dataset.id) >= 0 ? 'true' : 'false'); });
          box.classList.remove('is-right', 'is-wrong');
        });
        b.dataset.id = t.id;
        all.push(b); g.appendChild(b);
      });
      box.appendChild(g);
      return { node: box, get: function () { return sel.slice(); }, mark: markBox(box), lock: function () { all.forEach(function (b) { b.disabled = true; }); } };
    }

    /* ---------- visuals (SVG drawn from data) ---------- */
    function figure(cls, svgNode, caption) {
      var fig = h('figure', 'll-fig ' + cls);
      fig.appendChild(svgNode);
      if (caption) fig.appendChild(h('figcaption', null, caption));
      return fig;
    }
    function renderVisual(vis, pid) {
      switch (vis.kind) {
        case 'cylinders': return visCylinders(vis);
        case 'graph': return visGraph(vis);
        case 'column': return visColumn(vis);
        case 'particles': return figure('ll-fig-particles', renderParticles(vis.boxes, vis.key, hashStr(pid + S.run.seed), false), null);
        case 'levels': return visLevels(vis);
        case 'molemap': return visMoleMap();
        case 'nuclide': return visNuclide(vis);
        case 'activity': return visActivity();
      }
      return h('div');
    }
    function visCylinders(v) {
      var s = svg('svg', { viewBox: '0 0 320 210', 'class': 'll-vis', role: 'img', 'aria-label': 'Graduated cylinder before: ' + v.before + ' mL. After adding the object: ' + v.after + ' mL.' });
      [[60, v.before, 'Before', false], [200, v.after, 'After', true]].forEach(function (c) {
        var x = c[0], top = 20, bot = 180, hgt = bot - top;
        var y = bot - (c[1] / v.max) * hgt;
        svg('rect', { x: x, y: y, width: 60, height: bot - y, fill: '#38bdf8', 'fill-opacity': '0.35' }, s);
        svg('path', { d: 'M' + x + ' ' + y + 'q30 6 60 0', fill: 'none', stroke: '#7dd3fc', 'stroke-width': 2 }, s);
        for (var m = 0; m <= v.max; m += 5) {
          var yy = bot - (m / v.max) * hgt;
          svg('path', { d: 'M' + x + ' ' + yy + 'h' + (m % 10 === 0 ? 14 : 8), stroke: '#cbd5e1', 'stroke-width': 1.5 }, s);
          if (m % 10 === 0) svgText(s, x - 6, yy + 4, String(m), 'll-vt ll-vt-s', 'end');
        }
        svg('rect', { x: x, y: top, width: 60, height: hgt, rx: 4, fill: 'none', stroke: '#e2e8f0', 'stroke-width': 3 }, s);
        if (c[3]) svg('path', { d: 'M' + (x + 18) + ' ' + (bot - 6) + 'l10-16 14 4 6 12z', fill: '#a8a29e', stroke: '#e7e5e4', 'stroke-width': 1.5 }, s);
        svgText(s, x + 30, 202, c[2] + ': ' + c[1].toFixed(1) + ' mL', 'll-vt');
      });
      return figure('ll-fig-cyl', s, null);
    }
    function visGraph(v) {
      var W = 320, H = 220, L = 46, B = 180, T = 14, R = 300;
      var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'll-vis', role: 'img', 'aria-label': 'Mass versus volume graph. A straight line from the origin through ' + v.lines[0].v + ' cubic centimetres and ' + v.lines[0].m + ' grams.' });
      function X(vol) { return L + vol / v.maxV * (R - L); }
      function Y(m) { return B - m / v.maxM * (B - T); }
      for (var i = 0; i <= v.maxV; i++) { svg('path', { d: 'M' + X(i) + ' ' + T + 'V' + B, stroke: '#ffffff', 'stroke-opacity': 0.08 }, s); svgText(s, X(i), B + 16, String(i), 'll-vt ll-vt-s'); }
      for (var m = 0; m <= v.maxM; m += 3) { svg('path', { d: 'M' + L + ' ' + Y(m) + 'H' + R, stroke: '#ffffff', 'stroke-opacity': 0.08 }, s); svgText(s, L - 6, Y(m) + 4, String(m), 'll-vt ll-vt-s', 'end'); }
      svg('path', { d: 'M' + L + ' ' + T + 'V' + B + 'H' + R, fill: 'none', stroke: '#cbd5e1', 'stroke-width': 2 }, s);
      svgText(s, (L + R) / 2, H - 4, 'Volume (cm³)', 'll-vt');
      var yl = svgText(s, 12, (T + B) / 2, 'Mass (g)', 'll-vt'); yl.setAttribute('transform', 'rotate(-90 12 ' + (T + B) / 2 + ')');
      v.lines.forEach(function (ln) {
        var slope = ln.m / ln.v, endV = Math.min(v.maxV, v.maxM / slope);
        svg('path', { d: 'M' + X(0) + ' ' + Y(0) + 'L' + X(endV) + ' ' + Y(endV * slope), stroke: '#2dd4bf', 'stroke-width': 3 }, s);
        if (v.point) {
          svg('path', { d: 'M' + X(ln.v) + ' ' + Y(ln.m) + 'V' + B + 'M' + X(ln.v) + ' ' + Y(ln.m) + 'H' + L, stroke: '#fbbf24', 'stroke-dasharray': '4 4', 'stroke-width': 1.5 }, s);
          svg('circle', { cx: X(ln.v), cy: Y(ln.m), r: 6, fill: '#fbbf24' }, s);
          svgText(s, X(ln.v) - 8, Y(ln.m) - 10, '(' + ln.v.toFixed(1) + ', ' + ln.m.toFixed(1) + ')', 'll-vt ll-vt-hi', 'end');
        }
      });
      return figure('ll-fig-graph', s, null);
    }
    function visColumn(v) {
      var colors = ['#e0f2fe', '#facc15', '#38bdf8', '#4ade80', '#fb923c', '#b45309'];
      var n = v.layers.length, top = 12, lh = 30;
      var s = svg('svg', { viewBox: '0 0 320 ' + (top * 2 + n * lh), 'class': 'll-vis', role: 'img', 'aria-label': 'Density column from top to bottom: ' + v.layers.map(function (l) { return l.name + ' ' + l.d.toFixed(2); }).join(', ') + ' grams per millilitre.' });
      v.layers.forEach(function (l, i) {
        var y = top + i * lh;
        svg('rect', { x: 30, y: y, width: 70, height: lh, fill: colors[i % colors.length], 'fill-opacity': 0.7 }, s);
        svgText(s, 116, y + lh / 2 + 5, l.name, 'll-vt', 'start');
        svgText(s, 300, y + lh / 2 + 5, l.d.toFixed(2) + ' g/mL', 'll-vt ll-vt-hi', 'end');
      });
      svg('rect', { x: 30, y: top, width: 70, height: n * lh, rx: 4, fill: 'none', stroke: '#e2e8f0', 'stroke-width': 3 }, s);
      return figure('ll-fig-col', s, null);
    }
    function molLayout(atoms) {
      // returns [[dx, dy, atom], ...] for one molecule, central atom first
      var r = function (a) { return ATOM_R[a] || 12; };
      if (atoms.length === 1) return [[0, 0, atoms[0]]];
      if (atoms.length === 2) { var d = (r(atoms[0]) + r(atoms[1])) * 0.48; return [[-d, 0, atoms[0]], [d, 0, atoms[1]]]; }
      var out = [[0, 0, atoms[0]]], lig = atoms.slice(1), angs;
      if (lig.length === 2) angs = atoms[0] === 'C' ? [180, 0] : [215, 325];
      else angs = lig.map(function (x, i) { return 90 + i * 360 / lig.length; });
      lig.forEach(function (a, i) {
        var dist = (r(atoms[0]) + r(a)) * 0.85, t = angs[i] * Math.PI / 180;
        out.push([Math.cos(t) * dist, -Math.sin(t) * dist, a]);
      });
      return out;
    }
    function renderParticles(boxes, key, seed, small) {
      var rnd = rng(seed);
      var BW = small ? 150 : 300, BH = small ? 104 : 190, gap = 14;
      var W = boxes.length * BW + (boxes.length - 1) * gap, keyH = key ? 30 : 0;
      var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + (BH + keyH + (boxes[0].label ? 18 : 0)), 'class': 'll-vis ' + (small ? 'll-pic' : 'll-boxpic'), role: 'img' });
      var desc = [];
      boxes.forEach(function (b, bi) {
        var ox = bi * (BW + gap), oy = b.label ? 18 : 0;
        if (b.label) svgText(s, ox + BW / 2, 13, b.label, 'll-vt');
        svg('rect', { x: ox + 1.5, y: oy + 1.5, width: BW - 3, height: BH - 3, rx: 8, fill: '#0b1220', stroke: '#64748b', 'stroke-width': 2 }, s);
        var n = b.mols.length, cols = Math.ceil(Math.sqrt(n * BW / BH)), rows = Math.ceil(n / cols);
        var cells = []; for (var i = 0; i < cols * rows; i++) cells.push(i);
        cells = shuffle(cells, rnd).slice(0, n);
        var cw = (BW - 16) / cols, ch = (BH - 16) / rows, sc = small ? 0.62 : 1;
        var counts = {};
        b.mols.forEach(function (m, i) {
          var c = cells[i], cx = ox + 8 + (c % cols + 0.5) * cw + (rnd() - 0.5) * cw * 0.25, cy = oy + 8 + (Math.floor(c / cols) + 0.5) * ch + (rnd() - 0.5) * ch * 0.25;
          var rot = Math.floor(rnd() * 360);
          var g = svg('g', { transform: 'translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ') rotate(' + rot + ') scale(' + sc + ')' }, s);
          molLayout(m).forEach(function (a) {
            svg('circle', { cx: a[0].toFixed(1), cy: a[1].toFixed(1), r: ATOM_R[a[2]] || 12, fill: ATOM_COLORS[a[2]] || '#ccc', stroke: '#0b1220', 'stroke-width': 1.5 }, g);
          });
          var k = m.join('');
          counts[k] = (counts[k] || 0) + 1;
        });
        desc.push(Object.keys(counts).length + ' kind' + (Object.keys(counts).length > 1 ? 's' : '') + ' of particle: ' +
          Object.keys(counts).map(function (k) { return counts[k] + ' ' + describeMol(k, key); }).join(', '));
      });
      if (key) {
        var kx = 6;
        key.forEach(function (k) {
          svg('circle', { cx: kx + 9, cy: BH + (boxes[0].label ? 18 : 0) + 16, r: 8, fill: ATOM_COLORS[k.sym] || '#ccc', stroke: '#0b1220' }, s);
          svgText(s, kx + 22, BH + (boxes[0].label ? 18 : 0) + 21, k.name, 'll-vt', 'start');
          kx += 34 + k.name.length * 8.5;
        });
      }
      s.setAttribute('aria-label', 'Particle picture. ' + desc.join('. ') + '.');
      return s;
    }
    function describeMol(k, key) {
      // k like "OHH" or "ab"; give the student a non-giveaway description for screen readers
      var atoms = k.match(/[A-Z][a-z]?|[a-z]/g) || [];
      if (key) {
        var c = {}; atoms.forEach(function (a) { c[a] = (c[a] || 0) + 1; });
        return 'molecules made of ' + Object.keys(c).map(function (a) { return c[a] + ' ' + a; }).join(' + ');
      }
      var names = { a: 'teal', b: 'gold', c: 'purple' };
      return (atoms.length === 1 ? 'single ' : atoms.length + '-atom particles of ') + atoms.map(function (a) { return names[a]; }).join('-') + (atoms.length === 1 ? ' atoms' : '');
    }
    function visLevels(v) {
      var W = 340, H = 230, s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'll-vis', role: 'img' });
      function Ylv(n) { return [0, 214, 170, 118, 82, 56, 34][n]; }   // gaps shrink going up, like real energy levels
      for (var n = 1; n <= 6; n++) {
        svg('path', { d: 'M40 ' + Ylv(n) + 'H' + (W - 20), stroke: '#94a3b8', 'stroke-width': n === 2 ? 3 : 1.5 }, s);
        svgText(s, 30, Ylv(n) + 4, 'n=' + n, 'll-vt ll-vt-s', 'end');
      }
      var xs = [90, 150, 210, 270];
      v.arrows.forEach(function (a, i) {
        var x = xs[i], y1 = Ylv(a.from), y2 = Ylv(a.to);
        svg('path', { d: 'M' + x + ' ' + y1 + 'V' + (y2 - 8), stroke: '#fbbf24', 'stroke-width': 3 }, s);
        svg('path', { d: 'M' + (x - 6) + ' ' + (y2 - 10) + 'L' + x + ' ' + y2 + 'L' + (x + 6) + ' ' + (y2 - 10) + 'z', fill: '#fbbf24' }, s);
        svg('rect', { x: x - 11, y: y2 + 8, width: 22, height: 20, rx: 4, fill: '#0b1220', stroke: '#fbbf24' }, s);
        svgText(s, x, y2 + 23, a.id, 'll-vt ll-vt-hi');
      });
      s.setAttribute('aria-label', 'Energy levels n = 1 to 6. ' + v.arrows.map(function (a) { return 'Arrow ' + a.id + ' goes down from n = ' + a.from + ' to n = ' + a.to; }).join('. ') + '.');
      return figure('ll-fig-levels', s, null);
    }
    function visMoleMap() {
      var s = svg('svg', { viewBox: '0 0 360 190', 'class': 'll-vis', role: 'img', 'aria-label': 'The Mole Map. Top row, chemical A: particles A, step A, moles A, step B, grams A. Step C, the mole ratio, links moles A to moles B. Bottom row, chemical B: particles B, step D, moles B, step E, grams B.' });
      function node(x, y, t1, t2) {
        svg('rect', { x: x - 48, y: y - 20, width: 96, height: 40, rx: 8, fill: '#111827', stroke: '#64748b', 'stroke-width': 2 }, s);
        svgText(s, x, y - 2, t1, 'll-vt'); svgText(s, x, y + 13, t2, 'll-vt ll-vt-s');
      }
      function link(x1, y1, x2, y2, L) {
        svg('path', { d: 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2, stroke: '#fbbf24', 'stroke-width': 2.5 }, s);
        var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        svg('circle', { cx: mx, cy: my, r: 12, fill: '#fbbf24' }, s);
        svgText(s, mx, my + 5, L, 'll-vt ll-vt-dark');
      }
      link(108, 40, 132, 40, 'A'); link(228, 40, 252, 40, 'B'); link(180, 60, 180, 130, 'C'); link(108, 150, 132, 150, 'D'); link(228, 150, 252, 150, 'E');
      node(60, 40, 'Particles', 'chemical A'); node(180, 40, 'Moles', 'chemical A'); node(300, 40, 'Grams', 'chemical A');
      node(60, 150, 'Particles', 'chemical B'); node(180, 150, 'Moles', 'chemical B'); node(300, 150, 'Grams', 'chemical B');
      return figure('ll-fig-map', s, null);
    }
    function visNuclide(v) {
      var box = h('div', 'll-nuclide'); box.setAttribute('role', 'img');
      box.setAttribute('aria-label', 'Isotope notation: mass number ' + v.A + ', atomic number ' + v.Z + ', symbol ' + v.sym + ', charge ' + v.charge);
      var left = h('span', 'll-nuc-left'); left.appendChild(h('span', 'll-nuc-a', String(v.A))); left.appendChild(h('span', 'll-nuc-z', String(v.Z)));
      box.appendChild(left);
      box.appendChild(h('span', 'll-nuc-sym', v.sym));
      box.appendChild(h('span', 'll-nuc-ch', v.charge));
      return box;
    }
    function visActivity() {
      var fig = h('figure', 'll-fig ll-activity');
      fig.appendChild(h('figcaption', null, 'Activity series (most reactive first)'));
      var row = h('ol', 'll-act');
      ['Li', 'K', 'Ba', 'Ca', 'Na', 'Mg', 'Al', 'Mn', 'Zn', 'Cr', 'Fe', 'Cd', 'Co', 'Ni', 'Sn', 'Pb', 'H', 'Sb', 'Bi', 'As', 'Cu', 'Hg', 'Ag', 'Pt', 'Au'].forEach(function (x) { row.appendChild(h('li', x === 'H' ? 'll-act-h' : null, x)); });
      fig.appendChild(row);
      var hal = h('p', 'll-act-hal', 'Halogens: F > Cl > Br > I');
      fig.appendChild(hal);
      return fig;
    }

    function drawPoster() {
      var g = $('ll-poster-grid'); if (!g) return;
      var fam = ['#fb7185', '#fbbf24', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#60a5fa', '#34d399', '#34d399', '#2dd4bf', '#2dd4bf', '#a78bfa', '#c4b5fd'];
      var rows = [[1, 18], [1, 2, 13, 14, 15, 16, 17, 18], [1, 2, 13, 14, 15, 16, 17, 18]];
      for (var p = 0; p < 7; p++) {
        var cols = p === 0 ? [1, 18] : p < 3 ? rows[1] : null;
        for (var c = 1; c <= 18; c++) {
          if (cols && cols.indexOf(c) < 0) continue;
          var loose = (p === 2 && c === 16) || (p === 3 && c === 17);
          svg('rect', { x: 50 + (c - 1) * 15.6, y: 50 + p * 20, width: 13.6, height: 17, rx: 2, fill: fam[c - 1], 'fill-opacity': loose ? 0.95 : 0.55, 'class': loose ? 'll-loose' : '' }, g);
        }
      }
    }

    /* ----- go ----- */
    renderStart();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
}(typeof window !== 'undefined' ? window : this));
