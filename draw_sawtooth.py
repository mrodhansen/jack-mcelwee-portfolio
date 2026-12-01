#!/usr/bin/env python3
"""Draws the Sawtooth look's skyline artwork into assets/sawtooth/.

The site does not need this to run: the SVG files it writes are already in the
repository. Run it only to change the mountains, the pines or their colours.
The same numbers always give the same drawing, so change a seed to get new
shapes. Every layer repeats left to right, so it can cover any screen width.

Two colours are shared with assets/themes.css and must be kept the same there:
the snow fades into the page colour (--paper) and the footer's pines are the
night colour (--night).

Run from anywhere: python3 draw_sawtooth.py
"""

import random
from pathlib import Path

OUT = Path(__file__).resolve().parent / "assets" / "sawtooth"
OUT.mkdir(parents=True, exist_ok=True)
PAPER = "#f8f5f2"
NIGHT = "#0c1132"


def smooth(t):
    return t * t * (3 - 2 * t)


def make_noise(seed, cycles, octaves=4, persistence=0.5, ridged=0.0):
    """Returns f(x) for x in 0..1, repeating at the ends, with values 0..1.

    ridged blends in noise with sharp crests, which reads as rocky peaks.
    """
    rnd = random.Random(seed)
    layers = []
    for octave in range(octaves):
        count = cycles * (2**octave)
        layers.append(
            (count, persistence**octave, [rnd.random() for _ in range(count)])
        )
    total = sum(amp for _, amp, _ in layers)

    def value(x):
        result = 0.0
        for count, amp, knots in layers:
            t = (x % 1.0) * count
            i = int(t) % count
            f = smooth(t - int(t))
            v = knots[i] * (1 - f) + knots[(i + 1) % count] * f
            sharp = 1 - abs(2 * v - 1)
            result += amp * (v * (1 - ridged) + sharp * ridged)
        return result / total

    return value


def ridge_points(
    width,
    top,
    bottom,
    seed,
    cycles,
    octaves,
    persistence,
    ridged,
    step,
    jitter,
    rough=0.0,
):
    """Points along a ridge from x=0 to x=width; the first and last heights match."""
    rnd = random.Random(seed * 31 + 7)
    value = make_noise(seed, cycles, octaves, persistence, ridged)
    samples = [value(i / 2000) for i in range(2000)]
    low, high = min(samples), max(samples)
    count = round(width / step)
    points = []
    for i in range(count + 1):
        shift = rnd.uniform(-jitter, jitter) * step if 0 < i < count else 0
        x = i * step + shift
        v = (value(x / width) - low) / (high - low)
        y = bottom - v * (bottom - top)
        if 0 < i < count:
            y += rnd.uniform(-rough, rough)
        points.append((x, y))
    points[-1] = (width, points[0][1])
    return points


def path(points, close_to=None):
    d = "M" + " L".join("%.1f,%.1f" % p for p in points)
    if close_to is not None:
        d += " L%.1f,%.1f L%.1f,%.1f" % (
            points[-1][0],
            close_to,
            points[0][0],
            close_to,
        )
    return d + "Z"


def svg(width, height, body, defs=""):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">'
        "<defs>%s</defs>%s</svg>\n" % (width, height, width, height, defs, body)
    )


def gradient(name, top, bottom, y1=0, y2=1):
    return (
        '<linearGradient id="%s" x1="0" y1="%s" x2="0" y2="%s">'
        '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
        % (name, y1, y2, top, bottom)
    )


def shadow_faces(points, bottom, seed, min_drop, color, opacity):
    """Shaded left faces under the higher peaks, as if lit from the right."""
    rnd = random.Random(seed)
    shapes = []
    n = len(points)
    for i in range(1, n - 1):
        x, y = points[i]
        if not (y < points[i - 1][1] and y <= points[i + 1][1]):
            continue
        j = i
        while j > 0 and points[j - 1][1] > points[j][1]:
            j -= 1
        if points[j][1] - y < min_drop:
            continue
        face = list(points[j : i + 1])
        # A crooked line from the summit down to the base, like the spine of the peak.
        spine = []
        steps = max(3, int((bottom - y) / 34))
        px = x
        for s in range(1, steps + 1):
            py = y + (bottom - y) * s / steps
            px += rnd.uniform(-6, 15) if s % 2 else rnd.uniform(-15, 6)
            spine.append((px + (py - y) * 0.10, py))
        shape = face + spine + [(points[j][0], bottom)]
        shapes.append(
            '<path d="%s" fill="%s" opacity="%s"/>' % (path(shape), color, opacity)
        )
    return "".join(shapes)


def ridge_layer(
    name,
    width,
    height,
    top,
    bottom,
    colors,
    seed,
    cycles,
    octaves,
    persistence,
    ridged,
    step,
    jitter,
    rough=0.0,
    faces=None,
):
    pts = ridge_points(
        width,
        top,
        bottom,
        seed,
        cycles,
        octaves,
        persistence,
        ridged,
        step,
        jitter,
        rough,
    )
    body = '<path d="%s" fill="url(#g)"/>' % path(pts, close_to=height)
    if faces:
        body += shadow_faces(
            pts, height, seed + 5, faces["min_drop"], faces["color"], faces["opacity"]
        )
    (OUT / name).write_text(
        svg(width, height, body, gradient("g", colors[0], colors[1]))
    )
    return pts


def pine(cx, base, tall, rnd, spread=0.2):
    """Outline of one pine: tiers of drooping branches that widen toward the ground."""
    tiers = max(4, int(tall / 15))
    top = base - tall
    half = tall * spread * rnd.uniform(0.9, 1.1)
    trunk = max(1.2, tall * 0.022)

    def side(sign):
        pts = []
        for t in range(1, tiers + 1):
            f = t / tiers
            tip_y = top + tall * 0.93 * f
            reach = half * (f**0.8) * rnd.uniform(0.82, 1.12)
            pts.append((cx + sign * reach, tip_y))
            if t < tiers:
                pts.append(
                    (
                        cx + sign * reach * rnd.uniform(0.36, 0.5),
                        tip_y - tall / tiers * rnd.uniform(0.22, 0.36),
                    )
                )
        pts.append((cx + sign * trunk, top + tall * 0.93))
        pts.append((cx + sign * trunk, base))
        return pts

    right = side(1)
    left = side(-1)
    return [(cx, top)] + right + left[::-1]


def pines_wrapped(cx, base, tall, rnd_seed, width, spread=0.2):
    """A pine, plus a copy across the tile edge when it overlaps one, so the tile still repeats."""
    shapes = []
    for offset in (0, -width, width):
        rnd = random.Random(rnd_seed)
        pts = pine(cx + offset, base, tall, rnd, spread)
        if any(-5 <= x <= width + 5 for x, _ in pts):
            shapes.append(pts)
    return shapes


def height_at(points, x):
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0 or 1)
    return points[-1][1]


# ---------------------------------------------------------------- far peaks, lit by the last light
W = 3000
ridge_layer(
    "ridge-1.svg",
    W,
    520,
    top=30,
    bottom=330,
    colors=("#f4a58d", "#c57e9f"),
    seed=11,
    cycles=5,
    octaves=5,
    persistence=0.55,
    ridged=0.75,
    step=17,
    jitter=0.35,
    rough=7,
    faces={"min_drop": 46, "color": "#93609a", "opacity": "0.55"},
)
ridge_layer(
    "ridge-2.svg",
    W,
    430,
    top=34,
    bottom=250,
    colors=("#b9749d", "#a783b3"),
    seed=23,
    cycles=6,
    octaves=5,
    persistence=0.5,
    ridged=0.6,
    step=20,
    jitter=0.3,
    rough=5,
    faces={"min_drop": 40, "color": "#7a5a97", "opacity": "0.45"},
)
# ---------------------------------------------------------------- middle ranges, cooler and darker
ridge_layer(
    "ridge-3.svg",
    W,
    340,
    top=30,
    bottom=210,
    colors=("#75589b", "#8f77b3"),
    seed=37,
    cycles=5,
    octaves=4,
    persistence=0.5,
    ridged=0.4,
    step=26,
    jitter=0.3,
    rough=3,
)
ridge_layer(
    "ridge-4.svg",
    W,
    260,
    top=26,
    bottom=160,
    colors=("#4b4389", "#6a65a8"),
    seed=41,
    cycles=4,
    octaves=4,
    persistence=0.45,
    ridged=0.25,
    step=30,
    jitter=0.25,
    rough=2,
)

# ---------------------------------------------------------------- foreground: wooded ridge, then snow with pines
FW, FH = 2400, 330
rnd = random.Random(5)

# A dark ridge whose top edge is a row of small trees.
hill = ridge_points(
    FW,
    top=120,
    bottom=205,
    seed=53,
    cycles=3,
    octaves=3,
    persistence=0.4,
    ridged=0.1,
    step=40,
    jitter=0.2,
)
clump = make_noise(88, cycles=9, octaves=3, persistence=0.6)
edge = []
x = 0.0
while x < FW:
    y = height_at(hill, x)
    grown = clump(x / FW)
    h = 8 + 34 * grown * rnd.uniform(0.55, 1.0)
    w = max(6.0, h * rnd.uniform(0.36, 0.5))
    edge += [(x, y + 3), (x + w / 2, y - h), (x + w, y + 3)]
    x += w * rnd.uniform(0.7, 1.05)
edge[-1] = (FW, edge[0][1])
forest = '<path d="%s" fill="url(#forest)"/>' % path(edge, close_to=FH)

# The snow slope in front of it.
slope = ridge_points(
    FW,
    top=222,
    bottom=272,
    seed=67,
    cycles=2,
    octaves=3,
    persistence=0.35,
    ridged=0.0,
    step=60,
    jitter=0.1,
)
snow_curve = "M%.1f,%.1f" % slope[0]
for (x0, y0), (x1, y1) in zip(slope, slope[1:]):
    mid = (x0 + x1) / 2
    snow_curve += " C%.1f,%.1f %.1f,%.1f %.1f,%.1f" % (mid, y0, mid, y1, x1, y1)
snow = '<path d="%s L%d,%d L0,%d Z" fill="url(#snow)"/>' % (snow_curve, FW, FH, FH)

# Pines standing on the slope: smaller, paler ones first so the big dark ones sit in front.
trees = []
spots = []
x = 40.0
while x < FW - 20:
    spots.append(x)
    x += rnd.uniform(46, 190)
for i, cx in enumerate(spots):
    near = rnd.random() < 0.42
    tall = rnd.uniform(120, 215) if near else rnd.uniform(52, 105)
    base = height_at(slope, cx) + (10 if near else 4)
    trees.append((near, cx, base, tall, 1000 + i))
back = "".join(
    '<path d="%s"/>' % path(pts)
    for near, cx, base, tall, seed in trees
    if not near
    for pts in pines_wrapped(cx, base, tall, seed, FW, 0.19)
)
front = "".join(
    '<path d="%s"/>' % path(pts)
    for near, cx, base, tall, seed in trees
    if near
    for pts in pines_wrapped(cx, base, tall, seed, FW, 0.2)
)
# A soft patch of shade on the snow at the foot of each big pine.
shade = "".join(
    '<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f"/>'
    % (cx + off, base - 1, tall * 0.21, tall * 0.035)
    for near, cx, base, tall, seed in trees
    if near
    for off in (0, -FW, FW)
    if -60 <= cx + off <= FW + 60
)
body = (
    forest
    + '<g fill="#2a3272">%s</g>' % back
    + snow
    + '<g fill="#a79fd0" opacity="0.55">%s</g>' % shade
    + '<g fill="#151a46">%s</g>' % front
)
defs = gradient("forest", "#232a66", "#343d85") + gradient(
    "snow", "#cdc6e6", PAPER, 0.67, 1
)
(OUT / "foreground.svg").write_text(svg(FW, FH, body, defs))


# ---------------------------------------------------------------- stars
def stars(name, seed, count, width=700, height=460):
    rnd = random.Random(seed)
    dots = []
    for _ in range(count):
        size = rnd.choice([0.55, 0.7, 0.7, 0.9, 0.9, 1.1, 1.5])
        tint = rnd.choice(["#ffffff", "#ffffff", "#ffffff", "#ffe9cf", "#dfe6ff"])
        dots.append(
            '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" opacity="%.2f"/>'
            % (
                rnd.uniform(4, width - 4),
                rnd.uniform(4, height - 4),
                size,
                tint,
                rnd.uniform(0.45, 1),
            )
        )
    (OUT / name).write_text(svg(width, height, "".join(dots)))


stars("stars-a.svg", 3, 46)
stars("stars-b.svg", 9, 30)

# ---------------------------------------------------------------- crescent moon
moon = (
    '<circle cx="60" cy="60" r="44" fill="url(#halo)"/>'
    '<path d="M72,34 A27,27 0 1 0 86,71 A21,21 0 1 1 72,34Z" fill="#fff4dc"/>'
)
halo = (
    '<radialGradient id="halo"><stop offset="0" stop-color="#ffe9c4" stop-opacity="0.34"/>'
    '<stop offset="1" stop-color="#ffe9c4" stop-opacity="0"/></radialGradient>'
)
(OUT / "moon.svg").write_text(svg(120, 120, moon, halo))

# ---------------------------------------------------------------- row of pines along the top of the footer
TW, TH = 1400, 150
rnd = random.Random(21)
row = []
x = 10.0
i = 0
while x < TW:
    tall = rnd.uniform(46, 138) if rnd.random() < 0.5 else rnd.uniform(26, 70)
    for pts in pines_wrapped(x, TH + 2, tall, 2000 + i, TW, 0.2):
        row.append('<path d="%s"/>' % path(pts))
    x += rnd.uniform(16, 74)
    i += 1
(OUT / "treeline.svg").write_text(
    svg(TW, TH, '<g fill="%s">%s</g>' % (NIGHT, "".join(row)))
)

grain = (
    '<filter id="n" x="0" y="0" width="100%" height="100%">'
    '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>'
    '<feColorMatrix values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 0 1"/>'
    "</filter>"
)
(OUT / "grain.svg").write_text(
    svg(
        220,
        220,
        '<rect width="220" height="220" filter="url(#n)" opacity="0.22"/>',
        grain,
    )
)

for f in sorted(OUT.glob("*.svg")):
    print("%-16s %6.1f KB" % (f.name, f.stat().st_size / 1024))
