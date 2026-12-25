#!/usr/bin/env python3
"""pair.py BEFORE_DIR AFTER_DIR OUT.png [page,page...] : before | after, per page, side by side, one tall picture."""
import sys, os
from PIL import Image, ImageDraw
b, a, out = sys.argv[1:4]
names = sys.argv[4].split(",") if len(sys.argv) > 4 else sorted(f[:-4] for f in os.listdir(a) if f.endswith(".png"))
cols = []
for n in names:
    ib, ia = Image.open(f"{b}/{n}.png").convert("RGB"), Image.open(f"{a}/{n}.png").convert("RGB")
    h = max(ib.height, ia.height) + 30
    c = Image.new("RGB", (ib.width + ia.width + 30, h), "#888")
    d = ImageDraw.Draw(c); d.text((6, 8), f"{n}: before", fill="white"); d.text((ib.width + 36, 8), f"{n}: after", fill="white")
    c.paste(ib, (0, 30)); c.paste(ia, (ib.width + 30, 30)); cols.append(c)
W = sum(c.width for c in cols) + 20 * (len(cols) - 1)
sheet = Image.new("RGB", (W, max(c.height for c in cols)), "#444")
x = 0
for c in cols: sheet.paste(c, (x, 0)); x += c.width + 20
sheet.save(out); print(out, sheet.size)
