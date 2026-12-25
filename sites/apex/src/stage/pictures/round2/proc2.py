import sys, json, re
from PIL import Image, ImageFilter
src=open('process.py').read()
# reuse islands() and cut()
ns={'Image':Image,'ImageFilter':ImageFilter,'deque':__import__('collections').deque}
exec(src[src.index('def islands'):src.index('def wave')], ns)
cut=ns['cut']
def flat(n, th, tw=1536):
    im=Image.open(f'raw/{n}.png').convert('RGBA'); im=cut(im)
    im=im.resize((tw, round(im.height*tw/im.width)), Image.LANCZOS)
    im=im.crop((0,0,tw,min(th,im.height))); rgb=im.convert('RGB'); w,h=rgb.size
    row=rgb.crop((0,h-12,w,h)).resize((1,1),Image.BOX).getpixel((0,0)); k=int(h*0.22)
    for y in range(k):
        t=y/k; band=rgb.crop((0,h-k+y,w,h-k+y+1)); rgb.paste(Image.blend(band,Image.new('RGB',band.size,row),t*t),(0,h-k+y))
    out=rgb.convert('RGBA'); out.putalpha(im.getchannel('A')); return out,'#%02x%02x%02x'%row
