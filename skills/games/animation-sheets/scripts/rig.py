"""A plain three dimensional mechanical rig, for the control chart and the front and three-quarter views."""
import math
import numpy as np
import art as a
import solve
from score import FACE,SURF

VIEW=40  # degrees the figure turns toward B in the three-quarter view
SUN=np.array([-.42,.55,.72]);SUN=SUN/np.linalg.norm(SUN)
BONE,DARKER='#DDE4E3','#8FA3A8'
FLAT={'A':'#E9C4B4','B':'#A9D2CE'}
def shade(base,normal):
    k=.62+.38*max(0.,float(normal@SUN))
    return '#%02X%02X%02X'%tuple(min(255,int(int(base[j:j+2],16)*k*1.04)) for j in (1,3,5))
def smooth(v):v=min(1.,max(0.,v));return v*v*(3-2*v)

class Stage:
    """One view of scene points. Whole objects are ordered by depth, then drawn."""
    def __init__(self,g,cx,cy,k,centre=(0,0,0),view=0):
        self.g,self.cx,self.cy,self.k=g,cx,cy,k
        self.centre=np.asarray(centre,dtype=float);self.r=solve.ry(math.radians(view));self.items=[]
    def see(self,p):return self.r@(np.asarray(p,dtype=float)-self.centre)
    def px(self,p):v=self.see(p);return self.cx+v[0]*self.k,self.cy-v[1]*self.k
    def add(self,p,draw,behind=0):self.items.append((float(self.see(p)[2])-behind,len(self.items),draw))
    def rod(self,p,q,c,w,behind=0):
        self.add((np.asarray(p)+q)/2,lambda:(self.g.line(self.px(p),self.px(q),DARKER,(w+.022)*self.k),self.g.line(self.px(p),self.px(q),c,w*self.k)),behind)
    def ball(self,p,r,c,edge=DARKER):self.add(p,lambda:self.g.circ(*self.px(p),r*self.k,c,edge,max(.6,.012*self.k)))
    def solid(self,centre,quads,base,extra=None):
        def draw():
            shown=[]
            for q in quads:
                v=np.array([self.see(p) for p in q]);n=np.cross(v[2]-v[0],v[3]-v[1]);size=np.linalg.norm(n)
                if size>1e-9 and n[2]>0:shown.append((v[:,2].mean(),q,n/size))
            for _,q,n in sorted(shown,key=lambda s:s[0]):
                c=shade(base,n);self.g.poly([self.px(p) for p in q],c,.8,c,True)
            if extra:extra()
        self.add(centre,draw)
    def draw(self):
        for *_,f in sorted(self.items,key=lambda s:s[:2]):f()

FULL=.72
def blob(axes,rows,cols,bend=lambda p:p):
    """Outward facing quads of a rounded block with the given half sizes."""
    ys=np.linspace(-math.pi/2,math.pi/2,rows+1);xs=np.linspace(0,2*math.pi,cols+1)
    grid=[[bend(np.array([axes[0]*max(0,math.cos(t))**FULL*math.sin(u),axes[1]*math.sin(t),axes[2]*max(0,math.cos(t))**FULL*math.cos(u)])) for u in xs] for t in ys]
    return [[grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]] for j in range(rows) for i in range(cols)]

# Head space: one head height tall, centre at the origin, X toward B, Y up, Z out of the face.
WIDE,TALL,DEEP=.36,.5,.42
def taper(y):return 1-.27*smooth((.05-y)/.5)
def chin(y):return .13*smooth((-.12-y)/.38)  # the lower face sits forward of the skull
def surface(x,y):
    round_=max(0,1-(y/TALL)**2)**FULL-(x/(WIDE*taper(y)))**2
    return DEEP*math.sqrt(max(round_,.0))+chin(y)
def head(stage,row,centre=(0,0,0),angles=(0,0,0),size=1.):
    ex,ark=a.controls(row);r=solve.turn(*angles);centre=np.asarray(centre,dtype=float)
    jaw=math.radians(ex['jawOpen']*a.info['faceDegrees']['jawOpen']);hinge=np.array([0,-.06,-.03])
    swing=solve.rx(jaw);slide=np.array([.07*(ark['jawLeft']-ark['jawRight']),0,.08*ark['jawForward']])
    def bend(p):
        p=p*np.array([taper(p[1]),1,1])+[0,0,chin(p[1])]
        puff=.2*ark['cheekPuff']*math.exp(-((p[1]+.2)/.11)**2)*smooth(p[2]/.2+.3)
        p=p*np.array([1+puff,1,1+puff*.4])
        w=smooth((-.2-p[1])/.14)*smooth((p[2]+.14)/.2)
        return p+w*(swing@(p-hinge)+hinge+slide-p)
    world=lambda p:centre+size*(r@np.asarray(p))
    quads=[[world(p) for p in q] for q in blob((WIDE,TALL,DEEP),14,24,bend)]
    def faces(x,y,limit=.1):  # does this spot of the face point toward the viewer
        n=np.array([x/WIDE**2,y/TALL**2,surface(x,y)/DEEP**2]);return (stage.r@r@(n/np.linalg.norm(n)))[2]>limit
    def spot(x,y,out=.006):return stage.px(world((x,y,surface(x,y)+out)))
    def ear(sign):
        n=(stage.r@r@np.array([sign,0,0]))[2]
        if n>.02:stage.g.poly([stage.px(world((sign*(WIDE*.99),-.03+.085*math.sin(t),-.03+.05*math.cos(t)))) for t in np.linspace(0,2*math.pi,18)],DARKER,1,shade(BONE,stage.r@r@np.array([sign,0,.2])),True)
    def details():
        g,k=stage.g,stage.k*size
        for sign in (-1,1):ear(sign)
        for q,sign in (('A',-1),('B',1)):
            side=solve.SIDE[q]
            if faces(sign*.135,.02):
                a.eyesymbol(g,row,0,0,k*.0021,lambda _,sign=sign:lambda u,v:spot(sign*.135+u*.0021,.02-v*.0021),q)
            lift=ark['cheekSquint'+side]
            if faces(sign*.17,-.12):
                y=-.13+.06*lift;out=.006+.03*lift+.04*ark['cheekPuff']
                if lift>.02:  # the raised cheek is tinted more as it lifts
                    tint='#%02X%02X%02X'%tuple(round(u+(v-u)*lift) for u,v in ((0xCB,0xD9),(0xD3,0x9A),(0xD3,0x92)))
                    g.poly([spot(sign*(.105+.1*t),y-.035*math.sin(math.pi*t),out) for t in np.linspace(0,1,12)]+[spot(sign*(.105+.1*t),y+.02*math.sin(math.pi*t),out) for t in np.linspace(1,0,12)],None,1,tint,True)
                g.poly([spot(sign*(.105+.1*t),y-.035*math.sin(math.pi*t),out) for t in np.linspace(0,1,12)],a.gray if lift>.02 else a.soft,k*(.006+.009*lift))
        if faces(0,-.1,-.25):
            up={q:.06*ark['noseSneer'+solve.SIDE[q]] for q in 'AB'}
            pts=dict(top=(0,.03,surface(0,.03)),tip=(0,-.15,surface(0,-.15)+.09),low=(0,-.195,surface(0,-.195)+.02),
                     A=(-.062,-.18+up['A'],surface(.06,-.18)),B=(.062,-.18+up['B'],surface(.06,-.18)))
            for names in (('top','A','tip'),('tip','B','top'),('A','low','tip'),('low','B','tip')):
                v=np.array([stage.see(world(pts[k0])) for k0 in names]);n=np.cross(v[1]-v[0],v[2]-v[0]);n=n/np.linalg.norm(n)
                if n[2]>0:c=shade(BONE,n);g.poly([stage.px(world(pts[k0])) for k0 in names],c,.6,c,True)
            for q,sign in (('A',-1),('B',1)):
                if up[q]>.001 and faces(sign*.05,-.05):
                    for j in range(2):g.line(spot(sign*.035,-.02-.03*j,.05),spot(sign*.075,-.04-.03*j,.02),a.gray,k*.22*up[q])
        if faces(0,-.3,.02):
            push=.07*ark['mouthPucker']+.05*ark['mouthFunnel']
            back=.9*math.sin(jaw)/math.sin(math.radians(20))  # the lower lip swings back with the jaw
            a.lipsymbol(g,row,0,0,k*.0026,lambda u,v:spot(u*.0026,max(-.46,-.3-v*.0026),.006+push-back*max(0,v)*.0026))
    stage.solid(centre,quads,BONE,details)

def body(stage,row,points):
    """Limbs, chest and hips from scene positions. Pale limbs have no keyed depth."""
    at=lambda k:points[k][0]
    torso=row['torso'];hue={'A':a.rust,'B':a.sea}
    for u,v in (('head','neck'),('neck','chest'),('chest','torsoBase')):
        if u in points and v in points:stage.rod(at(u),at(v),BONE,.12 if u!='head' else .2,5)
    if 'chest' in points:
        reach=[abs(at('shoulder'+q)-at('chest'))[0] for q in 'AB' if 'shoulder'+q in points]
        wide=min(.75,max(.3,.72*sum(reach)/len(reach))) if reach else .55
        low=at('torsoBase') if 'torsoBase' in points else at('chest')+np.array([0,-1.1,0])
        mid=at('chest')+(low-at('chest'))*.3
        r=solve.turn(torso.get('chestYaw',0),torso.get('chestPitch',0),torso.get('chestRoll',0));b=torso.get('breath',0)
        axes=(wide*(1+.05*b),.46+.03*b,.32+.05*b)
        stage.solid(mid,[[mid+r@p for p in q] for q in blob(axes,8,16)],'#CFD9D8')
    if 'torsoBase' in points:
        stage.solid(at('torsoBase'),[[at('torsoBase')+p for p in q] for q in blob((.42,.24,.28),6,14)],'#CFD9D8')
    for q in 'AB':
        for u,v,w in (('neck','shoulder',.1),('shoulder','elbow',.14),('elbow','wrist',.11),('torsoBase','hip',.12),('hip','knee',.19),('knee','ankle',.15),('ankle','heel',.08),('heel','toe',.09)):
            u=u if u in points else u+q;v=v+q
            if u in points and v in points:
                known=points[v][1] or v.startswith(('shoulder','hip'))
                stage.rod(at(u),at(v),BONE if v.startswith(('shoulder','hip')) else hue[q] if known else FLAT[q],w,5 if v.startswith(('shoulder','hip')) else 0)
        if 'shoulder'+q in points:stage.ball(at('shoulder'+q),.1,BONE)
        for k in ('elbow','wrist','knee','ankle'):
            if k+q in points:stage.ball(at(k+q),.065,a.white)

def scene(i):
    if a.cam is None:return {}
    return solve.joints(a.frames[i],a.cam)
def views_ready():return a.cam is not None and any('head' in f['body'] or 'chest' in f['body'] for f in a.frames)
def frame_all():
    """One centre and size for every frame, so travel stays visible."""
    pts=[]
    for i in range(a.n):
        for k,(p,_) in scene(i).items():
            xy=a.frames[i]['body'].get(k,[0,0])
            if -.3*a.W<=xy[0]<=1.3*a.W and -.3*a.H<=xy[1]<=1.3*a.H:
                pts.append(p)
                if k=='head':pts+=[p+np.array(d) for d in ((0,.55,0),(0,-.5,0),(-.42,0,0),(.42,0,0),(0,0,.45),(0,0,-.45))]
    pts=np.array(pts);centre=(pts.min(0)+pts.max(0))/2
    turned=(pts-centre)@solve.ry(math.radians(VIEW)).T
    half=np.maximum(np.abs(pts-centre).max(0),np.abs(turned).max(0))+.12
    return centre,half[:2]
def view(g,i,x,y,w,h,framing,angle):
    centre,half=framing;k=min(w/2/half[0],h/2/half[1])
    st=Stage(g,x+w/2,y+h/2,k,centre,angle);row=a.frames[i];pts=scene(i)
    body(st,row,pts)
    if 'head' in pts:
        ang=row['angles'];head(st,row,pts['head'][0],(ang.get('yaw',0),ang.get('pitch',0),ang.get('roll',0)))
    for q,c in (('A',a.rust),('B',a.sea)):
        if q in row['hands']:
            fwd=row['depth'].get('wrist'+q,a.cam.distance+pts['wrist'+q][0]@a.cam.level[:,2]);hand=[a.cam.scene(p,fwd) for p in row['hands'][q]]
            st.add(hand[9],lambda hand=hand,c=c:(g.poly([st.px(hand[j]) for j in (0,1,5,9,13,17)],DARKER,1,BONE,True),
                [g.poly([st.px(hand[j]) for j in range(j0,j0+4)],c,max(1.,.035*k)) for j0 in (1,5,9,13,17)]))
    st.draw()
def turntable(i,framing):
    g=a.Board(1440,810,a.white)
    for j,(name,angle) in enumerate((('FRONT',0),('THREE-QUARTER',VIEW))):
        view(g,i,20+720*j,24,680,730,framing,angle);a.label(g,32+720*j,788,name)
    g.line((720,24),(720,786),a.grid,1.5);g.txt(1408,788,f'F{i:03}',15,a.dark,3,'right')
    return g

# ------------------------------------------------------------------ control chart
EYE='gazeRight gazeUp lidOpen browLift browGather eyeBlink eyeWide eyeSquint eyeLook browInnerUp browOuterUp browDown'.split()
WHOLE='cheek nose jaw tongueOut'.split()
def bust(g,cx,cy,k,t):
    """Head, shoulders and chest with the given torso controls applied."""
    name=next(iter(t));row=dict(expression={},arkit={},torso=t)
    st=Stage(g,cx,cy,k,(0,-.62,0),{'chestRoll':0,'shoulderLiftA':0,'chestYaw':0}.get(name,70))
    lift=lambda q:t.get('shoulderLift'+q,0);push=lambda q:t.get('shoulderForward'+q,0)
    r=solve.turn(t.get('chestYaw',0),t.get('chestPitch',0),t.get('chestRoll',0));root=np.array([0,-1.6,0])
    put=lambda p:root+r@(np.array(p)-root)
    pts={'head':(put((0,0,0)),True),'neck':(put((0,-.55,0)),True),'chest':(put((0,-.85,0)),True)}
    for q,sign in (('A',-1),('B',1)):pts['shoulder'+q]=(put((sign*.72,-.8+lift(q)+.03*t.get('breath',0),push(q))),True)
    body(st,row,pts);head(st,row,pts['head'][0]);st.draw()
def sample(names,value,curves=False):
    """A resting face with only these controls moved."""
    rest=a.info['neutral'];ex={k:v for k,v in rest.items() if k in FACE};own=list(names) if curves else []
    if not curves:ex.update(dict.fromkeys(names,value))
    if own:
        ex={k:v for k,v in ex.items() if not any(c in own for c in solve.SAME.get(k,[]))}
        if set(own)&{'mouthClose'}:ex.pop('lipGap',None);ex['jawOpen']=.6
    if 'tongueLift' in names or 'tongueOffset' in names:ex.update(tongueShow=.6)
    if 'tongueShow' in names or 'tongueOffset' in names:ex.update(tongueLift=.4)
    if 'jawOpen' in names:ex.update(lipGap=value)
    if names and names[0].startswith('mouthRoll'):ex.update(lipGap=.35)
    if any(k.startswith('tongue') or k.endswith('Teeth') for k in names):ex.update(lipGap=.8,jawOpen=.7)
    full,ark=solve.face(ex,{k:value for k in own},rest)
    return dict(expression=full,arkit=ark,own=own,torso={},surface={})
def picture(g,cell,value,x,y,w,h):
    group=cell[0].split('.')[0];names=[k.split('.')[1] for k in cell];name=names[0];cx,cy=x+w/2,y+h/2
    if group=='surface':
        q=min(w*.92,h*1.5);a.swatch(g,dict(surface={k:value for k in names}),cx-q/2,cy-q/3,q,q/1.5);return
    if group=='torso':
        bust(g,cx,cy,min(w/(2.3 if name=='chestRoll' else 1.75),h/2.4),dict.fromkeys(names,value));return
    if group=='angles':
        st=Stage(g,cx,cy,min(w,h)*.86);head(st,sample([],0),angles=tuple(value if name==k else 0 for k in ('yaw','pitch','roll')));st.draw();return
    if group=='depth':
        far=a.cam.distance;st=Stage(g,cx,cy,min(w,h)*.7);head(st,sample([],0),size=min(1.4,far/max(.3,far-value)));st.draw();return
    row=sample(names,value,group=='arkit')
    if name.startswith(tuple(EYE)):s=min(w/196,h/86);a.eyesymbol(g,row,cx,cy+20*s,s)
    elif name.startswith(tuple(WHOLE)):
        st=Stage(g,cx,cy-h*(.05 if 'jaw' in name else 0),min(w,h)*.84,view=65 if name in ('jawForward','jawOpen') else 0);head(st,row);st.draw()
    else:
        s=min(w/140,h/66)
        if name in ('mouthLeft','mouthRight'):g.line((cx,cy-24*s),(cx,cy+16*s),a.soft,1.2)  # the middle of the face
        a.lipsymbol(g,row,cx,cy-6*s,s)
def cells():
    """Controls to draw, with matching sides merged into one entry."""
    info=a.info;own=info['arkit']['keyed'];keys=[k for k in info['controlKey'] if not (k.startswith('arkit.') and k[6:] in info['arkit']['mapped'])]
    keys=[k for k in keys if not (k.startswith('expression.') and any(c in own for c in solve.SAME.get(k[11:],[])))]
    keys+=['surface.'+k for k in SURF[:3] if any(k in f['surface'] for f in a.frames)]
    done=set();out=[]
    for k in keys:
        if k in done:continue
        pair=[k]
        for x,z in (('A','B'),('Left','Right')):
            if k.endswith(x) and k[:-len(x)]+z in keys and k not in ('arkit.mouthLeft','arkit.jawLeft'):pair.append(k[:-len(x)]+z)
        done.update(pair);out.append(pair)
    return out
def steps(channel):
    name=channel.split('.')[1]
    if name in solve.UNITS:return solve.UNITS[name][0]
    return [-1,-.5,0,.5,1] if name in solve.MEANING and len(solve.MEANING[name])==3 else [0,.5,1]
def wording(name):
    if name.startswith('surface.'):return '0 = flat   /   1 = strongest in this action'
    m=a.info['controlKey'][name]
    if 'unit' in m:return f"In {m['unit']}. 0 = {m['zero']}"
    return '   /   '.join(f'{v} = {m[k]}' for k,v in (('minusOne','-1'),('zero','0'),('one','1')) if k in m)
