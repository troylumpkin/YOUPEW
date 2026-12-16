"""Build atlas_hd.webp: the HD mode's 2048px atlas (8x8 tiles of 256px) from atlas.png.

Most tiles are atlas.png upscaled. Ground and building tiles are replaced by CC0 photo textures from
OpenGameArt, colour-matched to the old tile so the game's tints still read right:
  50 Free Textures 5 (Nobiax, CC0)  https://opengameart.org/content/50-free-textures-5-with-normalmaps
  Seamless Textures (CC0)           https://opengameart.org/content/seamless-textures
Usage: python3 tools/atlas_hd.py <dir with 50_free_textures_5/ and seamlessTextures/> [out]
"""
import sys,os
from PIL import Image,ImageFilter,ImageStat,ImageChops
src=sys.argv[1];out=sys.argv[2] if len(sys.argv)>2 else 'atlas_hd.webp'
here=os.path.dirname(os.path.abspath(__file__));A=Image.open(os.path.join(here,'..','atlas.png')).convert('RGBA')
T=128;N=256;HD=Image.new('RGBA',(N*8,N*8))
def tile(i):return A.crop(((i%8)*T,(i//8)*T,(i%8)*T+T,(i//8)*T+T))
def photo(p,rot=0):
    im=Image.open(os.path.join(src,p)).convert('RGB')
    w,h=im.size;s=min(w,h);im=im.crop((0,0,s,s))   # seamless sources: a square from the corner keeps the wrap
    if rot:im=im.rotate(rot,expand=True)
    return im.resize((N,N),Image.LANCZOS)
def mean(im):return ImageStat.Stat(im.convert('RGB')).mean
def match(ph,old,k=.8):
    """scale each channel so the photo's average colour lands near the old tile's"""
    m0,m1=mean(old),mean(ph);f=[(1-k)+k*(a/max(b,1)) for a,b in zip(m0,m1)]
    r,g,b=ph.split();return Image.merge('RGB',[c.point(lambda v,ff=ff:min(255,int(v*ff))) for c,ff in zip((r,g,b),f)])
def detail(old,ph,k=.7):
    """keep the old tile's colours and design, add the photo's fine light and dark"""
    up=old.resize((N,N),Image.BICUBIC).convert('RGB');L=ph.convert('L');m=ImageStat.Stat(L).mean[0]
    d=L.point(lambda v:int(max(0,min(255,128+(v-m)*k))));d=Image.merge('RGB',(d,d,d))
    return ImageChops.overlay(up,d) if hasattr(ImageChops,'overlay') else up
NF='50_free_textures_5/';SM='seamlessTextures/seamlessTextures/'
REPL={0:(SM+'100_1411_seamless.JPG',0,.85),1:(NF+'218.jpg',0,.8),2:(NF+'244.jpg',0,1.),4:(NF+'215.jpg',0,.8),13:(NF+'203.jpg',0,.8),17:(NF+'236.jpg',0,.9),
      60:(SM+'100_1180_seamless.JPG',0,.7),61:(SM+'100_1395_seamless.JPG',0,.75),62:(SM+'100_1377_seamless.JPG',0,.8)}
DET={8:(NF+'205.jpg',90),11:(NF+'205.jpg',90),12:(NF+'221.jpg',0),16:(NF+'240.jpg',0),5:(NF+'218.jpg',0),15:(NF+'250.jpg',0),33:(NF+'226.jpg',0),19:(NF+'207.jpg',0),52:(NF+'216.jpg',0)}
for i in range(64):
    old=tile(i);x,y=(i%8)*N,(i//8)*N
    if i in REPL:
        p,r,k=REPL[i];im=match(photo(p,r),old,k).convert('RGBA')
    elif i==3:   # asphalt with the painted yellow line laid back on top
        base=match(photo(SM+'100_1411_seamless.JPG'),tile(0),.85).convert('RGBA');up=old.resize((N,N),Image.BICUBIC)
        m=up.convert('RGB').split();mask=ImageChops.subtract(m[0],m[2]).point(lambda v:255 if v>60 else 0).filter(ImageFilter.GaussianBlur(1.2))
        im=Image.composite(up,base,mask)
    elif i in DET:
        p,r=DET[i];im=detail(old,photo(p,r)).convert('RGBA');im.putalpha(old.resize((N,N),Image.BICUBIC).split()[3])
    else:
        im=old.resize((N,N),Image.LANCZOS)
    HD.paste(im,(x,y))
HD.save(out,'WEBP',quality=86,method=6);print(out,os.path.getsize(out))
