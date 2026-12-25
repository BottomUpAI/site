#!/usr/bin/python3
"""process.py [names...] : raw/NAME.png -> ../art/NAME-s.webp and NAME-l.webp (+ cut/NAME.png full-res clean), appends manifest.json.
Cut-outs: alpha cleaned (stray islands removed, 1px eroded, softened), trimmed to the painted area. Waves: lower part blended to one flat colour."""
import sys, os, json
from PIL import Image, ImageFilter
from collections import deque
os.makedirs('../art', exist_ok=True); os.makedirs('cut', exist_ok=True)
# name: (kind, small width, large width, webp quality)
CFG = json.load(open('assets.json'))
MAN = json.load(open('../art/manifest.json')) if os.path.exists('../art/manifest.json') else {}

def islands(mask, min_frac=0.004):
    """mask: L image 0/255. Remove connected blobs smaller than min_frac of the largest."""
    w, h = mask.size; s = 4; sm = mask.resize((w // s, h // s), Image.NEAREST); W, H = sm.size; px = sm.load()
    seen = [[0] * W for _ in range(H)]; comps = []
    for y in range(H):
        for x in range(W):
            if px[x, y] > 127 and not seen[y][x]:
                q = deque([(x, y)]); seen[y][x] = 1; cells = []
                while q:
                    cx, cy = q.popleft(); cells.append((cx, cy))
                    for nx, ny in ((cx+1,cy),(cx-1,cy),(cx,cy+1),(cx,cy-1)):
                        if 0 <= nx < W and 0 <= ny < H and px[nx, ny] > 127 and not seen[ny][nx]: seen[ny][nx] = 1; q.append((nx, ny))
                comps.append(cells)
    if not comps: return mask
    big = max(len(c) for c in comps); keep = Image.new('L', (W, H), 0); kp = keep.load()
    for c in comps:
        if len(c) >= big * min_frac:
            for x, y in c: kp[x, y] = 255
    keep = keep.filter(ImageFilter.MaxFilter(5)).resize((w, h), Image.NEAREST)  # dilate a little so edges survive
    out = Image.new('L', (w, h), 0); out.paste(mask, mask=keep); return out

def cut(im):
    a = im.getchannel('A'); m = a.point(lambda v: 255 if v >= 110 else 0)
    m = islands(m)
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.9)).point(lambda v: 0 if v < 40 else min(255, int((v - 40) * 255 / 175)))
    im = im.convert('RGB').convert('RGBA'); im.putalpha(m)
    return im.crop(m.point(lambda v: 255 if v > 20 else 0).getbbox())

def wave(im, keep=0.62):
    im = im.convert('RGBA'); a = im.getchannel('A'); w, h = im.size
    im = cut(im)  # trims top empty rows; left/right are sawn cuts
    w, h = im.size; ch = int(h * keep) if h > 600 else h; im = im.crop((0, 0, w, ch)); rgb = im.convert('RGB')
    row = rgb.crop((0, ch - 12, w, ch)).resize((1, 1), Image.BOX).getpixel((0, 0)); n = int(ch * 0.22)
    for y in range(n):  # fade the last rows to the flat colour
        t = y / n; band = rgb.crop((0, ch - n + y, w, ch - n + y + 1)); flat = Image.new('RGB', band.size, row); rgb.paste(Image.blend(band, flat, t * t), (0, ch - n + y))
    out = rgb.convert('RGBA'); out.putalpha(im.getchannel('A').crop((0, 0, w, ch)).point(lambda v: v)); return out, '#%02x%02x%02x' % row

names = sys.argv[1:] or list(CFG)
for n in names:
    kind, ws, wl, q = CFG[n]; im = Image.open(f'raw/{n}.png').convert('RGBA'); extra = {}
    if kind == 'cut': im = cut(im)
    elif kind == 'wave': im, col = wave(im); extra['bottom'] = col
    elif kind == 'sky':  # painted as an arched flat on white: take the inside of the board
        im = im.convert('RGB'); bb = im.point(lambda v: 255 if v < 238 else 0).convert('L').getbbox(); im = im.crop(bb); w, h = im.size; im = im.crop((int(w * .12), int(h * .24), int(w * .88), int(h * .9)))
    elif kind == 'tile': im = im.convert('RGB').crop((100,100,924,924))
    else: im = im.convert('RGB')
    im.save(f'cut/{n}.png')
    for tag, tw in (('s', ws), ('l', wl)):
        r = im.resize((tw, max(1, round(im.height * tw / im.width))), Image.LANCZOS)
        r.save(f'../art/{n}-{tag}.webp', 'WEBP', quality=q, method=6, alpha_quality=80)
    MAN[n] = dict(w=im.width, h=im.height, **extra); print(n, im.size, kind)
json.dump(MAN, open('../art/manifest.json', 'w'))
