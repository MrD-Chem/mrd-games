#!/usr/bin/env python3
"""Offline content/static audit. Run: python3 verify.py

Uses an independent recursive formula parser, verifies calculations against the
teacher's atomic masses, checks atom conservation and lowest integer ratios,
then runs JavaScript state/DOM tests through macOS JavaScriptCore (no browser).
"""
from collections import Counter
from functools import reduce
from html.parser import HTMLParser
from math import gcd, isclose
from pathlib import Path
import ast
import json
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
raw = (HERE / 'data.js').read_text()
data = json.loads(raw.split('window.SHOWDOWN_DATA = ', 1)[1].rstrip().removesuffix(';'))
MASSES = dict(H=1.01, He=4.00, Li=6.94, B=10.81, C=12.01, N=14.01,
              O=16.00, F=19.00, Na=22.99, Mg=24.31, Al=26.98, Si=28.09,
              P=30.97, S=32.07, Cl=35.45, K=39.10, Ca=40.08, Cr=52.00,
              Mn=54.94, Fe=55.85, Co=58.93, Ni=58.69, Cu=63.55, Zn=65.38,
              Br=79.90, Sr=87.62, Ag=107.87, Sn=118.71, I=126.90, Ba=137.33,
              Pb=207.20)
assert data['masses'] == MASSES

def parse(formula):
    tokens = re.findall(r'[A-Z][a-z]?|\d+|[()]', formula)
    assert ''.join(tokens) == formula, formula
    index = 0
    def group(nested=False):
        nonlocal index
        counts = Counter()
        while index < len(tokens) and tokens[index] != ')':
            token = tokens[index]; index += 1
            if token == '(':
                part = group(True)
                assert tokens[index] == ')'
                index += 1
            else:
                assert re.fullmatch('[A-Z][a-z]?', token), token
                part = Counter({token: 1})
            multiplier = 1
            if index < len(tokens) and tokens[index].isdigit():
                multiplier = int(tokens[index]); index += 1
            counts.update({e: k * multiplier for e, k in part.items()})
        if nested:
            assert index < len(tokens)
        return counts
    answer = group()
    assert index == len(tokens)
    return answer

def mass(formula):
    # Integer hundredths avoid floating accumulation of atomic masses.
    return sum(round(MASSES[e] * 100) * k for e, k in parse(formula).items()) / 100

def calculate(expr):
    tree = ast.parse(expr, mode='eval')
    allowed = (ast.Expression, ast.Constant, ast.BinOp, ast.UnaryOp, ast.Add, ast.Sub,
               ast.Mult, ast.Div, ast.USub, ast.UAdd, ast.Call, ast.Name, ast.Load)
    assert all(isinstance(x, allowed) for x in ast.walk(tree)), expr
    assert all(x.id in ('M', 'min', 'max') for x in ast.walk(tree) if isinstance(x, ast.Name))
    return eval(compile(tree, '<calculation>', 'eval'), {'__builtins__': {}}, {'M': mass, 'min': min, 'max': max})

def check_equation(eq):
    sides = eq.split(' -> ')
    assert len(sides) == 2
    totals = []; coefficients = []
    for side in sides:
        total = Counter()
        for term in side.split(' + '):
            match = re.fullmatch(r'(?:(\d+) )?(.+)', term)
            coef = int(match[1] or 1); coefficients.append(coef)
            total.update({e: k * coef for e, k in parse(match[2]).items()})
        totals.append(total)
    assert totals[0] == totals[1], (eq, totals)
    assert reduce(gcd, coefficients) == 1, eq

def visible_formula(s):
    return re.sub(r'(?<=[A-Za-z)])\d+', lambda m: m[0].translate(str.maketrans('0123456789','₀₁₂₃₄₅₆₇₈₉')), s).replace('->','→')

totals = Counter(); ids = set(); questions = set(); count_checks = 0; count_equations = 0
for board in ('A', 'B'):
    assert len(data['boards'][board]) == 2
    clues = []
    for r, categories in enumerate(data['boards'][board]):
        assert len(categories) == 6
        for c, cells in enumerate(categories):
            assert len(cells) == 5
            for v, clue in enumerate(cells):
                assert clue['unit'] == data['categories'][r][c]['unit']
                assert clue['category'] == data['categories'][r][c]['name']
                assert clue['value'] == (v + 1) * 100 * (r + 1)
                clues.append(clue)
    clues.append(data['finals'][board])
    assert len(clues) == 61
    for q in clues:
        assert q['id'] not in ids; ids.add(q['id'])
        assert q['question'] not in questions; questions.add(q['question'])
        assert 2 <= len(q['steps']) <= 5
        text = ' '.join([q['question'],q['answer'],*q['steps']])
        assert not re.search(r'[A-Za-z)]\d', text), (q['id'], text)
        totals[q['unit']] += 1
        for claim in q['checks']:
            count_checks += 1
            value = calculate(claim['expression'])
            assert isclose(value,claim['value'],rel_tol=1e-12,abs_tol=1e-10), q['id']
            if claim['scientific']:
                mantissa, exponent = f'{value:.2e}'.split('e')
                display = mantissa+' × 10'+str(int(exponent)).translate(str.maketrans('-0123456789','⁻⁰¹²³⁴⁵⁶⁷⁸⁹'))
            else:
                display = f"{value:.{claim['places']}f}"
            assert display == claim['display'], (q['id'], display,claim['display'])
            assert claim['display'] in text, (q['id'], 'calculation is not displayed', claim)
        if 'equation' in q:
            check_equation(q['equation']); count_equations += 1
            assert visible_formula(q['equation']) in text, q['id']
        if '→' in q['answer']:
            assert 'equation' in q, (q['id'], 'equation missing from audit')
assert totals == {1:10,2:30,3:32,4:10,5:20,6:20}, totals

class PageAudit(HTMLParser):
    def __init__(self):
        super().__init__(); self.scripts = 0; self.ids = set(); self.csp = False
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        assert not any(k.startswith('on') or k=='style' for k in attrs), (tag,attrs)
        if 'id' in attrs:
            assert attrs['id'] not in self.ids
            self.ids.add(attrs['id'])
        if tag == 'script':
            assert 'src' in attrs
            self.scripts += 1
        if attrs.get('http-equiv') == 'Content-Security-Policy':
            assert "script-src 'self'" in attrs['content']; self.csp = True
        for key in ('src','href'):
            if key in attrs:
                target = attrs[key].split('?')[0]
                assert not target.startswith(('http:', 'https:', '//','/')), target
                assert (HERE / target).exists(), target
audit = PageAudit(); audit.feed((HERE/'index.html').read_text())
assert audit.csp and audit.scripts == 2
cover = ET.parse(HERE/'../../assets/covers/finals-showdown.svg').getroot()
assert cover.attrib['viewBox'] == '0 0 320 180'
print(f'PASS: 122 unique clues; per unit {dict(sorted(totals.items()))}')
print(f'PASS: {count_checks} numeric claims independently recomputed; {count_equations} balanced equations in lowest ratios.')
print('PASS: formulas use subscripts; 2–5 solution steps; local links, CSP and SVG structure.')
if shutil.which('osascript'):
    subprocess.run(['osascript','-l','JavaScript',str(HERE/'tests.js')],cwd=HERE,check=True)
else:
    print('JavaScript tests need macOS osascript: osascript -l JavaScript tests.js')
