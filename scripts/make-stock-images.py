"""Draws the app's stock event pictures as small SVG files in public/stock.

They are original flat illustrations made for this app, so there are no licenses or attributions to track.
No people are shown, to keep them suitable for every member. Re-run after editing:  python scripts/make-stock-images.py
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "stock"


def rect(x, y, w, h, fill, r=0, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" {extra}/>'


def circle(x, y, r, fill, extra=""):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" {extra}/>'


def path(d, fill="none", extra=""):
    return f'<path d="{d}" fill="{fill}" {extra}/>'


def line(d, color, width):
    return path(d, "none", f'stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"')


def svg(top, bottom, shapes):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">'
        f'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{top}"/>'
        f'<stop offset="1" stop-color="{bottom}"/></linearGradient></defs>'
        + rect(0, 0, 640, 360, "url(#g)")
        + "".join(shapes)
        + "</svg>\n"
    )


def mug(x, y, body):
    return [
        line(f"M{x+112} {y+30}c52 0 52 66 0 66", body, 18),
        path(f"M{x} {y}h116v92a34 34 0 0 1-34 34H{x+34}a34 34 0 0 1-34-34z", body),
        circle(x + 58, y + 58, 20, "#fff", 'opacity="0.35"'),
        line(f"M{x+38} {y-22}c-18-22 18-30 0-56", "#fff", 8),
        line(f"M{x+80} {y-22}c-18-22 18-30 0-56", "#fff", 8),
    ]


def die(x, y, angle, dots):
    out = [rect(x, y, 128, 128, "#fff", 24)]
    out += [circle(x + dx, y + dy, 13, "#4c1d95") for dx, dy in dots]
    return f'<g transform="rotate({angle} {x+64} {y+64})">' + "".join(out) + "</g>"


def tree(x, y, s, color):
    return path(f"M{x} {y-90*s}L{x+45*s} {y}H{x-45*s}z", color) + rect(x - 6 * s, y, 12 * s, 20 * s, "#7c4a21")


IMAGES = {
    "coffee": svg("#fde6c8", "#f4b183", [rect(0, 270, 640, 90, "#9a5b34"), *mug(170, 148, "#0e7490"), *mug(352, 148, "#b45309")]),
    "games": svg("#c4b5fd", "#7c3aed", [
        die(150, 130, -12, [(34, 34), (64, 64), (94, 94)]),
        die(360, 105, 14, [(34, 34), (94, 34), (64, 64), (34, 94), (94, 94)]),
        circle(118, 290, 26, "#fbbf24"), circle(318, 296, 26, "#34d399"), circle(530, 282, 26, "#f87171"),
    ]),
    "hike": svg("#bae6fd", "#fef3c7", [
        circle(500, 82, 42, "#fbbf24"),
        path("M0 290L180 90l120 140 90-100 250 180v50H0z", "#64748b"),
        path("M180 90l-38 44 28-6 18 22 22-20 18 12z", "#fff"),
        path("M0 280q170-50 330 0t310-10v90H0z", "#4d7c0f"),
        line("M300 360c-10-40 90-40 60-72s-40-24 0-40", "#fde68a", 14),
        tree(90, 290, 0.8, "#166534"), tree(545, 292, 1.0, "#166534"), tree(596, 300, 0.7, "#15803d"),
    ]),
    "meal": svg("#fecaca", "#fb7185", [
        rect(0, 230, 640, 130, "#9f1239"),
        circle(320, 190, 112, "#fff"), circle(320, 190, 76, "#fef3c7"),
        circle(292, 176, 28, "#16a34a"), circle(346, 172, 24, "#ea580c"), circle(330, 216, 30, "#b45309"),
        line("M150 100v180M130 100v52q20 26 40 0v-52", "#fff", 11),
        line("M490 280V100q-40 20-28 96h28", "#fff", 11),
    ]),
    "serve": svg("#bbf7d0", "#34d399", [
        circle(320, 118, 74, "#fff"),
        path("M320 168c-86-52-60-118-24-104q18 6 24 24 6-18 24-24c36-14 62 52-24 104z", "#e11d48"),
        path("M180 214h280l-30 112H210z", "#b45309"), rect(168, 198, 304, 30, "#d97706", 8),
        line("M250 244l8 62M320 244v62M390 244l-8 62", "#92400e", 10),
    ]),
    "study": svg("#bfdbfe", "#3b82f6", [
        path("M110 108q110-38 210 14 100-52 210-14v178q-110-34-210 16-100-50-210-16z", "#fff"),
        line("M320 122v178", "#cbd5e1", 8),
        line("M150 148q68-18 130 6M150 188q68-18 130 6M150 228q68-18 130 6M360 154q62-24 130-6M360 194q62-24 130-6M360 234q62-24 130-6", "#94a3b8", 8),
        line("M392 98v96l22-18 22 18v-102", "#b91c1c", 12),
    ]),
    "music": svg("#fbcfe8", "#a21caf", [
        circle(230, 262, 44, "#fff"), circle(414, 232, 44, "#fff"),
        line("M270 262V106M454 232V76", "#fff", 18), path("M261 98l202-34v52l-202 34z", "#fff"),
        circle(110, 108, 12, "#fde047"), circle(535, 150, 16, "#fde047"), circle(520, 295, 10, "#fde047"), circle(122, 268, 9, "#fde047"),
    ]),
    "sports": svg("#a7f3d0", "#fef08a", [
        rect(0, 262, 640, 98, "#fcd34d"),
        circle(214, 172, 86, "#fff"),
        line("M138 132c70 8 128 50 138 112M214 86c-30 62-28 112 4 170M298 160c-62-34-122-30-168 24", "#0e7490", 8),
        line("M420 296V96M590 296V96", "#334155", 12),
        line("M420 112h170M420 152h170M420 192h170M456 112v80M492 112v80M528 112v80M564 112v80", "#fff", 6),
    ]),
    "trip": svg("#7dd3fc", "#e0f2fe", [
        circle(532, 76, 36, "#fde047"),
        path("M0 262l170-120 130 100 130-130 210 150v98H0z", "#94a3b8"),
        path("M430 112l-48 48 34-6 18 20 20-20 30 8z", "#fff"),
        rect(0, 292, 640, 68, "#475569"),
        rect(150, 188, 270, 108, "#ea580c", 22), rect(174, 208, 62, 42, "#e0f2fe", 8), rect(250, 208, 62, 42, "#e0f2fe", 8),
        rect(326, 208, 70, 42, "#e0f2fe", 8), rect(176, 168, 190, 22, "#7c2d12", 8),
        circle(210, 298, 30, "#0f172a"), circle(210, 298, 12, "#cbd5e1"), circle(364, 298, 30, "#0f172a"), circle(364, 298, 12, "#cbd5e1"),
    ]),
    "picnic": svg("#bae6fd", "#dcfce7", [
        circle(98, 76, 34, "#fbbf24"),
        path("M0 240q320-70 640 0v120H0z", "#65a30d"),
        circle(500, 140, 78, "#15803d"), circle(448, 172, 52, "#16a34a"), rect(486, 190, 28, 92, "#7c4a21"),
        path("M120 342l70-76h250l70 76z", "#dc2626"),
        line("M170 318h292M255 266l-34 76M375 266l34 76", "#fecaca", 10),
        path("M250 246h110l-12 58h-86z", "#b45309"), line("M268 248q36-66 74 0", "#92400e", 10),
    ]),
    "lake": svg("#fed7aa", "#fde68a", [
        circle(320, 168, 58, "#f97316"),
        path("M0 196l110-66 100 66zM430 196l110-82 100 82z", "#166534"),
        rect(0, 190, 640, 170, "#0284c7"),
        line("M80 232h90M250 214h140M470 246h100M140 322h120M390 330h130", "#bae6fd", 8),
        path("M200 258h240q-30 52-120 52t-120-52z", "#7c2d12"),
        line("M262 232l108 82M378 232l-108 82", "#fef3c7", 10),
    ]),
    "gathering": svg("#312e81", "#0e7490", [
        line("M-10 66q165 90 330 6t330 4", "#e2e8f0", 4),
        *[circle(x, y, 16, c) for x, y, c in [(60, 94, "#fde047"), (150, 112, "#f9a8d4"), (236, 100, "#86efac"), (316, 78, "#fde047"), (402, 104, "#93c5fd"), (492, 114, "#fdba74"), (582, 92, "#fde047")]],
        rect(0, 286, 640, 74, "#1e293b"),
        *mug(144, 190, "#f59e0b"),
        path("M390 180h100l-14 130h-72z", "#fb7185"), line("M452 180l34-52", "#fff", 10),
        circle(332, 292, 28, "#fcd34d"), circle(554, 296, 24, "#a7f3d0"), circle(86, 300, 22, "#c4b5fd"),
    ]),
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, content in IMAGES.items():
        (OUT / f"{name}.svg").write_text(content, encoding="utf-8")
    print(f"Wrote {len(IMAGES)} images to {OUT}")
