#!/usr/bin/env python3
"""stack.py BEFORE_DIR AFTER_DIR OUT.png [cap]: every page, before | after side by side, pages stacked, each capped at `cap` px."""
import sys, os
from PIL import Image, ImageDraw
b, a, out = sys.argv[1:4]; cap = int(sys.argv[4]) if len(sys.argv) > 4 else 2400
order = ["home","builds","learning","learning-subject","timeline","council","about","akmon","rook","postern","tickwright","blog","blog-day","blog-post","wiki","wiki-page","notebooks","notebook"]
rows = []
for n in order:
    ib, ia = Image.open(f"{b}/{n}.png").convert("RGB"), Image.open(f"{a}/{n}.png").convert("RGB")
    h = min(cap, max(ib.height, ia.height)); r = Image.new("RGB", (ib.width + ia.width + 20, h + 34), "#555")
    d = ImageDraw.Draw(r); d.text((8, 10), f"{n}  -  before", fill="white"); d.text((ib.width + 28, 10), f"{n}  -  after" + ("  (cut at %d px)" % cap if max(ib.height, ia.height) > cap else ""), fill="white")
    r.paste(ib.crop((0, 0, ib.width, min(cap, ib.height))), (0, 34)); r.paste(ia.crop((0, 0, ia.width, min(cap, ia.height))), (ib.width + 20, 34)); rows.append(r)
sheet = Image.new("RGB", (rows[0].width, sum(r.height for r in rows) + 10 * len(rows)), "#222"); y = 0
for r in rows: sheet.paste(r, (0, y)); y += r.height + 10
sheet.save(out); print(out, sheet.size)
