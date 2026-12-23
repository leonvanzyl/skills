import pymupdf as fitz, numpy as np, json, math, sys, subprocess
from score import FACE, SURF
from solve import ARKIT, SIDE, Camera
from functools import lru_cache
paper='#F6F5EF'; white='#FFFFFF'; dark='#172C38'; gray='#536874'; soft='#9AAEB2'; grid='#DDE5E3'; sea='#007D78'; rust='#C64F28'; plum='#7952A2'; rose='#C75275'; gold='#CF8B27'; mint='#DDF0E9'; ice='#EFF4F2'; pale='#F8E4D8'; lilac='#EAE4F4'; light='#F6F8F8'
fonts=['helv','hebo','cour','cobo']
@lru_cache(None)
def color(x):return tuple(int(x[i:i+2],16)/255 for i in (1,3,5)) if x else None
def pair(pt):return [round(float(x),2) for x in pt]
class Board:
 def __init__(self,w=1440,h=900,bg=paper):
  self.w,self.h=w,h
  self.cmd=[]
  self.rect(0,0,w,h,bg)
 def rect(self,x,y,w,h,c):
  self.cmd.append(['r',*pair((x,y)),*pair((w,h)),c])
 def line(self,a,b,c=grid,w=1): self.poly([a,b],c,w)
 def poly(self,ps,c=None,w=1,fill=None,close=False):
  self.cmd.append(['p',[pair(p) for p in ps],c,round(float(w),2),fill,close])
 def circ(self,x,y,r,c,edge=None,w=1):
  self.cmd.append(['c',*pair((x,y)),round(float(r),2),c,edge,round(float(w),2)])
 def txt(self,x,y,s,z=17,c=dark,f=0,align='left'):
  s=str(s)
  length=fitz.get_text_length(s,fontname=fonts[f],fontsize=z)
  x-=length*{'left':0,'right':1,'center':.5}[align]
  if x<-.5 or x+length>self.w+.1: print('text bounds',s,x,length)
  self.cmd.append(['t',*pair((x,y)),s,z,c,f])
  return length
 def para(self,x,y,w,s,z=18,c=gray,f=0,step=None):
  buf=''
  for k in s.split():
   if fitz.get_text_length(buf+' '+k,fontname=fonts[f],fontsize=z)>w and buf:
    self.txt(x,y,buf,z,c,f);y+=step or z*1.35;buf=''
   buf=(buf+' '+k).strip()
  self.txt(x,y,buf,z,c,f)
  return y+(step or z*1.35)
 def page(self,doc):
  pg=doc.new_page(width=self.w,height=self.h)
  sh=pg.new_shape()
  for kind,*k in self.cmd:
   if kind=='r':
    x,y,w,h,c=k
    sh.draw_rect((x,y,x+w,y+h));sh.finish(color=None,fill=color(c))
   elif kind=='p':
    ps,c,w,fill,close=k
    sh.draw_polyline(ps);sh.finish(color=color(c),width=w,fill=color(fill),lineCap=1,lineJoin=1,closePath=close)
   elif kind=='c':
    x,y,r,c,edge,w=k
    sh.draw_circle((x,y),r);sh.finish(color=color(edge),width=w,fill=color(c))
   elif kind=='t':
    x,y,s,z,c,f=k
    sh.insert_text((x,y),s,fontsize=z,fontname=fonts[f],color=color(c))
  sh.commit()
  return pg
 def pix(self,s=1):
  with fitz.open() as doc:
   return self.page(doc).get_pixmap(matrix=fitz.Matrix(s,s),alpha=False)
def label(g,x,y,s,c=gray,z=15):g.txt(x,y,s,z,c,3)
def drawhands(g,i,x,y,s,detail=True):
 def t(p):return (x+p[0]*s,y+p[1]*s)
 for H,col,lt,shadow in [(info["frames"][i]["hands"].get("A"),rust,pale,'#CE967F'),(info["frames"][i]["hands"].get("B"),sea,mint,'#72AAA5')]:
  if H is None:continue
  H=np.array(H)
  def chain(idx,c,w):g.poly([t(H[k]) for k in idx],c,w*s)
  # palm and curled chains are kept lighter than index and middle
  g.poly([t(H[k]) for k in [0,5,9,13,17]],shadow,1.35*s,lt,True)
  if detail:
   for j in [5,9,13,17]:chain([0,j],shadow,.87)
  for j in [1,17,13,9,5]:
   c=col if j in [5,9] else shadow
   w=2.9 if j in [5,9] else 1.8
   if j==1:
    for k in range(4):
     u,v=H[k],H[k+1]
     for st in (0,.55):g.line(t(u+(v-u)*st),t(u+(v-u)*(st+.32)),c,1.52*s)
   else:
    chain(range(j,j+4),white,w+1.5)
    chain(range(j,j+4),c,w)
   for k in range(j,j+4):
    if detail or j in (5,9):
     r=2.25 if j in [5,9] else 1.6
     if k==j+3:r*=1.25
     g.circ(*t(H[k]),r*s,white if k<j+3 else c,c,1.1*s)
  g.circ(*t(H[0]),3.9*s,white,col,1.7*s)
def controls(row):
 """Values to draw for one sample or one chart picture. Resting values stand in for blanks."""
 ex={**dict.fromkeys(FACE,0),**{k:v for k,v in info['neutral'].items() if k in FACE},**row['expression']}
 return ex,{**dict.fromkeys(ARKIT,0),**row.get('arkit',{})}
def eyesymbol(g,row,cx,y,s=1,place=None,sides='AB'):
 ex,ark=controls(row);own=row.get('own',info['arkit']['keyed'])
 def turn(k,name):  # each eye from its own curves, so eyes can converge
  if any(c.startswith('eyeLook') for c in row.get('arkit',{})):
   out=1 if name=='Left' else -1
   v=out*(ark['eyeLookOut'+name]-ark['eyeLookIn'+name]) if k=='gazeRight' else ark['eyeLookUp'+name]-ark['eyeLookDown'+name]
  else:v=ex[k]
  return 27.2*math.sin(math.radians(v*info['faceDegrees'][k]))
 for side,dir in [('A',-1),('B',1)]:
  if side not in sides:continue
  name=SIDE[side]
  outer=ark['browOuterUp'+name];inner=ark['browInnerUp'] if 'browInnerUp' in own else ex['browLift'+side]
  gather=ark['browDown'+name] if 'browDown'+name in own else ex['browGather']
  if 'browOuterUp'+name not in own:outer=ex['browLift'+side]
  op=ex['lidOpen'+side];squint=ark['eyeSquint'+name]
  p=place(side) if place else lambda a,b:(cx+dir*50*s+a*s,y+b*s)
  g.poly([p(dir*28,-24-outer*15+gather*3),p(dir*4,-29-(outer+inner)*9+gather*6),p(-dir*(25+6*gather),-23-inner*20+gather*14)],dark,s*4)
  upper=[];lower=[]
  def lids(u):
   f=max(0,1-u*u)**.73;top=(4.2-op*18)*f
   return top,max(top,(4.2+op*9-squint*op*13)*f)
  for u in np.linspace(-1,1,37):
   top,bottom=lids(u);upper.append(p(u*34,top));lower.append(p(u*34,bottom))
  g.poly(upper+lower[::-1],None,1,white,True)
  if op>.06:
   gx=turn('gazeRight',name);gy=4-5.5*op-turn('gazeUp',name)
   # vertically clipped pupil silhouettes
   for r,c in [(10.5,sea),(5,dark)]:
    ps=[]
    for theta in np.linspace(0,2*math.pi,30):
     u=gx+r*math.cos(theta);v=gy+r*math.sin(theta);top,bottom=lids(min(1,max(-1,u/34)))
     ps.append(p(u,min(max(v,top),bottom)))
    g.poly(ps,None,1,c,True)
  g.poly(lower,gray,(1.9+1.6*squint)*s);g.poly(upper,dark,3.3*s)
def lipsymbol(g,row,cx,y,s=1,place=None):
 e,ark=controls(row)
 def side(k):  # blend the character's own right, on A, into their own left, on B
  a,b=ark[k+'Right'],ark[k+'Left'];return lambda u:a+(b-a)*(1+min(1,max(-1,u)))/2
 stretch,press,raised,lowered,dimple=(side('mouth'+k) for k in ('Stretch','Press','UpperUp','LowerDown','Dimple'))
 pucker,funnel=ark['mouthPucker'],ark['mouthFunnel']
 narrow=1-.5*pucker-.34*funnel;shift=16*(ark['mouthLeft']-ark['mouthRight'])
 gap=max(e['lipGap']*46,20*funnel,3*pucker)
 share=max(0,ark['jawOpen']-ark['mouthClose'])
 total=share+(raised(-1)+raised(1)+lowered(-1)+lowered(1))/2
 def parts(u):
  if total<.01:return .4*gap,.6*gap
  return gap*(.3*share+raised(u))/total,gap*(.7*share+lowered(u))/total
 bow=(lambda u:max(0,1-u*u)**(1-.45*max(pucker,funnel)))
 flat=place or (lambda u,v:(cx+s*u,y+s*v))
 def p(u,v):  # u runs from minus one to one, corner to corner
  return flat(shift+u*narrow*(39+24*stretch(u)+4*dimple(u)),v)
 def tip(u):
  smile=(e['cornerUpA']*(1-u)+e['cornerUpB']*(1+u))*.5
  return -smile*19*u*u+1.5*(1-u*u)
 def lo(u):return tip(u)+(parts(u)[1]-9*ark['mouthShrugLower']+3*pucker)*bow(u)
 def up(u):return min(lo(u),tip(u)-(parts(u)[0]+5*ark['mouthShrugUpper']+3*pucker)*bow(u))  # a raised lower lip carries the upper one
 def region(z,u,l,c):g.poly([p(a,u(a)) for a in z]+[p(a,l(a)) for a in z[::-1]],None,1,c,True)
 region(np.linspace(-1,1,48),up,lo,dark)
 if gap>1:
  for v,key,sign in [(up,'upperTeeth',1),(lo,'lowerTeeth',-1)]:
   if e[key]>.01:
    region(np.linspace(-.66,.66,29),v,lambda u:v(u)+sign*min(11*e[key],gap*(.65 if sign==1 else .26))*(1-u*u),white)
  if e['tongueShow']>.04:
   q=e['tongueShow'];r=.55*q;offset=e['tongueOffset']
   def tp(u):return lo(u)-min(lo(u)-up(u),(5+15*e['tongueLift'])*q*math.sqrt(max(0,1-((u-offset)/r)**2)))
   region(np.linspace(max(-.96,offset-r),min(.96,offset+r),30),tp,lo,'#ED8292')
 for v,rolled in [(up,ark['mouthRollUpper']),(lo,ark['mouthRollLower'])]:
  g.poly([p(u,v(u)) for u in np.linspace(-1,1,40)],rose,(3.6+(press(-1)+press(1))+3*pucker)*(1-.72*rolled)*s)
 for u in (-1,1):
  if dimple(u)>.02:g.poly([p(u*1.1,tip(u)-6),p(u*(1.1+.1*dimple(u)),tip(u)),p(u*1.1,tip(u)+6)],gray,2.4*dimple(u)*s)
  if press(u)>.02:g.line(p(u*.55,lo(u*.55)+7),p(u*.95,lo(u*.95)+5),gray,2*press(u)*s)
 if ark['tongueOut']>.02:
  q=ark['tongueOut'];z=np.linspace(-.42,.42,24)
  region(z,lambda u:up(u)+.4*(lo(u)-up(u)),lambda u:lo(u)+36*q*max(0,1-(u/.42)**4)**.5,'#ED8292')
def swatch(g,row,x,y,w,h):
 fold,pull,shear=[row['surface'].get(k,0) for k in SURF[:3]]
 def uv(u,v):return (x+w*(.08+u*.84+(.06*(1-v)*pull)-.066*np.sin(3*v)*shear),y+h*(.11+v*.82-.09*u*shear+.036*fold*math.cos(v*19)*(1-u)**2))
 g.poly([uv(0,0),uv(1,0),uv(1,1),uv(0,1)],None,1,lilac,True)
 for u in np.linspace(0,1,10):g.poly([uv(u,v) for v in np.linspace(0,1,30)],'#B9A5CD',1)
 for v in np.linspace(0,1,7):g.poly([uv(u,v) for u in np.linspace(0,1,30)],'#B9A5CD',1)
 g.line(uv(0,0),uv(1,0),plum,3)
 for j in range(3):
  v=.55+.16*j
  g.poly([uv(0,v),uv(.19*fold,v-.07*shear),uv((.66-.12*j)*fold,v-.16*shear)],plum,1+2*fold)
def load(data):
 global info,n,fps,W,H,frames,region,handArea,lines,cam
 info=data;frames=data['frames'];n=len(frames);fps=data['fps']
 W,H=data['space']['width'],data['space']['height']
 c=data.get('camera')
 cam=Camera(dict(headHeight=c['headHeight'],lens=c['lens_mm_35'],headMetres=c['headMetres'],tilt=c['tilt']),W,H) if c else None
 hands=[];bounds=[]
 for i,f in enumerate(frames):
  b=f['body']
  if b.get('head'):
   x,y=b['head']
   r=radius(i)
   bounds.extend([[x-1.4*r,y-1.4*r],[x+1.4*r,y+1.4*r]])
  bounds.extend(b.values())
  bounds.extend(f['cloth'].values())
  if f['hands']:
   pts=np.array(list(f['hands'].values())).reshape(-1,2)
   bounds.extend(pts);hands.append(np.ptp(pts,axis=0))
 handArea=np.maximum([1.,1.],np.max(hands,axis=0) if hands else [1.,1.])
 if bounds:
  pts=np.array(bounds)
  lo=np.maximum(np.min(pts,axis=0)-14,[0,0]);hi=np.minimum(np.max(pts,axis=0)+14,[W,H])
  region=lo,np.maximum(hi-lo,1)
 else:region=np.zeros(2),np.array([W,H])
 lines={}
 for key in ['angles.roll','angles.pitch','expression.lidOpenA','expression.lipGap','torso.breath','expression.gazeUp','angles.yaw','depth.head','expression.lidOpenB','expression.tongueShow','expression.jawOpen','torso.shoulderLiftA','torso.shoulderLiftB','torso.chestYaw','surface.gripPressure','surface.forearmDrive','surface.foldA','surface.edgePull','surface.looseLag','surface.neckBrace','surface.padCrease','surface.wristLoadA','body.head','body.chest','body.torsoBase','body.ankleA','body.ankleB']:
  a,b=key.split('.')
  vals=[f[a].get(b) for f in frames]
  if any(v is not None for v in vals):
   lines[key]=np.array([np.nan if v is None else v[0] if isinstance(v,list) else v for v in vals])
def radius(i):
 b=frames[i]['body']
 if cam:  # the drawn oval is 2.4 radii tall, one head height at this distance
  return cam.head*cam.distance/(cam.distance-frames[i]['depth'].get('head',0))/2.4
 return np.clip(math.dist(b['neck'],b['head'])*.375,9,65) if 'neck' in b and 'head' in b else min(W,H)*.12
def haseyes(i):return all(k in frames[i]['expression'] for k in ['lidOpenA','lidOpenB'])
def hasmouth(i):return 'lipGap' in frames[i]['expression']
def hasswatch(i):return any(k in frames[i]['surface'] for k in SURF[:3])
def fit(g,x,y,msg,size,maxwidth,c=dark,f=1):
 size=min(size,maxwidth/fitz.get_text_length(msg,fontname=fonts[f],fontsize=1))
 g.txt(x,y,msg,round(size,2),c,f)
def pose(g,i,x,y,w,h,full=False):
 row=frames[i];b=dict(row['body']);ang=row['angles'];cl=row['cloth'];ex=row['expression']
 lo,size=region if not full else (np.zeros(2),np.array([W,H]))
 s=min(w/size[0],h/size[1]);ox=x+(w-s*size[0])/2-lo[0]*s;oy=y+(h-s*size[1])/2-lo[1]*s
 def p(a):return ox+a[0]*s,oy+a[1]*s
 def line(a,b,c=gray,width=3):
  g.line(p(a),p(b),c,max(.65,s*width))
 def joint(t,c,r=4):g.circ(*p(t),r*s,white,c,max(.7,1.8*s))
 def link(u,v,c,q):
  if u not in b or v not in b:return
  a,z=np.array(b[u]),np.array(b[v])
  if any((pt[0]<0 or pt[0]>W or pt[1]<0 or pt[1]>H) for pt in (a,z)):
   for j in range(0,24,2):
    pts=[a+(z-a)*(r/24) for r in [j,j+1]]
    if all(0<=p[0]<=W and 0<=p[1]<=H for p in pts):line(*pts,c,q*.78)
  else:line(a,z,c,q)
 if not full and 'support' in info['space']:
  v=info['space']['support']
  if lo[1]<=v<=lo[1]+size[1]:line([lo[0],v],[lo[0]+size[0],v],soft,1.3)
 for u,v in [('head','neck'),('neck','chest'),('chest','torsoBase'),('hipA','hipB')]:link(u,v,gray,4)
 if 'chest' not in b:link('neck','torsoBase',gray,4)
 if 'breath' in row['torso'] and 'chest' in b:
  r=(cam.head if cam else H*.2)*(.16+.12*row['torso']['breath'])
  g.circ(*p(b['chest']),r*s,None,plum,max(.7,1.6*s))
 for k in ['neck','torsoBase','chest']:
  if k in b:joint(b[k],gray)
 for q,c in [('A',rust),('B',sea)]:
  if q in row['hands']:b['wrist'+q]=row['hands'][q][0]
  link('neck','shoulder'+q,gray,3.8)
  link('torsoBase','hip'+q,gray,3.8)
  if 'heel'+q not in b:link('ankle'+q,'toe'+q,c,4)
  for group in [('shoulder','elbow','wrist'),('hip','knee','ankle','heel','toe')]:
   for u,v in zip(group,group[1:]):link(u+q,v+q,c,4)
   for u in group:
    pt=b.get(u+q)
    if pt and 0<=pt[0]<=W and 0<=pt[1]<=H:joint(pt,c)
  if not full and 'looseEnd'+q in cl and 'wrist'+q in b:
   tip=cl['looseEnd'+q]
   line(b['wrist'+q],tip,gold,1.3);joint(tip,gold,1.8)
 if not full and 'edgeA' in cl and 'edgeB' in cl:
  line(cl['edgeA'],cl['edgeB'],plum,2)
  for q in 'AB':joint(cl['edge'+q],plum,2)
 if 'head' in b:
  a=math.radians(ang.get('roll',0));r=radius(i)
  def pt(u,v):return np.array(b['head'])+r*np.array([u*math.cos(a)-v*math.sin(a),v*math.cos(a)+u*math.sin(a)])
  ring=[p(pt(math.cos(t),1.2*math.sin(t))) for t in np.linspace(0,math.tau,44)]
  g.poly(ring,dark,max(.8,s*2.5),light,True)
  dx=np.clip(ang.get('yaw',0)/65,-.7,.7);dy=np.clip(-ang.get('pitch',0)/55,-.55,.55)
  line(pt(dx,-.83),pt(dx,.83),soft,1.4);line(pt(-.8,dy),pt(.8,dy),soft,1.4);line(pt(-.28,-1.2),pt(.28,-1.2),dark,3.3)
  start=pt(dx,dy);joint(start,dark,2)
  if not full:line(start,start+r*.5*np.array([ex.get('gazeRight',0),-ex.get('gazeUp',0)]),plum,2.6)
 drawhands(g,i,ox,oy,s,False)
 if not b and not row['hands']:
  if haseyes(i):eyesymbol(g,row,x+w/2,y+h*.37,min(w/200,h/150))
  if hasmouth(i):lipsymbol(g,row,x+w/2,y+h*.67,min(w/200,h/150))
def handview(g,i,x,y,w,h):
 d=frames[i]
 if not d['hands']:
  pose(g,i,x,y,w,h);return
 pts=np.array(list(d['hands'].values())).reshape(-1,2)
 z=min(w/(handArea[0]+12),h/(handArea[1]+12))
 c=(np.max(pts,axis=0)+np.min(pts,axis=0))*.5
 drawhands(g,i,x+w/2-c[0]*z,y+h/2-c[1]*z,z)
def chart(g,x,y,w,h,keys,now=None):
 keys=[k for k in keys if k in lines]
 if not keys:return
 colors=[sea,rust,plum,gray,gold]
 for j,k in enumerate(keys):
  arr=lines[k]
  low,high=np.nanmin(arr),np.nanmax(arr)
  if k.startswith(('expression.','surface.')) or k=='torso.breath':low,high=min(0,low),1
  if high==low:low-=.5;high+=.5
  rowh=h/len(keys)
  top=y+j*rowh;bot=top+rowh-7;mid=top+rowh/2
  label=k.split('.')[1]+(' X' if k.startswith('body.') else ' DEPTH' if k.startswith('depth.') else '')
  fit(g,x,mid+3,label,16,134,colors[j%5],1)
  left=x+144;right=x+w
  for t in np.linspace(left,right,9):g.line((t,top),(t,bot),grid,.85)
  g.line((left,bot),(right,bot),grid,1)
  def xy(a):return (left+(right-left)*a/(n-1),bot-3-(bot-top-6)*(arr[a]-low)/(high-low))
  seg=[]
  step=max(1,n//500)
  for f in sorted(set(range(0,n,step))|{n-1}):
   if np.isfinite(arr[f]):seg.append(xy(f))
   else:
    if len(seg)>1:g.poly(seg,colors[j%5],2.1)
    seg=[]
  if len(seg)>1:g.poly(seg,colors[j%5],2.1)
  if now is not None and np.isfinite(arr[now]):
   t,v=xy(now);g.line((t,top),(t,bot),dark,1);g.circ(t,v,4.5,dark,white,1)
def saying(row):
 said=row.get('speech',{});word=said.get('word','')
 if word.encode('latin-1','ignore').decode('latin-1')!=word:word=''  # this font cannot draw it, the data has it
 return '  '.join(filter(None,(word,said.get('shape'))))
def dash(i):
 g=Board(1440,810)
 row=frames[i];cue=info['events'][row['cueId']]
 g.rect(0,0,1440,92,dark)
 fit(g,32,40,info['title'],29,289,white)
 label(g,34,68,f"MOTION    /    {fps:.4g} FPS",soft,15)
 fit(g,350,36,cue['title'],24,800,white)
 g.para(350,60,838,cue['cue'],16,white,0,19)
 fit(g,1220,39,'F%03d / %03d'%(i,n-1),22,195,white,3)
 label(g,1220,66,'%05.3f s'%(i/fps),soft,17)
 g.rect(24,107,464,619,white)
 label(g,45,139,'01   PROJECTED POSE')
 if 'roll' in row['angles']:label(g,355,139,'%+.1f deg'%row['angles']['roll'],dark)
 pose(g,i,43,162,423,490)
 g.line([45,669],[465,669],grid)
 label(g,44,701,'A  SCREEN LEFT',rust);label(g,234,701,'B  SCREEN RIGHT',sea)
 g.rect(506,107,548,363,white)
 label(g,527,139,'02   FINGER PATHS' if row['hands'] else '02   ACTION')
 handview(g,i,532,157,492,226)
 g.line([526,408],[1033,408],grid)
 states='    /    '.join(k+'  '+v for k,v in row['contact'].items() if isinstance(v,str))
 fit(g,527,444,states or cue['title'],17,500)
 g.rect(1072,107,344,363,white)
 label(g,1093,139,'03   EXPRESSION')
 if 'look' in row:
  z=fitz.get_text_length('LOOK  '+row['look']['target'],fontname=fonts[3],fontsize=15)
  label(g,1398-z,139,'LOOK  '+row['look']['target'],plum)
 if haseyes(i):eyesymbol(g,row,1243,213,1.39)
 if hasmouth(i):lipsymbol(g,row,1243,286,1.47)
 if not haseyes(i) and not hasmouth(i):label(g,1100,230,'NO FACIAL KEYS')
 g.line([1093,341],[1395,341],grid)
 for j,(nm,key,c) in enumerate([('Lid A','lidOpenA',sea),('Lid B','lidOpenB',sea),('Jaw','jawOpen',rose),('Tongue','tongueShow',rose)]):
  val=row['expression'].get(key)
  if val is None:continue
  yy=360+j*28;g.txt(1093,yy+5,nm,16);g.rect(1170,yy-5,164,7,ice)
  if val>0:g.rect(1170,yy-5,164*val,7,c)
  label(g,1352,yy+4,'%.2f'%val,gray,15)
 g.rect(506,488,910,238,white);label(g,527,520,'04   TIMING')
 series=list(lines)[:5]
 if 'speech' in row:g.txt(1135,520,saying(row),16,plum,1,'right')
 chart(g,527,539,610 if hasswatch(i) else 852,165,series,i)
 if hasswatch(i):
  label(g,1173,520,'05   CLOTH ESTIMATE',plum);swatch(g,row,1165,535,220,144)
  label(g,1172,697,'FOLD  %.2f'%row['surface'].get('foldA',0),plum)
 for k in range(9):
  u=40+k/8*1358;g.txt(u,785,'%.2f'%(k/8*(n-1)/fps),15,gray,3,'center')
 g.rect(39,747,1360,5,grid);g.rect(39,747,1360*i/(n-1),5,sea);g.circ(39+1360*i/(n-1),749,7,sea)
 return g
