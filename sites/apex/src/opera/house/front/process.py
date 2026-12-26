#!/usr/bin/python3 -I
"""process.py RAWDIR: the front of the house. Each painted board is cut to its box, reduced, and tinted for its depth (far = cool and hazy, near = dark),
the lit parts (windows, flames, the door) kept warm. Run once; the .webp files are what the page uses. Needs Pillow."""
import sys, os
from PIL import Image, ImageChops, ImageFilter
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
def save(im, name, q=80): im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=q, method=6); print(name, im.size, os.path.getsize(os.path.join(OUT, name + '.webp')))
save(tint(fit(load(f'{RAW}/facade.png'), 1200), (150, 168, 215)), 'facade')
save(tint(fit(load(f'{RAW}/lamp.png'), 300), (235, 225, 215), lift=0), 'lamp')
save(tint(fit(load(f'{RAW}/hoarding.png'), 1100), (190, 185, 200)), 'hoarding')
q = load(f'{RAW}/quay.png'); q = q.crop((int(q.width * .02), 0, int(q.width * .98), q.height))  # the painted ends are cut off: the strip repeats
save(tint(fit(q, 1400), (105, 112, 150)), 'quay')
save(fade_edges(tint(fit(load(f'{STOCK}/coast-day-l.webp'), 1300), (70, 88, 150), keep_glow=False), .08), 'town', 70)
save(tint(fit(load(f'{STOCK}/ship-l.webp'), 560), (50, 62, 100), keep_glow=False), 'ship', 70)
save(tint(fit(load(f'{STOCK}/swell-far-a-l.webp'), 1500), (80, 100, 160), keep_glow=False), 'swell', 70)
save(tint(fit(load(f'{STOCK}/chop-b-l.webp'), 1500), (62, 80, 135), keep_glow=False), 'chop', 70)
save(tint(fit(load(f'{STOCK}/moon-l.webp'), 200), (215, 210, 200), keep_glow=False), 'moon', 70)
sky = Image.open(f'{STOCK}/sky-dusk-l.webp').convert('RGB'); save(tint(sky.convert('RGBA'), (150, 140, 190), keep_glow=False).convert('RGB'), 'sky', 70)
im = Image.open(f'{RAW}/foyer.png').convert('RGB'); save(im.resize((900, 900), Image.LANCZOS), 'foyer', 78)
