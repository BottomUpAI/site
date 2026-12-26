#!/usr/bin/python3
"""Writes src/styles/shelf.css, the shelf and its bindings, from shelf.tpl.css (the structure) and the designs below.  lib/shelf.ts picks
which design a subject has.  Run from sites/notebooks:
  python3 scripts/bindings/gen_css.py src/styles/shelf.css scripts/bindings/shelf.tpl.css

A design is data: its cloth and grain, its lettering piece and the shape of it, and which tools it uses (a centre tool and corner pieces in
each compartment, an all-over small tool, a roll along the bands, a ground of coloured onlays, one pictorial design for the whole height).
Tools are drawn once as small svg tiles in three passes (a shadow, a high light, the gold), so each looks stamped into the cover."""
import sys, re, math, urllib.parse

GOLD = {"y": ("#cfa94f", "#f6e3a0"), "r": ("#d99a5a", "#fbd9ae"), "p": ("#ddd0a0", "#fbf6dc")}

def url(s):
    return 'url("data:image/svg+xml,' + s.replace("%", "%25").replace("#", "%23") + '")'

def tile(body, w, h, g="y", flip=""):
    """A gilt tile: the body drawn with currentColor, three times over. flip: 'x', 'y' or 'xy' mirrors the body only (the light stays top left)."""
    gold, hl = GOLD[g]
    t = {"x": f" transform='translate({w} 0) scale(-1 1)'", "y": f" transform='translate(0 {h}) scale(1 -1)'", "xy": f" transform='translate({w} {h}) scale(-1 -1)'", "": ""}[flip]
    return url(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}'><defs><g id='a' fill='none' stroke='currentColor' stroke-width='1' stroke-linecap='round' stroke-linejoin='round'{t}>{body}</g></defs>"
               f"<use href='#a' color='black' opacity='.45' x='.5' y='.7'/><use href='#a' color='{hl}' opacity='.6' x='-.3' y='-.35'/><use href='#a' color='{gold}'/></svg>")

def raw(body, w, h):
    return url(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}'>{body}</svg>")

F = "fill='currentColor' stroke='none'"      # a solid in a gilt body
# ---- centre tools, 28 x 28
CENTRE = {
 "wave": f"<circle cx='14' cy='14' r='12' stroke-width='.9'/><path d='M4 15C7 9 10 9 14 15S21 21 24 15M6 20c3-4 6-4 8 0s5 4 8 0' stroke-width='1.3'/><circle cx='14' cy='8' r='2.2' {F}/>",
 "sun": f"<circle cx='14' cy='14' r='12.5' stroke-width='.8'/><path d='M6.5 21a7.5 7.5 0 0 1 15 0z' {F}/><path d='M14 11V3.5M10 12.2L6.5 5.5M18 12.2l3.5-6.7M6.4 15L2.5 11.5M21.6 15l3.9-3.5' stroke-width='1.2'/>",
 "cell": f"<rect x='3' y='3' width='22' height='22' stroke-width='1.1'/><rect x='6.5' y='6.5' width='15' height='15' stroke-width='.8'/><path d='M14 8.5l5.5 5.5-5.5 5.5-5.5-5.5z' {F}/><circle cx='3' cy='3' r='1.4' {F}/><circle cx='25' cy='3' r='1.4' {F}/><circle cx='3' cy='25' r='1.4' {F}/><circle cx='25' cy='25' r='1.4' {F}/>",
 "window": "<rect x='3' y='3' width='22' height='22' stroke-width='1.3'/><path d='M14 3v22M3 14h22' stroke-width='1'/><path d='M6 6h5v5H6zM17 17h5v5h-5z' stroke-width='.9'/><path d='M17 6h5v5h-5zM6 17h5v5H6z' stroke-width='.6'/>",
 "lattice": f"<path d='M14 1L27 14 14 27 1 14zM14 1v26M1 14h26M7.5 7.5l13 13M20.5 7.5l-13 13' stroke-width='.8'/><circle cx='14' cy='14' r='2.8' {F}/><circle cx='14' cy='1.6' r='1.5' {F}/><circle cx='14' cy='26.4' r='1.5' {F}/><circle cx='1.6' cy='14' r='1.5' {F}/><circle cx='26.4' cy='14' r='1.5' {F}/>",
 "flower": "".join(f"<ellipse cx='14' cy='7.5' rx='2.8' ry='5.5' transform='rotate({a} 14 14)' stroke-width='1'/>" for a in range(0, 360, 72)) + f"<circle cx='14' cy='14' r='2.6' {F}/>",
 "quatre": "<g stroke-width='1.1'><circle cx='14' cy='8' r='5.2'/><circle cx='14' cy='20' r='5.2'/><circle cx='8' cy='14' r='5.2'/><circle cx='20' cy='14' r='5.2'/></g>" + f"<circle cx='14' cy='14' r='2.4' {F}/>",
 "star": f"<path d='M14 1.5l3.1 9.4 9.4 3.1-9.4 3.1L14 26.5l-3.1-9.4L1.5 14l9.4-3.1z' {F}/><circle cx='14' cy='14' r='2.3' fill='#000' stroke='none' opacity='.55'/><circle cx='14' cy='14' r='12.5' stroke-width='.7'/>",
 "anchor": "<g stroke-width='1.5'><circle cx='14' cy='6' r='2.6'/><path d='M14 8.6V25M9.5 12.5h9M4.5 16.5c0 5 4.4 8.5 9.5 8.5s9.5-3.500 9.5-8.5'/></g>",
 "rings": "<g stroke-width='1.1'><circle cx='14' cy='14' r='12'/><circle cx='14' cy='14' r='8'/></g>" + f"<circle cx='14' cy='14' r='3' {F}/>",
 "chev": "<path d='M3 10l11-7 11 7M3 17l11-7 11 7M3 24l11-7 11 7' stroke-width='1.5'/>",
 "shell": "<path d='M3 23a11 11 0 0 1 22 0zM14 23V12M8 23l2.500-10M20 23l-2.500-10M4.500 17.500h19' stroke-width='1.2'/>",
 "dotlozenge": "".join(f"<circle cx='{x}' cy='{y}' r='1.5' {F}/>" for x, y in [(14, 3), (14, 8.5), (8.5, 14), (14, 14), (19.5, 14), (14, 19.5), (14, 25)]),
}
# ---- corner pieces, 12 x 12, drawn for the top left
CORNER = {
 "leaf": f"<path d='M1 1H8M1 1V8'/><path d='M3.300 3.500c2.800-.4 5 .4 5.300 3.300-2.800.2-5.100-.6-5.300-3.300z' {F}/><circle cx='10' cy='1.700' r='1' {F}/><circle cx='1.700' cy='10' r='1' {F}/>",
 "fret": "<path d='M1 11V1h10M4 8V4h4M6 6h.5' stroke-width='1.1'/>",
 "fan": "<path d='M1 1h10M1 1v10M1 1l9 3.500M1 1l7 7M1 1l3.500 9' stroke-width='.9'/>",
 "quat": f"<path d='M1 1H11M1 1V11' stroke-width='.8'/><circle cx='4.500' cy='4.500' r='2.600' stroke-width='1'/><circle cx='4.500' cy='4.500' r='.9' {F}/>",
 "dots": f"<path d='M1 1H11M1 1V11' stroke-width='.8'/><circle cx='4.500' cy='4.500' r='1.100' {F}/><circle cx='8.500' cy='4.500' r='.9' {F}/><circle cx='4.500' cy='8.500' r='.9' {F}/>",
 "star": f"<path d='M1 1H11M1 1V11' stroke-width='.8'/><path d='M5 1.800l.9 2.300 2.300.9-2.300.9L5 8.200l-.9-2.300L1.800 5l2.300-.9z' {F}/>",
 "loz": f"<path d='M1 1H11M1 1V11' stroke-width='.8'/><path d='M4.500 2.200l2.300 2.300-2.300 2.300-2.300-2.300z' {F}/>",
 "tendril": "<path d='M1 1c5 0 9 2 9 6S6 9 6 7s3-3 3-1M1 1c0 5 2 9 6 9' stroke-width='.9'/>",
}
# ---- all-over small tools (fans, rays, stars, strapwork, pointillé), each a repeating tile
ALLOVER = {
 "fans": ("<path d='M0 6a5 5 0 0 1 10 0M2.500 6a2.500 2.500 0 0 1 5 0M-5 12a5 5 0 0 1 10 0M5 12a5 5 0 0 1 10 0M-2.500 12a2.500 2.500 0 0 1 5 0M7.500 12a2.500 2.500 0 0 1 5 0' stroke-width='.8'/>", 10, 12),
 "rays": (f"<path d='M3 7a3 3 0 0 1 6 0z' {F}/><path d='M6 3.400V1.200M3 4.200L1.600 2.600M9 4.200l1.400-1.600' stroke-width='.8'/><path d='M9 15a3 3 0 0 1 6 0zM-3 15a3 3 0 0 1 6 0z' {F}/><path d='M12 11.400V9.200M9 12.200L7.600 10.600M15 12.200l1.400-1.600M0 11.400V9.200M-3 12.200l-1.400-1.600M3 12.200l1.400-1.600' stroke-width='.8'/>", 12, 16),
 "stars": (f"<path d='M2.500 .5l.6 1.900 1.900.6-1.900.6-.6 1.900-.6-1.900-1.900-.6 1.900-.6z' {F}/><circle cx='7' cy='7' r='.8' {F}/>", 9, 9),
 "strap": (f"<path d='M7 .8L13.200 7 7 13.200.8 7zM0 7h14M7 0v14' stroke-width='.7'/><circle cx='7' cy='7' r='1.300' {F}/>", 14, 14),
 "pt": (f"<circle cx='2' cy='2' r='.9' {F}/><circle cx='5' cy='5' r='.6' {F}/>", 6, 6),
}
# ---- rolls: a band of small repeated tools between two fillets, 8 x 6 (a roll runs along a band)
ROLL = {
 "tooth": f"<path d='M0 .5h8M0 5.500h8' stroke-width='.7'/><path d='M0 5l2-3.800L4 5zM4 1.200L6 5l2-3.800z' {F}/>",
 "dots": f"<path d='M0 .5h8M0 5.500h8' stroke-width='.7'/><circle cx='2' cy='3' r='1' {F}/><circle cx='6' cy='3' r='1' {F}/>",
 "twist": "<path d='M0 .5h8M0 5.500h8' stroke-width='.7'/><path d='M0 5L3 1M4 5l3-4M8 5L11 1' stroke-width='1'/>",
 "fret": "<path d='M0 .5h8M0 5.500h8M0 4.500V1.700h5.500v2H2.500V3h1.500' stroke-width='.8'/>",
 "leaf": f"<path d='M0 .5h8M0 5.500h8' stroke-width='.7'/><ellipse cx='2' cy='3' rx='1.800' ry='1.100' {F}/><ellipse cx='6' cy='3' rx='1.800' ry='1.100' {F}/>",
 "cells": "<path d='M0 .5h8M0 5.500h8' stroke-width='.7'/><rect x='1' y='1.800' width='2.600' height='2.400' stroke-width='.8'/><rect x='5' y='1.800' width='2.600' height='2.400' stroke-width='.8'/>",
 "wave": "<path d='M0 .5h8M0 5.500h8' stroke-width='.6'/><path d='M0 3C1.500 .8 3 .8 4 3S6.500 5.200 8 3' stroke-width='1'/>",
 "bead": f"<path d='M0 .5h8M0 5.500h8' stroke-width='.7'/><circle cx='4' cy='3' r='1.200' {F}/>",
}

# ---- tools that carry their own colours (onlays) or a whole spine's design; they know their cloth
def mosaic_cells(cl, g):   # coloured leather squares, a gilt hair between: a grid of cells
    gold = GOLD[g][0]
    sq = lambda x, y, c: f"<rect x='{x}' y='{y}' width='7' height='7' fill='{c}'/><path d='M{x} {y+7}h7V{y}' fill='none' stroke='#000' stroke-opacity='.3' stroke-width='.8'/>"
    return raw(sq(0, 0, cl[0]) + sq(7, 0, cl[1]) + sq(0, 7, cl[2]) + sq(7, 7, cl[0]) + f"<path d='M7 0v14M0 7h14M0 .3h14M.3 0v14' fill='none' stroke='{gold}' stroke-width='.9'/><circle cx='3.500' cy='3.500' r='.8' fill='{gold}'/><circle cx='10.500' cy='10.500' r='.8' fill='{gold}'/>", 14, 14)
def mosaic_chev(cl, g):    # coloured triangles in a zigzag
    gold = GOLD[g][0]
    return raw(f"<path d='M0 8L6 0 12 8z' fill='{cl[0]}'/><path d='M-6 8L0 0l6 8zM6 8l6-8 6 8z' fill='{cl[1]}'/><path d='M0 8L6 0 12 8M-6 8L0 0M12 8l6-8' fill='none' stroke='{gold}' stroke-width='.9'/>", 12, 8)
def waves_raw(cloth, g):
    gold, hl = GOLD[g]
    c = lambda cx, cy: "".join(f"<circle cx='{cx}' cy='{cy}' r='{r}' fill='{cloth}' stroke='{gold}' stroke-width='{.9 if r > 5 else .6}'/>" for r in (9.5, 6.5, 3.5))
    return raw(c(0, 5) + c(20, 5) + c(10, 10) + c(0, 15) + c(20, 15), 20, 10)
VINE = ("<path d='M15 0C27 15 3 30 15 45S27 75 15 90' stroke-width='1.600'/>"
        f"<path d='M21 9c4-5 8-5 8-5 0 5-3 8-8 5zM9 24C5 19 1 19 1 19c0 5 3 8 8 5zM9 39C5 34 2 34 2 34c0 5 3 8 7 5zM22 54c5-4 7-4 7-4 0 5-3 7-7 4zM8 69C4 65 2 65 2 65c0 5 2 8 6 5zM22 84c4-3 6-4 6-4 0 4-2 7-6 4z' {F}/>"
        "<path d='M15 15c6 0 9 4 7 7M15 60c-6 0-9 4-7 7' stroke-width='1'/><circle cx='22.500' cy='23' r='1.500' fill='currentColor' stroke='none'/><circle cx='7.500' cy='67.500' r='1.500' fill='currentColor' stroke='none'/>")
ROPE = ("<path d='M0 8L8 0M-1 1L1 -1M7 9L9 7' stroke-width='2.200'/>", 8, 8)

# ---- grains
def noise(freq, alpha, off, seed=3, oct=2, ch="0 0 0", size=96):
    return url(f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {size} {size}' width='{size}' height='{size}'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='{freq}' numOctaves='{oct}' seed='{seed}'/><feColorMatrix values='0 0 0 0 {ch.split()[0]} 0 0 0 0 {ch.split()[1]} 0 0 0 0 {ch.split()[2]} 0 0 0 {alpha} {off}'/></filter><rect width='{size}' height='{size}' filter='url(#n)'/></svg>")
GRAINS = {
 "sand": noise(".85", 1.9, -.58),
 "morocco": noise(".07 .1", 2.3, -.85, seed=7, oct=3),
 "calf": noise(".012 .02", 2.2, -.7, seed=11, oct=4),
 "vellum": noise(".008 .22", 1.5, -.55, seed=5, oct=3, ch=".35 .25 .1"),
}
RIB = "repeating-linear-gradient(0deg,rgba(0,0,0,.3) 0 1px,rgba(255,255,255,.09) 1px 2px,transparent 2px 3.4px)"
BEAD = "radial-gradient(circle at 50% 50%,rgba(255,255,255,.22) 0 .9px,rgba(0,0,0,.26) 1.2px,transparent 1.9px) 0 0/4px 4px"
DIAPER = "repeating-linear-gradient(45deg,rgba(0,0,0,.24) 0 1px,transparent 1px 5px),repeating-linear-gradient(-45deg,rgba(0,0,0,.24) 0 1px,transparent 1px 5px)"

# ---- title pieces: the shape (a clip-path, used twice: the gilt rim and the piece inside it)
def cartouche(r=8):
    """Ogee-ended panel: a bite of radius r taken out of each corner, as a polygon."""
    P = lambda x, y: f"calc({x}) calc({y})"
    pts = []
    for k in range(5):
        t = math.radians(90 - 22.5 * k); pts.append(P(f"0px + {r*math.cos(t):.2f}px", f"0px + {r*math.sin(t):.2f}px"))                         # top left, from the left edge to the top
    for k in range(5):
        t = math.radians(22.5 * k); pts.append(P(f"100% - {r*math.cos(t):.2f}px", f"0px + {r*math.sin(t):.2f}px"))                            # top right
    for k in range(5):
        t = math.radians(22.5 * k); pts.append(P(f"100% - {r*math.sin(t):.2f}px", f"100% - {r*math.cos(t):.2f}px"))                          # bottom right
    for k in range(5):
        t = math.radians(22.5 * k); pts.append(P(f"0px + {r*math.cos(t):.2f}px", f"100% - {r*math.sin(t):.2f}px"))                           # bottom left
    return "polygon(" + ",".join(pts) + ")"
SHAPES = {
 "tablet": "inset(0)",
 "round": "inset(0 round 9px)",
 "notch": "polygon(0 6px,6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px))",
 "point": "polygon(50% 0,100% 9px,100% calc(100% - 9px),50% 100%,0 calc(100% - 9px),0 9px)",
 "cartouche": cartouche(),
}
# a small ornament before and after the title, 14 x 8 (the title runs down the spine, so it is turned)
ENDS = {
 "diamond": f"<path d='M7 0l3 4-3 4-3-4z' {F}/><circle cx='1' cy='4' r='.9' {F}/><circle cx='13' cy='4' r='.9' {F}/>",
 "leaf": f"<path d='M7 1c3 0 5 1 6 3-3 2-5 3-6 3s-3-1-6-3c1-2 3-3 6-3z' stroke-width='.9'/><circle cx='7' cy='4' r='1' {F}/>",
 "dots": f"<circle cx='3' cy='4' r='1' {F}/><circle cx='7' cy='4' r='1.400' {F}/><circle cx='11' cy='4' r='1' {F}/>",
 "bar": f"<path d='M1 4h12M7 1.500v5' stroke-width='1.100'/><circle cx='7' cy='4' r='1.300' {F}/>",
}

# id: cloth, piece, gilt, grain, band, shape, rule (ruled tablet), centre, corner, allover (tile, size), roll, fill (onlay), full (a design for the whole spine), ends, head/foot share
DESIGNS = [
 dict(n="shaders", cloth="#244a73", piece="#0c1b30", g="y", grain="sand", band="fil", shape="cartouche", cs="wave", kc="dots", roll="wave", full="waves", ends="diamond", gt=.8, gb=1.6, pm=6, bwx=8),
 dict(n="rays", cloth="#6a1f26", piece="#2e0a0e", g="r", grain="rib", band="fil", shape="point", cs="sun", kc="fan", ao="rays", roll="tooth", ends="bar"),
 dict(n="arrays", cloth="#6d4326", piece="#173024", g="y", grain="calf", band="raised", shape="tablet", rule=1, cs="cell", md="#173024", mdsq=1, kc="loz", roll="cells", fill="cells", fc=("#7c2b2c", "#1f4a35", "#d9cfae"), ends="dots"),
 dict(n="cnns", cloth="#17505a", piece="#062a31", g="y", grain="morocco", band="fil", shape="notch", cs="window", kc="fret", ao="strap", roll="fret", ends="bar"),
 dict(n="tensors", cloth="#6b5a4c", piece="#17141f", g="p", grain="marble", band="fil", shape="tablet", rule=1, cs="lattice", md="#17141f", kc="dots", roll="bead", ends="dots", pm=3),
 dict(n="arena", cloth="#d9cfae", piece="#5c1f21", g="y", grain="vellum", band="raised", shape="round", rule=1, cs="flower", md="#5c1f21", kc="tendril", roll="leaf", vine=1, ends="leaf", pm=6, bwx=8),
 dict(n="s0", cloth="#59592e", piece="#222210", g="y", grain="sand", band="fil", shape="round", rule=1, cs="quatre", kc="tendril", roll="leaf", vine=1, ends="leaf", pm=6, bwx=8),
 dict(n="s1", cloth="#4b2b4b", piece="#2a1229", g="p", grain="rib", band="fil", shape="cartouche", cs="star", kc="star", ao="stars", roll="twist", ends="diamond"),
 dict(n="s2", cloth="#4b5560", piece="#1b2027", g="p", grain="bead", band="fil", shape="point", cs="anchor", kc="loz", roll="twist", full="rope", ends="bar", pm=9, bwx=12),
 dict(n="s3", cloth="#a0532d", piece="#46190a", g="y", grain="sand", band="fil", shape="notch", cs="rings", kc="fret", ao="strap", roll="fret", ends="diamond"),
 dict(n="s4", cloth="#1c1c20", piece="#33100f", g="y", grain="rib", band="fil", shape="tablet", rule=1, cs="dotlozenge", kc="dots", ao="pt", roll="dots", ends="dots"),
 dict(n="s5", cloth="#1d3258", piece="#5a1f22", g="y", grain="morocco", band="raised", shape="notch", cs="chev", md="#1d3258", kc="loz", roll="tooth", fill="chev", fc=("#8a2c30", "#d9cfae"), ends="diamond"),
 dict(n="s6", cloth="#7b4a22", piece="#18130d", g="y", grain="calf", band="raised", shape="round", rule=1, cs="shell", kc="fan", ao="fans", roll="twist", ends="leaf"),
 dict(n="s7", cloth="#2d5c46", piece="#0b281c", g="r", grain="diaper", band="fil", shape="cartouche", cs="lattice", kc="fret", ao="strap", roll="fret", ends="bar"),
]
SIZES = {"cs": (16, 24, 26, 30), "ks": (7, 9, 9, 10)}

def design_css():
    out, regs = [], {}
    def reg(key, val):
        regs.setdefault(key, val); return f"var(--{key})"
    for i, d in enumerate(DESIGNS):
        g, gold = d["g"], GOLD[d["g"]][0]
        v = {"cloth": d["cloth"], "piece": d["piece"], "gilt": f"var(--g-{g})", "gl": gold, "shape": SHAPES[d["shape"]]}
        v["ruleshadow"] = f"inset 0 0 0 2px {d['piece']},inset 0 0 0 3px rgba({','.join(str(int(gold[k:k+2], 16)) for k in (1, 3, 5))},.6)," if d.get("rule") else ""
        gr = d["grain"]
        v["grain"] = {"rib": RIB, "bead": BEAD, "diaper": DIAPER, "marble": 'url("./art/marble.webp") 50% 0/100% 100% no-repeat'}.get(gr) or reg("gr-" + gr, GRAINS.get(gr, ""))
        v["band"] = f"var(--b-{d['band']})"
        if d["band"] == "raised": v["x2"] = "block"
        if d.get("pm"): v["pm"] = f"{d['pm']}px"
        if d.get("bwx"): v["bwx"] = f"{d['bwx']}px"
        # the compartment: centre tool, a darker disc or an onlay (md) behind it, four corner pieces, an all-over small tool
        cs, kc, ao, rl, en = d.get("cs"), d.get("kc"), d.get("ao"), d["roll"], d["ends"]
        layers, only = [], []
        if cs:
            layers.append(f"{reg(f'c-{cs}-{g}', tile(CENTRE[cs], 28, 28, g))} 50% 50%/var(--cs) var(--cs) no-repeat")
            box = "50% 50%/calc(var(--cs)*1.35) calc(var(--cs)*1.35) no-repeat"
            if d.get("mdsq"): layers.append(f"linear-gradient({d['md']},{d['md']}) 50% 50%/var(--cs) var(--cs) no-repeat")   # a square onlay, for a square tool
            elif d.get("md"): layers.append(f"radial-gradient(circle,{d['md']} 0 52%,{gold} 54% 58%,transparent 60%) 50% 50%/calc(var(--cs)*1.12) calc(var(--cs)*1.12) no-repeat")   # a round onlay with a gilt rim: a shadow reads as a smudge on pale or many-coloured ground
            else: layers.append(f"radial-gradient(circle,rgba(0,0,0,.34) 0 52%,transparent 55%) {box}")
        if kc:
            for k, (pos, fl) in enumerate([("0 0", ""), ("100% 0", "x"), ("0 100%", "y"), ("100% 100%", "xy")]):
                layers.append(f"{reg(f'k-{kc}-{g}-{fl}', tile(CORNER[kc], 12, 12, g, fl))} {pos}/var(--ks) var(--ks) no-repeat")
        if ao:
            body, w, h = ALLOVER[ao]
            a = f"{reg(f'a-{ao}-{g}', tile(body, w, h, g))} 50% 0/{w}px {h}px"
            layers.append(a); only.append(a)
        v["cpb"] = ",".join(layers) or "none"; v["cpx"] = ",".join(only) or "none"
        v["roll"] = reg(f"r-{rl}-{g}", tile(ROLL[rl], 8, 6, g))
        v["end"] = reg(f"e-{en}-{g}", tile(ENDS[en], 14, 8, g))
        if d.get("fill") == "cells": v["fill"] = f"{reg('f-cells-' + str(i), mosaic_cells(d['fc'], g))} 50% 0/14px 14px"
        if d.get("fill") == "chev": v["fill"] = f"{reg('f-chev-' + str(i), mosaic_chev(d['fc'], g))} 50% 0/12px 8px"
        fl = []
        if d.get("full") == "waves": fl.append(f"{reg('p-waves', waves_raw(d['cloth'], g))} 50% 0/20px 10px repeat")
        if d.get("full") == "rope": fl.append(f"{reg('p-rope-' + g, tile(*ROPE, g))} 0 0/8px 8px repeat-y, {reg('p-rope-' + g, tile(*ROPE, g))} 100% 0/8px 8px repeat-y")
        if d.get("vine"): fl.append(f"{reg('p-vine-' + g, tile(VINE, 30, 90, g))} 50% 0/100% auto repeat-y")
        v["fl"] = ",".join(fl) or "none"
        if fl and d.get("full") == "waves": v["flg"] = "var(--grain)"   # the grain over the sea, as it is over the cloth
        gt, gb = d.get("gt", 1), d.get("gb", 1)
        v["gt"], v["gb"] = gt, gb
        out.append(f".shelf .d{i}{{" + ";".join(f"--{k}:{x}" for k, x in v.items() if x != "") + "}")
    reg_css = ".shelf{" + ";".join(f"--{k}:{x}" for k, x in regs.items()) + "}"
    return reg_css + "\n" + "\n".join(out)

def sizes_css():
    out = []
    for step in range(1, 11): out.append(f".shelf .h{step}{{--bh:{216 + 16 * step}px}}")
    for k, wd in enumerate((30, 42, 48, 58), 1): out.append(f".shelf .w{k}{{--bw0:{wd}px;--cs:{SIZES['cs'][k-1]}px;--ks:{SIZES['ks'][k-1]}px}}")
    return "\n".join(out)

HEAD = open(sys.argv[2]).read() if len(sys.argv) > 2 else ""
has = ",".join(f".shelf:has(:nth-child({i})>a:is(:hover,:focus-visible))>.foot>.tips>:nth-child({i})" for i in range(1, 61)) + "{display:block}"   # 60 = TIPS in lib/shelf.ts
css = HEAD.replace("/*DESIGNS*/", design_css()).replace("/*SIZES*/", sizes_css()).replace("/*HAS*/", has)
def rem(m):
    v = float(m.group(1))
    return m.group(0) if v <= 1.5 else (f"{v/16:.4g}".rstrip("0").rstrip(".") + "rem")
css = re.sub(r"(?<![\w.%-])(\d+(?:\.\d+)?)px", rem, css)   # the spine scales with the reader's text size
open(sys.argv[1], "w").write(css)
print(len(css), "bytes")
