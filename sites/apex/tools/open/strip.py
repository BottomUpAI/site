# usage: python3 -I strip.py <cap-prefix> <out.png> [--label|--blind] [--crop 600] [--scale 0.5] [--cols 6] [--upto 8000]
import sys, json, glob, os
from PIL import Image, ImageDraw
a = sys.argv[1:]; pre, out = a[0], a[1]
opt = lambda k, d: a[a.index(k) + 1] if k in a else d
BASE = int(opt("--base", 390)); crop = int(opt("--crop", 600)); sc = float(opt("--scale", 0.5)); cols = int(opt("--cols", 6)); upto = int(opt("--upto", 8000)); blind = "--blind" in a
files = sorted(f for f in glob.glob(pre + "-f*.jpg") if int(f.rsplit("-f", 1)[1][:-4]) <= upto)
ims = []
for f in files:
    im = Image.open(f).convert("RGB"); w = im.width; px = w / BASE
    im = im.crop((0, 0, w, int(crop * px))); im = im.resize((int(BASE * sc), int(crop * sc)), Image.LANCZOS)
    ims.append((int(f.rsplit("-f", 1)[1][:-4]), im))
W, H = ims[0][1].size; rows = (len(ims) + cols - 1) // cols; g = 6; lab = 0 if blind else 16
sheet = Image.new("RGB", (cols * (W + g) + g, rows * (H + lab + g) + g), (30, 30, 30)); d = ImageDraw.Draw(sheet)
for i, (t, im) in enumerate(ims):
    x = g + (i % cols) * (W + g); y = g + (i // cols) * (H + lab + g)
    sheet.paste(im, (x, y + lab))
    if not blind: d.text((x + 2, y + 2), f"{t/1000:.1f} s", fill=(255, 255, 255))
sheet.save(out)
print(out, sheet.size)
