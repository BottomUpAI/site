import json,sys
from PIL import Image
from proc2 import cut
MAN=json.load(open('../art/manifest.json'))
def go(n,full,ws,wl,q=60,maxh=None):
    im=cut(Image.open(f'raw/{n}.png').convert('RGBA'))
    im=im.resize((full,round(im.height*full/im.width)),Image.LANCZOS)
    if maxh and im.height>maxh: im=im.crop((0,0,full,maxh))
    im.save(f'cut/{n}.png')
    for tag,tw in (('s',ws),('l',wl)):
        im.resize((tw,round(im.height*tw/im.width)),Image.LANCZOS).save(f'../art/{n}-{tag}.webp','WEBP',quality=q,method=6,alpha_quality=80)
    MAN[n]=dict(w=im.width,h=im.height); print(n,im.size)
    return im
for a in sys.argv[1:]:
    exec(a)
json.dump(MAN,open('../art/manifest.json','w'))
