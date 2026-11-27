"""Draws the sign-in background: an original, seamlessly tiling doodle of things people do together (no people).
Colors are deliberately muted and close together so the pattern sits quietly behind the sign-in card.
Re-run after editing:  python scripts/make-background.py public/images/background-gathering.svg
"""
import math
import random
import sys

TILE = 500
INK = "#a0ab78"
YELLOW, GOLD, GREEN, LEAF, SKY, PEACH, CREAM, ROSE = (
    "#e2e2a4", "#e0d092", "#cbd79d", "#b8cb96", "#cbdcc6", "#e3d0a6", "#ecedcb", "#dfc3a2")
BASE = "#d4dd9f"


def P(d, fill="none", w=2):
    w = w * 0.85
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def C(x, y, r, fill, w=2):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{INK}" stroke-width="{w}"/>'


def R(x, y, wd, ht, fill, rx=4, w=2):
    return f'<rect x="{x}" y="{y}" width="{wd}" height="{ht}" rx="{rx}" fill="{fill}" stroke="{INK}" stroke-width="{w}"/>'


# Every object is drawn centred on (0,0), within roughly a 40 unit radius.
def mug():
    return [P("M20-8c20-2 20 26 0 24l1-7c9 1 9-12-1-10z", PEACH), P("M-22-14h44v30q0 14-14 14h-16q-14 0-14-14z", GOLD),
            P("M-22-6h44M-22 14h44"), C(0, 4, 6, CREAM), P("M-9-21c-8-8 8-10 0-19M9-21c-8-8 8-10 0-19", w=2.5)]


def plate():
    return [C(0, 0, 25, CREAM), C(0, 0, 17, SKY), C(-5, -3, 7, LEAF), C(7, -1, 6, PEACH), C(0, 8, 6, GOLD),
            P("M-37-24v14q5 7 10 0v-14M-32-24v50"), P("M34 26v-52q-11 8-8 28h8", SKY)]


def pie():
    return [P("M-34 4q34 14 68 0l-9 24q-25 8-50 0z", PEACH), P("M-34 4q4-28 34-28t34 28q-34 14-68 0z", GOLD),
            P("M-22-10l30 22M-6-20l32 24M22-10l-30 22M6-20l-32 24"), P("M-34 4q8 8 17 3 8 8 17 3 9 5 17-3 9 5 17-3")]


def basket():
    return [P("M-20-8q20-40 40 0M-14-8q14-28 28 0"), C(-12, -10, 10, ROSE), P("M2-12q10-18 20 0z", LEAF),
            P("M-32-8h64l-9 34h-46z", GOLD), R(-35, -12, 70, 9, PEACH), P("M-18 0l4 22M0 0v22M18 0l-4 22M-27 8h54M-25 17h50")]


def die(x, y, a, fill, pips):
    body = [R(x - 15, y - 15, 30, 30, fill, 6)] + [C(x + dx, y + dy, 2.8, INK, 0) for dx, dy in pips]
    return f'<g transform="rotate({a} {x} {y})">' + "".join(body) + "</g>"


def dice():
    return [die(-13, 6, -14, CREAM, [(-7, -7), (0, 0), (7, 7)]),
            die(16, -10, 18, SKY, [(-7, -7), (7, -7), (-7, 7), (7, 7)])]


def board_tiles():
    def hexagon(x, y, fill):
        return [P(f"M{x} {y-17}l15 8.5v17l-15 8.5-15-8.5v-17z", fill), C(x, y, 5, CREAM)]
    return hexagon(-16, -13, LEAF) + hexagon(15, -13, SKY) + hexagon(0, 14, GOLD)


def ball():
    return [C(0, 0, 25, CREAM), P("M-23-9q24 2 35 31M-3-25q-14 22 0 49M23 7q-24-18-45-3M-4-10q14-12 27-4")]


def boot():
    return [P("M-18-28h22l2 24q4 10 24 14 8 3 6 14h-54z", PEACH), P("M-18 24h54v7h-54z", GOLD), P("M-18-18h23M-18-28q11 7 22 0"),
            P("M3-9l-13 3M5-1l-13 3M10 6l-12 4"), C(3, -9, 2, INK, 0), C(5, -1, 2, INK, 0)]


def notes():
    return [P("M-12 18v-40l36-8v38", w=3), P("M-12-22l36-8v10l-36 8z", INK), C(-19, 19, 8, ROSE), C(17, 10, 8, SKY),
            P("M30-6v-22q10 4 9 15", w=2.5), C(25, -5, 5, GOLD)]


def book():
    return [P("M-38-18q20-10 38 4 18-14 38-4v38q-20-8-38 5-18-13-38-5z", PEACH), P("M-33-20q19-8 33 4v34q-16-10-33-5z", CREAM),
            P("M33-20q-19-8-33 4v34q16-10 33-5z", CREAM), P("M-27-12q11-3 20 2M-27-3q11-3 20 2M-27 6q11-3 20 2M8-10q10-6 19-2M8-1q10-6 19-2M8 8q10-6 19-2"),
            P("M12-16v24l5-5 5 4v-26", ROSE)]


def guitar():
    return ['<g transform="rotate(38)">', R(-4, -44, 8, 40, PEACH, 2), R(-7, -56, 14, 14, GOLD, 4),
            P("M0-14c-18 0-19 18-11 23-15 8-13 33 11 33s26-25 11-33c8-5 7-23-11-23z", GOLD), C(0, 10, 7, INK),
            R(-9, 26, 18, 5, PEACH, 2), P("M-2-42v68M2-42v68", w=1), "</g>"]


def tent():
    return [P("M-40 24L0-28l40 52z", LEAF), P("M0-28L-14 24h28z", INK), P("M0-28L-6 24h-8z", GOLD), P("M0-28l-8-10M0-28l8-10M-46 24h92"),
            P("M-30 12l-14 12M30 12l14 12")]


def campfire():
    return [P("M0-34c4 14 24 20 18 40-4 14-32 14-36 0-3-12 6-17 8-26 6 5 6 9 6 12 6-6 7-16 4-26z", PEACH),
            P("M1-10c10 8 12 22-1 23-13 0-11-13 1-23z", YELLOW), '<g transform="rotate(14 0 22)">', R(-30, 17, 60, 10, GOLD, 5), "</g>",
            '<g transform="rotate(-14 0 22)">', R(-30, 17, 60, 10, PEACH, 5), "</g>"]


def lights():
    out = [P("M-42-14q42 34 84 0")]
    for x, y, c in [(-28, -3, YELLOW), (-10, 4, ROSE), (10, 4, SKY), (28, -3, GOLD)]:
        out += [R(x - 3, y, 6, 6, INK, 1, 1), P(f"M{x} {y+6}q-11 14 0 18 11-4 0-18z", c)]
    return out


def lemonade():
    return [P("M-18-18h36l-5 46h-26z", CREAM), P("M-15-4h30l-4 28h-22z", YELLOW), P("M3-6l14-32h10", w=3), C(-15, -20, 11, GOLD),
            P("M-15-31v22M-26-20h22M-23-28l16 16M-7-28l-16 16", w=1), C(-3, 8, 3, CREAM), C(5, 17, 2.5, CREAM)]


def heart():
    return [P("M0 24C-44-4-24-36 0-14 24-36 44-4 0 24z", ROSE), P("M-17-14q-8 4-6 13")]


def tree():
    return [R(-5, 14, 10, 20, PEACH, 2), P("M0-38l20 24h-9l18 20h-10l14 16h-66l14-16h-10l18-20h-9z", LEAF), P("M0-22v36M0-6l-9 7M0 4l10 7")]


def cupcake():
    return [P("M-20 4h40l-6 26h-28z", SKY), P("M-10 6l2 22M0 6v22M10 6l-2 22"),
            P("M-23 5q-6-14 9-15-2-14 14-14t14 14q15 1 9 15z", ROSE), C(0, -27, 5, GOLD)]


OBJECTS = [mug, plate, pie, basket, dice, board_tiles, ball, boot, notes, book, guitar, tent, campfire, lights, lemonade, heart, tree, cupcake]


# ---- small things that fill the gaps
def leaf(c):
    return [P("M-17 0Q0-17 17 0 0 17-17 0z", c), P("M-17 0h30M-6 0l6-6M2 0l6-6M-6 0l6 6M2 0l6 6", w=1.2)]


def swirl(c):
    d = "M-18 10C-22-12 2-22 13-10 22 2 10 15-1 11-10 7-8-6 2-5 8-4 8 4 3 4"
    return [f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="9" stroke-linecap="round"/>',
            f'<path d="{d}" fill="none" stroke="{c}" stroke-width="5.5" stroke-linecap="round"/>']


def flower(c):
    return [C(8 * math.cos(i * math.tau / 5), 8 * math.sin(i * math.tau / 5), 6, c, 1.6) for i in range(5)] + [C(0, 0, 4.5, GOLD, 1.6)]


def pebbles(c):
    return [C(-6, 2, 7, c, 1.6), C(7, -3, 5, CREAM, 1.6), C(5, 9, 4, c, 1.6)]


def cloud(c):
    return [P("M-17 8q-10-12 5-14 3-13 15-7 13-5 13 8 12 4 1 13z", c, 1.7)]


def torus(a, b):
    dx, dy = abs(a[0] - b[0]), abs(a[1] - b[1])
    return math.hypot(min(dx, TILE - dx), min(dy, TILE - dy))


def place(items, x, y, angle, scale):
    """Draw at (x, y) and at every wrapped position that touches the tile, so the edges join up."""
    inner = "".join(items)
    return "".join(
        f'<g transform="translate({x+ox:.1f} {y+oy:.1f}) rotate({angle:.1f}) scale({scale:.2f})">{inner}</g>'
        for ox in (-TILE, 0, TILE) for oy in (-TILE, 0, TILE)
        if -80 < x + ox < TILE + 80 and -80 < y + oy < TILE + 80)


def main(out):
    rng = random.Random(11)
    # Spread the main objects evenly: best of several random layouts
    best, best_gap = None, 0
    for _ in range(400):
        points = []
        while len(points) < len(OBJECTS):
            options = [(rng.uniform(0, TILE), rng.uniform(0, TILE)) for _ in range(60)]
            points.append(max(options, key=lambda p: min((torus(p, q) for q in points), default=1e9)))
        gap = min(torus(a, b) for i, a in enumerate(points) for b in points[i + 1:])
        if gap > best_gap:
            best, best_gap = points, gap
    taken = [(p, 44) for p in best]
    fillers = []
    for radius, count in [(17, 90), (12, 150), (7, 260)]:
        added = 0
        for _ in range(20000):
            p = (rng.uniform(0, TILE), rng.uniform(0, TILE))
            if all(torus(p, q) > (r + radius) * 0.84 for q, r in taken):
                taken.append((p, radius))
                fillers.append((p, radius))
                added += 1
                if added == count:
                    break
    body = []
    for p, radius in fillers:
        if radius == 17:
            art = rng.choice([leaf(LEAF), leaf(GREEN), swirl(GREEN), swirl(YELLOW), swirl(SKY), leaf(SKY), flower(CREAM)])
        elif radius == 12:
            art = rng.choice([leaf(GREEN), leaf(YELLOW), swirl(GREEN), swirl(YELLOW), flower(CREAM), flower(PEACH), pebbles(YELLOW)])
        else:
            art = rng.choice([pebbles(GREEN), pebbles(YELLOW), flower(CREAM), [C(0, 0, 6, SKY, 1.5)], leaf(LEAF)])
        scale = {17: 1.05, 12: 0.76, 7: 0.5}[radius]
        body.append(place(art, p[0], p[1], rng.uniform(0, 360), scale))
    order = list(range(len(OBJECTS)))
    rng.shuffle(order)
    for p, index in zip(best, order):
        body.append(place(OBJECTS[index](), p[0], p[1], rng.uniform(-18, 18), 1.15))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{TILE}" height="{TILE}" viewBox="0 0 {TILE} {TILE}">'
           f'<rect width="{TILE}" height="{TILE}" fill="{BASE}"/>' + "".join(body) + "</svg>")
    open(out, "w", encoding="utf-8").write(svg)
    print(f"objects={len(OBJECTS)} fillers={len(fillers)} min-gap={best_gap:.0f} bytes={len(svg)}")


if __name__ == "__main__":
    main(sys.argv[1])
