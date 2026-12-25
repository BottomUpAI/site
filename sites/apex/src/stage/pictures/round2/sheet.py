import sys
from PIL import Image
names=sys.argv[2:]; out=sys.argv[1]
W=1000
rows=[]
for n in names:
    im=Image.open(f'raw/{n}.png').convert('RGBA'); bb=im.getchannel('A').point(lambda v:255 if v>110 else 0).getbbox()
    if bb: im=im.crop(bb)
    s=min(W/im.width, 480/im.height); im=im.resize((max(1,int(im.width*s)),max(1,int(im.height*s))))
    print(n,bb)
    rows.append(im)
H=sum(r.height+10 for r in rows)
sh=Image.new('RGBA',(W*2+10,H),(0,0,0,255)); y=0
l=Image.new('RGBA',(W,H),(236,230,214,255)); d=Image.new('RGBA',(W,H),(18,26,38,255))
for r in rows:
    l.alpha_composite(r,(0,y)); d.alpha_composite(r,(0,y)); y+=r.height+10
sh.paste(l,(0,0)); sh.paste(d,(W+10,0)); sh.save(out)
