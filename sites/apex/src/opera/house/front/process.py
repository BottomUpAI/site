#!/usr/bin/python3 -I
"""process.py RAWDIR: the front of the house. Each painted board is cut to its box, reduced, and tinted for its depth (far = cool and hazy, near = dark),
the lit parts (windows, flames, the door) kept warm. Run once; the .webp files are what the page uses. Needs Pillow."""
import sys, os
from PIL import Image, ImageChops, ImageDraw, ImageFilter
RAW = sys.argv[1]; OUT = os.path.dirname(os.path.abspath(__file__))
STOCK = os.path.join(OUT, '..', '..', '..', 'stage', 'art')
def load(p):
    im = Image.open(p).convert('RGBA'); box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox(); return im.crop(box) if box else im
def fit(im, w): return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
def tint(im, rgb, keep_glow=True, lift=0):
    a = im.getchannel('A'); base = im.convert('RGB'); t = ImageChops.multiply(base, Image.new('RGB', im.size, rgb))
    if lift: t = ImageChops.add(t, Image.new('RGB', im.size, (lift, lift, lift)))
    if keep_glow:  # warm light stays warm: bright yellow-orange pixels are put back
        r, g, b = base.split(); m = ImageChops.multiply(ImageChops.multiply(r.point(lambda v: 255 if v > 205 else 0), g.point(lambda v: 255 if v > 150 else 0)), b.point(lambda v: 255 if v < 150 else 0))
        m = m.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(2)); t = Image.composite(base, t, m)
    t = t.convert('RGBA'); t.putalpha(a); return t
def fade_edges(im, f):  # alpha ramps to 0 over the outer fraction f of the width: a far board that ends in haze
    a = im.getchannel('A'); w, h = im.size; k = int(w * f)
    ramp = Image.new('L', (w, 1)); ramp.putdata([min(255, int(255 * min(x, w - 1 - x) / k)) for x in range(w)]); ramp = ramp.resize((w, h))
    im.putalpha(ImageChops.multiply(a, ramp)); return im
def loop(im):  # the board and its mirror, so the strip repeats without a seam (the two ends meet as mirror images) and half as often
    out = Image.new('RGBA', (im.width * 2, im.height)); out.paste(im, (0, 0)); out.paste(im.transpose(Image.FLIP_LEFT_RIGHT), (im.width, 0)); return out
def save(im, name, q=80): im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6); print(name, im.size, os.path.getsize(os.path.join(OUT, name + '.webp')))
save(tint(fit(load(f'{RAW}/facade.png'), 1100), (150, 168, 215)), 'facade', 68)
save(tint(fit(load(f'{RAW}/lamp.png'), 220), (235, 225, 215), lift=0), 'lamp', 70)
save(tint(fit(load(f'{RAW}/hoarding.png'), 900), (190, 185, 200)), 'hoarding', 66)
q = load(f'{RAW}/quay.png'); q = q.crop((int(q.width * .02), 0, int(q.width * .98), q.height))  # the painted ends are cut off: the strip repeats
save(tint(fit(q, 1100), (105, 112, 150)), 'quay', 64)
def lit_town(im):
    """evening: the lighthouse lantern burns and some windows are lit (dark small gaps between bright wall, every third one by a fixed rule), drawn before the board is tinted"""
    px = im.load(); w, h = im.size; lum = lambda p: (p[0] * 3 + p[1] * 6 + p[2]) // 10
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0)); gp = glow.load(); seen = set()
    for y in range(8, h - 8):
        for x in range(8, w - 8):
            p = px[x, y]
            if p[3] < 250 or lum(p) > 80: continue
            if lum(px[x - 7, y]) > 120 and lum(px[x + 7, y]) > 120 and lum(px[x, y - 7]) > 105 and (y > 245 or 985 < x < 1070) and y < 440:
                k = (x // 9, y // 9)
                if k in seen: continue
                seen.add(k)
                if (k[0] * 7 + k[1] * 3) % 3 == 0:
                    for dy in range(-3, 4):
                        for dx in range(-2, 3): gp[x + dx, y + dy] = (255, 200, 110, 255)
    glow = glow.filter(ImageFilter.GaussianBlur(0.8)); im = Image.alpha_composite(im, glow)
    lamp = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(lamp)
    for r, a in ((44, 30), (28, 60), (15, 110), (7, 255)): d.ellipse((115 - r, 232 - r, 115 + r, 232 + r), fill=(255, 205, 120, a))
    return Image.alpha_composite(im, lamp.filter(ImageFilter.GaussianBlur(7)))
save(fade_edges(tint(lit_town(fit(load(f'{STOCK}/coast-day-l.webp'), 1300)), (70, 88, 150), keep_glow=True), .08), 'town', 70)
save(tint(fit(load(f'{STOCK}/ship-l.webp'), 560), (50, 62, 100), keep_glow=False), 'ship', 70)
save(loop(tint(fit(load(f'{STOCK}/swell-far-a-l.webp'), 1100), (80, 100, 160), keep_glow=False)), 'swell', 66)
save(loop(tint(fit(load(f'{STOCK}/chop-b-l.webp'), 1100), (62, 80, 135), keep_glow=False)), 'chop', 66)
save(tint(fit(load(f'{STOCK}/moon-l.webp'), 200), (215, 210, 200), keep_glow=False), 'moon', 70)
sky = Image.open(f'{STOCK}/sky-dusk-l.webp').convert('RGB'); save(tint(sky.convert('RGBA'), (150, 140, 190), keep_glow=False).convert('RGB'), 'sky', 70)
