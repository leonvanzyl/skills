"""Turn authored controls into physical ones: camera, head pose, look targets, 52 face curves."""
import math
import numpy as np

# The standard 52 ARKit face curves in their usual order. Left and right belong to the character.
ARKIT=('eyeBlinkLeft eyeLookDownLeft eyeLookInLeft eyeLookOutLeft eyeLookUpLeft eyeSquintLeft eyeWideLeft '
 'eyeBlinkRight eyeLookDownRight eyeLookInRight eyeLookOutRight eyeLookUpRight eyeSquintRight eyeWideRight '
 'jawForward jawLeft jawRight jawOpen mouthClose mouthFunnel mouthPucker mouthLeft mouthRight '
 'mouthSmileLeft mouthSmileRight mouthFrownLeft mouthFrownRight mouthDimpleLeft mouthDimpleRight '
 'mouthStretchLeft mouthStretchRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper '
 'mouthPressLeft mouthPressRight mouthLowerDownLeft mouthLowerDownRight mouthUpperUpLeft mouthUpperUpRight '
 'browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight '
 'cheekPuff cheekSquintLeft cheekSquintRight noseSneerLeft noseSneerRight tongueOut').split()
SHAPES={'sil':'lips at rest','PP':'p b m, lips shut','FF':'f v, lower lip on the upper teeth','TH':'th, tongue tip between the teeth',
 'DD':'t d, tongue tip behind the upper teeth','kk':'k g, mouth a little open, tongue back','CH':'ch j sh, teeth together, lips pushed forward',
 'SS':'s z, teeth together, lips a little wide','nn':'n l, lips apart, tongue tip up','RR':'r, lips slightly rounded','aa':'ah, jaw open',
 'E':'eh, half open and wide','ih':'ee, small opening and wide','oh':'oh, open and round','ou':'oo, small, round and pushed forward'}
# A character facing the lens has their own right side on screen left.
SIDE={'A':'Right','B':'Left'}
NEUTRAL={'lidOpenA':.75,'lidOpenB':.75}
DEGREES={'gazeRight':30.,'gazeUp':25.,'jawOpen':20.}
# One simple control and these curves say the same thing. Key one or the other.
SAME={'jawOpen':['jawOpen'],'gazeRight':[f'eyeLook{d}{s}' for d in ('In','Out') for s in ('Left','Right')],
 'gazeUp':[f'eyeLook{d}{s}' for d in ('Up','Down') for s in ('Left','Right')],
 'lipGap':['mouthClose']+[f'mouth{k}{s}' for k in ('UpperUp','LowerDown') for s in ('Left','Right')],
 **{'lidOpen'+q:['eyeBlink'+s,'eyeWide'+s] for q,s in SIDE.items()},
 **{'cornerUp'+q:['mouthSmile'+s,'mouthFrown'+s] for q,s in SIDE.items()}}

def clip(v,lo=0.,hi=1.):return float(min(max(v,lo),hi))

def face(expression,arkit,neutral,cheek=None):
    """Complete both face descriptions for one sample. Authored values always win."""
    ex=dict(expression);ark=dict(arkit)
    def above(k):  # distance from rest, as a share of the travel left
        r=neutral.get(k,0.);return clip((ex[k]-r)/(1-r)) if r<1 else 0.
    def put(k,v):ark.setdefault(k,round(clip(v),5)+0.)  # adding zero removes a minus sign from zero
    for key,curves in SAME.items():
        both=[c for c in curves if c in arkit]
        if key in expression and both:raise ValueError(f'Key {key} or {both[0]}, not both')
    # Curves back to simple controls, so diagrams and tables agree with a score keyed in curves.
    got=lambda *ks:any(k in arkit for k in ks)
    val=lambda k:ark.get(k,0.)
    for q,s in SIDE.items():
        if got('eyeBlink'+s,'eyeWide'+s):
            r=neutral.get('lidOpen'+q,NEUTRAL['lidOpen'+q])
            ex['lidOpen'+q]=clip(r*(1-val('eyeBlink'+s))+(1-r)*val('eyeWide'+s))
        if got('mouthSmile'+s,'mouthFrown'+s):
            r=neutral.get('cornerUp'+q,0.)
            ex['cornerUp'+q]=clip(r+(1-r)*val('mouthSmile'+s)-(1+r)*val('mouthFrown'+s),-1)
    if got(*SAME['gazeRight']):
        ex['gazeRight']=clip((val('eyeLookOutLeft')+val('eyeLookInRight')-val('eyeLookInLeft')-val('eyeLookOutRight'))/2,-1)
    if got(*SAME['gazeUp']):
        ex['gazeUp']=clip((val('eyeLookUpLeft')+val('eyeLookUpRight')-val('eyeLookDownLeft')-val('eyeLookDownRight'))/2,-1)
    if 'jawOpen' in arkit:
        r=neutral.get('jawOpen',0.);ex['jawOpen']=r+(1-r)*ark['jawOpen']
    jaw=above('jawOpen') if 'jawOpen' in ex else 0.
    if 'lipGap' not in ex and any(k.startswith(('mouth','jaw')) for k in arkit):
        parts=(val('mouthUpperUpLeft')+val('mouthUpperUpRight')+val('mouthLowerDownLeft')+val('mouthLowerDownRight'))/2
        r=neutral.get('lipGap',0.);ex['lipGap']=clip(r+(1-r)*(jaw-val('mouthClose')+parts))
    # Simple controls to curves.
    for q,s in SIDE.items():
        k='lidOpen'+q
        if k in expression:
            r=neutral.get(k,NEUTRAL[k])
            put('eyeBlink'+s,1-ex[k]/r if r else 0);put('eyeWide'+s,(ex[k]-r)/(1-r) if r<1 else 0)
        k='browLift'+q
        if k in ex:put('browOuterUp'+s,above(k))
        k='cornerUp'+q
        if k in expression:
            r=neutral.get(k,0.);d=ex[k]-r
            put('mouthSmile'+s,d/(1-r) if r<1 else 0);put('mouthFrown'+s,-d/(1+r) if r>-1 else 0)
        for k,c in [('browGather','browDown'),('lipPress','mouthPress'),('lipStretch','mouthStretch')]:
            if k in ex:put(c+s,above(k))
        if cheek is not None:put('cheekSquint'+s,cheek)
    lifts=[above('browLift'+q) for q in 'AB' if 'browLift'+q in ex]
    if lifts:put('browInnerUp',sum(lifts)/len(lifts))
    if 'gazeRight' in expression:
        g=ex['gazeRight']
        for k,v in [('OutLeft',g),('InRight',g),('InLeft',-g),('OutRight',-g)]:put('eyeLook'+k,v)
    if 'gazeUp' in expression:
        for s in SIDE.values():put('eyeLookUp'+s,ex['gazeUp']);put('eyeLookDown'+s,-ex['gazeUp'])
    if 'jawOpen' in expression:put('jawOpen',jaw)
    if 'lipGap' in expression:
        spare=above('lipGap')-jaw
        put('mouthClose',-spare)
        for s in SIDE.values():put('mouthUpperUp'+s,.4*spare);put('mouthLowerDown'+s,.6*spare)
    return {k:round(float(v),5)+0. for k,v in ex.items()},{k:ark[k] for k in ARKIT if k in ark}

# ------------------------------------------------------------------ space
# Scene space: the lens is the origin, one unit is one head height, X screen right, Y up,
# Z from the head back toward the lens. A head in front of the lens has a negative Z.
def rx(a):c,s=math.cos(a),math.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=math.cos(a),math.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a):c,s=math.cos(a),math.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def turn(yaw=0.,pitch=0.,roll=0.):
    """Yaw about the upright axis, then pitch about the ear axis, then roll about the nose axis."""
    y,p,r=(math.radians(v) for v in (yaw,pitch,roll))
    return ry(y)@rx(-p)@rz(-r)
def quaternion(yaw,pitch,roll):
    def mul(a,b):
        x,y,z,w=a;i,j,k,l=b
        return (w*i+x*l+y*k-z*j,w*j-x*k+y*l+z*i,w*k+x*j-y*i+z*l,w*l-x*i-y*j-z*k)
    h=[math.radians(v)/2 for v in (yaw,-pitch,-roll)]
    q=mul(mul((0,math.sin(h[0]),0,math.cos(h[0])),(math.sin(h[1]),0,0,math.cos(h[1]))),(0,0,math.sin(h[2]),math.cos(h[2])))
    return [round(v,6) for v in q]

class Camera:
    def __init__(self,spec,w,h):
        unknown=set(spec)-{'headHeight','lens','lensKnown','headMetres','tilt'}
        if unknown:raise ValueError('Unknown camera field '+sorted(unknown)[0])
        self.w,self.h=w,h
        self.head=float(spec['headHeight']);self.lens=float(spec['lens'])
        self.metres=float(spec.get('headMetres',.23));self.tilt=float(spec.get('tilt',0))
        if not (0<self.head<=8*h and 8<=self.lens<=400 and .05<self.metres<10 and abs(self.tilt)<=85):
            raise ValueError('Check the camera values')
        self.known=bool(spec.get('lensKnown',False))
        self.focal=self.lens/36*max(w,h)
        self.distance=self.focal/self.head
        self.level=rx(math.radians(self.tilt))
    def info(self):
        fov=lambda size:round(2*math.degrees(math.atan(size/2/self.focal)),2)
        return dict(headHeight=self.head,headMetres=self.metres,lens_mm_35=self.lens,lensKnown=self.known,
            focal_units=round(self.focal,3),fovHorizontal=fov(self.w),fovVertical=fov(self.h),
            distance_heads=round(self.distance,4),distance_metres=round(self.distance*self.metres,3),tilt=self.tilt,
            centre=[self.w/2,self.h/2])
    def scene(self,xy,forward=0.):
        d=self.distance-forward
        if d<=0:raise ValueError('A point sits behind the lens. Check depth')
        return self.level@np.array([(xy[0]-self.w/2)*d/self.focal,(self.h/2-xy[1])*d/self.focal,-d])
    def forward(self,size):return self.distance*(1-self.head/size)

EYES=np.array([0,.02,.36])  # between the eyes, from the head centre, in head heights
def aim(position,angles,point):
    """Eye turn in degrees, inside the head, needed to look at a scene point."""
    r=turn(angles['yaw'],angles['pitch'],angles['roll'])
    v=r.T@(np.asarray(point)-(np.asarray(position)+r@EYES))
    return math.degrees(math.atan2(v[0],v[2])),math.degrees(math.atan2(v[1],math.hypot(v[0],v[2])))

# ------------------------------------------------------------------ meaning of the numbers
# name: text at minus one (signed controls only), zero and one. {gazeRight} style fields take degrees.
MEANING={
'gazeRight':('{gazeRight:g} degrees toward A','straight ahead in the head','{gazeRight:g} degrees toward B'),
'gazeUp':('{gazeUp:g} degrees down','straight ahead in the head','{gazeUp:g} degrees up'),
'lidOpenA':('shut','widest, 0.40 of an eye width'),'lidOpenB':('shut','widest, 0.40 of an eye width'),
'browLiftA':('relaxed','raised 0.28 of an eye width'),'browLiftB':('relaxed','raised 0.28 of an eye width'),
'browGather':('relaxed','inner ends drawn in and down'),
'jawOpen':('teeth together','jaw turned {jawOpen:g} degrees, drawn with the lips parted to match'),
'lipGap':('lips touching','0.6 of a mouth width apart'),
'upperTeeth':('hidden','full upper band showing'),'lowerTeeth':('hidden','full lower band showing'),
'lipPress':('soft','lips squeezed flat'),'lipStretch':('at rest','mouth 1.6 times as wide'),
'cornerUpA':('corner pulled fully down','level','corner lifted fully'),'cornerUpB':('corner pulled fully down','level','corner lifted fully'),
'tongueShow':('hidden','widest visible edge'),'tongueLift':('low, needs tongueShow','high in the opening'),
'tongueOffset':('at the A corner','centred, needs tongueShow','at the B corner'),
'jawForward':('at rest','lower teeth in front of upper'),'jawLeft':('at rest','chin to own left'),'jawRight':('at rest','chin to own right'),
'mouthClose':('lips follow the jaw','lips sealed over an open jaw'),'mouthFunnel':('at rest','open round lips, as in oh'),
'mouthPucker':('at rest','lips pushed out, small and round'),'mouthLeft':('at rest','mouth to own left'),'mouthRight':('at rest','mouth to own right'),
'mouthRollLower':('at rest','lower lip rolled in'),'mouthRollUpper':('at rest','upper lip rolled in'),
'mouthShrugLower':('at rest','lower lip pushed up'),'mouthShrugUpper':('at rest','upper lip pushed up'),
'browInnerUp':('at rest','both inner ends up'),'cheekPuff':('at rest','both cheeks blown out'),'tongueOut':('inside','tongue fully out'),
**{k+s:('at rest',t) for s in ('Left','Right') for k,t in {
 'eyeSquint':'lower lid pushed up','mouthDimple':'corner pulled back','mouthStretch':'corner pulled sideways','mouthPress':'lips pressed on this side',
 'mouthLowerDown':'lower lip down on this side','mouthUpperUp':'upper lip up on this side','mouthSmile':'corner lifted fully','mouthFrown':'corner pulled fully down',
 'browDown':'brow pulled down and in','browOuterUp':'outer end up','cheekSquint':'cheek pushed up','noseSneer':'nostril side raised'}.items()},
**{'eyeBlink'+s:('at rest','shut') for s in ('Left','Right')},**{'eyeWide'+s:('at rest','widest') for s in ('Left','Right')},
**{f'eyeLook{d}{s}':('straight ahead','{%s:g} degrees %s'%(deg,t)) for s in ('Left','Right') for d,deg,t in
  [('In','gazeRight','toward the nose'),('Out','gazeRight','away from the nose'),('Up','gazeUp','up'),('Down','gazeUp','down')]},
'breath':('end of a relaxed breath out','deepest breath in, chest 0.1 of a head deeper'),
}
# Controls already in real units: the values to draw, the unit and the meaning of zero.
UNITS={
'yaw':([-30,-15,0,15,30],'degrees','square to the picture, plus turns toward B'),
'pitch':([-30,-15,0,15,30],'degrees','eye to ear line level with the ground, plus lifts the chin'),
'roll':([-30,-15,0,15,30],'degrees','eyes level, plus leans the crown toward B'),
'head':([-.5,-.25,0,.25,.5],'head heights','at the camera distance, plus comes toward the lens'),
'chestYaw':([-30,-15,0,15,30],'degrees','square to the picture, plus turns toward B'),
'chestPitch':([-20,-10,0,10,20],'degrees','upright, plus leans back'),
'chestRoll':([-20,-10,0,10,20],'degrees','upright, plus leans toward B'),
'shoulderLiftA':([-.1,0,.1,.2],'head heights','hanging relaxed, plus is up'),'shoulderLiftB':([-.1,0,.1,.2],'head heights','hanging relaxed, plus is up'),
'shoulderForwardA':([-.15,0,.15,.3],'head heights','square to the chest, plus is forward'),'shoulderForwardB':([-.15,0,.15,.3],'head heights','square to the chest, plus is forward'),
}
def meaning(channel,degrees):
    """Words for one group.name channel. The curve and the simple control for the jaw start from different zeros."""
    group,name=channel.split('.')
    if channel=='arkit.jawOpen':return dict(zero='at rest',one=MEANING['jawOpen'][1].format(**degrees))
    if name in UNITS:return dict(unit=UNITS[name][1],zero=UNITS[name][2])
    t=[s.format(**degrees) for s in MEANING[name]]
    return dict(zip(['minusOne','zero','one'] if len(t)==3 else ['zero','one'],t))

def joints(frame,cam):
    """Scene positions of the keyed joints as (point, depth is keyed)."""
    body=dict(frame['body']);depth=frame['depth'];torso=frame['torso'];out={}
    for q in 'AB':
        if q in frame['hands']:body['wrist'+q]=frame['hands'][q][0]
    head=depth.get('head',0.);chest=depth.get('chest',head)
    base={'head':head,'chest':chest,'neck':(head+chest)/2,'torsoBase':chest}
    chain=[('elbow','shoulder'),('wrist','elbow'),('hip','torsoBase'),('knee','hip'),('ankle','knee'),('heel','ankle'),('toe','heel')]
    for q in 'AB':
        far=chest
        if 'chest' in body and 'shoulder'+q in body:
            # A turned chest carries one shoulder toward the lens and the other away.
            across=(body['shoulder'+q][0]-body['chest'][0])/cam.head
            far-=clip(across*math.tan(math.radians(clip(torso.get('chestYaw',0.),-70,70))),-1.2,1.2)
        base['shoulder'+q]=far+torso.get('shoulderForward'+q,0.)
        for k,parent in chain:
            parent=parent if parent=='torsoBase' else parent+q
            base[k+q]=depth.get(parent,base[parent])
    for k,xy in body.items():out[k]=(cam.scene(xy,depth.get(k,base[k])),k in depth)
    return out

def ranges(numbers):
    """Compact frame ranges for a printed check."""
    runs=[]
    for i in numbers:
        if runs and i==runs[-1][1]+1:runs[-1][1]=i
        else:runs.append([i,i])
    return ', '.join(f'F{a:03}' if a==b else f'F{a:03} to F{b:03}' for a,b in runs[:6])+(' and more' if len(runs)>6 else '')
