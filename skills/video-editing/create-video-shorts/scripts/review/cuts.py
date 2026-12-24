"""Every picture cut and take join of a finished short, 9 frames each, on one sheet -> chk/<sk>_cuts.png. LOOK at it: a face from another take for
a few frames before a cut, a flash or a half-drawn graphic shows here and in no scan.   usage (from W): python scripts/review/cuts.py s1"""
import subprocess,sys,json,numpy as np
from PIL import Image,ImageDraw
sk=sys.argv[1]; c=json.load(open('cut.json',encoding='utf-8'))[sk]; f=f'{sk}/final_video.mp4'
ts=sorted({round(r['T0'],3) for r in c['runs'][1:]}|{round(p['pic0'],3) for p in c['pieces'][1:]})
def fr(n,k,w=126,h=224):
    r=subprocess.run(['ffmpeg','-v','error','-ss',f'{max(0,(n-0.5)/60):.5f}','-i',f,'-frames:v',str(k),'-vf',f'scale={w}:{h}','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(r,np.uint8).reshape(-1,h,w,3)
from concurrent.futures import ThreadPoolExecutor
V=list(ThreadPoolExecutor(6).map(lambda t:fr(round(t*60)-5,9),ts)); cols=2; R=(len(ts)+1)//2
S=Image.new('RGB',(cols*(9*128+16),R*242),(60,0,0)); d=ImageDraw.Draw(S)
for i,(t,v) in enumerate(zip(ts,V)):
    x0=(i%2)*(9*128+16); y=(i//2)*242
    for k,x in enumerate(v): S.paste(Image.fromarray(x),(x0+k*128,y+16)); d.text((x0+k*128+3,y+2),f'{t:.2f} {k-5:+d}',fill='yellow')
S.save(f'chk/{sk}_cuts.png'); print(sk,S.size,len(ts),'cuts')
