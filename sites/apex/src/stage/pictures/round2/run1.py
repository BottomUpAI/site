from PIL import Image
import json
from proc2 import flat
H=dict(zip("swell-far-a swell-far-b calm-strip surf-line chop-a chop-b chop-c swell-ship foam-low".split(),[220,260,190,110,300,300,340,300,150]))
MAN=json.load(open('art/manifest.json')) if False else json.load(open('../art/manifest.json'))
for n,h in H.items():
    im,col=flat(n,h); im.save(f'cut/{n}.png')
    for tag,tw in (('s',760),('l',1500)):
        r=im.resize((tw,round(im.height*tw/im.width)),Image.LANCZOS) if False else im.resize((tw,round(im.height*tw/im.width)))
        r.save(f'../art/{n}-{tag}.webp','WEBP',quality=58,method=6,alpha_quality=80)
    MAN[n]=dict(w=im.width,h=im.height,bottom=col); print(n,im.size,col)
json.dump(MAN,open('../art/manifest.json','w'))
