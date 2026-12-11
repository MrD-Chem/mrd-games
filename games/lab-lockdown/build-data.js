/* Lab Lockdown - build-data.js  (NOT loaded by the page)
   Writes data.js. Every number, coefficient and name in the game is computed here with the
   Survival Guide chemistry engine (chem.js), so nothing is typed in by hand.
   Run on a Mac (there is no node):
       osascript -l JavaScript build-data.js
   Then run verify.js, which re-checks data.js independently.
   To change a puzzle: edit the variant list below, run this file, then run verify.js. */
ObjC.import('Foundation');
var HERE = '/Users/nikoladimitrijevic/Desktop/Claude projects/sites/mrd-games/games/lab-lockdown/';
var CHEM_PATH = '/Users/nikoladimitrijevic/Desktop/Claude projects/sites/mrd-notes/survival-guide/assets/chem.js';
function readFile(p) { return $.NSString.stringWithContentsOfFileEncodingError(p, 4, null).js; }
function writeFile(p, s) { $(s).writeToFileAtomicallyEncodingError(p, true, 4, null); }
eval(readFile(CHEM_PATH));
var C = this.Chem;

/* ---------- small helpers ---------- */
function F(f) { return '<span class="ll-f">' + C.formulaHTML(f) + '</span>'; }          // formula with real subscripts
function EQ(eq, coefs) { return '<span class="ll-eq">' + C.equationHTML(eq, coefs) + '</span>'; }
function mm(f) { return C.molarMass(f).total; }
function m2(x) { return x.toFixed(2); }
function sig(x, n) { return C.numHTML(x, n || 3); }
function frac(top, bot) { return '<span class="ll-frac"><span class="ll-top">' + top + '</span><span class="ll-bot">' + bot + '</span></span>'; }
var AV = '6.02 × 10<sup>23</sup>';
function sci(m, e) { return m + ' × 10<sup>' + e + '</sup>'; }
function balanced(eq) {
  var c = C.balance(eq); if (!c) throw new Error('cannot balance ' + eq);
  return c;
}
function assert(ok, msg) { if (!ok) throw new Error('ASSERT: ' + msg); }
function near(a, b, tol) { return Math.abs(a - b) <= (tol || 1e-9) * Math.max(1, Math.abs(b)); }

// Molar-mass working line in the teacher's layout: (1 × 24.31) + (2 × 14.01) + (6 × 16.00) = 148.33 g/mol
function mmLine(f) {
  var r = C.molarMass(f);
  return r.rows.map(function (x) { return '(' + x.count + ' × ' + m2(x.mass) + ' g/mol ' + x.sym + ')'; }).join(' + ') +
    ' = <b>' + m2(r.total) + ' g/mol</b> ' + F(f);
}
function opt(id, html, extra) { var o = { id: id, html: html }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }
function choice(label, options, answer, more) {
  var f = { type: 'choice', label: label, options: options, answer: answer };
  if (more) for (var k in more) f[k] = more[k];
  assert(options.some(function (o) { return o.id === answer; }), 'answer in options: ' + label);
  return f;
}
function number(label, answer, unit, more) {
  var f = { type: 'number', label: label, answer: answer, unit: unit || '', tol: 0.015 };
  if (more) for (var k in more) f[k] = more[k];
  return f;
}
// One stacked dimensional-analysis chain from chem.js stoich(): start × factor × factor = answer
function chainHTML(s, startText, sigs) {
  function q(v, unit, f) {
    var val = typeof v === 'string' ? v : (v === C.AVOGADRO ? AV : (Number.isInteger(v) ? String(v) : m2(v)));
    return val + ' ' + unit + ' ' + F(f);
  }
  var out = startText;
  s.factors.forEach(function (fc) {
    out += ' × ' + frac(q(fc.top.value, fc.top.unit, fc.top.formula), q(fc.bottom.value, fc.bottom.unit, fc.bottom.formula));
  });
  return out + ' = <b>' + sig(s.answer, sigs || 3) + ' ' + s.answerUnit + ' ' + F(s.factors[s.factors.length - 1].top.formula) + '</b>';
}
function letters(s) { return s.factors.map(function (f) { return f.letter; }).join(' → '); }

/* ================= TEXT the student reads (UI) ================= */
var TEXT = {
  title: 'Lab Lockdown',
  tagline: 'A chemistry escape room',
  intro: 'It is the night before the final. You stayed late to study and the lab door just locked behind you. ' +
    'Six stations in the lab each hide one digit of the door code. Crack every station, punch in the code, and get out before morning.',
  how: [
    'Tap a glowing station to open its puzzles. Each station covers one unit of the Semester 1 final.',
    'Solve every puzzle in a station to unlock it and reveal its digit. The Reaction Cabinet (Unit 3) has two locks.',
    'Stuck? Hints cost time: +1:00 for the first, +2:00 for the second. After 3 wrong tries you can see the full solution (+5:00).',
    'Enter all six digits on the door keypad, in station order 1 to 6, to escape.'
  ],
  starRule: 'Stars use your final time (clock + penalties): 3 stars at 40:00 or less, 2 stars at 55:00 or less, 1 star after that.'
};

/* ================= STATIONS (one per unit; Unit 3 has two locks) ================= */
var STATIONS = [
  { id: 's1', num: 1, unit: 1, name: 'Density Bench', unitName: 'Matter', blurb: 'A density column and a balance, humming under a lamp.',
    locks: [{ id: 'L1', name: 'Density Bench', puzzles: ['u1p1', 'u1p2', 'u1p3', 'u1p4'] }] },
  { id: 's2', num: 2, unit: 2, name: 'Mole Safe', unitName: 'The Mole', blurb: 'A heavy safe with a combination dial. It wants numbers.',
    locks: [{ id: 'L2', name: 'Mole Safe', puzzles: ['u2p1', 'u2p2', 'u2p3', 'u2p4', 'u2p5', 'u2p6', 'u2p7', 'u2p8'] }] },
  { id: 's3', num: 3, unit: 3, name: 'Reaction Cabinet', unitName: 'Reactions 1', blurb: 'A glass cabinet with TWO padlocks: balancing, then stoichiometry.',
    locks: [{ id: 'L3a', name: 'Balancing padlock', puzzles: ['u3p1', 'u3p2', 'u3p3', 'u3p4'] },
            { id: 'L3b', name: 'Stoichiometry padlock', puzzles: ['u3p5', 'u3p6', 'u3p7', 'u3p8'] }] },
  { id: 's4', num: 4, unit: 4, name: 'Spectroscope', unitName: 'The Atom', blurb: 'A spectroscope splitting light into bright lines.',
    locks: [{ id: 'L4', name: 'Spectroscope', puzzles: ['u4p1', 'u4p2', 'u4p3', 'u4p4'] }] },
  { id: 's5', num: 5, unit: 5, name: 'Periodic Table Poster', unitName: 'Periodic Table & Naming', blurb: 'The giant poster on the wall. Some tiles are loose...',
    locks: [{ id: 'L5', name: 'Periodic Table Poster', puzzles: ['u5p1', 'u5p2', 'u5p3', 'u5p4', 'u5p5'] }] },
  { id: 's6', num: 6, unit: 6, name: 'Fume Hood', unitName: 'Predicting Products', blurb: 'The fume hood is sealed until you predict what it is brewing.',
    locks: [{ id: 'L6', name: 'Fume Hood', puzzles: ['u6p1', 'u6p2', 'u6p3', 'u6p4', 'u6p5', 'u6p6'] }] }
];

var P = {};   // puzzles by id
function puzzle(id, unit, topic, variants, extra) {
  var p = { id: id, unit: unit, topic: topic, variants: variants };
  if (extra) for (var k in extra) p[k] = extra[k];
  variants.forEach(function (v, i) {
    assert(v.prompt && v.fields && v.fields.length, id + ' v' + i + ' prompt/fields');
    assert(v.hints && v.hints.length === 2, id + ' v' + i + ' needs 2 hints');
    assert(v.solution && v.solution.length, id + ' v' + i + ' solution');
  });
  P[id] = p;
}

/* =================================================================== UNIT 1 */
// u1p1 density
(function () {
  var vs = [];
  [{ obj: 'rock', m: 25.6, vi: 20.0, vf: 29.6 }, { obj: 'metal bolt', m: 53.8, vi: 15.0, vf: 21.8 }].forEach(function (d) {
    var V = Math.round((d.vf - d.vi) * 10) / 10, D = d.m / V;
    vs.push({
      prompt: 'A ' + d.obj + ' has a mass of <b>' + d.m.toFixed(1) + ' g</b>. You drop it into a graduated cylinder and the water rises from <b>' +
        d.vi.toFixed(1) + ' mL</b> to <b>' + d.vf.toFixed(1) + ' mL</b>. The balance lock wants its density.',
      visual: { kind: 'cylinders', before: d.vi, after: d.vf, max: 40 },
      fields: [number('Density', D, 'g/mL')],
      hints: ['Density = mass ÷ volume. You know the mass, so first find the volume of the ' + d.obj + '.',
        'Water displacement: volume of object = final − initial reading. Then D = m / V (grams ÷ mL).'],
      solution: ['Volume = ' + d.vf.toFixed(1) + ' mL − ' + d.vi.toFixed(1) + ' mL = ' + V.toFixed(1) + ' mL',
        'D = m / V = ' + d.m.toFixed(1) + ' g ÷ ' + V.toFixed(1) + ' mL = <b>' + sig(D, 3) + ' g/mL</b>'],
      calc: { k: 'density', m: d.m, vi: d.vi, vf: d.vf }
    });
  });
  var gv = 4.0, gm = 10.8, gd = gm / gv;
  vs.push({
    prompt: 'A graph taped to the bench shows <b>mass vs. volume</b> for a metal. The marked point is at <b>' + gv.toFixed(1) +
      ' cm³</b> and <b>' + gm.toFixed(1) + ' g</b>. What is the density of the metal?',
    visual: { kind: 'graph', maxV: 5, maxM: 15, lines: [{ name: 'Metal', v: gv, m: gm, color: 'teal' }], point: true },
    fields: [number('Density', gd, 'g/cm³')],
    hints: ['On a mass (y) vs. volume (x) graph, the slope of the line IS the density.',
      'Slope = rise ÷ run = mass ÷ volume. The line starts at (0, 0), so use the marked point: D = m / V.'],
    solution: ['Slope = rise / run = (' + gm.toFixed(1) + ' g − 0 g) ÷ (' + gv.toFixed(1) + ' cm³ − 0 cm³)',
      'D = <b>' + sig(gd, 3) + ' g/cm³</b>'],
    calc: { k: 'density', m: gm, v: gv }
  });
  puzzle('u1p1', 1, 'Density (D = m / V, water displacement, graphs)', vs);
})();

// u1p2 density column
(function () {
  var layers = [['rubbing alcohol', 0.79], ['vegetable oil', 0.92], ['water', 1.00], ['dish soap', 1.06], ['corn syrup', 1.33], ['honey', 1.42]];
  function where(d) {
    for (var i = 0; i < layers.length; i++) if (layers[i][1] > d) return layers[i][0];
    return 'bottom';
  }
  var vs = [];
  [{ obj: 'plastic bead', d: 0.95 }, { obj: 'grape', d: 1.20 }, { obj: 'wax cube', d: 0.90 }].forEach(function (o) {
    var ans = where(o.d), floatsWater = o.d < 1.00;
    var opts = layers.map(function (l) { return opt(l[0], 'On top of the ' + l[0]); }).concat([opt('bottom', 'Sinks to the bottom')]);
    vs.push({
      prompt: 'The density column on the bench has six layers (densities in g/mL). You drop in a <b>' + o.obj + '</b> with a density of <b>' +
        o.d.toFixed(2) + ' g/mL</b>.',
      visual: { kind: 'column', layers: layers.map(function (l) { return { name: l[0], d: l[1] }; }) },
      fields: [choice('Where does the ' + o.obj + ' stop?', opts, ans, { layout: 'list' }),
        choice('Would it float in plain water (1.00 g/mL)?', [opt('yes', 'Yes, it floats'), opt('no', 'No, it sinks')], floatsWater ? 'yes' : 'no', { layout: 'row' })],
      hints: ['Less dense floats, more dense sinks. Compare ' + o.d.toFixed(2) + ' g/mL with each layer.',
        'Start at the top. The object sinks through every layer that is LESS dense than it, and stops on the first layer that is MORE dense than it.'],
      solution: ['Layers from top: ' + layers.map(function (l) { return l[0] + ' ' + l[1].toFixed(2); }).join(', ') + '.',
        o.d.toFixed(2) + ' g/mL is more than every layer above the ' + ans + ' (it sinks through them) and less than the ' + ans + ' (' +
          layers.filter(function (l) { return l[0] === ans; })[0][1].toFixed(2) + '), so it stops <b>on top of the ' + ans + '</b>.',
        'Water is 1.00 g/mL: ' + o.d.toFixed(2) + (floatsWater ? ' is less, so it <b>floats</b>.' : ' is more, so it <b>sinks</b>.')],
      calc: { k: 'column', d: o.d, layers: layers, answer: ans }
    });
  });
  puzzle('u1p2', 1, 'Density column (what floats on what)', vs);
})();

// u1p3 physical / chemical, change / property
(function () {
  var O = [opt('PC', 'Physical change'), opt('CC', 'Chemical change'), opt('PP', 'Physical property'), opt('CP', 'Chemical property')];
  var sets = [
    [['Toast burning in the toaster', 'CC'], ['An ice cube melting', 'PC'], ['Iron is attracted to a magnet', 'PP'], ['Methane is flammable', 'CP'], ['A silver spoon tarnishing', 'CC'], ['Copper is reddish-brown', 'PP']],
    [['Milk going sour', 'CC'], ['Chopping wood', 'PC'], ['Sodium reacts violently with water', 'CP'], ['Ethanol boils at 78 °C', 'PP'], ['Baking soda fizzing in vinegar', 'CC'], ['Salt dissolving in water', 'PC']],
    [['A nail rusting', 'CC'], ['A glass shattering', 'PC'], ['Wood can burn', 'CP'], ['Aluminum foil is shiny', 'PP'], ['Baking a cake', 'CC'], ['Water boiling into steam', 'PC']]
  ];
  var why = { PC: 'same substance, only its form/state changes', CC: 'a new substance forms', PP: 'can be observed without changing what it is', CP: 'describes how it reacts' };
  var vs = sets.map(function (set) {
    return {
      prompt: 'The bench drawer has six labels stuck on it. Sort each one: <b>physical or chemical</b>, <b>change or property</b>.',
      fields: set.map(function (it) { return choice(it[0], O, it[1], { layout: 'row', compact: true }); }),
      hints: ['First ask: is something HAPPENING (a change) or is it a fact ABOUT the substance (a property)?',
        'Chemical = a new substance forms (gas, heat/light, color change, precipitate) or it describes how something reacts (flammable, reacts with water). Physical = still the same substance (melting, cutting, dissolving, color, boiling point).'],
      solution: set.map(function (it) { return it[0] + ': <b>' + O.filter(function (o) { return o.id === it[1]; })[0].html + '</b> (' + why[it[1]] + ').'; }),
      calc: { k: 'labels' }
    };
  });
  puzzle('u1p3', 1, 'Physical vs. chemical properties and changes', vs);
})();

// u1p4 classify particle pictures (a, b, c = three different kinds of atom)
(function () {
  var O = [opt('el', 'Element'), opt('co', 'Compound'), opt('mx', 'Mixture')];
  function rep(n, m) { var a = []; for (var i = 0; i < n; i++) a.push(m); return a; }
  var sets = [
    [[rep(6, ['a', 'a']), 'el'], [rep(5, ['b', 'a', 'a']), 'co'], [rep(3, ['a', 'a']).concat(rep(4, ['c'])), 'mx'], [rep(4, ['a', 'b']).concat(rep(3, ['b', 'b'])), 'mx']],
    [[rep(6, ['a', 'b']), 'co'], [rep(8, ['c']), 'el'], [rep(3, ['a', 'b']).concat(rep(3, ['a', 'c'])), 'mx'], [rep(5, ['b', 'b']), 'el']],
    [[rep(4, ['c']).concat(rep(3, ['a', 'b', 'b'])), 'mx'], [rep(5, ['a', 'b', 'b']), 'co'], [rep(6, ['b', 'b']), 'el'], [rep(4, ['a', 'a']).concat(rep(3, ['b', 'b'])), 'mx']]
  ];
  var desc = {
    el: 'every particle is identical and has only ONE kind of atom', co: 'every particle is identical and has 2+ kinds of atoms bonded together',
    mx: 'there are DIFFERENT kinds of particles in the box'
  };
  var vs = sets.map(function (set) {
    return {
      prompt: 'Four sample jars sit on the shelf, each shown at the particle level. Each color is a different kind of atom; touching atoms are bonded. Classify each jar.',
      fields: set.map(function (s, i) { return choice('Jar ' + 'ABCD'[i], O, s[1], { layout: 'row', pic: s[0] }); }),
      hints: ['Look at the particles. Are they all identical (pure substance) or not (mixture)?',
        'Pure substance → all particles identical: one kind of atom = element (it can be a molecule like O₂); 2+ kinds bonded = compound. Different particles in the jar = mixture.'],
      solution: set.map(function (s, i) { return 'Jar ' + 'ABCD'[i] + ': <b>' + O.filter(function (o) { return o.id === s[1]; })[0].html + '</b>, ' + desc[s[1]] + '.'; }),
      calc: { k: 'classify', jars: set.map(function (s) { return { mols: s[0], answer: s[1] }; }) }
    };
  });
  puzzle('u1p4', 1, 'Classifying matter (element, compound, mixture)', vs);
})();

/* =================================================================== UNIT 2 */
// u2p1 molar mass (whole number)
puzzle('u2p1', 2, 'Molar mass', ['Mg(NO3)2', '(NH4)2SO4', 'Al2(SO4)3'].map(function (f) {
  var t = mm(f);
  return {
    prompt: 'The safe dial wants the <b>molar mass of ' + F(f) + '</b>, rounded to a whole number.',
    fields: [number('Molar mass', Math.round(t), 'g/mol', { abs: 0.6, tol: 0 })],
    hints: ['Count every atom first. A subscript outside parentheses multiplies everything inside them.',
      'Molar mass = (number of atoms × atomic mass) for each element, all added up. Atomic masses: ' +
        C.molarMass(f).rows.map(function (r) { return r.sym + ' ' + m2(r.mass); }).join(', ') + '.'],
    solution: ['Count atoms: ' + C.molarMass(f).rows.map(function (r) { return r.count + ' ' + r.sym; }).join(', '), mmLine(f),
      'Rounded: <b>' + Math.round(t) + '</b>'],
    calc: { k: 'mm', f: f, round: true }
  };
}));

// u2p2 particle words
(function () {
  var O = [opt('atoms', 'atoms'), opt('molecules', 'molecules'), opt('formula units', 'formula units')];
  var sets = [['NaCl', 'CO2', 'Fe', 'H2O', 'MgO'], ['KBr', 'CH4', 'Cu', 'O2', 'CaCl2'], ['Al2O3', 'NH3', 'Ag', 'N2', 'K2S']];
  var why = { atoms: 'a single element', molecules: 'nonmetals bonded (covalent)', 'formula units': 'metal + nonmetal (ionic)' };
  puzzle('u2p2', 2, 'Particle words: atoms, molecules, formula units', sets.map(function (set) {
    return {
      prompt: 'A sticky note on the safe: "1 mole = 6.02 × 10²³ <i>of what?</i>" Pick the right particle word for each substance.',
      fields: set.map(function (f) { return choice(F(f), O, C.particleWordFor(f), { layout: 'row', compact: true }); }),
      hints: ['Ask: is it one element, nonmetals only, or a metal with a nonmetal?',
        'Single element (like Fe) → atoms. Diatomic element or nonmetal-only compound → molecules. Metal + nonmetal (ionic) → formula units.'],
      solution: set.map(function (f) { var w = C.particleWordFor(f); return F(f) + ': <b>' + w + '</b> (' + (f === 'O2' || f === 'N2' ? 'a diatomic element' : why[w]) + ').'; }),
      calc: { k: 'words', list: set }
    };
  }));
})();

// stoich chain helper for Unit 2 (same chemical, no mole ratio)
function u2conv(f, amount, gUnit, wUnit, startTxt) {
  var s = C.stoich({ given: { formula: f, amount: amount, unit: gUnit }, want: { formula: f, unit: wUnit } });
  return { s: s, line: chainHTML(s, startTxt) };
}
// u2p3 grams -> moles
puzzle('u2p3', 2, 'Grams → moles', [['O2', 80.0], ['CaCO3', 25.0], ['NaOH', 60.0]].map(function (d) {
  var c = u2conv(d[0], d[1], 'g', 'mol', d[1].toFixed(1) + ' g ' + F(d[0]));
  return {
    prompt: 'The safe\'s scale reads <b>' + d[1].toFixed(1) + ' g of ' + F(d[0]) + '</b>. How many <b>moles</b> is that?',
    fields: [number('Moles', c.s.answer, 'mol')],
    hints: ['Grams → moles is Mole Map step B: use the molar mass.', 'Set it up with units so grams cancel: ' + d[1].toFixed(1) + ' g × (1 mol / molar mass g). Molar mass of ' + F(d[0]) + ' first!'],
    solution: [mmLine(d[0]), c.line],
    calc: { k: 'g2mol', f: d[0], g: d[1] }
  };
}));
// u2p4 moles -> grams
puzzle('u2p4', 2, 'Moles → grams', [['K2CO3', 2.50], ['Na2SO4', 0.250], ['MgCl2', 1.75]].map(function (d) {
  var txt = (d[1] < 1 ? d[1].toFixed(3) : d[1].toFixed(2));
  var c = u2conv(d[0], d[1], 'mol', 'g', txt + ' mol ' + F(d[0]));
  return {
    prompt: 'Next dial: how many <b>grams</b> are in <b>' + txt + ' mol of ' + F(d[0]) + '</b>?',
    fields: [number('Mass', c.s.answer, 'g')],
    hints: ['Moles → grams is Mole Map step B going the other way: multiply by the molar mass.', 'Find the molar mass of ' + F(d[0]) + ', then ' + txt + ' mol × (molar mass g / 1 mol). Moles cancel.'],
    solution: [mmLine(d[0]), c.line],
    calc: { k: 'mol2g', f: d[0], mol: d[1] }
  };
}));

// Mole Map items (letters follow the teacher's map)
var MAP_ITEMS = [
  opt('A', 'A', { sub: 'particles A ⇄ moles A (6.02 × 10²³)' }),
  opt('B', 'B', { sub: 'moles A ⇄ grams A (molar mass A)' }),
  opt('C', 'C', { sub: 'moles A ⇄ moles B (mole ratio)' }),
  opt('D', 'D', { sub: 'particles B ⇄ moles B (6.02 × 10²³)' }),
  opt('E', 'E', { sub: 'moles B ⇄ grams B (molar mass B)' })
];
// u2p5 mole map path, one chemical
puzzle('u2p5', 2, 'Mole Map path (one chemical)', [
  ['H2O', 'g', 'particles', 'grams of ' + F('H2O'), 'molecules of ' + F('H2O')],
  ['Cu', 'particles', 'g', 'atoms of ' + F('Cu'), 'grams of ' + F('Cu')],
  ['KCl', 'particles', 'g', 'formula units of ' + F('KCl'), 'grams of ' + F('KCl')]
].map(function (d) {
  var s = C.stoich({ given: { formula: d[0], amount: 1, unit: d[1] }, want: { formula: d[0], unit: d[2] } });
  var path = s.factors.map(function (f) { return f.letter; });
  return {
    prompt: 'The safe\'s inner door shows the Mole Map. Plan the trip from <b>' + d[3] + '</b> to <b>' + d[4] + '</b>: tap the steps in order.',
    visual: { kind: 'molemap' },
    fields: [{ type: 'order', label: 'Your path', items: MAP_ITEMS, answer: path }],
    hints: ['Every trip goes THROUGH moles. Which step takes you from where you start to moles?',
      'A = particles ⇄ moles (6.02 × 10²³). B = moles ⇄ grams (molar mass). C (mole ratio) is only for switching to a different chemical, so you won\'t need it here.'],
    solution: ['Start: ' + d[3] + ' → moles → ' + d[4] + '.', 'Path: <b>' + path.join(' → ') + '</b>'],
    calc: { k: 'path', f: d[0], from: d[1], to: d[2] }
  };
}));
// u2p6 grams -> particles
puzzle('u2p6', 2, 'Grams → particles', [['H2O', 36.0], ['CO2', 88.0], ['KCl', 10.0]].map(function (d) {
  var w = C.particleWordFor(d[0]);
  var c = u2conv(d[0], d[1], 'g', 'particles', d[1].toFixed(1) + ' g ' + F(d[0]));
  return {
    prompt: 'How many <b>' + w + '</b> are in <b>' + d[1].toFixed(1) + ' g of ' + F(d[0]) + '</b>? (Type it like 1.23e24 or 1.23 x 10^24.)',
    fields: [number(w.charAt(0).toUpperCase() + w.slice(1), c.s.answer, w)],
    hints: ['Grams → particles takes TWO steps, through moles (B, then A).', 'g × (1 mol / molar mass g) × (6.02 × 10²³ ' + w + ' / 1 mol).'],
    solution: [mmLine(d[0]), c.line],
    calc: { k: 'g2p', f: d[0], g: d[1] }
  };
}));
// u2p7 particles -> grams
puzzle('u2p7', 2, 'Particles → grams', [['Fe', 3.01, 23], ['Cu', 1.20, 24], ['NH3', 9.03, 23]].map(function (d) {
  var n = d[1] * Math.pow(10, d[2]), w = C.particleWordFor(d[0]);
  var c = u2conv(d[0], n, 'particles', 'g', sci(d[1].toFixed(2), d[2]) + ' ' + w + ' ' + F(d[0]));
  return {
    prompt: 'A note says: <b>' + sci(d[1].toFixed(2), d[2]) + ' ' + w + ' of ' + F(d[0]) + '</b>. How many <b>grams</b> is that?',
    fields: [number('Mass', c.s.answer, 'g')],
    hints: ['Particles → grams: go to moles first (step A), then to grams (step B).', w + ' × (1 mol / 6.02 × 10²³ ' + w + ') × (molar mass g / 1 mol).'],
    solution: [mmLine(d[0]), c.line],
    calc: { k: 'p2g', f: d[0], n: n }
  };
}));
// u2p8 percent composition
puzzle('u2p8', 2, 'Percent composition', [['KClO3', 'O'], ['NH4NO3', 'N'], ['Fe2O3', 'Fe']].map(function (d) {
  var r = C.molarMass(d[0]), row = r.rows.filter(function (x) { return x.sym === d[1]; })[0];
  var pct = row.subtotal / r.total * 100, name = C.el(d[1]).name.toLowerCase();
  return {
    prompt: 'Last dial on the safe: what is the <b>percent by mass of ' + name + ' (' + d[1] + ') in ' + F(d[0]) + '</b>?',
    fields: [number('Percent ' + d[1], pct, '%', { tol: 0.01 })],
    hints: ['Percent composition = (mass of that element in 1 mol ÷ molar mass of the compound) × 100.',
      'Step 1: count the ' + d[1] + ' atoms. Step 2: molar mass of ' + F(d[0]) + '. Step 3: (atoms × ' + m2(row.mass) + ') ÷ molar mass × 100.'],
    solution: [mmLine(d[0]), d[1] + ': ' + row.count + ' × ' + m2(row.mass) + ' = ' + m2(row.subtotal) + ' g',
      '% ' + d[1] + ' = ' + m2(row.subtotal) + ' g ÷ ' + m2(r.total) + ' g × 100 = <b>' + pct.toFixed(2) + '%</b>'],
    calc: { k: 'pct', f: d[0], el: d[1] }
  };
}));

/* =================================================================== UNIT 3 */
function coefField(eq) {
  var e = C.parseEquation(eq), sp = e.reactants.concat(e.products);
  return { type: 'coef', nR: e.reactants.length, species: sp.map(function (s) { return { f: s.formula, html: F(s.formula), counts: s.counts, order: s.order }; }), answer: balanced(eq) };
}
function coefSolution(eq) {
  var c = balanced(eq), t = C.atomTally(eq, c);
  return ['Balanced: ' + EQ(eq, c), 'Atom check: ' + t.elements.map(function (el) { return el + ' ' + t.left[el] + ' = ' + t.right[el]; }).join(', '),
    'Combination: <b>' + c.join(' – ') + '</b> (lowest whole-number ratio)'];
}
// u3p1, u3p2 coefficient locks
puzzle('u3p1', 3, 'Balancing equations', [
  ['C2H6 + O2 -> CO2 + H2O', 'Burn the hydrocarbon. Balance C first, then H, and O last. If O comes out odd, double everything.'],
  ['Al + O2 -> Al2O3', 'Oxygen: 2 on the left, 3 on the right. The lowest number both go into is 6.'],
  ['Fe + Cl2 -> FeCl3', 'Chlorine: 2 on the left, 3 on the right. The lowest number both go into is 6.']
].map(function (d) {
  return {
    prompt: 'The cabinet\'s first padlock is a coefficient lock. Balance the equation: the <b>lowest whole-number coefficients</b> are the combination.',
    fields: [coefField(d[0])],
    hints: ['Count the atoms of each element on both sides. Change only COEFFICIENTS, never subscripts. ' + d[1],
      'Balance the metal / C first, save H for next to last and O for last. Finish by checking it is the lowest whole-number ratio.'],
    solution: coefSolution(d[0]),
    calc: { k: 'balance', eq: d[0] }
  };
}));
puzzle('u3p2', 3, 'Balancing equations (polyatomic ions)', ['Pb(NO3)2 + KI -> PbI2 + KNO3', 'AlCl3 + NaOH -> Al(OH)3 + NaCl', 'Na3PO4 + MgCl2 -> Mg3(PO4)2 + NaCl'].map(function (eq) {
  return {
    prompt: 'Second coefficient lock. Balance it with the lowest whole-number coefficients.',
    fields: [coefField(eq)],
    hints: ['A polyatomic ion that shows up unchanged on both sides (like NO₃, OH, PO₄) can be counted as ONE unit.',
      'Count atoms (or ion units) on each side. Balance the metals and polyatomic ions first, then the rest. Coefficients only!'],
    solution: coefSolution(eq),
    calc: { k: 'balance', eq: eq }
  };
}));
// u3p3 mole ratio
puzzle('u3p3', 3, 'Mole ratios (mol → mol)', [
  ['C2H6 + O2 -> CO2 + H2O', 'O2', 3.50, 'CO2'], ['Al + O2 -> Al2O3', 'Al', 6.00, 'Al2O3'], ['KClO3 -> KCl + O2', 'KClO3', 5.00, 'O2']
].map(function (d) {
  var eq = d[0], c = balanced(eq), e = C.parseEquation(eq), sp = e.reactants.concat(e.products);
  function coefOf(f) { for (var i = 0; i < sp.length; i++) if (sp[i].formula === f) return c[i]; }
  var cg = coefOf(d[1]), cw = coefOf(d[3]), ans = d[2] * cw / cg;
  return {
    prompt: 'A card in the cabinet: ' + EQ(eq, c) + '<br>How many <b>moles of ' + F(d[3]) + '</b> come from <b>' + d[2].toFixed(2) + ' mol of ' + F(d[1]) + '</b>?',
    fields: [number('Moles ' + d[3].replace(/\d/g, function (x) { return '₀₁₂₃₄₅₆₇₈₉'[x]; }), ans, 'mol', { tol: 0.01 })],
    hints: ['Use the coefficients: they give the mole ratio (Mole Map step C).',
      'mol given × (coefficient of wanted / coefficient of given) = ' + d[2].toFixed(2) + ' mol × (' + cw + ' mol ' + F(d[3]) + ' / ' + cg + ' mol ' + F(d[1]) + ').'],
    solution: [d[2].toFixed(2) + ' mol ' + F(d[1]) + ' × ' + frac(cw + ' mol ' + F(d[3]), cg + ' mol ' + F(d[1])) + ' = <b>' + sig(ans, 3) + ' mol ' + F(d[3]) + '</b>'],
    calc: { k: 'ratio', eq: eq, given: d[1], mol: d[2], want: d[3] }
  };
}));
// u3p4 mole map path A-E
puzzle('u3p4', 3, 'Mole Map path (chemical A to chemical B)', [
  ['Al + O2 -> Al2O3', 'Al', 'g', 'Al2O3', 'g', 'grams of ' + F('Al'), 'grams of ' + F('Al2O3')],
  ['H2 + O2 -> H2O', 'O2', 'particles', 'H2O', 'g', 'molecules of ' + F('O2'), 'grams of ' + F('H2O')],
  ['Zn + HCl -> ZnCl2 + H2', 'Zn', 'g', 'H2', 'particles', 'grams of ' + F('Zn'), 'molecules of ' + F('H2')]
].map(function (d) {
  var c = balanced(d[0]), e = C.parseEquation(d[0]), sp = e.reactants.concat(e.products);
  function coefOf(f) { for (var i = 0; i < sp.length; i++) if (sp[i].formula === f) return c[i]; }
  var s = C.stoich({ given: { formula: d[1], amount: 1, unit: d[2], coef: coefOf(d[1]) }, want: { formula: d[3], unit: d[4], coef: coefOf(d[3]) } });
  var path = s.factors.map(function (f) { return f.letter; });
  return {
    prompt: 'The cabinet door has a Mole Map etched in the glass. For ' + EQ(d[0], c) + ', plan the trip from <b>' + d[5] + '</b> (chemical A) to <b>' + d[6] + '</b> (chemical B).',
    visual: { kind: 'molemap' },
    fields: [{ type: 'order', label: 'Your path', items: MAP_ITEMS, answer: path }],
    hints: ['You can only cross from chemical A to chemical B at MOLES, using the mole ratio (C).',
      'Get to moles of A first (A or B), cross with C, then leave moles of B (D for particles, E for grams).'],
    solution: [d[5] + ' → mol A → mol B → ' + d[6], 'Path: <b>' + path.join(' → ') + '</b>'],
    calc: { k: 'path2', eq: d[0], gf: d[1], gu: d[2], wf: d[3], wu: d[4] }
  };
}));

function coefIn(eq, f) {
  var c = balanced(eq), e = C.parseEquation(eq), sp = e.reactants.concat(e.products);
  for (var i = 0; i < sp.length; i++) if (sp[i].formula === f) return c[i];
  throw new Error('no ' + f + ' in ' + eq);
}
function stoichAB(eq, gf, amount, gu, wf, wu) {
  return C.stoich({ given: { formula: gf, amount: amount, unit: gu, coef: coefIn(eq, gf) }, want: { formula: wf, unit: wu, coef: coefIn(eq, wf) } });
}
// u3p5 mass -> mass + percent yield
puzzle('u3p5', 3, 'Stoichiometry (mass → mass) and percent yield', [
  ['Mg + O2 -> MgO', 'Mg', 12.0, 'MgO', 17.5], ['Fe + O2 -> Fe2O3', 'Fe', 25.0, 'Fe2O3', 30.2], ['CaCO3 -> CaO + CO2', 'CaCO3', 50.0, 'CO2', 19.8]
].map(function (d) {
  var eq = d[0], c = balanced(eq), s = stoichAB(eq, d[1], d[2], 'g', d[3], 'g'), y = d[4] / s.answer * 100;
  return {
    prompt: 'Second padlock, first dial. ' + EQ(eq, c) + '<br>You start with <b>' + d[2].toFixed(1) + ' g of ' + F(d[1]) + '</b>. ' +
      'Find the <b>theoretical yield</b> of ' + F(d[3]) + '. In the lab you actually got <b>' + d[4].toFixed(1) + ' g</b>: what is the <b>percent yield</b>?',
    fields: [number('Theoretical yield', s.answer, 'g ' + C.formulaHTML(d[3])), number('Percent yield', y, '%')],
    hints: ['Mass → mass is three steps on the Mole Map: B (grams A → mol A), C (mole ratio), E (mol B → grams B).',
      'Percent yield = actual ÷ theoretical × 100. Use your theoretical yield from the first box.'],
    solution: [mmLine(d[1]), mmLine(d[3]), letters(s) + ': ' + chainHTML(s, d[2].toFixed(1) + ' g ' + F(d[1]), 4),
      '% yield = ' + d[4].toFixed(1) + ' g ÷ ' + sig(s.answer, 4) + ' g × 100 = <b>' + y.toFixed(1) + '%</b>'],
    calc: { k: 'yield', eq: eq, gf: d[1], g: d[2], wf: d[3], actual: d[4] }
  };
}));
// u3p6 stoich with particles
puzzle('u3p6', 3, 'Stoichiometry with particles', [
  ['C2H6 + O2 -> CO2 + H2O', 'C2H6', 15.0, 'g', 'H2O', 'particles'],
  ['H2 + O2 -> H2O', 'O2', 4.50e23, 'particles', 'H2O', 'g'],
  ['Zn + HCl -> ZnCl2 + H2', 'Zn', 13.0, 'g', 'H2', 'particles']
].map(function (d) {
  var eq = d[0], c = balanced(eq), s = stoichAB(eq, d[1], d[2], d[3], d[4], d[5]);
  var gw = C.particleWordFor(d[1]), ww = C.particleWordFor(d[4]);
  var startTxt = d[3] === 'g' ? d[2].toFixed(1) + ' g ' + F(d[1]) : sci('4.50', 23) + ' ' + gw + ' ' + F(d[1]);
  var ask = d[5] === 'g' ? '<b>grams of ' + F(d[4]) + '</b>' : '<b>' + ww + ' of ' + F(d[4]) + '</b>';
  return {
    prompt: EQ(eq, c) + '<br>Starting from <b>' + startTxt + '</b>, how many ' + ask + ' can form?' + (d[5] === 'particles' ? ' (Type it like 1.23e24.)' : ''),
    fields: [number(d[5] === 'g' ? 'Mass' : ww.charAt(0).toUpperCase() + ww.slice(1), s.answer, d[5] === 'g' ? 'g' : ww)],
    hints: ['Plan the Mole Map path first: ' + (d[3] === 'g' ? 'B' : 'A') + ' → C → ' + (d[5] === 'g' ? 'E' : 'D') + '.',
      'Write it as one dimensional-analysis chain: start × (1 mol A / …) × (mol B / mol A) × (… / 1 mol B). Units cancel diagonally.'],
    solution: [letters(s) + ': ' + chainHTML(s, startTxt, 3)],
    calc: { k: 'stoich', eq: eq, gf: d[1], amount: d[2], gu: d[3], wf: d[4], wu: d[5] }
  };
}));
// u3p7 limiting reactant particle box
puzzle('u3p7', 3, 'Limiting reactant (particle pictures)', [
  ['H2 + O2 -> H2O', { H2: 6, O2: 4 }], ['CO + O2 -> CO2', { CO: 4, O2: 3 }], ['N2 + H2 -> NH3', { N2: 3, H2: 6 }]
].map(function (d) {
  var eq = d[0], c = balanced(eq), e = C.parseEquation(eq);
  var r = e.reactants.map(function (x, i) { return { f: x.formula, coef: c[i], n: d[1][x.formula] }; });
  var prod = e.products[0].formula, pc = c[e.reactants.length];
  var times = r.map(function (x) { return x.n / x.coef; });
  var lim = times[0] <= times[1] ? 0 : 1, ex = 1 - lim, runs = times[lim];
  var left = r[ex].n - runs * r[ex].coef, made = runs * pc;
  assert(runs === Math.floor(runs) && left > 0, 'lr box ' + eq);
  var mols = []; r.forEach(function (x) { var p = C.parse(x.f); for (var i = 0; i < x.n; i++) mols.push(molOf(x.f)); });
  return {
    prompt: 'The cabinet\'s sealed box holds this mixture. It reacts until one reactant runs out: ' + EQ(eq, c),
    visual: { kind: 'particles', boxes: [{ label: 'Before the reaction', mols: mols }], key: keyFor(eq) },
    fields: [choice('Limiting reactant', r.map(function (x) { return opt(x.f, F(x.f)); }), r[lim].f, { layout: 'row' }),
      number('Molecules of the excess reactant left over', left, 'molecules', { int: true, tol: 0 }),
      number('Molecules of ' + F(prod) + ' made', made, 'molecules', { int: true, tol: 0 })],
    hints: ['Count the molecules of each reactant. The balanced equation says how many of each are used every time the reaction happens once.',
      'Limiting = runs out first. Divide each count by its coefficient; the SMALLER number tells you how many times the reaction can run. The other reactant is in excess (left over).'],
    solution: ['Box: ' + r.map(function (x) { return x.n + ' ' + F(x.f); }).join(' and ') + '.',
      r.map(function (x) { return F(x.f) + ': ' + x.n + ' ÷ ' + x.coef + ' = ' + (x.n / x.coef); }).join('; ') + ' → the reaction runs ' + runs + ' times.',
      '<b>' + C.formulaHTML(r[lim].f) + '</b> is used up first, so it is the limiting reactant.',
      'Used ' + (runs * r[ex].coef) + ' ' + F(r[ex].f) + ', so <b>' + left + '</b> ' + F(r[ex].f) + ' left over; product: ' + runs + ' × ' + pc + ' = <b>' + made + '</b> ' + F(prod) + '.'],
    calc: { k: 'lrbox', eq: eq, counts: d[1] }
  };
}));
function molOf(f) {   // atoms for a picture: central atom first
  var map = { H2: ['H', 'H'], O2: ['O', 'O'], N2: ['N', 'N'], CO: ['C', 'O'], CO2: ['C', 'O', 'O'], H2O: ['O', 'H', 'H'], NH3: ['N', 'H', 'H', 'H'] };
  return map[f];
}
function keyFor(eq) {
  var e = C.parseEquation(eq), seen = {}, k = [];
  e.reactants.concat(e.products).forEach(function (s) { s.order.forEach(function (x) { if (!seen[x]) { seen[x] = 1; k.push(x); } }); });
  return k.map(function (x) { return { sym: x, name: C.el(x).name }; });
}
// u3p8 limiting reactant from masses
puzzle('u3p8', 3, 'Limiting reactant (two mass → mass problems)', [
  ['Al + Cl2 -> AlCl3', 'Al', 10.0, 'Cl2', 20.0, 'AlCl3'], ['Na + Cl2 -> NaCl', 'Na', 5.00, 'Cl2', 10.0, 'NaCl'], ['Zn + HCl -> ZnCl2 + H2', 'Zn', 20.0, 'HCl', 20.0, 'H2']
].map(function (d) {
  var eq = d[0], c = balanced(eq);
  var sa = stoichAB(eq, d[1], d[2], 'g', d[5], 'g'), sb = stoichAB(eq, d[3], d[4], 'g', d[5], 'g');
  var lim = sa.answer < sb.answer ? d[1] : d[3], ans = Math.min(sa.answer, sb.answer);
  function gtxt(x) { return x < 10 ? x.toFixed(2) : x.toFixed(1); }
  return {
    prompt: 'Final dial of the second padlock. ' + EQ(eq, c) + '<br>You mix <b>' + gtxt(d[2]) + ' g of ' + F(d[1]) + '</b> with <b>' + gtxt(d[4]) + ' g of ' + F(d[3]) +
      '</b>. Which is the limiting reactant, and how many <b>grams of ' + F(d[5]) + '</b> can form?',
    fields: [choice('Limiting reactant', [opt(d[1], F(d[1])), opt(d[3], F(d[3]))], lim, { layout: 'row' }), number('Mass of ' + F(d[5]), ans, 'g', { tol: 0.015 })],
    hints: ['Do TWO mass → mass problems: one starting from each reactant, both ending in grams of ' + F(d[5]) + '.',
      'The reactant that makes the SMALLER amount of product is the limiting reactant, and that smaller amount is the answer (the theoretical yield).'],
    solution: ['From ' + F(d[1]) + ': ' + chainHTML(sa, gtxt(d[2]) + ' g ' + F(d[1]), 4), 'From ' + F(d[3]) + ': ' + chainHTML(sb, gtxt(d[4]) + ' g ' + F(d[3]), 4),
      'Smaller amount wins: <b>' + C.formulaHTML(lim) + '</b> is limiting, and <b>' + sig(ans, 3) + ' g ' + C.formulaHTML(d[5]) + '</b> can form.'],
    calc: { k: 'lr', eq: eq, a: [d[1], d[2]], b: [d[3], d[4]], want: d[5] }
  };
}));

/* =================================================================== UNIT 4 */
puzzle('u4p1', 4, 'Protons, neutrons, electrons (isotopes and ions)', [['Ca', 40, 2], ['S', 34, -2], ['Al', 27, 3]].map(function (d) {
  var e = C.el(d[0]), p = e.num, n = d[1] - p, el = p - d[2];
  var ch = (Math.abs(d[2]) === 1 ? '' : Math.abs(d[2])) + (d[2] > 0 ? '+' : '−');
  return {
    prompt: 'The spectroscope is calibrated with an ion of <b>' + e.name + '-' + d[1] + '</b>: <b>' + d[0] + '<sup>' + ch + '</sup></b> (atomic number ' + p + '). ' +
      'Enter its protons, neutrons and electrons.',
    visual: { kind: 'nuclide', sym: d[0], A: d[1], Z: p, charge: ch },
    fields: [number('Protons', p, '', { int: true, tol: 0 }), number('Neutrons', n, '', { int: true, tol: 0 }), number('Electrons', el, '', { int: true, tol: 0 })],
    hints: ['Atomic number = protons. Mass number = protons + neutrons. Charge changes only the electrons.',
      'Neutrons = mass number − atomic number. Electrons = protons − charge (a 2+ ion LOST 2 electrons; a 2− ion GAINED 2).'],
    solution: ['Protons = atomic number = <b>' + p + '</b>', 'Neutrons = ' + d[1] + ' − ' + p + ' = <b>' + n + '</b>',
      'Electrons = ' + p + ' − (' + (d[2] > 0 ? '+' + d[2] : '−' + (-d[2])) + ') = <b>' + el + '</b>'],
    calc: { k: 'subatomic', sym: d[0], A: d[1], charge: d[2] }
  };
}));
puzzle('u4p2', 4, 'Average atomic mass', [['Copper', 'Cu', [[63, 69.15], [65, 30.85]]], ['Boron', 'B', [[10, 19.90], [11, 80.10]]], ['Gallium', 'Ga', [[69, 60.11], [71, 39.89]]]].map(function (d) {
  var aam = d[2].reduce(function (a, x) { return a + x[0] * x[1] / 100; }, 0);
  return {
    prompt: 'A sample of ' + d[0].toLowerCase() + ' glows in the spectroscope. It is made of two isotopes: <b>' + d[2].map(function (x) { return d[0] + '-' + x[0] + ' (' + x[1].toFixed(2) + '%)'; }).join('</b> and <b>') +
      '</b>. Calculate the weighted average atomic mass.',
    fields: [number('Average atomic mass', aam, 'amu', { tol: 0.0015 })],
    hints: ['A weighted average: the more abundant isotope counts more. Your answer must land between the two masses, closer to the common one.',
      'Change each percent to a decimal (÷ 100), multiply by that isotope\'s mass, then add: (mass × abundance) + (mass × abundance).'],
    solution: [d[2].map(function (x) { return '(' + x[0] + ' × ' + (x[1] / 100).toFixed(4) + ')'; }).join(' + '),
      '= ' + d[2].map(function (x) { return (x[0] * x[1] / 100).toFixed(3); }).join(' + ') + ' = <b>' + aam.toFixed(2) + ' amu</b>'],
    calc: { k: 'aam', iso: d[2] }
  };
}));
(function () {
  // Hydrogen visible lines (real values, as in the teacher's conventions)
  var LINES = { 3: [656, 'red'], 4: [486, 'blue-green'], 5: [434, 'blue-violet'], 6: [410, 'violet'] };
  var arrows = [{ id: 'A', from: 5, to: 2 }, { id: 'B', from: 3, to: 2 }, { id: 'C', from: 6, to: 2 }, { id: 'D', from: 4, to: 2 }];
  var arrowOpts = arrows.map(function (a) { return opt(a.id, 'Arrow ' + a.id + ' (n = ' + a.from + ' → ' + a.to + ')'); });
  var lineOpts = [656, 486, 434, 410].map(function (w) {
    var n = Object.keys(LINES).filter(function (k) { return LINES[k][0] === w; })[0];
    return opt('nm' + w, w + ' nm (' + LINES[n][1] + ')', { swatch: w });
  });
  function arrowFor(from) { return arrows.filter(function (a) { return a.from === from; })[0].id; }
  var base = { kind: 'levels', arrows: arrows };
  var energyWhy = 'A bigger drop between energy levels releases more energy → higher frequency → shorter wavelength.';
  puzzle('u4p3', 4, 'Emission, energy levels and light', [
    {
      prompt: 'The spectroscope shows hydrogen\'s electrons falling to level 2. Which arrow gives the <b>lowest-energy photon</b>, and which line does it make?',
      visual: base,
      fields: [choice('Transition', arrowOpts, arrowFor(3), { layout: 'list' }), choice('Line in the spectrum', lineOpts, 'nm656', { layout: 'swatch' })],
      hints: ['Energy of the photon = size of the drop. Look for the SMALLEST fall.', energyWhy + ' Lowest energy = longest wavelength = the red end.'],
      solution: ['Smallest drop: n = 3 → 2 (arrow ' + arrowFor(3) + ').', energyWhy, 'So it is the longest wavelength: <b>656 nm, red</b>.'],
      calc: { k: 'lines', ask: 'lowest' }
    }, {
      prompt: 'The spectroscope shows hydrogen\'s electrons falling to level 2. Which arrow gives the <b>highest-energy photon</b>, and which line does it make?',
      visual: base,
      fields: [choice('Transition', arrowOpts, arrowFor(6), { layout: 'list' }), choice('Line in the spectrum', lineOpts, 'nm410', { layout: 'swatch' })],
      hints: ['Energy of the photon = size of the drop. Look for the BIGGEST fall.', energyWhy + ' Highest energy = shortest wavelength = the violet end.'],
      solution: ['Biggest drop: n = 6 → 2 (arrow ' + arrowFor(6) + ').', energyWhy, 'So it is the shortest wavelength: <b>410 nm, violet</b>.'],
      calc: { k: 'lines', ask: 'highest' }
    }, {
      prompt: 'One of these drops makes hydrogen\'s <b>486 nm blue-green</b> line. Which arrow is it, and what is the electron doing?',
      visual: base,
      fields: [choice('Transition', arrowOpts, arrowFor(4), { layout: 'list' }),
        choice('The electron is…', [opt('lose', 'losing energy (emission)'), opt('gain', 'gaining energy (absorption)')], 'lose', { layout: 'row' })],
      hints: ['Order the four visible lines: 656 (red, smallest drop), 486, 434, 410 (violet, biggest drop).',
        'Falling DOWN to a lower level = the electron releases energy as a photon = emission. Jumping UP = absorbing energy.'],
      solution: ['656 nm ↔ 3 → 2, 486 nm ↔ 4 → 2, 434 nm ↔ 5 → 2, 410 nm ↔ 6 → 2.', '486 nm is n = 4 → 2: <b>arrow ' + arrowFor(4) + '</b>.',
        'The electron falls to a lower level, so it is <b>losing energy (emission)</b>.'],
      calc: { k: 'lines', ask: 486 }
    }
  ]);
})();
puzzle('u4p4', 4, 'Atomic models and the EM spectrum', [
  {
    prompt: 'The spectroscope\'s logbook has the history of the atom, but the pages fell out. Match each scientist to their model.',
    fields: [['Dalton', 'sphere'], ['J.J. Thomson', 'plum'], ['Rutherford', 'nucleus'], ['Bohr', 'levels'], ['Schrödinger', 'cloud']].map(function (r) {
      return choice(r[0], [opt('sphere', 'Solid sphere'), opt('plum', 'Plum pudding'), opt('nucleus', 'Tiny dense nucleus, mostly empty space'), opt('levels', 'Electrons in fixed energy levels'), opt('cloud', 'Electron cloud')], r[1], { layout: 'list', compact: true });
    }),
    hints: ['Go in time order: Dalton (1800s) → Thomson → Rutherford → Bohr → Schrödinger (quantum).',
      'Thomson found the electron (cathode ray tube). Rutherford\'s gold foil found the nucleus. Bohr put electrons in levels. Schrödinger: probability cloud.'],
    solution: ['Dalton: <b>solid sphere</b>', 'J.J. Thomson: <b>plum pudding</b>', 'Rutherford: <b>tiny dense nucleus, mostly empty space</b>', 'Bohr: <b>electrons in fixed energy levels</b>', 'Schrödinger: <b>electron cloud</b>'],
    calc: { k: 'labels' }
  }, {
    prompt: 'Line up the electromagnetic spectrum: tap the types of radiation from <b>LOWEST energy to HIGHEST energy</b>.',
    fields: [{ type: 'order', label: 'Lowest → highest energy', shuffle: true, items: ['radio', 'microwave', 'infrared', 'visible', 'ultraviolet', 'X-ray', 'gamma'].map(function (x) { return opt(x, x); }),
      answer: ['radio', 'microwave', 'infrared', 'visible', 'ultraviolet', 'X-ray', 'gamma'] }],
    hints: ['Long wavelength = low frequency = low energy. Radio waves have the longest wavelength.',
      'Order by wavelength, longest first: radio, microwave, infrared, visible (red → violet), ultraviolet, X-ray, gamma.'],
    solution: ['<b>radio → microwave → infrared → visible → ultraviolet → X-ray → gamma</b>', 'Energy goes up as wavelength gets shorter.'],
    calc: { k: 'labels' }
  }, {
    prompt: 'Red light vs. violet light. For each statement, which color wins?',
    fields: [['Longer wavelength', 'red'], ['Higher frequency', 'violet'], ['More energy per photon', 'violet'], ['Lower frequency', 'red']].map(function (r) {
      return choice(r[0], [opt('red', 'Red'), opt('violet', 'Violet')], r[1], { layout: 'row', compact: true });
    }),
    hints: ['Wavelength and frequency are opposites: long wavelength ↔ low frequency.', 'Red: longest wavelength, lowest frequency, lowest energy. Violet: shortest wavelength, highest frequency, highest energy.'],
    solution: ['Longer wavelength: <b>red</b>', 'Higher frequency: <b>violet</b>', 'More energy: <b>violet</b>', 'Lower frequency: <b>red</b>'],
    calc: { k: 'labels' }
  }
]);

/* =================================================================== UNIT 5 */
puzzle('u5p1', 5, 'Periodic table: groups, periods, valence electrons', [
  { ans: 'S', clue: 'I am in <b>period 3</b> and I have <b>6 valence electrons</b>.' },
  { ans: 'Br', clue: 'I am a <b>halogen</b> in <b>period 4</b>.' },
  { ans: 'Al', clue: 'I am in <b>period 3</b> and I form an ion with a <b>3+ charge</b>.' }
].map(function (d) {
  var e = C.el(d.ans);
  return {
    prompt: 'One tile on the poster is loose. Its clue: "' + d.clue + '" Tap that element.',
    fields: [{ type: 'ptable', label: 'Main-group elements', answer: d.ans }],
    hints: ['Periods are the ROWS (1–7). Groups/families are the COLUMNS.',
      'Valence electrons: groups 1, 2, 13–18 have 1, 2, 3–8. Charges: group 1 → +1, 2 → +2, 13 → +3, 15 → −3, 16 → −2, 17 → −1. Halogens are group 17.'],
    solution: [e.name + ' (' + e.sym + ') is in period ' + e.period + ', group ' + e.group + ' (' + e.family.toLowerCase() + ') with ' + e.valence + ' valence electrons' +
      (e.charge ? ' and a ' + Math.abs(e.charge) + (e.charge > 0 ? '+' : '−') + ' ion' : '') + '.', 'Answer: <b>' + e.sym + '</b>'],
    calc: { k: 'clue', ans: d.ans, period: e.period, group: e.group }
  };
}));
puzzle('u5p2', 5, 'Periodic trends (electronegativity, ionization energy)', [
  { q: 'the <b>highest electronegativity</b>', opts: ['Na', 'Mg', 'S', 'Cl'], ans: 'Cl', why: 'Electronegativity increases left → right across a period (and bottom → top). Cl is farthest right.' },
  { q: 'the <b>lowest ionization energy</b>', opts: ['Li', 'Na', 'K', 'Rb'], ans: 'Rb', why: 'Ionization energy decreases going DOWN a group: the outer electron is farther from the nucleus. Rb is lowest in the group.' },
  { q: 'the <b>lowest electronegativity</b>', opts: ['Be', 'Mg', 'Ca', 'Ba'], ans: 'Ba', why: 'Electronegativity decreases going DOWN a group. Ba is the lowest of these in group 2.' }
].map(function (d) {
  return {
    prompt: 'Four tiles are glowing on the poster. Which element has ' + d.q + '?',
    fields: [choice('Element', d.opts.map(function (s) { return opt(s, '<b>' + s + '</b> ' + C.el(s).name); }), d.ans, { layout: 'row' })],
    hints: ['Find the four elements on the table. Are they in the same row (period) or the same column (group)?',
      'Electronegativity and ionization energy both INCREASE left → right and bottom → top (fluorine is highest). They decrease going down a group.'],
    solution: [d.why, 'Answer: <b>' + d.ans + '</b>'],
    calc: { k: 'trend', q: d.q, opts: d.opts, ans: d.ans }
  };
}));
puzzle('u5p3', 5, 'Ion charges (cations and anions)', [['Li', 'Sr', 'P', 'S', 'I'], ['Na', 'Mg', 'Al', 'Se', 'Cl'], ['Rb', 'Ba', 'Ga', 'N', 'F']].map(function (set) {
  var O = [1, 2, 3, -3, -2, -1].map(function (c) { return opt(String(c), (c > 0 ? '+' : '−') + Math.abs(c)); });
  return {
    prompt: 'The poster\'s color key is missing its charges. What charge does each element\'s ion have?',
    fields: set.map(function (s) { return choice('<b>' + s + '</b> ' + C.el(s).name, O, String(C.el(s).charge), { layout: 'row', compact: true }); }),
    hints: ['Metals LOSE electrons → positive (cations). Nonmetals GAIN electrons → negative (anions). Check each one\'s group.',
      'Group 1 → +1, group 2 → +2, group 13 → +3, group 15 → −3, group 16 → −2, group 17 → −1 (octet rule: get to 8 valence electrons).'],
    solution: set.map(function (s) { var e = C.el(s); return e.name + ' (group ' + e.group + '): <b>' + (e.charge > 0 ? '+' : '−') + Math.abs(e.charge) + '</b>'; }),
    calc: { k: 'charges', list: set }
  };
}));
(function () {
  function ionTile(id, f, charge, name) {
    var ch = (Math.abs(charge) === 1 ? '' : Math.abs(charge)) + (charge > 0 ? '+' : '−');
    return { id: id, f: f, charge: charge, poly: !!C.polyatomic(f), html: C.formulaHTML(f) + '<sup>' + ch + '</sup>', name: name };
  }
  var vs = [
    { name: 'Magnesium nitride', cats: [ionTile('Mg', 'Mg', 2, 'magnesium'), ionTile('Mn', 'Mn', 2, 'manganese (II)'), ionTile('Na', 'Na', 1, 'sodium')],
      ans: ['Mg', 'N3'], ans2: [ionTile('N3', 'N', -3, 'nitride'), ionTile('NO3', 'NO3', -1, 'nitrate'), ionTile('NO2', 'NO2', -1, 'nitrite')] },
    { name: 'Iron (III) sulfate', cats: [ionTile('Fe2', 'Fe', 2, 'iron (II)'), ionTile('Fe3', 'Fe', 3, 'iron (III)')],
      ans: ['Fe3', 'SO4'], ans2: [ionTile('S', 'S', -2, 'sulfide'), ionTile('SO3', 'SO3', -2, 'sulfite'), ionTile('SO4', 'SO4', -2, 'sulfate')] },
    { name: 'Calcium phosphate', cats: [ionTile('Ca', 'Ca', 2, 'calcium'), ionTile('K', 'K', 1, 'potassium')],
      ans: ['Ca', 'PO4'], ans2: [ionTile('P', 'P', -3, 'phosphide'), ionTile('PO3', 'PO3', -3, 'phosphite'), ionTile('PO4', 'PO4', -3, 'phosphate')] }
  ].map(function (d) {
    var cat = d.cats.filter(function (x) { return x.id === d.ans[0]; })[0], an = d.ans2.filter(function (x) { return x.id === d.ans[1]; })[0];
    var formula = C.ionicFormula({ formula: cat.f, charge: cat.charge }, { formula: an.f, charge: an.charge });
    var sp = C.splitIonic(formula);
    var subs = [sp.cation.count, sp.anion.count];
    assert(C.nameIonic(formula) === d.name, 'name ' + formula + ' ' + C.nameIonic(formula) + ' vs ' + d.name);
    return {
      prompt: 'The poster\'s Swap and Drop machine wants <b>' + d.name + '</b>. Pick the two ions, then set the subscripts.',
      fields: [{ type: 'build', cations: d.cats, anions: d.ans2, answer: { cat: d.ans[0], an: d.ans[1], n: subs }, formula: formula }],
      hints: ['Cation first. ' + (/\(/.test(d.name) ? 'The Roman numeral IS the charge of the metal.' : 'Look up the charge from the group.') + ' "-ide" means a single element; "-ate"/"-ite" are polyatomic ions.',
        'Swap and Drop: the charge of each ion becomes the OTHER ion\'s subscript (drop the signs), then reduce. Use parentheses when you need 2+ of a polyatomic ion.'],
      solution: ['Ions: ' + cat.html + ' (' + cat.name + ') and ' + an.html + ' (' + an.name + ').',
        'Swap and Drop: ' + Math.abs(an.charge) + ' ' + C.formulaHTML(cat.f) + ' and ' + Math.abs(cat.charge) + ' ' + C.formulaHTML(an.f) + (Math.abs(an.charge) !== subs[0] ? ', then reduce' : '') + '.',
        'Formula: <b>' + C.formulaHTML(formula) + '</b>'],
      calc: { k: 'formula', name: d.name, formula: formula, cat: [cat.f, cat.charge], an: [an.f, an.charge] }
    };
  });
  puzzle('u5p4', 5, 'Writing formulas (Swap and Drop)', vs);
})();
(function () {
  var metals = [opt('Iron', 'Iron'), opt('Copper', 'Copper'), opt('Aluminum', 'Aluminum'), opt('Lead', 'Lead')];
  var romans = [opt('', 'no numeral'), opt('I', '(I)'), opt('II', '(II)'), opt('III', '(III)'), opt('IV', '(IV)')];
  var anions = [opt('oxide', 'oxide'), opt('oxygen', 'oxygen'), opt('sulfate', 'sulfate'), opt('sulfide', 'sulfide'), opt('sulfite', 'sulfite')];
  puzzle('u5p5', 5, 'Naming ionic compounds (Roman numerals)', ['Fe2O3', 'Cu2O', 'Al2(SO4)3'].map(function (f) {
    var name = C.nameIonic(f), sp = C.splitIonic(f);
    var m = /^(\w+)(?: \((\w+)\))? (.+)$/.exec(name);
    var ans = [m[1], m[2] || '', m[3]];
    var needs = !!C.el(sp.cation.key).needsRoman;
    return {
      prompt: 'Last loose tile: a label that reads <b>' + F(f) + '</b>. Build its name.',
      fields: [{ type: 'name', rows: [{ label: 'Metal', options: metals }, { label: 'Roman numeral', options: romans }, { label: 'Anion', options: anions }], answer: ans, full: name }],
      hints: ['Metal name first. Only metals with more than one possible charge (like Fe, Cu, Pb) get a Roman numeral. A single-element anion ends in "-ide".',
        'Roman numeral = charge of the metal. Un-cross it: total negative charge ÷ number of metal atoms. Polyatomic ions keep their own names (sulfate, nitrate…).'],
      solution: (needs ? ['Anion: ' + sp.anion.count + ' × (' + String(sp.anion.charge).replace('-', '−') + ') = ' + String(sp.anion.count * sp.anion.charge).replace('-', '−') + ' total. Split over ' + sp.cation.count + ' ' + sp.cation.key +
        ' atom' + (sp.cation.count > 1 ? 's' : '') + ' → each is ' + sp.cation.charge + '+ → (' + C.ROMAN[sp.cation.charge] + ').'] :
        [sp.cation.key + ' always has a ' + sp.cation.charge + '+ charge, so no Roman numeral. ' + C.formulaHTML(sp.anion.key) + ' is the ' + sp.anion.name + ' ion.']).concat(['Name: <b>' + name + '</b>']),
      calc: { k: 'name', f: f, name: name }
    };
  }));
})();

/* =================================================================== UNIT 6 */
var TYPES = [opt('syn', 'Synthesis'), opt('dec', 'Decomposition'), opt('sr', 'Single replacement'), opt('dr', 'Double replacement'), opt('comb', 'Combustion')];
puzzle('u6p1', 6, 'Types of reactions', [
  [['Na + Cl2 -> NaCl', 'syn'], ['KClO3 -> KCl + O2', 'dec'], ['Fe + CuSO4 -> FeSO4 + Cu', 'sr'], ['NaOH + HCl -> NaCl + H2O', 'dr'], ['CH4 + O2 -> CO2 + H2O', 'comb']],
  [['Al + O2 -> Al2O3', 'syn'], ['CaCO3 -> CaO + CO2', 'dec'], ['Cl2 + KI -> KCl + I2', 'sr'], ['BaCl2 + Na2SO4 -> BaSO4 + NaCl', 'dr'], ['C3H8 + O2 -> CO2 + H2O', 'comb']],
  [['CaO + H2O -> Ca(OH)2', 'syn'], ['HgO -> Hg + O2', 'dec'], ['Mg + HCl -> MgCl2 + H2', 'sr'], ['AgNO3 + KCl -> AgCl + KNO3', 'dr'], ['C2H6 + O2 -> CO2 + H2O', 'comb']]
].map(function (set) {
  var rows = set.slice();
  var label = { syn: 'A + B → AB', dec: 'AB → A + B', sr: 'A + BC → AC + B', dr: 'AB + CD → AD + CB', comb: 'CₓHᵧ + O₂ → CO₂ + H₂O' };
  return {
    prompt: 'The fume hood screen lists five reactions it can run. Label each type.',
    fields: rows.map(function (r) { return choice(EQ(r[0], balanced(r[0])), TYPES, r[1], { layout: 'row', compact: true }); }),
    hints: ['Count the reactants and products. One product = synthesis. One reactant = decomposition. Hydrocarbon + O₂ = combustion.',
      'Single replacement: an element + a compound (A + BC → AC + B). Double replacement: two compounds swap partners (AB + CD → AD + CB).'],
    solution: rows.map(function (r) { return EQ(r[0], balanced(r[0])) + ': <b>' + TYPES.filter(function (t) { return t.id === r[1]; })[0].html + '</b> (' + label[r[1]] + ')'; }),
    calc: { k: 'types', rows: rows }
  };
}));
function tiles(list) { return list.map(function (f) { return opt(f, C.formulaHTML(f)); }); }
puzzle('u6p2', 6, 'Predicting products: double replacement', [
  { r: 'CaCl2 + Na2CO3', p: ['CaCO3', 'NaCl'], ions: 'Ca²⁺, Cl⁻, Na⁺, CO₃²⁻', t: ['CaCO3', 'NaCl', 'Na2Cl', 'CaNa2', 'Ca(CO3)2', 'NaCl2'] },
  { r: 'AgNO3 + NaBr', p: ['AgBr', 'NaNO3'], ions: 'Ag⁺, NO₃⁻, Na⁺, Br⁻', t: ['AgBr', 'NaNO3', 'AgNa', 'Ag(NO3)2', 'NaBr2', 'BrNO3'] },
  { r: 'FeCl3 + NaOH', p: ['Fe(OH)3', 'NaCl'], ions: 'Fe³⁺, Cl⁻, Na⁺, OH⁻', t: ['Fe(OH)3', 'NaCl', 'FeOH', 'NaCl3', 'Fe(OH)2', 'Na3Cl'] }
].map(function (d) {
  var eq = d.r + ' -> ' + d.p.join(' + '), c = balanced(eq);
  return {
    prompt: 'Inside the hood: <b>' + d.r.split(' + ').map(function (x) { return C.formulaHTML(x); }).join(' + ') + ' → ?</b><br>Pick the TWO products.',
    fields: [{ type: 'tiles', label: 'Products', tiles: tiles(d.t), nr: false, max: 2, answer: d.p.slice().sort() }],
    hints: ['Double replacement: the two compounds "switch partners". Write each ion with its charge first: ' + d.ions + '.',
      'Pair the first cation with the second anion and the second cation with the first anion, then Swap and Drop so each new compound is neutral.'],
    solution: ['Switch partners, then Swap and Drop: ' + d.p.map(F).join(' and ') + '.', 'Balanced: ' + EQ(eq, c)],
    calc: { k: 'dr', eq: eq, products: d.p }
  };
}));
puzzle('u6p3', 6, 'Predicting products: single replacement', [
  { r: 'Mg + CuSO4', p: ['MgSO4', 'Cu'], t: ['MgSO4', 'Cu', 'MgS', 'CuMg', 'Cu2', 'Mg(SO4)2'], why: 'The lone metal (Mg) swaps places with the metal in the compound (Cu). Mg²⁺ + SO₄²⁻ → MgSO₄, and copper is left on its own.' },
  { r: 'Zn + HCl', p: ['ZnCl2', 'H2'], t: ['ZnCl2', 'H2', 'ZnCl', 'H', 'ZnH2', 'HZnCl'], why: 'The lone metal (Zn) takes the place of hydrogen in the acid. Zn²⁺ + Cl⁻ → ZnCl₂, and hydrogen is left on its own as diatomic H₂.' },
  { r: 'Cl2 + NaBr', p: ['NaCl', 'Br2'], t: ['NaCl', 'Br2', 'Br', 'NaCl2', 'NaBrCl', 'Cl'], why: 'The lone nonmetal (Cl) swaps places with the nonmetal in the compound (Br). Na⁺ + Cl⁻ → NaCl, and bromine alone is diatomic: Br₂.' }
].map(function (d) {
  var eq = d.r + ' -> ' + d.p.join(' + ');
  return {
    prompt: 'The hood\'s second chamber: <b>' + C.formulaHTML(d.r.split(' + ')[0]) + ' + ' + C.formulaHTML(d.r.split(' + ')[1]) + ' → ?</b><br>This is a single replacement. Pick the TWO products.',
    fields: [{ type: 'tiles', label: 'Products', tiles: tiles(d.t), nr: false, max: 2, answer: d.p.slice().sort() }],
    hints: ['Single replacement: A + BC → AC + B. The lone element swaps places with the matching element in the compound (metal for metal or hydrogen, nonmetal for nonmetal).',
      'Write the new compound with Swap and Drop so it is neutral. The element that gets kicked out stands alone; if it is H, N, O, F, Cl, Br or I it is diatomic (H₂, Br₂ …).'],
    solution: [d.why, 'Products: ' + d.p.map(F).join(' + ') + '. Balanced: ' + EQ(eq, balanced(eq))],
    calc: { k: 'sr', reactants: d.r, products: d.p }
  };
}));
puzzle('u6p4', 6, 'Predicting products: decomposition', [
  { r: 'MgCO3', p: ['MgO', 'CO2'], t: ['MgO', 'CO2', 'Mg', 'CO3', 'MgC', 'O2'], why: 'A metal carbonate decomposes into a metal oxide and carbon dioxide: Mg²⁺ + O²⁻ → MgO, plus CO₂.' },
  { r: 'KCl', p: ['K', 'Cl2'], t: ['K', 'Cl2', 'Cl', 'K2', 'KCl2', 'K2Cl'], why: 'A binary compound (two elements) breaks back into its elements. Potassium is a metal written K; chlorine alone is diatomic: Cl₂.' },
  { r: 'Li2CO3', p: ['Li2O', 'CO2'], t: ['Li2O', 'CO2', 'LiO', 'Li', 'CO3', 'LiO2'], why: 'A metal carbonate decomposes into a metal oxide and carbon dioxide: Li⁺ + O²⁻ → Li₂O (Swap and Drop), plus CO₂.' }
].map(function (d) {
  var eq = d.r + ' -> ' + d.p.join(' + ');
  return {
    prompt: 'The hood\'s third chamber heats one compound until it breaks apart: <b>' + C.formulaHTML(d.r) + ' → ?</b><br>Pick the TWO products.',
    fields: [{ type: 'tiles', label: 'Products', tiles: tiles(d.t), nr: false, max: 2, answer: d.p.slice().sort() }],
    hints: ['One reactant breaking into two or more products is decomposition: AB → A + B.',
      'A binary compound breaks into its elements (remember the diatomics: H₂ N₂ O₂ F₂ Cl₂ Br₂ I₂). A metal carbonate breaks into a metal oxide + CO₂.'],
    solution: [d.why, 'Balanced: ' + EQ(eq, balanced(eq))],
    calc: { k: 'decomp', eq: eq, products: d.p }
  };
}));
puzzle('u6p5', 6, 'Predicting products: synthesis and combustion', [
  { r: 'Al + Br2', p: ['AlBr3'], t: ['AlBr3', 'AlBr', 'Al3Br', 'AlBr2', 'Al2Br3'], hint: 'Synthesis of a metal + nonmetal: Al³⁺ and Br⁻, Swap and Drop.', type: 'synthesis' },
  { r: 'C2H4 + O2', p: ['CO2', 'H2O'], t: ['CO2', 'H2O', 'CH4', 'H2', 'CO3', 'C2O'], hint: 'A hydrocarbon burning in O₂ is combustion. It always makes the same two products.', type: 'combustion' },
  { r: 'Li + N2', p: ['Li3N'], t: ['Li3N', 'LiN', 'LiN3', 'Li3N2', 'Li2N'], hint: 'Synthesis of a metal + nonmetal: Li⁺ and N³⁻, Swap and Drop.', type: 'synthesis' }
].map(function (d) {
  var eq = d.r + ' -> ' + d.p.join(' + ');
  return {
    prompt: 'The last chamber: <b>' + C.formulaHTML(d.r.split(' + ')[0]) + ' + ' + C.formulaHTML(d.r.split(' + ')[1]) + ' → ?</b><br>Pick the product' + (d.p.length > 1 ? 's' : '') + '.',
    fields: [{ type: 'tiles', label: 'Products', tiles: tiles(d.t), nr: false, max: 2, answer: d.p.slice().sort() }],
    hints: ['First name the reaction type. ' + d.hint,
      d.type === 'combustion' ? 'Combustion: CₓHᵧ + O₂ → CO₂ + H₂O. Balance it later.' : 'Write the charges, swap them as subscripts, drop the signs, reduce. The compound must be neutral.'],
    solution: [d.type.charAt(0).toUpperCase() + d.type.slice(1) + ': product' + (d.p.length > 1 ? 's' : '') + ' <b>' + d.p.map(function (x) { return C.formulaHTML(x); }).join(' + ') + '</b>.',
      'Unbalanced: ' + EQ(eq, C.parseEquation(eq).reactants.concat(C.parseEquation(eq).products).map(function () { return 1; }))],
    calc: { k: 'synth', eq: eq, type: d.type }
  };
}));
puzzle('u6p6', 6, 'Balancing predicted reactions', ['Al + Br2 -> AlBr3', 'C2H4 + O2 -> CO2 + H2O', 'Li + N2 -> Li3N'].map(function (eq) {
  return {
    prompt: 'The hood\'s final seal: balance the reaction you just predicted. The lowest whole-number coefficients open it.',
    fields: [coefField(eq)],
    hints: ['Count each element on both sides. Change coefficients only. Diatomic elements (Br₂, N₂, O₂) come in pairs.',
      'Metal / C first, save H for next to last and O for last. Check that you cannot divide all the coefficients by the same number.'],
    solution: coefSolution(eq),
    calc: { k: 'balance', eq: eq }
  };
}), { same: 'u6p5' });

/* ---------- sanity: every station puzzle exists; counts ---------- */
var count = {};
STATIONS.forEach(function (s) { s.locks.forEach(function (l) { l.puzzles.forEach(function (id) { assert(P[id], 'missing ' + id); count[s.unit] = (count[s.unit] || 0) + 1; }); }); });
var total = Object.keys(P).length;
var nVar = Object.keys(P).reduce(function (a, k) { return a + P[k].variants.length; }, 0);

var header = '/* Lab Lockdown - data.js\n' +
  '   GENERATED by build-data.js from the Survival Guide chemistry engine (chem.js). Do not edit by hand:\n' +
  '   change build-data.js, run  osascript -l JavaScript build-data.js , then  osascript -l JavaScript verify.js .\n' +
  '   TEXT = intro text; STATIONS = the six stations (Unit 3 has two locks); PUZZLES = every puzzle with 2-3 variants.\n' +
  '   Each variant: prompt, optional visual, fields (with answers), 2 hints, worked solution, and calc (the inputs verify.js recomputes). */\n';
var out = header + '(function (root) {\n  \'use strict\';\n  root.LL_DATA = ' + JSON.stringify({ TEXT: TEXT, STATIONS: STATIONS, PUZZLES: P }, null, 1) + ';\n}(typeof window !== \'undefined\' ? window : this));\n';
writeFile(HERE + 'data.js', out);
'wrote data.js: ' + total + ' puzzles, ' + nVar + ' variants; per unit ' + JSON.stringify(count) + '; ' + out.length + ' bytes';
