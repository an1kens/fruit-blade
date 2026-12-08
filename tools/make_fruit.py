"""Generate the Fruit Blade fruit sprites (128x128 SVG).

Each fruit: shaped body with a radial colour gradient, a darker rim
(shading), texture details, a glossy highlight and an outline in a darker
shade of its own colour.
"""
import math
import random
import sys
from pathlib import Path

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


def svg(name, defs, body):
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="{name}">
<defs>
{defs}
  <radialGradient id="rim" cx="50%" cy="50%" r="50%">
    <stop offset="62%" stop-color="#000" stop-opacity="0"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0.28"/>
  </radialGradient>
  <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#fff" stop-opacity="0.85"/>
    <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
</defs>
{body}
</svg>
"""


def radial(id_, stops, cx="36%", cy="30%", r="72%"):
    s = "\n".join(f'    <stop offset="{o}%" stop-color="{c}"/>' for o, c in stops)
    return f'  <radialGradient id="{id_}" cx="{cx}" cy="{cy}" r="{r}">\n{s}\n  </radialGradient>'


def gloss(cx, cy, rx, ry, rot=-30, op=1):
    return (f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#gloss)" '
            f'opacity="{op}" transform="rotate({rot} {cx} {cy})"/>'
            f'<circle cx="{cx + rx * 0.9:.1f}" cy="{cy + ry * 1.6:.1f}" r="{max(1.6, rx * 0.16):.1f}" fill="#fff" opacity="0.55"/>')


def body(shape_attr, fill, stroke, extra=""):
    """shape drawn three times: fill, rim shade, outline."""
    return (f'<{shape_attr} fill="url(#{fill})"/>'
            f'<{shape_attr} fill="url(#rim)"/>'
            f'{extra}'
            f'<{shape_attr} fill="none" stroke="{stroke}" stroke-width="2.6" stroke-linejoin="round"/>')


def leaf(x, y, rot, length=22, width=10, color="#4caf50", dark="#2e7d32"):
    l, w = length, width
    return (f'<g transform="translate({x} {y}) rotate({rot})">'
            f'<path d="M0 0 C {l*0.3} {-w}, {l*0.75} {-w}, {l} 0 C {l*0.75} {w*0.7}, {l*0.3} {w*0.7}, 0 0 Z" '
            f'fill="{color}" stroke="{dark}" stroke-width="2" stroke-linejoin="round"/>'
            f'<path d="M2 0 Q {l*0.5} {-w*0.15}, {l-3} 0" fill="none" stroke="{dark}" stroke-width="1.4" opacity="0.7"/>'
            f'</g>')


rng = random.Random(7)
files = {}

# ── Apple ───────────────────────────────────────────────────────────────
apple_path = ('path d="M64 40 C 54 30, 26 30, 23 60 C 20 88, 40 110, 55 107 '
              'C 59 106, 61 104, 64 104 C 67 104, 69 106, 73 107 C 88 110, 108 88, 105 60 '
              'C 102 30, 74 30, 64 40 Z"')
speckles = "".join(
    f'<ellipse cx="{rng.uniform(34, 94):.1f}" cy="{rng.uniform(52, 98):.1f}" rx="1.1" ry="0.7" fill="#ffe08a" opacity="0.45"/>'
    for _ in range(14))
files["apple"] = svg("apple",
    radial("b", [(0, "#ff8f8f"), (45, "#f2394c"), (100, "#a8132c")]),
    body(apple_path, "b", "#7a0f22", speckles)
    + '<path d="M64 41 C 63 34, 62 28, 66 21" fill="none" stroke="#6d4c41" stroke-width="4.5" stroke-linecap="round"/>'
    + leaf(67, 27, -28, 24, 10)
    + gloss(44, 54, 11, 6.5))

# ── Orange ──────────────────────────────────────────────────────────────
pores = "".join(
    f'<circle cx="{64 + r * math.cos(a):.1f}" cy="{67 + r * math.sin(a):.1f}" r="0.9" fill="#b85a00" opacity="0.28"/>'
    for a, r in ((rng.uniform(0, 2 * math.pi), rng.uniform(6, 38)) for _ in range(46)))
files["orange"] = svg("orange",
    radial("b", [(0, "#ffd27a"), (45, "#ff9d1f"), (100, "#d45f00")]),
    body('circle cx="64" cy="67" r="42"', "b", "#9a4300", pores)
    + '<path d="M60 27 l4 3 4 -3" fill="none" stroke="#8d6e63" stroke-width="2.5" stroke-linecap="round"/>'
    + '<circle cx="64" cy="28" r="3" fill="#7cb342" stroke="#4e7d1e" stroke-width="1.5"/>'
    + leaf(66, 27, -35, 22, 9)
    + gloss(46, 50, 12, 7))

# ── Banana ──────────────────────────────────────────────────────────────
banana_path = ('path d="M24 40 C 22 90, 70 118, 110 90 C 114 87, 113 80, 107 80 '
               'C 80 86, 52 70, 42 38 C 40 32, 26 32, 24 40 Z"')
files["banana"] = svg("banana",
    radial("b", [(0, "#fff6a8"), (50, "#ffd93b"), (100, "#d9a300")], cx="45%", cy="40%", r="70%"),
    body(banana_path, "b", "#9a6d00",
         '<path d="M32 46 C 36 82, 70 102, 104 86" fill="none" stroke="#c98f00" stroke-width="2" opacity="0.55"/>'
         '<path d="M28 38 C 28 32, 38 32, 39 37" fill="none" stroke="#5d4037" stroke-width="6" stroke-linecap="round"/>'
         '<circle cx="108" cy="84" r="3.2" fill="#5d4037"/>')
    + gloss(42, 72, 16, 5, rot=45, op=0.8))

# ── Watermelon ──────────────────────────────────────────────────────────
def zigzag(x):
    pts = []
    for i, y in enumerate(range(20, 116, 8)):
        pts.append(f"{x + (4 if i % 2 else -4)} {y}")
    return "M" + " L".join(pts)

stripes = "".join(
    f'<path d="{zigzag(x)}" fill="none" stroke="#14562a" stroke-width="7" stroke-linejoin="round" opacity="0.85"/>'
    for x in (30, 46, 62, 78, 94))
files["watermelon"] = svg("watermelon",
    radial("b", [(0, "#8fe07f"), (45, "#3aa84a"), (100, "#1c6b30")])
    + '\n  <clipPath id="clip"><ellipse cx="64" cy="66" rx="47" ry="41"/></clipPath>',
    body('ellipse cx="64" cy="66" rx="47" ry="41"', "b", "#0f4a20",
         f'<g clip-path="url(#clip)">{stripes}</g>'
         '<ellipse cx="64" cy="66" rx="47" ry="41" fill="url(#rim)"/>')
    + '<path d="M64 26 C 64 22, 66 19, 69 18" fill="none" stroke="#6d4c41" stroke-width="3" stroke-linecap="round"/>'
    + gloss(42, 46, 14, 7))

# ── Pineapple ───────────────────────────────────────────────────────────
cross = ""
for k in range(-6, 8):
    x0 = 20 + k * 12
    cross += f'<path d="M{x0} 40 L{x0 + 50} 118" stroke="#9a5a12" stroke-width="2" opacity="0.5"/>'
    cross += f'<path d="M{x0 + 50} 40 L{x0} 118" stroke="#9a5a12" stroke-width="2" opacity="0.5"/>'
dots = "".join(
    f'<circle cx="{45 + (i % 4) * 12 + (6 if (i // 4) % 2 else 0)}" cy="{56 + (i // 4) * 11}" r="1.6" fill="#7a4708" opacity="0.6"/>'
    for i in range(20))
def blade(tx, ty, c):
    """Pointed leaf from the crown base (64,48) to a tip."""
    mx, my = (64 + tx) / 2, (48 + ty) / 2
    nx, ny = -(ty - 48), (tx - 64)
    n = math.hypot(nx, ny) or 1
    nx, ny = nx / n * 6, ny / n * 6
    return (f'<path d="M{64 - 5} 48 Q {mx + nx:.1f} {my + ny:.1f} {tx} {ty} Q {mx - nx:.1f} {my - ny:.1f} {64 + 5} 48 Z" '
            f'fill="{c}" stroke="#1b5e20" stroke-width="1.8" stroke-linejoin="round"/>')

crown = "".join(blade(tx, ty, c) for tx, ty, c in (
    (34, 26, "#388e3c"), (94, 26, "#388e3c"), (44, 14, "#43a047"), (84, 14, "#43a047"),
    (56, 6, "#66bb6a"), (72, 6, "#66bb6a")))
files["pineapple"] = svg("pineapple",
    radial("b", [(0, "#ffe68a"), (45, "#f7b733"), (100, "#b8700f")])
    + '\n  <clipPath id="clip"><ellipse cx="64" cy="78" rx="31" ry="38"/></clipPath>',
    crown
    + body('ellipse cx="64" cy="78" rx="31" ry="38"', "b", "#7a4708",
           f'<g clip-path="url(#clip)">{cross}{dots}</g>')
    + gloss(51, 60, 8, 5))

# ── Strawberry ──────────────────────────────────────────────────────────
straw_path = ('path d="M64 113 C 40 101, 22 76, 26 54 C 29 38, 48 34, 64 40 '
              'C 80 34, 99 38, 102 54 C 106 76, 88 101, 64 113 Z"')
seeds = ""
for row, (y, n, half) in enumerate(((54, 6, 30), (66, 6, 32), (78, 5, 28), (90, 4, 20), (101, 2, 9))):
    for i in range(n):
        x = 64 - half + (2 * half) * (i + 0.5) / n + (3 if row % 2 else 0)
        seeds += (f'<ellipse cx="{x:.1f}" cy="{y}" rx="1.7" ry="2.6" fill="#ffe07a" '
                  f'stroke="#c78d00" stroke-width="0.6" transform="rotate({(x - 64) * 0.6:.0f} {x:.1f} {y})"/>')
calyx = "".join(leaf(64, 40, a, 18, 7, "#43a047", "#1b5e20") for a in (-165, -120, -60, -15, -90))
files["strawberry"] = svg("strawberry",
    radial("b", [(0, "#ff7d8f"), (45, "#ec1c3c"), (100, "#9c0b26")]),
    body(straw_path, "b", "#6e0618", seeds)
    + calyx
    + '<path d="M64 38 L64 28" stroke="#33691e" stroke-width="3.5" stroke-linecap="round"/>'
    + gloss(42, 56, 9, 5.5))

# ── Mango ───────────────────────────────────────────────────────────────
mango_path = ('path d="M38 42 C 58 22, 100 30, 105 62 C 110 94, 82 112, 57 105 '
              'C 30 98, 18 62, 38 42 Z"')
files["mango"] = svg("mango",
    '  <linearGradient id="b" x1="0.1" y1="0.1" x2="0.9" y2="0.95">\n'
    '    <stop offset="0%" stop-color="#b8dc4a"/>\n    <stop offset="40%" stop-color="#ffc233"/>\n'
    '    <stop offset="75%" stop-color="#ff8a24"/>\n    <stop offset="100%" stop-color="#e2452c"/>\n  </linearGradient>\n'
    + radial("blush", [(0, "#ff4a3a"), (100, "#ff4a3a00")], cx="70%", cy="72%", r="45%"),
    f'<{mango_path} fill="url(#b)"/><{mango_path} fill="url(#blush)" opacity="0.55"/>'
    f'<{mango_path} fill="url(#rim)"/><{mango_path} fill="none" stroke="#8a3410" stroke-width="2.6" stroke-linejoin="round"/>'
    + '<path d="M40 40 C 38 34, 40 30, 44 27" fill="none" stroke="#6d4c41" stroke-width="3.5" stroke-linecap="round"/>'
    + leaf(43, 29, -20, 20, 8)
    + gloss(50, 50, 12, 6))

# ── Kiwi ────────────────────────────────────────────────────────────────
fuzz = ""
for _ in range(70):
    a = rng.uniform(0, 2 * math.pi)
    rr = math.sqrt(rng.uniform(0, 1))
    x, y = 64 + 40 * rr * math.cos(a), 66 + 33 * rr * math.sin(a)
    d = rng.uniform(0, math.pi)
    fuzz += (f'<path d="M{x:.1f} {y:.1f} l{2.6 * math.cos(d):.1f} {2.6 * math.sin(d):.1f}" '
             f'stroke="{rng.choice(["#d8b98a", "#5a3d20"])}" stroke-width="1.1" stroke-linecap="round" opacity="0.5"/>')
files["kiwi"] = svg("kiwi",
    radial("b", [(0, "#c9a271"), (45, "#94693d"), (100, "#5a3b1d")]),
    body('ellipse cx="64" cy="66" rx="44" ry="37"', "b", "#3d2612", fuzz)
    + '<ellipse cx="106" cy="67" rx="3" ry="4" fill="#6d4c2a" stroke="#3d2612" stroke-width="1.5"/>'
    + gloss(44, 50, 12, 5.5, op=0.6))

# ── Coconut ─────────────────────────────────────────────────────────────
fibers = ""
for _ in range(26):
    a = rng.uniform(0, 2 * math.pi)
    r0 = rng.uniform(8, 36)
    x, y = 64 + r0 * math.cos(a), 68 + r0 * math.sin(a)
    t = a + math.pi / 2 + rng.uniform(-0.4, 0.4)
    L = rng.uniform(6, 12)
    fibers += (f'<path d="M{x:.1f} {y:.1f} q{L * 0.5 * math.cos(t) + 2:.1f} {L * 0.5 * math.sin(t) - 2:.1f} '
               f'{L * math.cos(t):.1f} {L * math.sin(t):.1f}" fill="none" stroke="#c49a6c" stroke-width="1.3" opacity="0.45"/>')
files["coconut"] = svg("coconut",
    radial("b", [(0, "#a87a4a"), (50, "#6e4524"), (100, "#3a220f")]),
    body('circle cx="64" cy="68" r="42"', "b", "#241307", fibers)
    + "".join(f'<ellipse cx="{x}" cy="{y}" rx="4" ry="5" fill="#2a170a"/>' for x, y in ((56, 40), (72, 40), (64, 52)))
    + gloss(46, 52, 11, 5, op=0.45))

# ── Peach ───────────────────────────────────────────────────────────────
files["peach"] = svg("peach",
    radial("b", [(0, "#ffe6c2"), (45, "#ffb07a"), (100, "#e8705a")])
    + "\n" + radial("blush", [(0, "#ff5470"), (100, "#ff547000")], cx="68%", cy="62%", r="48%"),
    '<circle cx="64" cy="68" r="42" fill="url(#b)"/><circle cx="64" cy="68" r="42" fill="url(#blush)" opacity="0.6"/>'
    '<circle cx="64" cy="68" r="42" fill="url(#rim)"/>'
    '<path d="M64 28 C 52 46, 54 76, 70 104" fill="none" stroke="#c9584a" stroke-width="2.4" opacity="0.6"/>'
    '<circle cx="64" cy="68" r="42" fill="none" stroke="#a8413a" stroke-width="2.6"/>'
    + '<path d="M64 29 C 64 25, 65 22, 67 20" fill="none" stroke="#6d4c41" stroke-width="3.5" stroke-linecap="round"/>'
    + leaf(66, 23, -25, 22, 9)
    + gloss(44, 52, 11, 6.5, op=0.75))

# ── Bomb ────────────────────────────────────────────────────────────────
files["bomb"] = svg("bomb",
    radial("b", [(0, "#6c7389"), (45, "#2d3142"), (100, "#0e1018")]),
    '<circle cx="64" cy="72" r="41" fill="none" stroke="#ff3b3b" stroke-width="3" opacity="0.55"/>'
    + body('circle cx="64" cy="72" r="38"', "b", "#05060a")
    + '<rect x="54" y="30" width="20" height="10" rx="3" fill="#8a93a8" stroke="#05060a" stroke-width="2.2"/>'
    + '<path d="M64 30 C 64 22, 70 18, 74 14" fill="none" stroke="#a1887f" stroke-width="4" stroke-linecap="round"/>'
    + gloss(46, 56, 12, 6.5, op=0.7))

for name, content in files.items():
    (OUT / f"{name}.svg").write_text(content)
print("wrote", len(files))
