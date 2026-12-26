#!/usr/bin/python3
"""Writes src/styles/shelf.css, the shelf and its bindings, from shelf.tpl.css (the structure) and the designs below (a subject's
cloth or leather, grain, tool and gilt; lib/shelf.ts picks which).  Run from sites/notebooks:
  python3 scripts/bindings/gen_css.py src/styles/shelf.css scripts/bindings/shelf.tpl.css"""
import sys, urllib.parse

def svg(body, w=24, h=24, extra=""):
    s = f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' {extra}>{body}</svg>"
    return 'url("data:image/svg+xml,' + urllib.parse.quote(s, safe="/:=' ,.()-<>") .replace("<","%3C").replace(">","%3E") + '")'

K = "fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'"
# ---- tools (alpha masks, one square tile each: a binder's ornament, drawn once and stamped down the compartment)
TOOLS = {
 # a sine wave and its echo
 "wave": svg(f"<path {K} stroke-width='1.3' d='M1 8 C4 1 8 1 12 8 S20 15 23 8'/><path {K} stroke-width='.9' d='M1 17 C4 11 8 11 12 17 S20 23 23 17'/>"),
 # a fan of rays from a rising half-sun
 "fan": svg(f"<path fill='#000' d='M7 22a5 5 0 0 1 10 0z'/><g {K} stroke-width='1.1'><path d='M12 16V3M9 16.5L4 5M15 16.5l5-11.5M6.5 18L1.5 11M17.5 18l5-7'/></g>"),
 # a lozenge held in its cell
 "cell": svg(f"<rect x='4' y='4' width='16' height='16' {K} stroke-width='1'/><path fill='#000' d='M12 8l4 4-4 4-4-4z'/>".replace("%23","#"), extra=""),
 # a square-spiral fret: a window going round
 "fret": svg(f"<path {K} stroke-width='1.4' d='M3 21V3h18v18H8V8h8v8h-4v-3'/>"),
 # a trellis of crossing lines with a bead at each crossing
 "lattice": svg(f"<path {K} stroke-width='.9' d='M0 12L12 0l12 12-12 12zM12 0v24M0 12h24'/><circle cx='12' cy='12' r='2.2' fill='#000'/><circle cx='12' cy='0' r='1.6' fill='#000'/><circle cx='12' cy='24' r='1.6' fill='#000'/>"),
 # eight petals round a bead
 "rosette": svg(f"<g {K} stroke-width='1.1'><ellipse cx='12' cy='6.5' rx='2.2' ry='4'/><ellipse cx='12' cy='17.5' rx='2.2' ry='4'/><ellipse cx='6.5' cy='12' rx='4' ry='2.2'/><ellipse cx='17.5' cy='12' rx='4' ry='2.2'/></g><circle cx='12' cy='12' r='2' fill='#000'/>"),
 "quatrefoil": svg(f"<g fill='none' stroke='#000' stroke-width='1.1'><circle cx='12' cy='7' r='4.3'/><circle cx='12' cy='17' r='4.3'/><circle cx='7' cy='12' r='4.3'/><circle cx='17' cy='12' r='4.3'/></g>"),
 "star": svg(f"<path fill='#000' d='M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z'/><circle cx='12' cy='12' r='2' fill='#fff'/>".replace("#fff","#fff")),
 "anchor": svg(f"<g {K} stroke-width='1.3'><circle cx='12' cy='5' r='2.2'/><path d='M12 7.2V21M8 11h8M4 14c0 4 3.5 7 8 7s8-3 8-7'/></g>"),
 "rings": svg(f"<g fill='none' stroke='#000' stroke-width='1'><circle cx='12' cy='12' r='9'/><circle cx='12' cy='12' r='5.5'/></g><circle cx='12' cy='12' r='2' fill='#000'/>"),
 "chevrons": svg(f"<path {K} stroke-width='1.3' d='M2 9l10-6 10 6M2 17l10-6 10 6'/>"),
 "shell": svg(f"<g {K} stroke-width='1.1'><path d='M3 20a9 9 0 0 1 18 0zM12 20V11M7.5 20l2-8M16.5 20l-2-8'/></g>"),
 "dots": svg("<circle cx='12' cy='6' r='2.6' fill='#000'/><circle cx='6' cy='16' r='2.6' fill='#000'/><circle cx='18' cy='16' r='2.6' fill='#000'/>"),
 "none": "none",
}

# ---- grains
def noise(freq, alpha, off, seed=3, oct=2, ch="0 0 0", size=96):
    return svg(f"<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='{freq}' numOctaves='{oct}' seed='{seed}'/><feColorMatrix values='0 0 0 0 {ch.split()[0]} 0 0 0 0 {ch.split()[1]} 0 0 0 0 {ch.split()[2]} 0 0 0 {alpha} {off}'/></filter><rect width='{size}' height='{size}' filter='url(#n)'/>", size, size, f"width='{size}' height='{size}'")

GRAINS = {
 "sand": noise(".85", 1.1, -.32),                                   # fine sand-grain cloth
 "morocco": noise(".05 .08", 1.5, -.55, seed=7, oct=3),                  # pebbled morocco
 "calf": noise(".012 .02", 1.6, -.5, seed=11, oct=4),                  # calf's mottled smoothness
 "vellum": noise(".008 .22", 1.0, -.38, seed=5, oct=3, ch=".35 .25 .1"), # vellum's long veining
}
RIB = "repeating-linear-gradient(0deg,rgba(0,0,0,.20) 0 1px,rgba(255,255,255,.05) 1px 2px,transparent 2px 3.4px)"
BEAD = "radial-gradient(circle at 50% 50%,rgba(255,255,255,.17) 0 .9px,rgba(0,0,0,.18) 1.2px,transparent 1.9px) 0 0/4px 4px"
DIAPER = "repeating-linear-gradient(45deg,rgba(0,0,0,.16) 0 1px,transparent 1px 5px),repeating-linear-gradient(-45deg,rgba(0,0,0,.16) 0 1px,transparent 1px 5px)"

DESIGNS = [
 # id, name: cloth, piece, gilt, tool, grain, band style
 dict(n="shaders", cloth="#27425f", piece="rgba(6,12,24,.30)", gilt="y", tool="wave", grain=f"{GRAINS['sand']}", band="fil"),
 dict(n="rays", cloth="#5e2024", piece="rgba(20,4,6,.28)", gilt="r", tool="fan", grain=RIB, band="fil"),
 dict(n="arrays", cloth="#6d4326", piece="#173024", gilt="y", tool="cell", grain=GRAINS["calf"], band="raised"),
 dict(n="cnns", cloth="#1b4a3f", piece="rgba(2,14,10,.34)", gilt="y", tool="fret", grain=GRAINS["morocco"], band="fil"),
 dict(n="tensors", cloth="#6b5a4c", piece="#17141f", gilt="p", tool="lattice", grain='url("./art/marble.webp") 50% 0/100% 100% no-repeat', band="fil", onlay=1, pm='7px'),
 dict(n="arena", cloth="#d9cfae", piece="#5c1f21", gilt="y", tool="rosette", grain=GRAINS["vellum"], band="raised"),
 dict(n="s0", cloth="#59592e", piece="rgba(8,8,0,.3)", gilt="y", tool="quatrefoil", grain=GRAINS["sand"], band="fil"),
 dict(n="s1", cloth="#4b2b4b", piece="rgba(16,6,18,.32)", gilt="p", tool="star", grain=RIB, band="fil"),
 dict(n="s2", cloth="#4b5560", piece="rgba(6,10,14,.3)", gilt="p", tool="anchor", grain=BEAD, band="fil"),
 dict(n="s3", cloth="#a0532d", piece="rgba(24,8,2,.3)", gilt="y", tool="rings", grain=GRAINS["sand"], band="fil"),
 dict(n="s4", cloth="#1c1c20", piece="#4a1a1d", gilt="y", tool="dots", grain=RIB, band="fil"),
 dict(n="s5", cloth="#1d3258", piece="#5a1f22", gilt="y", tool="chevrons", grain=GRAINS["morocco"], band="raised"),
 dict(n="s6", cloth="#7b4a22", piece="#18130d", gilt="y", tool="shell", grain=GRAINS["calf"], band="raised"),
 dict(n="s7", cloth="#2d5c46", piece="rgba(2,16,10,.34)", gilt="r", tool="lattice", grain=DIAPER, band="fil"),
]

def design_css():
    out = []
    used_t = sorted({d["tool"] for d in DESIGNS if d["tool"] != "none"})
    out.append(".shelf{" + ";".join(f"--t-{t}:{TOOLS[t]}" for t in used_t) + "}")
    gr = {}
    for d in DESIGNS:
        if d["grain"].startswith("url(") and "art/" not in d["grain"]:
            gr.setdefault(d["grain"], f"--gr{len(gr)}")
    out.append(".shelf{" + ";".join(f"{v}:{k}" for k, v in gr.items()) + "}")
    for i, d in enumerate(DESIGNS):
        out.append(f".shelf .d{i}{{--cloth:{d['cloth']};--piece:{d['piece']};--gilt:var(--g-{d['gilt']});--tool:var(--t-{d['tool']});--grain:{('var('+gr[d['grain']]+')') if d['grain'] in gr else d['grain']};--band:var(--b-{d['band']}){';--x2:block' if d['band']=='raised' else ''}{';--pm:'+d['pm'] if d.get('pm') else ''}{';--onlay:linear-gradient(var(--piece),var(--piece)) 50% 50%/76% 100% no-repeat' if d.get('onlay') else ''}}}")
    return "\n".join(out)

HEAD = open(sys.argv[2]).read() if len(sys.argv) > 2 else ""
has = ",".join(f".shelf:has(li:nth-child({i}) a:is(:hover,:focus-visible)) .tips>:nth-child({i})" for i in range(1, 41)) + "{display:block}"
css = HEAD.replace("/*DESIGNS*/", design_css()).replace("/*HAS*/", has)
import re
def rem(m):
    v = float(m.group(1))
    return m.group(0) if v <= 1.5 else (f"{v/16:.4g}".rstrip("0").rstrip(".") + "rem")
css = re.sub(r"(?<![\w.%-])(\d+(?:\.\d+)?)px", rem, css)   # the spine scales with the reader's text size
open(sys.argv[1], "w").write(css)
print(len(css), "bytes")
