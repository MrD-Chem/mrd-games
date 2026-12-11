/* Lab Lockdown - verify.js  (NOT loaded by the page)
   Re-checks EVERY answer in data.js from the puzzle inputs ("calc"), separately from build-data.js:
   numbers recomputed by hand-written formulas (atomic masses from chem.js, 2 decimals; 6.02e23),
   equations balanced and atom-checked, names/formulas/charges/products/activity series re-derived,
   hydrogen lines recomputed with the Rydberg formula. It also checks that the game's answer checker
   (game.js) accepts the rounded answer shown in each worked solution, accepts typed forms like
   "6.02 x 10^23", and rejects clearly wrong values.
   Run on a Mac:  osascript -l JavaScript verify.js      (prints a report; last line says PASS or FAIL) */
ObjC.import('Foundation');
var HERE = '/Users/nikoladimitrijevic/Desktop/Claude projects/sites/mrd-games/games/lab-lockdown/';
var CHEM_PATH = '/Users/nikoladimitrijevic/Desktop/Claude projects/sites/mrd-notes/survival-guide/assets/chem.js';
function readFile(p) { return $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js; }
eval(readFile(CHEM_PATH));
eval(readFile(HERE + 'data.js'));
eval(readFile(HERE + 'game.js'));
var C = this.Chem, D = this.LL_DATA, G = this.LL_GAME;

var AV = 6.02e23, errors = [], lines = [], checks = 0;
function fail(id, msg) { errors.push(id + ': ' + msg); }
function ok(cond, id, msg) { checks++; if (!cond) fail(id, msg); }
function close(a, b, rel) { return Math.abs(a - b) <= (rel || 1e-6) * Math.max(1e-12, Math.abs(b)); }

// molar mass recomputed from atom counts x 2-decimal atomic masses
function MM(f) {
  var p = C.parse(f), t = 0;
  p.order.forEach(function (s) { t += p.counts[s] * C.el(s).mass; });
  return Math.round(t * 100) / 100;
}
function coefs(eq) { return C.balance(eq); }
function coefOf(eq, f) {
  var e = C.parseEquation(eq), sp = e.reactants.concat(e.products), c = coefs(eq);
  for (var i = 0; i < sp.length; i++) if (sp[i].formula === f) return c[i];
  throw new Error('no ' + f);
}
function balancedLowest(eq, c) {
  var t = C.atomTally(eq, c), g = c.reduce(function (a, v) { return C.gcd(a, v); }, 0);
  return t.balanced && g === 1 && c.every(function (v) { return v > 0; });
}
// brute force: smallest balancing coefficients up to 12 (independent of chem.js balance())
function bruteBalance(eq) {
  var e = C.parseEquation(eq), sp = e.reactants.concat(e.products), n = sp.length, best = null;
  var c = sp.map(function () { return 1; });
  function rec(i) {
    if (best) return;
    if (i === n) { if (C.atomTally(eq, c).balanced) best = c.slice(); return; }
    for (var v = 1; v <= 12 && !best; v++) { c[i] = v; rec(i + 1); }
  }
  rec(0);
  return best;
}
function fieldOf(v, type, k) { var fs = v.fields.filter(function (f) { return f.type === type; }); return fs[k || 0]; }
function numField(v, k) { return fieldOf(v, 'number', k); }

// Pauling electronegativity and first ionization energy (kJ/mol) for the trend puzzles
var EN = { Li: 0.98, Na: 0.93, K: 0.82, Rb: 0.82, Be: 1.57, Mg: 1.31, Ca: 1.00, Ba: 0.89, S: 2.58, Cl: 3.16, Al: 1.61, P: 2.19, F: 3.98, Br: 2.96, I: 2.66 };
var IE = { Li: 520, Na: 496, K: 419, Rb: 403, Mg: 738, Al: 578, P: 1012, S: 1000, Cl: 1251, Ca: 590, Be: 900, Ba: 503 };

var reviewTexts = [];   // labels for human review (no formula to recompute)

Object.keys(D.PUZZLES).forEach(function (pid) {
  var P = D.PUZZLES[pid];
  P.variants.forEach(function (v, vi) {
    var id = pid + ' v' + (vi + 1), c = v.calc, f, x;
    // general: every choice answer is one of its options; 2 hints; solution present
    v.fields.forEach(function (fl) {
      if (fl.type === 'choice') ok(fl.options.some(function (o) { return o.id === fl.answer; }), id, 'choice answer not in options');
      if (fl.type === 'tiles') ok(fl.answer.every(function (a) { return a === 'NR' || fl.tiles.some(function (t) { return t.id === a; }); }), id, 'tile answer missing');
    });
    ok(v.hints.length === 2, id, 'needs 2 hints');
    switch (c.k) {
      case 'density':
        x = c.m / (c.v != null ? c.v : (c.vf - c.vi));
        ok(close(numField(v).answer, x), id, 'density ' + numField(v).answer + ' vs ' + x);
        lines.push(id + ' density = ' + x.toFixed(3));
        break;
      case 'column': {
        var stop = 'bottom';
        for (var i = 0; i < c.layers.length; i++) if (c.layers[i][1] > c.d) { stop = c.layers[i][0]; break; }
        ok(v.fields[0].answer === stop, id, 'column stop ' + v.fields[0].answer + ' vs ' + stop);
        ok(v.fields[1].answer === (c.d < 1 ? 'yes' : 'no'), id, 'floats in water');
        lines.push(id + ' d=' + c.d + ' stops on ' + stop);
        break;
      }
      case 'classify':
        c.jars.forEach(function (j, ji) {
          var kinds = {}; j.mols.forEach(function (m) { kinds[m.join('')] = 1; });
          var k = Object.keys(kinds), exp;
          if (k.length > 1) exp = 'mx';
          else { var atoms = {}; j.mols[0].forEach(function (a) { atoms[a] = 1; }); exp = Object.keys(atoms).length > 1 ? 'co' : 'el'; }
          ok(v.fields[ji].answer === exp, id, 'jar ' + ji + ' ' + v.fields[ji].answer + ' vs ' + exp);
        });
        break;
      case 'labels':
        v.fields.forEach(function (fl) {
          if (fl.type === 'choice') reviewTexts.push(id + ': ' + fl.label + ' -> ' + fl.options.filter(function (o) { return o.id === fl.answer; })[0].html);
          if (fl.type === 'order') reviewTexts.push(id + ': order -> ' + fl.answer.join(' < '));
        });
        break;
      case 'mm':
        x = MM(c.f);
        ok(numField(v).answer === Math.round(x), id, 'molar mass ' + numField(v).answer + ' vs ' + x);
        lines.push(id + ' MM ' + c.f + ' = ' + x.toFixed(2) + ' -> ' + Math.round(x));
        break;
      case 'words':
        c.list.forEach(function (fm, i) {
          var p = C.parse(fm), exp;
          if (p.order.length === 1) exp = p.counts[p.order[0]] === 1 ? 'atoms' : 'molecules';
          else exp = p.order.some(function (s) { return C.el(s).category === 'metal'; }) ? 'formula units' : 'molecules';
          ok(v.fields[i].answer === exp, id, fm + ' word ' + v.fields[i].answer + ' vs ' + exp);
        });
        break;
      case 'g2mol': x = c.g / MM(c.f); ok(close(numField(v).answer, x, 1e-4), id, 'g2mol ' + x); lines.push(id + ' ' + c.g + ' g ' + c.f + ' = ' + x.toPrecision(4) + ' mol'); break;
      case 'mol2g': x = c.mol * MM(c.f); ok(close(numField(v).answer, x, 1e-4), id, 'mol2g ' + x); lines.push(id + ' ' + c.mol + ' mol ' + c.f + ' = ' + x.toPrecision(4) + ' g'); break;
      case 'g2p': x = c.g / MM(c.f) * AV; ok(close(numField(v).answer, x, 1e-4), id, 'g2p ' + x); lines.push(id + ' ' + c.g + ' g ' + c.f + ' = ' + x.toPrecision(4)); break;
      case 'p2g': x = c.n / AV * MM(c.f); ok(close(numField(v).answer, x, 1e-4), id, 'p2g ' + x); lines.push(id + ' ' + c.n.toPrecision(3) + ' ' + c.f + ' = ' + x.toPrecision(4) + ' g'); break;
      case 'pct': {
        var p = C.parse(c.f);
        x = p.counts[c.el] * C.el(c.el).mass / MM(c.f) * 100;
        ok(close(numField(v).answer, x, 1e-4), id, 'pct ' + x);
        lines.push(id + ' %' + c.el + ' in ' + c.f + ' = ' + x.toFixed(2));
        break;
      }
      case 'path': {
        var exp = (c.from === 'g' ? ['B'] : ['A']).concat(c.to === 'g' ? ['B'] : c.to === 'particles' ? ['A'] : []);
        ok(JSON.stringify(v.fields[0].answer) === JSON.stringify(exp), id, 'path ' + v.fields[0].answer + ' vs ' + exp);
        break;
      }
      case 'path2': {
        var exp2 = [c.gu === 'g' ? 'B' : 'A', 'C', c.wu === 'g' ? 'E' : 'D'];
        ok(JSON.stringify(v.fields[0].answer) === JSON.stringify(exp2), id, 'path2 ' + v.fields[0].answer + ' vs ' + exp2);
        ok(balancedLowest(c.eq, coefs(c.eq)), id, 'equation balanced');
        break;
      }
      case 'balance': {
        f = fieldOf(v, 'coef');
        var bb = bruteBalance(c.eq);
        ok(JSON.stringify(f.answer) === JSON.stringify(bb), id, 'coef ' + f.answer + ' vs brute ' + bb);
        ok(balancedLowest(c.eq, f.answer), id, 'not balanced/lowest');
        // the game's checker: right answer ok, doubled answer = notLowest, all-ones not balanced
        ok(G.checkCoef(f, f.answer).ok, id, 'checker rejects right coefs');
        ok(G.checkCoef(f, f.answer.map(function (q) { return q * 2; })).msg === 'notLowest', id, 'checker on doubled');
        lines.push(id + ' ' + c.eq + ' : ' + f.answer.join(','));
        break;
      }
      case 'ratio': {
        var cg = coefOf(c.eq, c.given), cw = coefOf(c.eq, c.want);
        x = c.mol * cw / cg;
        ok(close(numField(v).answer, x), id, 'ratio ' + x);
        lines.push(id + ' ' + c.mol + ' mol ' + c.given + ' -> ' + x + ' mol ' + c.want);
        break;
      }
      case 'yield': {
        x = c.g / MM(c.gf) * coefOf(c.eq, c.wf) / coefOf(c.eq, c.gf) * MM(c.wf);
        var y = c.actual / x * 100;
        ok(close(numField(v, 0).answer, x, 1e-4), id, 'theoretical ' + x);
        ok(close(numField(v, 1).answer, y, 1e-4), id, 'yield ' + y);
        ok(y < 100, id, 'percent yield over 100');
        lines.push(id + ' theoretical ' + x.toFixed(2) + ' g ' + c.wf + ', yield ' + y.toFixed(1) + '%');
        break;
      }
      case 'stoich': {
        var mol = c.gu === 'g' ? c.amount / MM(c.gf) : c.amount / AV;
        var molB = mol * coefOf(c.eq, c.wf) / coefOf(c.eq, c.gf);
        x = c.wu === 'g' ? molB * MM(c.wf) : molB * AV;
        ok(close(numField(v).answer, x, 1e-4), id, 'stoich ' + x);
        lines.push(id + ' -> ' + x.toPrecision(4) + ' ' + c.wu + ' ' + c.wf);
        break;
      }
      case 'lrbox': {
        var e = C.parseEquation(c.eq), cc = coefs(c.eq);
        var rA = e.reactants[0].formula, rB = e.reactants[1].formula;
        var runs = Math.min(Math.floor(c.counts[rA] / cc[0]), Math.floor(c.counts[rB] / cc[1]));
        var limA = c.counts[rA] / cc[0] < c.counts[rB] / cc[1];
        var lim = limA ? rA : rB, exc = limA ? rB : rA, excC = limA ? cc[1] : cc[0];
        var left = c.counts[exc] - runs * excC, made = runs * cc[2];
        ok(v.fields[0].answer === lim, id, 'lr ' + v.fields[0].answer + ' vs ' + lim);
        ok(v.fields[1].answer === left, id, 'left ' + v.fields[1].answer + ' vs ' + left);
        ok(v.fields[2].answer === made, id, 'made ' + v.fields[2].answer + ' vs ' + made);
        // the picture must contain exactly these molecules
        var mols = D.PUZZLES[pid].variants[vi].visual.boxes[0].mols;
        var atoms = {}; mols.forEach(function (m) { m.forEach(function (a) { atoms[a] = (atoms[a] || 0) + 1; }); });
        var expAtoms = {}; [rA, rB].forEach(function (r) { var p = C.parse(r); p.order.forEach(function (s) { expAtoms[s] = (expAtoms[s] || 0) + p.counts[s] * c.counts[r]; }); });
        ok(JSON.stringify(Object.keys(atoms).sort().map(function (k) { return k + atoms[k]; })) === JSON.stringify(Object.keys(expAtoms).sort().map(function (k) { return k + expAtoms[k]; })), id, 'picture atoms');
        ok(mols.length === c.counts[rA] + c.counts[rB], id, 'picture molecule count');
        lines.push(id + ' ' + JSON.stringify(c.counts) + ' limiting ' + lim + ', ' + left + ' ' + exc + ' left, ' + made + ' made');
        break;
      }
      case 'lr': {
        var ya = c.a[1] / MM(c.a[0]) * coefOf(c.eq, c.want) / coefOf(c.eq, c.a[0]) * MM(c.want);
        var yb = c.b[1] / MM(c.b[0]) * coefOf(c.eq, c.want) / coefOf(c.eq, c.b[0]) * MM(c.want);
        ok(v.fields[0].answer === (ya < yb ? c.a[0] : c.b[0]), id, 'limiting');
        ok(close(v.fields[1].answer, Math.min(ya, yb), 1e-4), id, 'lr grams');
        lines.push(id + ' ' + c.a[0] + '->' + ya.toFixed(3) + ', ' + c.b[0] + '->' + yb.toFixed(3) + ' g ' + c.want);
        break;
      }
      case 'subatomic': {
        var Z = C.el(c.sym).num;
        ok(v.fields[0].answer === Z && v.fields[1].answer === c.A - Z && v.fields[2].answer === Z - c.charge, id, 'p n e');
        lines.push(id + ' ' + c.sym + '-' + c.A + ' (' + c.charge + '): ' + Z + ' p, ' + (c.A - Z) + ' n, ' + (Z - c.charge) + ' e');
        break;
      }
      case 'aam':
        x = c.iso.reduce(function (a, q) { return a + q[0] * q[1] / 100; }, 0);
        ok(close(numField(v).answer, x), id, 'aam ' + x);
        ok(Math.abs(c.iso.reduce(function (a, q) { return a + q[1]; }, 0) - 100) < 1e-9, id, 'abundances total 100');
        lines.push(id + ' AAM = ' + x.toFixed(3));
        break;
      case 'lines': {
        // Rydberg: 1/lambda = R (1/4 - 1/n^2), R = 1.0968e7 /m
        function lam(n) { return 1e9 / (1.0968e7 * (0.25 - 1 / (n * n))); }
        var arrows = v.visual.arrows, byId = {};
        arrows.forEach(function (a) { byId[a.id] = a; });
        var lamA = arrows.map(function (a) { return [a.id, lam(a.from)]; });
        if (c.ask === 'lowest' || c.ask === 'highest') {
          lamA.sort(function (p, q) { return q[1] - p[1]; });          // longest wavelength first
          var pick = c.ask === 'lowest' ? lamA[0] : lamA[lamA.length - 1];
          ok(v.fields[0].answer === pick[0], id, 'transition');
          ok(v.fields[1].answer === 'nm' + Math.round(pick[1] / 1) || Math.abs(Number(v.fields[1].answer.slice(2)) - pick[1]) < 2, id, 'line ' + v.fields[1].answer + ' vs ' + pick[1].toFixed(1));
          lines.push(id + ' ' + c.ask + ': arrow ' + pick[0] + ' n=' + byId[pick[0]].from + '->2, ' + pick[1].toFixed(1) + ' nm');
        } else {
          var hit = lamA.filter(function (p) { return Math.abs(p[1] - c.ask) < 2; })[0];
          ok(v.fields[0].answer === hit[0], id, 'transition for ' + c.ask);
          ok(v.fields[1].answer === 'lose', id, 'emission loses energy');
          lines.push(id + ' ' + c.ask + ' nm: arrow ' + hit[0] + ' n=' + byId[hit[0]].from + '->2 (' + hit[1].toFixed(1) + ' nm)');
        }
        break;
      }
      case 'clue': {
        var e2 = C.el(c.ans), matches = [];
        // main-group elements periods 1-5 that fit the clue
        C.ELEMENTS.forEach(function (el) {
          if (el.period > 5 || el.group == null || (el.group >= 3 && el.group <= 12)) return;
          var fit;
          if (pid === 'u5p1' && /6 valence/.test(v.prompt)) fit = el.period === 3 && el.valence === 6;
          else if (/halogen/.test(v.prompt)) fit = el.group === 17 && el.period === 4;
          else if (/3\+ charge/.test(v.prompt)) fit = el.period === 3 && el.charge === 3;
          if (fit) matches.push(el.sym);
        });
        ok(matches.length === 1 && matches[0] === v.fields[0].answer, id, 'clue matches ' + matches);
        lines.push(id + ' clue -> ' + matches.join(','));
        break;
      }
      case 'trend': {
        var tbl = /electronegativity/.test(c.q) ? EN : IE, hi = /highest/.test(c.q);
        var best = c.opts.slice().sort(function (a, b) { return hi ? tbl[b] - tbl[a] : tbl[a] - tbl[b]; })[0];
        ok(best === c.ans && v.fields[0].answer === best, id, 'trend ' + best);
        lines.push(id + ' ' + c.q.replace(/<\/?b>/g, '') + ' of ' + c.opts + ' -> ' + best);
        break;
      }
      case 'charges':
        c.list.forEach(function (s, i) {
          var el = C.el(s), g = el.group;
          var exp = g === 1 ? 1 : g === 2 ? 2 : g === 13 ? 3 : g === 15 ? -3 : g === 16 ? -2 : g === 17 ? -1 : null;
          ok(v.fields[i].answer === String(exp), id, s + ' charge ' + v.fields[i].answer + ' vs ' + exp);
        });
        break;
      case 'formula': {
        var b = v.fields[0], A = b.answer;
        var fm = C.ionicFormula({ formula: c.cat[0], charge: c.cat[1] }, { formula: c.an[0], charge: c.an[1] });
        ok(fm === c.formula, id, 'formula ' + fm);
        ok(C.nameIonic(fm) === c.name, id, 'name ' + C.nameIonic(fm));
        var cat = b.cations.filter(function (t) { return t.id === A.cat; })[0], an = b.anions.filter(function (t) { return t.id === A.an; })[0];
        ok(G.buildFormula(cat, an, A.n) === fm, id, 'builder gives ' + G.buildFormula(cat, an, A.n));
        ok(cat.charge * A.n[0] + an.charge * A.n[1] === 0, id, 'neutral');
        lines.push(id + ' ' + c.name + ' = ' + fm);
        break;
      }
      case 'name': {
        var nf = v.fields[0], built = nf.answer[0] + (nf.answer[1] ? ' (' + nf.answer[1] + ')' : '') + ' ' + nf.answer[2];
        ok(built === C.nameIonic(c.f) && built === c.name, id, 'name ' + built + ' vs ' + C.nameIonic(c.f));
        var sp = C.splitIonic(c.f);
        ok(sp.cation.charge * sp.cation.count + sp.anion.charge * sp.anion.count === 0, id, 'neutral');
        lines.push(id + ' ' + c.f + ' = ' + built);
        break;
      }
      case 'types':
        c.rows.forEach(function (r, i) {
          var e = C.parseEquation(r[0]), R = e.reactants, Pr = e.products, exp;
          var isEl = function (s) { return s.order.length === 1; };
          if (R.some(function (s) { return s.formula === 'O2'; }) && Pr.length === 2 && Pr.some(function (s) { return s.formula === 'CO2'; }) && Pr.some(function (s) { return s.formula === 'H2O'; })) exp = 'comb';
          else if (Pr.length === 1) exp = 'syn';
          else if (R.length === 1) exp = 'dec';
          else if (R.some(isEl) && Pr.some(isEl)) exp = 'sr';
          else exp = 'dr';
          ok(v.fields[i].answer === exp, id, r[0] + ' type ' + v.fields[i].answer + ' vs ' + exp);
          ok(balancedLowest(r[0], coefs(r[0])), id, 'balanced ' + r[0]);
          ok(JSON.stringify(coefs(r[0])) === JSON.stringify(bruteBalance(r[0])), id, 'brute ' + r[0]);
        });
        break;
      case 'dr': {
        var e3 = C.parseEquation(c.eq), s1 = C.splitIonic(e3.reactants[0].formula), s2 = C.splitIonic(e3.reactants[1].formula);
        function ionOf(x) { return { formula: x.key, charge: x.charge }; }
        var p1 = C.ionicFormula(ionOf(s1.cation), ionOf(s2.anion)), p2 = C.ionicFormula(ionOf(s2.cation), ionOf(s1.anion));
        var got = v.fields[0].answer.slice().sort(), want = [p1, p2].sort();
        ok(JSON.stringify(got) === JSON.stringify(want), id, 'dr products ' + got + ' vs ' + want);
        ok(balancedLowest(c.eq, coefs(c.eq)), id, 'balanced');
        lines.push(id + ' ' + c.eq + ' : ' + coefs(c.eq).join(','));
        break;
      }
      case 'sr': {
        var parts = c.reactants.split(' + '), elem = parts[0], cmp = parts[1], sym = elem.replace(/\d/g, '');
        var hal = C.HALOGEN_ACTIVITY.indexOf(sym) >= 0, sp2 = C.splitIonic(cmp);
        var other = hal ? sp2.anion.key : sp2.cation.key, list = hal ? C.HALOGEN_ACTIVITY : C.ACTIVITY;
        var reacts = list.indexOf(sym) < list.indexOf(other);
        if (!reacts) ok(v.fields[0].answer.length === 1 && v.fields[0].answer[0] === 'NR', id, 'should be NR');
        else {
          var newCmp = hal ? C.ionicFormula({ formula: sp2.cation.key, charge: sp2.cation.charge }, { formula: sym, charge: -1 })
            : C.ionicFormula({ formula: sym, charge: C.el(sym).charge }, { formula: sp2.anion.key, charge: sp2.anion.charge });
          var freed = C.DIATOMIC.indexOf(other) >= 0 ? other + '2' : other;
          ok(JSON.stringify(v.fields[0].answer.slice().sort()) === JSON.stringify([newCmp, freed].sort()), id, 'sr products ' + [newCmp, freed]);
          var eqq = c.reactants + ' -> ' + newCmp + ' + ' + freed;
          ok(balancedLowest(eqq, coefs(eqq)), id, 'balanced');
        }
        lines.push(id + ' ' + c.reactants + ' : ' + (reacts ? 'reacts' : 'NR'));
        break;
      }
      case 'decomp': {
        var e5 = C.parseEquation(c.eq), rf = e5.reactants[0].formula, exp5;
        if (/CO3$/.test(rf)) { var sp5 = C.splitIonic(rf); exp5 = [C.ionicFormula({ formula: sp5.cation.key, charge: sp5.cation.charge }, { formula: 'O', charge: -2 }), 'CO2']; }
        else { exp5 = C.parse(rf).order.map(function (sym) { return C.DIATOMIC.indexOf(sym) >= 0 ? sym + '2' : sym; }); }
        ok(e5.reactants.length === 1, id, 'decomposition has one reactant');
        ok(JSON.stringify(v.fields[0].answer.slice().sort()) === JSON.stringify(exp5.slice().sort()), id, 'decomp products ' + v.fields[0].answer + ' vs ' + exp5);
        ok(balancedLowest(c.eq, coefs(c.eq)), id, 'balanced');
        lines.push(id + ' ' + c.eq + ' : ' + coefs(c.eq).join(','));
        break;
      }
      case 'synth': {
        var e4 = C.parseEquation(c.eq), exp4;
        if (c.type === 'combustion') exp4 = ['CO2', 'H2O'];
        else {
          var metal = e4.reactants[0].formula, non = e4.reactants[1].formula.replace(/\d/g, '');
          exp4 = [C.ionicFormula({ formula: metal, charge: C.el(metal).charge }, { formula: non, charge: C.el(non).charge })];
        }
        ok(JSON.stringify(v.fields[0].answer.slice().sort()) === JSON.stringify(exp4.sort()), id, 'synth products ' + exp4);
        // u6p6 balances the same reaction: same variant index must hold the same equation
        var bal = D.PUZZLES.u6p6.variants[vi];
        ok(bal && bal.calc.eq === c.eq, id, 'u6p6 variant ' + vi + ' should balance ' + c.eq);
        lines.push(id + ' ' + c.eq);
        break;
      }
      default: fail(id, 'unknown calc ' + c.k);
    }

    // The game's checker on every number field: shown rounded answer accepted; typed sci forms accepted; 10% off rejected.
    v.fields.forEach(function (fl, fi) {
      if (fl.type !== 'number') return;
      var a = fl.answer;
      ok(G.checkNumber(fl, String(a)).ok, id, 'exact answer rejected');
      ok(!G.checkNumber(fl, String(a * 1.1 + (fl.int ? 1 : 0))).ok, id, '10% off accepted');
      ok(!G.checkNumber(fl, String(a * 0.9 - (fl.int ? 1 : 0))).ok, id, '10% low accepted');
      if (!fl.int && !fl.abs) {
        var r3 = C.numText(a, 3);                            // "1.20 x 10^24" or "2.67"
        ok(G.checkNumber(fl, r3).ok, id, '3 sig figs rejected: ' + r3);
        if (Math.abs(a) >= 1e6) {
          var sp4 = C.sciParts(a, 3);
          ['e', 'E', ' x 10^', '×10^', '*10^'].forEach(function (sep) {
            var s = sp4.mant + sep + sp4.exp;
            ok(G.checkNumber(fl, s).ok, id, 'form rejected: ' + s);
          });
          ok(G.checkNumber(fl, sp4.mant + ' x 10' + String(sp4.exp).split('').map(function (d) { return '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]; }).join('')).ok, id, 'superscript form');
          ok(G.checkNumber(fl, sp4.mant + 'e' + (sp4.exp - 1)).msg === 'power', id, 'power-of-ten hint');
        }
      }
      if (fl.abs) ok(G.checkNumber(fl, String(Math.round(a))).ok, id, 'whole number rejected');
      // the number shown in bold at the end of the solution must be accepted too
      var sol = v.solution.join(' ');
      var bolds = sol.match(/<b>([^<]*(?:<sup>[^<]*<\/sup>)?)/g) || [];
      var shown = bolds.map(function (b) {
        var t = b.replace(/<b>/, '').replace(/ × 10<sup>(-?\d+)<\/sup>/, 'e$1').replace(/[^0-9.e\-]/g, ' ').trim().split(/\s+/)[0];
        return parseFloat(t);
      }).filter(function (q) { return isFinite(q); });
      var anyOk = shown.some(function (q) { return G.checkNumber(fl, String(q)).ok; });
      ok(anyOk, id, 'no bold number in solution accepted for field ' + fi + ' (' + shown + ')');
    });
  });
});

/* ---------- old exam-review questions must not be reused (with their numbers) ---------- */
var allText = JSON.stringify(D.PUZZLES);
['42.67', '12.9 mL', '1.08 g', '45.0 g', '105 g', '120 g', '150 g', '103.88', '75.77', '24.23', 'Tin (IV) oxide', 'Aluminum sulfide', 'Calcium nitrate', 'Ammonium phosphide', 'Potassium carbonate', 'RbI', 'KF', 'AlP'].forEach(function (s) {
  ok(allText.indexOf(s) < 0, 'review-reuse', 'found "' + s + '"');
});
['CuCl2 + Al', 'K2SO4', 'Ca(NO3)2 + Al2(SO4)3', 'AgNO3 + Zn', 'KCl + Cu', 'NO + O2'].forEach(function (s) {
  Object.keys(D.PUZZLES).forEach(function (pid) { D.PUZZLES[pid].variants.forEach(function (v) { ok(JSON.stringify(v.calc).indexOf(s) < 0, 'review-reuse', pid + ' uses ' + s); }); });
});
// no plain "H2O"-style formulas in student text (must use <sub>)
Object.keys(D.PUZZLES).forEach(function (pid) {
  D.PUZZLES[pid].variants.forEach(function (v, vi) {
    var txt = [v.prompt].concat(v.hints, v.solution, v.fields.map(function (f) { return (f.label || '') + ' ' + (f.unit || '') + ' ' + JSON.stringify((f.options || f.tiles || []).map(function (o) { return o.html; })); })).join(' ');
    var plain = txt.replace(/<[^>]+>/g, ' ').match(/\b([A-Z][a-z]?\d+[A-Za-z(]|[A-Z][a-z]?[A-Z][a-z]?\d)/g);
    ok(!plain, pid + ' v' + (vi + 1), 'plain formula text: ' + plain);
  });
});

/* ---------- counts per unit ---------- */
var perUnit = {};
D.STATIONS.forEach(function (s) { s.locks.forEach(function (l) { perUnit[s.unit] = (perUnit[s.unit] || 0) + l.puzzles.length; }); });

var out = ['Lab Lockdown verify', 'Puzzles per unit: ' + JSON.stringify(perUnit), '', 'Recomputed:'].concat(lines, ['', 'Knowledge answers (no formula; for a human to skim):'], reviewTexts,
  ['', checks + ' checks, ' + errors.length + ' errors'], errors, [errors.length ? 'FAIL' : 'PASS']);
out.join('\n');
