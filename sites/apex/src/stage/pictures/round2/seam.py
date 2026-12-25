import math
from PIL import Image, ImageChops
def roll(im,dx,dy):
    return ImageChops.offset(im,dx,dy)
def fix(im):
    im=im.convert('RGB'); w,h=im.size
    mx=Image.new('L',(w,1)); mx.putdata([int(255*math.sin(math.pi*x/w)**2) for x in range(w)])
    my=Image.new('L',(1,h)); my.putdata([int(255*math.sin(math.pi*y/h)**2) for y in range(h)])
    im=Image.composite(im,roll(im,w//2,0),mx.resize((w,h)))
    return Image.composite(im,roll(im,0,h//2),my.resize((w,h)))
for n in ['plywood','cream-board']:
    for t in 'sl':
        p=f'../art/{n}-{t}.webp'; im=Image.open(p)
        fix(im).save(p,'WEBP',quality=60,method=6)
    im=Image.open(f'../art/{n}-l.webp').convert('RGB'); W=im.width
    s=Image.new('RGB',(W*3,W*3))
    for i in range(3):
        for j in range(3): s.paste(im,(i*W,j*W))
    s.save(f'/tmp/stage-art-sheets/tile-after-{n}.png')
