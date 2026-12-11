"""Authoring source. Run with Python 3 to regenerate the standalone data.js.

All student-visible clues live in data.js; this file is not loaded by the game.
Numeric claims retain their calculation recipes for verify.py's independent audit.
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
MASSES = dict(H=1.01, He=4.00, Li=6.94, B=10.81, C=12.01, N=14.01,
              O=16.00, F=19.00, Na=22.99, Mg=24.31, Al=26.98, Si=28.09,
              P=30.97, S=32.07, Cl=35.45, K=39.10, Ca=40.08, Cr=52.00,
              Mn=54.94, Fe=55.85, Co=58.93, Ni=58.69, Cu=63.55, Zn=65.38,
              Br=79.90, Sr=87.62, Ag=107.87, Sn=118.71, I=126.90, Ba=137.33,
              Pb=207.20)
SUB = str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')

def chem(s):
    return re.sub(r'(?<=[A-Za-z)])\d+', lambda m: m[0].translate(SUB), s).replace('->', '→')

def mass(f):
    # Authoring implementation: expand parentheses, then add atomic masses.
    while '(' in f:
        f = re.sub(r'\(([^()]+)\)(\d*)', lambda m: m[1] * int(m[2] or 1), f)
    return sum(MASSES[e] * int(n or 1) for e, n in re.findall(r'([A-Z][a-z]?)(\d*)', f))

checks = []
def n(expression, places=2, sci=False):
    value = eval(expression, {'__builtins__': {}}, {'M': mass, 'min': min, 'max': max})
    if sci:
        a, b = f'{value:.2e}'.split('e')
        display = a + ' × 10' + str(int(b)).translate(str.maketrans('-0123456789', '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'))
    else:
        display = f'{value:.{places}f}'
    checks.append(dict(expression=expression, value=value, display=display, places=places, scientific=sci))
    return display

def q(prompt, answer, *steps, eq=None):
    global checks
    item = dict(question=chem(prompt), answer=chem(answer.replace('% .', '%.')), steps=[chem(x) for x in steps], checks=checks)
    if eq:
        item['equation'] = eq
    checks = []
    assert 2 <= len(steps) <= 5
    return item

def balance(eq, hint):
    bare = re.sub(r'(^|\+ |-> )\d+ ', r'\1', eq)
    return q('Balance using the lowest whole-number coefficients: ' + bare,
             eq, hint, 'Change coefficients, never subscripts. Check each element on both sides.', eq=eq)

def mm(f):
    m = n(f'M("{f}")')
    expanded = f
    while '(' in expanded:
        expanded = re.sub(r'\(([^()]+)\)(\d*)', lambda match: match[1] * int(match[2] or 1), expanded)
    atoms = {}
    for e, k in re.findall(r'([A-Z][a-z]?)(\d*)', expanded):
        atoms[e] = atoms.get(e, 0) + int(k or 1)
    counts = ' + '.join(f'{k} × {MASSES[e]:.2f} ({e})' for e, k in atoms.items())
    return q(f'What is the molar mass of {f}? Use the reference masses.', f'{m} g/mol', counts, f'Add the element contributions: M({f}) = {m} g/mol.')

def convert(f, amount, source, target, particle):
    expr = str(amount)
    chain = f'{amount} {source} {f}'
    route = []
    if source == 'g':
        m = n(f'M("{f}")'); expr += f'/M("{f}")'; chain += f' × 1 mol / {m} g'; route.append('B')
    if source == particle:
        expr += '/6.02e23'; chain += f' × 1 mol / (6.02 × 10²³ {particle})'; route.append('A')
    if target == 'g':
        m = n(f'M("{f}")'); expr += f'*M("{f}")'; chain += f' × {m} g / 1 mol'; route.append('B')
    if target == particle:
        expr += '*6.02e23'; chain += f' × (6.02 × 10²³ {particle}) / 1 mol'; route.append('A')
    ans = n(expr, 3 if target == 'mol' else 2, target == particle)
    if isinstance(amount, str): shown = amount
    elif amount < 1e10: shown = str(amount)
    else:
        mant, ex = f'{amount:.3e}'.split('e')
        shown = mant + ' × 10' + str(int(ex)).translate(str.maketrans('-0123456789', '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'))
    chain = chain.replace(str(amount), shown, 1)
    return q(f'Convert {shown} {source} of {f} to {target}.', f'{ans} {target} {f}',
             'Mole Map ' + ' → '.join(route) + '. Stay with the same substance.', chain + f' = {ans} {target}.')

def percent(f, element, count, sample=None):
    m = n(f'M("{f}")'); part = n(f'{count}*{MASSES[element]}')
    expr = f'{count}*{MASSES[element]}/M("{f}")*100'
    p = n(expr)
    if sample is None:
        return q(f'Find the mass percent of {element} in {f}.', f'{p}% {element}',
                 f'M({f}) = {m} g/mol; {element} contributes {part} g per mole.',
                 f'% = {part} / {m} × 100 = {p}%.')
    out = n(f'{sample}*({expr})/100')
    return q(f'How many grams of {element} are in {sample:.2f} g of {f}?', f'{out} g {element}',
             f'M({f}) = {m} g/mol; {element} contributes {part} g per mole.',
             f'{element} mass fraction = {part} / {m} (about {p}%).',
             f'{sample:.2f} g × ({part} / {m}) = {out} g. Keep the unrounded fraction.')

def stoich(eq, a, b, ca, cb, amount, source='g', target='g', particle='molecules'):
    expr = str(amount); chain = f'{amount} {source} {a}'; route = []
    if source == 'g':
        ma = n(f'M("{a}")'); expr += f'/M("{a}")'; chain += f' × 1 mol {a} / {ma} g {a}'; route.append('B')
    elif source == particle:
        expr += '/6.02e23'; chain += f' × 1 mol {a} / (6.02 × 10²³ {particle} {a})'; route.append('A')
    expr += f'*{cb}/{ca}'; chain += f' × {cb} mol {b} / {ca} mol {a}'; route.append('C')
    if target == 'g':
        mb = n(f'M("{b}")'); expr += f'*M("{b}")'; chain += f' × {mb} g {b} / 1 mol {b}'; route.append('E')
    elif target == particle:
        expr += '*6.02e23'; chain += f' × (6.02 × 10²³ {particle} {b}) / 1 mol {b}'; route.append('D')
    ans = n(expr, 3 if target == 'mol' else 2, target == particle)
    if isinstance(amount, str): shown = amount
    elif amount < 1e10: shown = str(amount)
    else:
        mant, ex = f'{amount:.3e}'.split('e')
        shown = mant + ' × 10' + str(int(ex)).translate(str.maketrans('-0123456789', '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'))
    chain = chain.replace(str(amount), shown, 1)
    excess = 'With other reactants in excess, ' if '+' in eq.split('->')[0] else ''
    return q(f'{eq}. {excess}{shown} {source} {a} produces how many {target} of {b}?',
             f'{ans} {target} {b}', 'Mole Map ' + ' → '.join(route) + ': cross substances only at moles.',
             chain + f' = {ans} {target} {b}.', eq=eq)

def limiting(eq, a, b, product, ca, cb, cp, ga, gb, actual=None):
    ma = n(f'M("{a}")'); mb = n(f'M("{b}")'); mp = n(f'M("{product}")')
    ea = f'{ga}/M("{a}")*{cp}/{ca}*M("{product}")'
    eb = f'{gb}/M("{b}")*{cp}/{cb}*M("{product}")'
    ya = n(ea); yb = n(eb); small = n(f'min({ea},{eb})')
    who = a if eval(ea, {}, {'M': mass}) < eval(eb, {}, {'M': mass}) else b
    steps = [f'From {a}: {ga} g × 1 mol {a} / {ma} g × {cp} mol {product} / {ca} mol {a} × {mp} g/mol = {ya} g {product}.',
             f'From {b}: {gb} g × 1 mol {b} / {mb} g × {cp} mol {product} / {cb} mol {b} × {mp} g/mol = {yb} g {product}.',
             f'The smaller product amount wins: {who} limits; theoretical yield = {small} g {product}.']
    prompt = f'{eq}. React {ga} g {a} with {gb} g {b}. Identify the limiting reactant and theoretical yield of {product}.'
    answer = f'{who} limits; {small} g {product}.'
    if actual is not None:
        p = n(f'{actual}/min({ea},{eb})*100')
        prompt += f' If {actual} g {product} is collected, also find percent yield.'
        answer += f' Yield: {p}%.'
        steps.append(f'% yield = {actual} g / unrounded theoretical yield × 100 = {p}%.')
    return q(prompt, answer, *steps, eq=eq)

def yield_stoich(eq, a, b, ca, cb, amount, actual):
    ma = n(f'M("{a}")'); mb = n(f'M("{b}")')
    expr = f'{amount}/M("{a}")*{cb}/{ca}*M("{b}")'
    theo = n(expr); pct = n(f'{actual}/({expr})*100')
    excess = 'With other reactants in excess, ' if '+' in eq.split('->')[0] else ''
    return q(f'{eq}. {excess}{amount} g {a} gives {actual} g {b} in the lab. Find theoretical yield and percent yield.',
             f'{theo} g {b}; {pct}% yield.',
             f'B → C → E: {amount} g × 1 mol {a} / {ma} g × {cb} mol {b} / {ca} mol {a} × {mb} g/mol = {theo} g {b}.',
             f'% yield = actual / theoretical × 100 = {actual} / unrounded theoretical yield × 100 = {pct}%.', eq=eq)

categories = [
    [('Matter',1),('Mole Basics',2),('Balance It',3),('The Atom',4),('Periodic Table',5),('Reaction Types',6)],
    [('Mole Conversions',2),('Stoichiometry',3),('Limiting & % Yield',3),('Percent Composition',2),('Name That Compound',5),('Predict the Products',6)]
]
boards = {'A': [[], []], 'B': [[], []]}

# Round 1: Matter
boards['A'][0].append([
 q('A sample contains only identical CO₂ molecules. Classify it as an element, compound, or mixture.', 'A pure substance: a compound.', 'Each molecule has carbon bonded to oxygen.', 'Only one substance is present; different elements are chemically joined.'),
 q('Wax melts, then wax vapor burns. Classify each change as physical or chemical.', 'Melting: physical. Burning: chemical.', 'Melting changes state without changing chemical identity.', 'Burning forms new substances, so it is a chemical change.'),
 q('Convert 0.0280 kg to grams and write the answer in scientific notation.', f'{n("0.0280*1000",1)} g = {n("0.0280*1000", sci=True)} g.', '0.0280 kg × 1000 g / 1 kg = 28.0 g.', 'Move the decimal so the first factor is between one and ten.'),
 q('A 58.50 g object raises water from 24.00 mL to 31.50 mL. Find its density.', f'{n("58.5/(31.5-24)")} g/mL.', f'Volume = 31.50 − 24.00 = {n("31.5-24")} mL.', f'D = m/V = 58.50 / 7.50 = {n("58.5/7.5")} g/mL.'),
 q('Mass–volume lines go through the origin and through P: (20.0 mL, 16.0 g) and Q: (20.0 mL, 25.0 g). Which is the upper layer if the liquids do not mix? Explain using slopes.', 'P is above Q.', f'D(P) = 16.0 / 20.0 = {n("16/20")} g/mL; D(Q) = 25.0 / 20.0 = {n("25/20")} g/mL.', 'Slope is density. The less dense liquid is on top.')
])
boards['B'][0].append([
 q('A sample has separate layers of oil and vinegar. Classify the matter.', 'A heterogeneous mixture.', 'More than one substance is present.', 'The composition is not uniform throughout the sample.'),
 q('A metal is shiny and reacts with acid. Classify each as a physical or chemical property.', 'Shiny: physical. Reacts with acid: chemical.', 'Luster can be observed without changing identity.', 'Reactivity describes the ability to form new substances.'),
 q('A balance reads 12.40, 12.41 and 12.40 g for a 15.00 g standard. Are these measurements precise, accurate, both, or neither?', 'Precise, but not accurate.', 'The repeated readings are close to one another.', 'They are far from the accepted mass of 15.00 g.'),
 q('Convert 3850 mL to liters and write 0.000385 L in scientific notation.', f'{n("3850/1000",3)} L; {n("0.000385",sci=True)} L.', '3850 mL × 1 L / 1000 mL = 3.850 L.', 'A negative exponent moves the decimal to make a small number.'),
 q('A 27.00 g object displaces 30.0 mL. In two nonmixing layers with densities 0.75 and 1.10 g/mL, where does the object settle? Explain.', 'At the boundary: below the 0.75 layer, above the 1.10 layer.', f'D = 27.00 / 30.0 = {n("27/30")} g/mL.', 'It sinks in the less dense liquid and floats on the denser liquid.')
])

# Round 1: Mole Basics
for board, element, covalent, ionic, f1, f2, f3 in [
 ('A','Ne','SO₂','K₂O','O2','Li2O','Al(OH)3'),
 ('B','Ar','CF₄','CaBr₂','Cl2','MgF2','(NH4)2CO3')]:
    boards[board][0].append([
      q(f'Name the representative particles for {element}, {covalent}, and {ionic}.', 'Atoms; molecules; formula units.', f'{element} is monatomic; {covalent} is covalent.', f'{ionic} is ionic, so count formula units.'),
      q('How many representative particles are in one mole? State the conversion factor.', f'{n("6.02e23",sci=True)} representative particles.', 'Avogadro’s number connects moles to particles.', 'Use 6.02 × 10²³ particles / 1 mol; invert it to convert particles to moles.') if board=='A' else
      q('Which Mole Map letter converts particles of Chemical A to moles of A, and what factor is used?', 'A; 1 mol / (6.02 × 10²³ particles).', 'A links particles and moles of the given substance.', 'Divide by Avogadro’s number so the particle units cancel.'),
      mm(f1), mm(f2), mm(f3)
    ])

# Round 1: Balance It
boards['A'][0].append([
 q('Why must a chemical equation be balanced? What may you change to balance it?', 'Atoms and mass are conserved. Change coefficients only.', 'Each element must have the same number of atoms before and after.', 'A subscript changes the identity of the substance.'),
 q('How many oxygen atoms are represented by 3 Ba(NO₃)₂?', f'{n("3*2*3",0)} oxygen atoms.', 'Each nitrate group has three oxygen atoms; there are two nitrate groups.', 'Coefficient × parentheses × subscript = 3 × 2 × 3 = 18.'),
 balance('2 Li + Cl2 -> 2 LiCl', 'Match chlorine as a pair, then lithium.'),
 balance('2 Al + 6 HBr -> 2 AlBr3 + 3 H2', 'Match Al and Br first; save H for next to last.'),
 balance('2 C2H6 + 7 O2 -> 4 CO2 + 6 H2O', 'Balance C, then H, then O. Multiply through to remove a fractional oxygen coefficient.')
])
boards['B'][0].append([
 q('In a sealed reaction, 14.0 g of one reactant combines completely with 9.0 g of another. What total mass of products forms?', f'{n("14+9",1)} g.', 'A sealed system keeps all matter inside.', 'Conservation of mass: 14.0 + 9.0 = 23.0 g.'),
 q('Count all atoms represented by 2 Ca₃(PO₄)₂.', f'Ca: {n("2*3",0)}; P: {n("2*2",0)}; O: {n("2*2*4",0)}. Total: {n("2*(3+2+8)",0)}.', 'The outer 2 doubles P and O inside the parentheses.', 'The coefficient doubles the entire formula: 6 + 4 + 16 = 26 atoms.'),
 balance('2 Na + Br2 -> 2 NaBr', 'Bromine occurs as a diatomic element. Match sodium after bromine.'),
 balance('2 Fe + 3 Cl2 -> 2 FeCl3', 'Use the smallest common multiple of the chlorine counts.'),
 balance('4 NH3 + 5 O2 -> 4 NO + 6 H2O', 'Match N, then H, then O. Check the lowest whole-number ratio.')
])

# Round 1: The Atom
boards['A'][0].append([
 q('Name the subatomic particle with a negative charge and state its location.', 'The electron; outside the nucleus.', 'Protons and neutrons occupy the nucleus.', 'Electrons occupy the space around it.'),
 q('Which scientist used the gold-foil experiment to infer a small, dense, positive nucleus?', 'Ernest Rutherford.', 'Most alpha particles passed through: the atom is mostly empty space.', 'Rare large deflections revealed a concentrated positive nucleus.'),
 q('For aluminum-27 with atomic number 13 and charge 3+, give protons, neutrons, and electrons.', f'{n("13",0)} protons; {n("27-13",0)} neutrons; {n("13-3",0)} electrons.', 'Protons = atomic number; neutrons = mass number − atomic number.', 'A positive ion has lost electrons: electrons = protons − charge.'),
 q('An excited electron falls to a lower level. Is this absorption or emission? Of hydrogen’s 410, 434, 486 and 656 nm lines, which has the lowest energy?', f'Emission; {n("max(410,434,486,656)",0)} nm.', 'A downward transition releases energy as a photon.', 'Longer wavelength means lower frequency and lower photon energy.'),
 q('A hypothetical element has isotopes of mass 62.00 amu (40.0%) and 64.00 amu (60.0%). Find its average atomic mass.', f'{n("62*.4+64*.6")} amu.', 'Convert percent abundances to decimals: 0.400 and 0.600.', 'AAM = 62.00 × 0.400 + 64.00 × 0.600 = 63.20 amu.')
])
boards['B'][0].append([
 q('What makes two atoms isotopes of the same element?', 'Same number of protons; different numbers of neutrons.', 'Protons determine the element’s identity.', 'Changing neutrons changes mass number, not the element.'),
 q('Which model places electrons in fixed energy levels, and how does the electron-cloud model differ?', 'Bohr: fixed levels/orbits. Schrödinger: probability regions.', 'Bohr’s levels help explain discrete emission lines.', 'The electron-cloud model describes likely locations, not fixed circular paths.'),
 q('For sulfur-34 with atomic number 16 and charge 2−, give protons, neutrons, and electrons.', f'{n("16",0)} protons; {n("34-16",0)} neutrons; {n("16-(-2)",0)} electrons.', 'Neutrons = 34 − 16; protons stay unchanged.', 'A negative ion has gained electrons: 16 − (−2) = 18.'),
 q('An electron absorbs a photon and changes level. Which direction does it move? Which hydrogen line has the highest energy: 410, 434, 486 or 656 nm?', f'Up to a higher level; {n("min(410,434,486,656)",0)} nm.', 'Absorption adds energy to the atom.', 'The shortest wavelength has the highest frequency and energy.'),
 q('A hypothetical element has isotopes of mass 10.00 and 11.00 amu. Its average mass is 10.70 amu. Find the percent abundance of the 11.00 amu isotope.', f'{n("(10.7-10)/(11-10)*100")}% .', 'Let x be the heavier isotope’s fraction: 10.00(1 − x) + 11.00x = 10.70.', 'Solve x = 0.70, then multiply by 100 to get 70.00%.')
])

# Round 1: Periodic Table
boards['A'][0].append([
 q('What family contains Li, Na and K?', 'Alkali metals.', 'These metals occupy group 1.', 'They readily lose their single valence electron.'),
 q('How many valence electrons does bromine have, and what monatomic ion does it commonly form?', f'{n("17-10",0)} valence electrons; Br⁻.', 'For main groups 13–18, valence electrons = group number − 10.', 'Bromine gains one electron to complete its outer level.'),
 q('Calcium loses its two valence electrons. Is the ion a cation or anion, and what is its charge?', 'A cation, Ca²⁺.', 'Losing negative electrons leaves a positive charge.', 'Group 2 metals commonly form 2+ ions.'),
 q('Which has greater electronegativity: sulfur or magnesium? Explain the trend.', 'Sulfur.', 'Electronegativity generally increases from left to right across a period.', 'Sulfur is farther right in the same period and pulls shared electrons more strongly.'),
 q('Which has the higher first ionization energy: lithium or cesium? Explain using distance and shielding.', 'Lithium.', 'Ionization energy generally increases up a group.', 'Lithium’s outer electron is closer to the nucleus and less shielded, so removing it requires more energy.')
])
boards['B'][0].append([
 q('What family contains Ne, Ar and Kr, and what is special about its outer energy level?', 'Noble gases; a full outer energy level.', 'They occupy group 18.', 'Their full outer level makes them relatively unreactive.'),
 q('How many valence electrons does phosphorus have, and what monatomic ion does it commonly form?', f'{n("15-10",0)} valence electrons; P³⁻.', 'Group 15 gives 15 − 10 = 5 valence electrons.', 'Gaining three electrons completes the octet.'),
 q('Aluminum forms a common monatomic ion. Does it gain or lose electrons, and what are the charge and ion type?', 'Loses three electrons; Al³⁺, a cation.', 'Aluminum has three valence electrons.', 'Losing negative charge gives a positive ion.'),
 q('Which has greater electronegativity: oxygen or selenium? Explain the trend.', 'Oxygen.', 'Electronegativity generally increases up a group.', 'Oxygen is above selenium and attracts shared electrons more strongly.'),
 q('Which has the higher first ionization energy: sodium or chlorine? Explain without confusing ionization energy with electronegativity.', 'Chlorine.', 'Ionization energy is energy required to remove an electron.', 'It generally increases left to right across a period; chlorine holds its electrons more strongly.')
])

# Round 1: five reaction types per board, each fully balanced.
for board, rows in {
 'A': [('2 K + Br2 -> 2 KBr','Synthesis','Two elements combine into one compound.'),
       ('CaCO3 -> CaO + CO2','Decomposition','One compound breaks into two simpler substances.'),
       ('Mg + 2 HCl -> MgCl2 + H2','Single replacement','A metal replaces hydrogen in an acid.'),
       ('BaCl2 + Na2SO4 -> BaSO4 + 2 NaCl','Double replacement','Two compounds exchange ions; insoluble barium sulfate precipitates.'),
       ('C2H4 + 3 O2 -> 2 CO2 + 2 H2O','Combustion','A hydrocarbon reacts with oxygen to make carbon dioxide and water.')],
 'B': [('CaO + CO2 -> CaCO3','Synthesis','Two reactants combine into one product.'),
       ('2 H2O2 -> 2 H2O + O2','Decomposition','One compound breaks into multiple products.'),
       ('Fe + CuSO4 -> FeSO4 + Cu','Single replacement','A lone element (iron) replaces copper in the compound.'),
       ('Pb(NO3)2 + 2 KI -> PbI2 + 2 KNO3','Double replacement','Two ionic compounds exchange partners; insoluble lead (II) iodide forms.'),
       ('2 C3H6 + 9 O2 -> 6 CO2 + 6 H2O','Combustion','The fuel reacts with oxygen and produces carbon dioxide and water.')]
}.items():
    boards[board][0].append([q('Classify this reaction and explain the pattern: '+eq, kind, reason,
                            'The coefficients conserve every element; classify by the reactant and product pattern.', eq=eq) for eq,kind,reason in rows])

# Round 2: Mole Conversions, from one-step to two-step paths.
boards['A'][1].append([convert('He',0.625,'mol','atoms','atoms'), convert('KBr',1.35,'mol','g','formula units'),
 convert('SO2',19.22,'g','mol','molecules'), convert('CaCl2',22.20,'g','formula units','formula units'),
 convert('C2H6O',3.01e23,'molecules','g','molecules')])
boards['B'][1].append([convert('CO2',0.450,'mol','molecules','molecules'), convert('LiCl',2.25,'mol','g','formula units'),
 convert('CH4',8.03,'g','mol','molecules'), convert('MgBr2',36.82,'g','formula units','formula units'),
 convert('Al',9.03e23,'atoms','g','atoms')])

# Round 2: Stoichiometry, including all five Mole Map letters across the boards.
boards['A'][1].append([
 stoich('2 SO2 + O2 -> 2 SO3','O2','SO3',1,2,1.75,'mol','mol'),
 stoich('2 KClO3 -> 2 KCl + 3 O2','KClO3','O2',2,3,'0.600','mol','g'),
 stoich('Zn + 2 HCl -> ZnCl2 + H2','Zn','H2',1,1,13.08,'g','mol'),
 stoich('CaCO3 -> CaO + CO2','CaCO3','CaO',1,1,'32.00'),
 stoich('2 H2O2 -> 2 H2O + O2','H2O2','O2',2,1,17.02,'g','molecules')])
boards['B'][1].append([
 stoich('2 CO + O2 -> 2 CO2','CO','O2',2,1,3.60,'mol','mol'),
 stoich('2 NaHCO3 -> Na2CO3 + CO2 + H2O','NaHCO3','CO2',2,1,'0.800','mol','g'),
 stoich('2 Mg + O2 -> 2 MgO','Mg','MgO',2,2,7.29,'g','mol'),
 stoich('2 K + Cl2 -> 2 KCl','K','KCl',2,2,15.64),
 stoich('2 CO + O2 -> 2 CO2','CO','CO2',2,2,1.204e24,'molecules','g')])

# Round 2: Limiting & % Yield.
boards['A'][1].append([
 q('What is the limiting reactant, and how do two mass → mass calculations identify it?', 'The reactant used up first; it predicts the smaller product mass.', 'Calculate the same product from each reactant separately.', 'The smaller product amount is the theoretical yield; the other reactant is in excess.'),
 q('The theoretical yield is 24.00 g and the actual yield is 18.60 g. Find percent yield.', f'{n("18.6/24*100")}% .', '% yield = actual / theoretical × 100.', '18.60 / 24.00 × 100 = 77.50%.'),
 q('A reaction has theoretical yield 16.00 g and percent yield 82.5%. What actual mass was obtained?', f'{n("16*.825")} g.', 'Actual yield = theoretical yield × percent yield / 100.', '16.00 g × 0.825 = 13.20 g.'),
 limiting('2 Mg + O2 -> 2 MgO','Mg','O2','MgO',2,1,2,'9.72','4.00'),
 yield_stoich('MgCO3 -> MgO + CO2','MgCO3','MgO',1,1,'25.00','10.20')])
boards['B'][1].append([
 q('Two mass → mass calculations predict 12.0 g and 17.0 g of the same product. Which is the theoretical yield, and why?', f'{n("min(12,17)",1)} g.', 'Each calculation assumes the other reactant is available in excess.', 'The smaller amount wins because that reactant runs out first.'),
 q('A lab collects 15.30 g when 18.00 g was predicted. Find percent yield.', f'{n("15.3/18*100")}% .', '% yield = actual / theoretical × 100.', '15.30 / 18.00 × 100 = 85.00%.'),
 q('A student collects 9.60 g at 80.0% yield. What was the theoretical yield?', f'{n("9.6/.8")} g.', 'Rearrange: theoretical = actual / (percent yield / 100).', '9.60 g / 0.800 = 12.00 g.'),
 limiting('2 H2 + O2 -> 2 H2O','H2','O2','H2O',2,1,2,1.01,12.00),
 yield_stoich('2 KClO3 -> 2 KCl + 3 O2','KClO3','O2',2,3,'30.00','9.80')])

# Round 2: Percent Composition.
boards['A'][1].append([
 q('A 25.00 g compound sample contains 7.50 g of element X. What is the mass percent of X?', f'{n("7.5/25*100")}% .', 'Percent by mass = element mass / total sample mass × 100.', '7.50 / 25.00 × 100 = 30.00%.'),
 percent('CO2','C',1), percent('KNO3','O',3), percent('Al2(SO4)3','O',12), percent('MgCl2','Cl',2,18.00)])
boards['B'][1].append([
 q('A 40.00 g compound sample contains 14.00 g of element Y. What is the mass percent of Y?', f'{n("14/40*100")}% .', 'Percent by mass = element mass / total sample mass × 100.', '14.00 / 40.00 × 100 = 35.00%.'),
 percent('SO3','S',1), percent('CaCO3','O',3), percent('(NH4)2SO4','N',2), percent('K2SO4','K',2,22.00)])

# Round 2: Naming. No compounds from the exam's naming table.
boards['A'][1].append([
 q('Name the ionic compound CaBr₂.', 'Calcium bromide.', 'Name the cation first: calcium.', 'The monatomic anion gets the ending “-ide”: bromide.'),
 q('Write the formula for lithium nitride.', 'Li₃N.', 'Li⁺ and N³⁻ must make a neutral compound.', 'Swap and Drop: three lithium ions balance one nitride ion.'),
 q('Write the formula for ammonium sulfate.', '(NH₄)₂SO₄.', 'Ammonium is NH₄⁺; sulfate is SO₄²⁻.', 'Swap and Drop; use parentheses around repeated ammonium ions.'),
 q('Name FeCl₂, including its Roman numeral.', 'Iron (II) chloride.', 'Two chloride ions contribute a total charge of −2.', 'The iron ion is therefore 2+; the Roman numeral gives its charge.'),
 q('Write the formula for chromium (III) nitrate.', 'Cr(NO₃)₃.', 'Cr³⁺ pairs with nitrate, NO₃⁻.', 'Three intact nitrate ions balance the cation; keep the polyatomic ion in parentheses.')
])
boards['B'][1].append([
 q('Name the ionic compound K₂S.', 'Potassium sulfide.', 'Potassium is the cation.', 'Sulfur as a monatomic anion is named sulfide.'),
 q('Write the formula for magnesium phosphide.', 'Mg₃P₂.', 'Mg²⁺ and P³⁻ need equal total positive and negative charge.', 'Swap and Drop gives three magnesium ions and two phosphide ions.'),
 q('Write the formula for calcium acetate.', 'Ca(C₂H₃O₂)₂.', 'Calcium is Ca²⁺; acetate is C₂H₃O₂⁻.', 'Two acetate ions are needed; parentheses keep each ion together.'),
 q('Name Cu₂O, including its Roman numeral.', 'Copper (I) oxide.', 'One oxide ion has charge 2−.', 'Two copper ions share a total charge of +2, so each is 1+.'),
 q('Write the formula for cobalt (III) sulfate.', 'Co₂(SO₄)₃.', 'Co³⁺ and SO₄²⁻ must have equal total charge.', 'Swap and Drop gives two cobalt ions and three sulfate ions; keep sulfate intact.')
])

# Round 2: Predict the Products. Conditions/precipitates are explicit.
boards['A'][1].append([
 q('Predict and balance the synthesis of calcium with chlorine gas.', 'Ca + Cl₂ → CaCl₂', 'Ca²⁺ and Cl⁻ form calcium chloride by Swap and Drop.', 'Chlorine is diatomic when alone; the equation is already balanced.', eq='Ca + Cl2 -> CaCl2'),
 q('Heat zinc carbonate. It decomposes into an oxide and a gas. Predict products, balance, and name the reaction type.', 'ZnCO₃ → ZnO + CO₂; decomposition.', 'Metal carbonates decompose into a metal oxide and carbon dioxide.', 'There is one Zn, one C and three O on each side.', eq='ZnCO3 -> ZnO + CO2'),
 q('Propane, C₃H₈, burns in oxygen. Predict the products, balance, and identify the type.', 'C₃H₈ + 5 O₂ → 3 CO₂ + 4 H₂O; combustion.', 'A hydrocarbon burning in oxygen always makes carbon dioxide and water.', 'Balance C, then H, and save O for last: 3 CO₂ and 4 H₂O need 10 O atoms, so 5 O₂.', eq='C3H8 + 5 O2 -> 3 CO2 + 4 H2O'),
 q('Bromine reacts with aqueous potassium iodide in a single replacement. Predict the products and balance.', 'Br₂ + 2 KI → 2 KBr + I₂; single replacement.', 'The lone element (Br) swaps places with the iodide: K⁺ and Br⁻ make KBr.', 'Iodine on its own is diatomic: I₂. Then balance K and the halogens.', eq='Br2 + 2 KI -> 2 KBr + I2'),
 q('Mix aqueous iron (III) chloride and sodium hydroxide. Insoluble iron (III) hydroxide forms. Predict both products, balance, and classify.', 'FeCl₃ + 3 NaOH → Fe(OH)₃ + 3 NaCl; double replacement.', 'Exchange partners; Fe³⁺ needs three hydroxide ions.', 'Fe(OH)₃ precipitates. Balance the remaining sodium and chloride ions.', eq='FeCl3 + 3 NaOH -> Fe(OH)3 + 3 NaCl')
])
boards['B'][1].append([
 q('Predict and balance the synthesis of magnesium with fluorine gas.', 'Mg + F₂ → MgF₂', 'Mg²⁺ and F⁻ make magnesium fluoride.', 'Free fluorine is diatomic; both sides contain one Mg and two F.', eq='Mg + F2 -> MgF2'),
 q('Heat magnesium carbonate. It decomposes into an oxide and a gas. Predict products, balance, and classify.', 'MgCO₃ → MgO + CO₂; decomposition.', 'A metal carbonate gives its metal oxide and carbon dioxide.', 'The equation has equal counts for all elements.', eq='MgCO3 -> MgO + CO2'),
 q('Calcium metal reacts with oxygen gas. Predict the product, balance, and identify the type.', '2 Ca + O₂ → 2 CaO; synthesis.', 'Ca²⁺ and O²⁻ make neutral CaO. Oxygen gas is diatomic: O₂.', 'Two CaO use both oxygen atoms, so two Ca are needed.', eq='2 Ca + O2 -> 2 CaO'),
 q('Chlorine reacts with aqueous sodium bromide in a single replacement. Predict the products and balance.', 'Cl₂ + 2 NaBr → 2 NaCl + Br₂; single replacement.', 'The lone element (Cl) swaps places with the bromide: Na⁺ and Cl⁻ make NaCl.', 'Bromine on its own is diatomic: Br₂. Then balance Na and the halogens.', eq='Cl2 + 2 NaBr -> 2 NaCl + Br2'),
 q('Mix aqueous calcium chloride and potassium phosphate. Insoluble calcium phosphate forms. Predict both products, balance, and classify.', '3 CaCl₂ + 2 K₃PO₄ → Ca₃(PO₄)₂ + 6 KCl; double replacement.', 'Swap partners: Ca²⁺ and PO₄³⁻ make neutral Ca₃(PO₄)₂.', 'Calcium phosphate precipitates. Balance Ca, intact phosphate groups, K and Cl.', eq='3 CaCl2 + 2 K3PO4 -> Ca3(PO4)2 + 6 KCl')
])

finals = {
 'A': yield_stoich('2 Al + 3 Br2 -> 2 AlBr3','Al','AlBr3',2,2,'5.40','46.00'),
 'B': limiting('2 Na + Cl2 -> 2 NaCl','Na','Cl2','NaCl',2,1,2,'9.20','10.00','14.80')
}
for b, rounds in boards.items():
    for r, cats in enumerate(rounds):
        assert len(cats)==6
        for c, clues in enumerate(cats):
            assert len(clues)==5
            for v, item in enumerate(clues):
                item.update(id=f'{b}-{r+1}-{c}-{v}', unit=categories[r][c][1], category=categories[r][c][0], value=(v+1)*100*(r+1))
for b,item in finals.items():
    item.update(id=b+'-final',unit=3,category='Final Question · Stoichiometry')
data = dict(version=1, categories=[[dict(name=name,unit=u) for name,u in cats] for cats in categories], boards=boards, finals=finals,
            masses=MASSES,
            conventions='Atomic masses to 2 decimals; Avogadro’s number 6.02 × 10²³. Keep unrounded values until the last step. Numeric answers are shown to 2 decimal places (moles: 3); accept sensible rounding.')
(HERE/'data.js').write_text('/* Final Exam Showdown: complete, offline clue bank. Generated by build_data.py. */\nwindow.SHOWDOWN_DATA = '+json.dumps(data,ensure_ascii=False,indent=2)+';\n')
print('Wrote 120 board clues and 2 finals to data.js.')
