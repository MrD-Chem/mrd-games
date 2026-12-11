/* Lab Lockdown - test.js  (NOT loaded by the page)
   Plays the whole game headlessly in a tiny fake DOM: starts a run, opens every station from the
   station list, answers every puzzle through the real controls (typing numbers, pressing option
   buttons, steppers, path tiles, the periodic table grid, Swap and Drop builder, name builder and
   product tiles), tries wrong answers, hints and "Show solution", types the door code on the keypad,
   checks the escape screen and the saved progress, then resumes and replays.
   Run on a Mac:  osascript -l JavaScript test.js      (last line says PASS or FAIL) */
ObjC.import('Foundation');
var HERE = '/Users/nikoladimitrijevic/Desktop/Claude projects/sites/mrd-games/games/lab-lockdown/';
function readFile(p) { return $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js; }
var DATA_SRC = readFile(HERE + 'data.js'), GAME_SRC = readFile(HERE + 'game.js');
var fails = [], passes = 0, log = [];
function ok(c, msg) { if (c) passes++; else fails.push(msg); }

/* ---------------- fake DOM ---------------- */
var tasks = [];
function drain() { var n = 0; while (tasks.length && n++ < 1000) tasks.shift()(); }
function El(tag) {
  this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.dataset = {}; this.style = {};
  this.listeners = {}; this._html = ''; this._text = ''; this.className = ''; this.hidden = false; this.disabled = false; this.readOnly = false;
  this.value = ''; this.id = ''; this.open = false; this.scrollTop = 0; this.offsetWidth = 10;
  var self = this;
  this.classList = {
    add: function () { for (var i = 0; i < arguments.length; i++) if (!this.contains(arguments[i])) self.className = (self.className + ' ' + arguments[i]).trim(); },
    remove: function () { var rm = Array.prototype.slice.call(arguments); self.className = self.className.split(/\s+/).filter(function (c) { return c && rm.indexOf(c) < 0; }).join(' '); },
    contains: function (c) { return self.className.split(/\s+/).indexOf(c) >= 0; },
    toggle: function (c, on) { if (on === undefined) on = !this.contains(c); if (on) this.add(c); else this.remove(c); return on; }
  };
}
El.prototype.appendChild = function (c) { if (c.parentNode) c.parentNode.children.splice(c.parentNode.children.indexOf(c), 1); c.parentNode = this; this.children.push(c); return c; };
Object.defineProperty(El.prototype, 'firstChild', { get: function () { return this.children[0] || null; } });
Object.defineProperty(El.prototype, 'lastChild', { get: function () { return this.children[this.children.length - 1] || null; } });
Object.defineProperty(El.prototype, 'textContent', {
  get: function () { return (this._html ? this._html.replace(/<[^>]+>/g, '') : this._text) + this.children.map(function (c) { return c.textContent; }).join(''); },
  set: function (v) { this.children.forEach(function (c) { c.parentNode = null; }); this.children = []; this._html = ''; this._text = String(v); }
});
Object.defineProperty(El.prototype, 'innerHTML', {
  get: function () { return this._html || this._text; },
  set: function (v) { this.children = []; this._text = ''; this._html = String(v); }
});
El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); if (k.indexOf('data-') === 0) this.dataset[k.slice(5)] = String(v); };
El.prototype.getAttribute = function (k) { if (k.indexOf('data-') === 0) return this.dataset[k.slice(5)] != null ? this.dataset[k.slice(5)] : null; return this.attrs[k] != null ? this.attrs[k] : null; };
El.prototype.removeAttribute = function (k) { delete this.attrs[k]; };
El.prototype.addEventListener = function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); };
El.prototype.dispatchEvent = function (ev) {
  if (!ev.target) ev.target = this;
  var node = this;
  ev.defaultPrevented = false; ev.preventDefault = function () { ev.defaultPrevented = true; };
  while (node) { (node.listeners[ev.type] || []).slice().forEach(function (fn) { fn.call(node, ev); }); if (!ev.bubbles) break; node = node.parentNode; }
  return !ev.defaultPrevented;
};
El.prototype.click = function () { if (this.disabled) return; this.dispatchEvent({ type: 'click', bubbles: true }); };
El.prototype.focus = function () { doc.activeElement = this; this.dispatchEvent({ type: 'focus' }); };
El.prototype.getBBox = function () { return { x: 0, y: 0, width: 1, height: 1 }; };
El.prototype.showModal = function () { this.open = true; };
El.prototype.close = function () { var self = this; this.open = false; tasks.push(function () { self.dispatchEvent({ type: 'close' }); }); };
function matches(el, sel) {
  var m = /^([a-z]*)((?:\.[\w-]+)*)(?:\[([\w-]+)="([^"]*)"\])?$/.exec(sel.trim());
  if (!m) throw new Error('selector ' + sel);
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  var cls = m[2] ? m[2].split('.').filter(Boolean) : [];
  if (!cls.every(function (c) { return el.classList.contains(c); })) return false;
  if (m[3] && el.getAttribute(m[3]) !== m[4]) return false;
  return true;
}
El.prototype.querySelectorAll = function (sel) {
  var out = [];
  (function walk(n) { n.children.forEach(function (c) { if (matches(c, sel)) out.push(c); walk(c); }); })(this);
  return out;
};
El.prototype.querySelector = function (sel) { return this.querySelectorAll(sel)[0] || null; };
El.prototype.closest = function (sel) {
  var parts = sel.split(','), n = this;
  while (n) { if (parts.some(function (p) { return matches(n, p); })) return n; n = n.parentNode; }
  return null;
};
Object.defineProperty(El.prototype, 'htmlFor', { set: function (v) { this.attrs['for'] = v; }, get: function () { return this.attrs['for']; } });

var doc, storageData = {};
function makeEnv() {
  var byId = {};
  var body = new El('body');
  doc = {
    body: body, readyState: 'complete', hidden: false, activeElement: null, listeners: {},
    getElementById: function (id) {
      if (!byId[id]) { var e = new El(id === 'll-dlg' ? 'dialog' : 'div'); e.id = id; byId[id] = e; body.appendChild(e); }
      return byId[id];
    },
    createElement: function (t) { return new El(t); },
    createElementNS: function (ns, t) { return new El(t); },
    querySelectorAll: function (s) { return body.querySelectorAll(s); },
    querySelector: function (s) { return body.querySelector(s); },
    addEventListener: function (t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  };
  // the elements game.js nests: dialog body/title inside the dialog, so closest() and keydown bubbling work
  var dlg = doc.getElementById('ll-dlg'), inner = doc.getElementById('ll-dlg-inner');
  dlg.appendChild(inner);
  ['ll-dlg-kicker', 'll-dlg-title', 'll-back', 'll-pips', 'll-dlg-body'].forEach(function (id) { inner.appendChild(doc.getElementById(id)); });
  var win = {
    localStorage: {
      getItem: function (k) { return storageData[k] != null ? storageData[k] : null; },
      setItem: function (k, v) { storageData[k] = String(v); },
      removeItem: function (k) { delete storageData[k]; }
    },
    matchMedia: function () { return { matches: false }; },
    scrollTo: function () {}, confirm: function () { return true; },
    setInterval: function () { return 1; }, clearInterval: function () {},
    setTimeout: function (fn) { tasks.push(fn); return 1; },
    addEventListener: function () {}
  };
  return win;
}
function KeyboardEvent(type, o) { this.type = type; this.key = o.key; this.bubbles = !!o.bubbles; }

function boot() {
  var window = makeEnv();
  // JXA's eval runs in the global scope, so hand the fake window/document in as parameters
  new Function('window', 'document', 'KeyboardEvent', DATA_SRC + '\n' + GAME_SRC)(window, doc, KeyboardEvent);
  return window;
}

/* ---------------- helpers that use the real controls ---------------- */
var C;   // chem.js for typing numbers the way a student would
eval(readFile('/Users/nikoladimitrijevic/Desktop/Claude projects/sites/mrd-notes/survival-guide/assets/chem.js'));
C = this.Chem;
function byId(id) { return doc.getElementById(id); }
function body() { return byId('ll-dlg-body'); }
function saved() { return JSON.parse(storageData['mrd-lab-lockdown']); }
function buttonByText(root, txt) { return root.querySelectorAll('button').filter(function (b) { return b.textContent.indexOf(txt) === 0; })[0]; }
function setInput(inp, v) { inp.value = String(v); inp.dispatchEvent({ type: 'input', bubbles: true }); }
var typed = 0;
function fillField(node, f) {
  switch (f.type) {
    case 'number': {
      var a = f.answer, txt;
      if (f.int) txt = String(a);
      else if (Math.abs(a) >= 1e6) { var sp = C.sciParts(a, 3); txt = [sp.mant + 'e' + sp.exp, sp.mant + ' x 10^' + sp.exp, sp.mant + ' × 10^' + sp.exp][typed++ % 3]; }
      else txt = C.numText(a, 3) + (f.unit && typed++ % 2 ? ' ' + f.unit.replace(/<[^>]+>/g, '') : '');
      node.querySelector('.ll-input').value = txt;
      break;
    }
    case 'choice': node.querySelectorAll('.ll-opt')[f.options.map(function (o) { return o.id; }).indexOf(f.answer)].click(); break;
    case 'coef': node.querySelectorAll('.ll-stepval').forEach(function (inp, i) { setInput(inp, f.answer[i]); }); break;
    case 'order':
      f.answer.forEach(function (id) {
        var it = f.items.filter(function (x) { return x.id === id; })[0];
        var b = node.querySelectorAll('.ll-ordtile').filter(function (t) { return t.children[0].innerHTML === it.html; })[0];
        b.click();
      });
      break;
    case 'ptable': node.querySelectorAll('.ll-pt-el').filter(function (b) { return b.getAttribute('aria-label').indexOf(', ' + f.answer + ', ') > 0; })[0].click(); break;
    case 'build': {
      var ions = node.querySelectorAll('.ll-ion');
      ions[f.cations.map(function (t) { return t.id; }).indexOf(f.answer.cat)].click();
      ions[f.cations.length + f.anions.map(function (t) { return t.id; }).indexOf(f.answer.an)].click();
      var st = node.querySelectorAll('.ll-stepval'); setInput(st[0], f.answer.n[0]); setInput(st[1], f.answer.n[1]);
      ok(node.querySelector('.ll-preview-f').innerHTML.replace(/<\/?sub>/g, '') === f.formula, 'builder preview ' + node.querySelector('.ll-preview-f').innerHTML);
      break;
    }
    case 'name': {
      var opts = node.querySelectorAll('.ll-opt'), off = 0;
      f.rows.forEach(function (row, ri) { opts[off + row.options.map(function (o) { return o.id; }).indexOf(f.answer[ri])].click(); off += row.options.length; });
      ok(node.querySelector('.ll-preview').textContent === 'Your name: ' + f.full, 'name preview ' + node.querySelector('.ll-preview').textContent);
      break;
    }
    case 'tiles': f.answer.forEach(function (id) { node.querySelectorAll('.ll-ptile').filter(function (b) { return b.dataset.id === id; })[0].click(); }); break;
  }
}
function fieldNodes() { return body().querySelectorAll('.ll-field'); }
function feedback() { return body().querySelector('.ll-feedback'); }

/* ================= run 1: full playthrough ================= */
var win = boot();
ok(!byId('ll-start').hidden && byId('ll-play').hidden, 'start screen first');
ok(byId('ll-continue').hidden, 'no continue on first visit');
byId('ll-new').click();
ok(!byId('ll-play').hidden, 'play screen after start');
var run = saved().run;
ok(run && run.digits.length === 6, 'run saved with 6 digits');
ok(saved().card === '0 of 7 locks open', 'card at start: ' + saved().card);
var stationCards = doc.querySelectorAll('.ll-stcard');
ok(stationCards.length === 7, 'six station cards + door: ' + stationCards.length);
var D = win.LL_DATA, G = win.LL_GAME;

var order = ['s2', 's1', 's3', 's4', 's5', 's6'];
var testedWrong = false, testedSolution = false, testedHints = false;
order.forEach(function (sid) {
  var card = doc.querySelector('.ll-stcard[data-station="' + sid + '"]');
  card.click();
  ok(byId('ll-dlg').open, sid + ' dialog open');
  var st = D.STATIONS.filter(function (s) { return s.id === sid; })[0];
  var ids = []; st.locks.forEach(function (l) { ids = ids.concat(l.puzzles); });
  ids.forEach(function (pid, k) {
    var r = saved().run, v = D.PUZZLES[pid].variants[r.pick[pid]];
    ok(byId('ll-dlg-kicker').textContent.indexOf('Puzzle ' + (k + 1) + ' of ' + ids.length) >= 0, pid + ' kicker ' + byId('ll-dlg-kicker').textContent);
    ok(body().querySelector('.ll-prompt').innerHTML === v.prompt, pid + ' prompt shown');
    var nodes = fieldNodes();
    ok(nodes.length === v.fields.length, pid + ' field count');
    // answers must not be in the page before solving (solution box empty, hints hidden)
    var lastStep = v.solution[v.solution.length - 1].replace(/<[^>]+>/g, '');
    ok(lastStep.length < 15 || body().textContent.indexOf(lastStep) < 0, pid + ' solution not in page before solving');
    if (!testedWrong && v.fields[0].type === 'number') {
      testedWrong = true;
      buttonByText(body(), 'Check').click();
      ok(/Fill in every part/.test(feedback().textContent), 'empty check warns');
      nodes[0].querySelector('.ll-input').value = String(v.fields[0].answer * 3);
      v.fields.slice(1).forEach(function (f, i) { fillField(nodes[i + 1], f); });
      buttonByText(body(), 'Check').click();
      ok(feedback().classList.contains('ll-fb-bad'), 'wrong answer -> bad feedback');
      ok(saved().run.stats[pid].w === 1, 'wrong try counted');
      ok(nodes[0].classList.contains('is-wrong'), 'wrong field marked');
    }
    if (!testedHints && pid === 'u2p3') {
      testedHints = true;
      var p0 = saved().run.penalty;
      buttonByText(body(), 'Hint 1').click();
      ok(saved().run.penalty === p0 + 60, 'hint 1 adds 1:00');
      ok(body().querySelectorAll('.ll-hint').length === 1, 'hint 1 shown');
      buttonByText(body(), 'Hint 2').click();
      ok(saved().run.penalty === p0 + 180, 'hint 2 adds 2:00');
      var h3 = buttonByText(body(), 'Hint'); ok(!h3 || h3.hidden, 'no third hint');
      ok(byId('ll-hud-pen').textContent === '+' + G.fmtTime(p0 + 180), 'HUD penalty ' + byId('ll-hud-pen').textContent);
    }
    if (!testedSolution && pid === 'u3p4') {
      testedSolution = true;
      var sb = buttonByText(body(), 'Show solution');
      ok(sb && sb.hidden, 'solution button hidden before 3 tries');
      for (var t = 0; t < 3; t++) { body().querySelectorAll('.ll-ordtile')[0].click(); buttonByText(body(), 'Check').click(); buttonByText(body(), 'Clear').click(); }
      ok(!sb.hidden, 'solution button after 3 wrong tries');
      var p1 = saved().run.penalty;
      sb.click();
      ok(saved().run.penalty === p1 + 300, 'solution adds 5:00');
      ok(saved().run.done[pid] && saved().run.stats[pid].s, 'solution marks done');
      ok(body().querySelector('.ll-sol-open').textContent.indexOf('Path') >= 0, 'worked solution visible');
    } else {
      fieldNodes().forEach(function (n, i) { fillField(n, v.fields[i]); });
      buttonByText(body(), 'Check').click();
      var fb = feedback();
      ok(fb.classList.contains('ll-fb-good'), pid + ' correct answer accepted: ' + fb.textContent);
      ok(saved().run.done[pid], pid + ' saved as done');
      ok(body().querySelector('.ll-sol-details'), pid + ' worked solution offered');
    }
    var next = buttonByText(body(), 'Next puzzle') || buttonByText(body(), 'Unlock the station');
    ok(!!next, pid + ' next button');
    if (pid === 'u3p4') { ok(/Balancing padlock clicks open/.test(feedback().textContent), 'padlock A message'); ok(saved().card === '3 of 7 locks open', 'card mid-run ' + saved().card); }
    next.click();
  });
  var i = D.STATIONS.map(function (s) { return s.id; }).indexOf(sid);
  ok(body().querySelector('.ll-reveal-digit').textContent === String(saved().run.digits[i]), sid + ' reveals its digit');
  var back = buttonByText(body(), 'Back to lab') || buttonByText(body(), 'Go to the door');
  if (sid !== 's6') { back.click(); drain(); ok(!byId('ll-dlg').open, sid + ' dialog closed'); ok(byId('ll-led-' + sid).textContent === String(saved().run.digits[i]), sid + ' LED shows digit'); }
  else back.click();
});
ok(byId('ll-hud-st').textContent === '6/6' && byId('ll-hud-locks').textContent === '7/7', 'HUD 6/6 7/7');
ok(saved().card === '7 of 7 locks open', 'card 7 of 7: ' + saved().card);
// door: wrong code first, then the right one on the keypad buttons
var code = saved().run.digits.join('');
function key(k) { body().querySelectorAll('.ll-key').filter(function (b) { return b.textContent === k; })[0].click(); }
var wrong = code.split('').reverse().join(''); if (wrong === code) wrong = code.replace(/^./, function (d) { return String((+d + 1) % 10); });
wrong.split('').forEach(key); key('↵');
ok(/ACCESS DENIED/.test(body().querySelector('.ll-doormsg').textContent), 'wrong code denied');
code.split('').forEach(key); key('⌫'); key(code[5]); key('↵');
drain();
ok(!byId('ll-end').hidden && byId('ll-play').hidden, 'escape screen shown');
var sv = saved();
ok(sv.run === null && sv.best && sv.best.t > 0, 'best saved, run cleared');
ok(/^Escaped in \d+:\d\d [★☆]{3}$/.test(sv.card) && sv.card.length <= 40, 'card after escape: ' + sv.card);
ok(sv.best.t === 480 + 0, 'final time = penalties only (clock not ticking in test): ' + sv.best.t);
var rev = byId('ll-review-list').textContent;
ok(/Unit 2/.test(rev) && /Grams → moles/.test(rev) && /Unit 3/.test(rev) && /Mole Map path \(chemical A/.test(rev), 'review list names the hint/solution topics: ' + rev.slice(0, 200));
ok(byId('ll-end-stars').textContent === '★★★', 'stars ' + byId('ll-end-stars').textContent);
log.push('run 1 escaped, card "' + sv.card + '"');

/* ================= play again: different variants ================= */
var lastPick = sv.last.pick;
byId('ll-again').click();
var r2 = saved().run, same = 0, multi = 0;
G.PUZZLE_IDS.forEach(function (id) { if (D.PUZZLES[id].variants.length > 1 && !D.PUZZLES[id].same) { multi++; if (r2.pick[id] === lastPick[id]) same++; } });
ok(same === 0 && multi > 0, 'play again uses a different variant for every multi-variant puzzle (' + same + ' repeats of ' + multi + ')');
ok(r2.pick.u6p6 === r2.pick.u6p5, 'u6p6 follows u6p5');
ok(/^0 of 7 locks · best \d+:\d\d$/.test(saved().card), 'card on replay: ' + saved().card);

/* ================= resume after reload ================= */
// solve one puzzle, then "reload"
doc.querySelector('.ll-stcard[data-station="s1"]').click();
var v1 = D.PUZZLES.u1p1.variants[saved().run.pick.u1p1];
fieldNodes().forEach(function (n, i) { fillField(n, v1.fields[i]); });
buttonByText(body(), 'Check').click();
ok(saved().run.done.u1p1, 'replay puzzle saved');
var keep = JSON.stringify(saved().run.pick);
win = boot();
ok(!byId('ll-continue').hidden, 'continue button after reload');
ok(/Saved escape: 0 of 7 locks open/.test(byId('ll-resume').textContent), 'resume text ' + byId('ll-resume').textContent);
byId('ll-continue').click();
ok(JSON.stringify(saved().run.pick) === keep, 'same variants after reload');
doc.querySelector('.ll-stcard[data-station="s1"]').click();
ok(byId('ll-dlg-kicker').textContent.indexOf('Puzzle 2 of 4') >= 0, 'resumes at puzzle 2');

/* ================= corrupted storage ================= */
storageData['mrd-lab-lockdown'] = '{bad json';
win = boot();
ok(!byId('ll-start').hidden && byId('ll-continue').hidden, 'bad save -> fresh start');
storageData['mrd-lab-lockdown'] = JSON.stringify({ run: { pick: { u1p1: 99 }, done: {}, stats: {}, digits: [1, 2] }, best: { t: 'x' } });
win = boot();
ok(byId('ll-continue').hidden, 'invalid run ignored');

/* ================= number reader ================= */
var P = win.LL_GAME.parseNum;
[['2.67', 2.67], ['2.67 g/mL', 2.67], ['1,204', 1204], ['6.02e23', 6.02e23], ['6.02E+23', 6.02e23], ['6.02 x 10^23', 6.02e23], ['6.02×10^23', 6.02e23],
  ['6.02*10^23', 6.02e23], ['6.02 x 10²³', 6.02e23], ['6.02 X 10 23', 6.02e23], ['1.2 x 10^-3', 1.2e-3], ['39.2 %', 39.2], ['2.70 g/cm³', 2.70], ['2.7 g/cm3', 2.7], ['0,25', 0.25], ['.5', 0.5], ['−3', -3]].forEach(function (t) {
  ok(Math.abs(P(t[0]) - t[1]) <= 1e-9 * Math.abs(t[1]), 'parseNum("' + t[0] + '") = ' + P(t[0]));
});
['abc', '', '2.6.7', '12 34', '6.02 x 10'].forEach(function (t) { ok(isNaN(P(t)), 'parseNum rejects "' + t + '" -> ' + P(t)); });
ok(win.LL_GAME.starsFor(39 * 60) === 3 && win.LL_GAME.starsFor(50 * 60) === 2 && win.LL_GAME.starsFor(70 * 60) === 1, 'stars');
ok(win.LL_GAME.fmtTime(3725) === '1:02:05' && win.LL_GAME.fmtTime(65) === '1:05', 'fmtTime');

log.concat([passes + ' passed, ' + fails.length + ' failed'], fails, [fails.length ? 'FAIL' : 'PASS']).join('\n');
