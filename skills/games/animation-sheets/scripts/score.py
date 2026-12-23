"""Rebuild a public motion score from numerical controls and approved acting notes."""
import csv, json, re, math, copy
from pathlib import Path
from fractions import Fraction
import numpy as np
from scipy.interpolate import PchipInterpolator
import solve

DIGITS=['wrist']+[d+'_'+j for d in ['thumb','index','middle','ring','little'] for j in
    (['CMC','MCP','IP','tip'] if d=='thumb' else ['MCP','PIP','DIP','tip'])]
EDGES=[[d,d+1] for d in range(1,21) if d%4]+[[0,d] for d in [1,5,9,13,17]]+[[5,9],[9,13],[13,17]]
BODY='head neck chest torsoBase'.split()+[k+q for q in 'AB' for k in 'shoulder elbow wrist hip knee ankle heel toe'.split()]
FACE='gazeRight gazeUp lidOpenA lidOpenB browLiftA browLiftB browGather jawOpen lipGap upperTeeth lowerTeeth lipPress lipStretch cornerUpA cornerUpB tongueShow tongueLift tongueOffset'.split()
SURF='foldA edgePull diagonalShear wristLoadA wristLoadB gripPressure fingertipPressure forearmDrive neckBrace padCrease cheekLift looseLag'.split()
CLOTH='edgeA edgeB looseEndA looseEndB'.split()
TORSO='breath chestYaw chestPitch chestRoll shoulderLiftA shoulderLiftB shoulderForwardA shoulderForwardB'.split()
SIGNED='gazeRight gazeUp tongueOffset cornerUpA cornerUpB'.split()
KNOWN='title fps count width height support camera neutral targets lookAt calibration speech events plates channels frames contacts rigNotes hand_order'.split()
GROUPS={'body':BODY,'angles':['roll','yaw','pitch'],'depth':BODY+['headSize'],'torso':TORSO,'hands':['A','B'],
        'expression':FACE,'arkit':solve.ARKIT,'surface':SURF,'cloth':CLOTH}
TOPICS='poses body hands eyes mouth cloth surface'.split()
BAD=re.compile(r'(?i)\b(?:videos?|clips?|footage|source\w*|references?|recordings?|originals?|tiktok|youtube|instagram|actors?|dancers?|performer\w*|subjects?|identit\w*|age[ds]?|aging|teen\w*|youth\w*|minor[s]?|adult[s]?|child\w*|kid[s]?|young\w*|elder\w*|women|men|man|woman|girl\w*|boy[s]?|baby|toddler\w*|gender|ethnic\w*|biometric\w*|filmed|captured|extracted|derived|download\w*|trace[sd]?|track(?:ed|ing)|optical flow|mp4s?|mov|webm|avi|urls?|usernames?|selfie|real person|modelled on|inspired by|based on|provided media|sampled from)\b|\b\d+\s*(?:yo|y/o|years?|yrs?|months?)[- ]*(?:old)?\b|https?://|www\.|@|[A-Z]:\\|(?:^|\s)/(?:Users|home|mnt|tmp)/')
def audit(txt):
    """Stop provenance and personal detail. Spoken words are checked separately by spoken()."""
    m=BAD.search(txt)
    if m:raise ValueError("Rewrite as a pure acting direction. Flagged term "+repr(m.group(0)))
def note(value,limit):
    s=' '.join(value.split())
    if not s or len(s)>limit or not re.fullmatch(r"[A-Za-z0-9][a-zA-Z0-9 .,'()+%/!?-]*",s):
        raise ValueError(f"Use plain English direction within {limit} characters. Check {s[:50]!r}")
    audit(s)
    return s
def spoken(value):
    s=' '.join(str(value).split())
    if not s or len(s)>24 or re.search(r'[@/\\:<>|{}\[\]_=]|\w\.\w|^[+-]',s):raise ValueError(f'Check the spoken word {s[:30]!r}')
    return s
def limits(group,key):
    if group in ('expression','arkit','surface') or key=='breath':return (-1 if key in SIGNED else 0),1
    if group=='angles' or key.startswith('chest') and group=='torso':return -180,180
    if group=='torso':return -1,1
    return -np.inf,np.inf
def speech(rows,n,fps):
    out=[]
    for r in rows:
        a,b=int(r['start']),int(r['end'])
        if not 0<=a<=b<n:raise ValueError(f'The spoken word at F{a} must end between F{a} and the last frame F{n-1}')
        if out and a<=out[-1]['end']:raise ValueError(f'Order the spoken words at F{a}')
        d=dict(start=a,end=b,startSeconds=round(a/fps,5),endSeconds=round((b+1)/fps,5))
        if r.get('word'):d['word']=spoken(r['word'])
        shapes=[]
        for f,s in sorted((int(f),s) for f,s in r.get('shapes',{}).items()):
            if not a<=f<=b or s not in solve.SHAPES:raise ValueError(f'Check mouth shape {s!r} at F{f}. Use {" ".join(solve.SHAPES)}')
            shapes.append([f,s])
        if shapes:d['shapes']=shapes
        if not ('word' in d or shapes):raise ValueError(f'Give a word or mouth shapes at F{a}')
        out.append(d)
    return out
def targets(src):
    out={'lens':dict(point=[0,0,0])}
    for name,t in src.items():
        name=note(name,24)
        if name in ('lens','none') or len(set(t)&{'point','grid','follow'})!=1:raise ValueError('Give target '+name+' one of point, grid or follow')
        if 'follow' in t and t['follow'] not in BODY:raise ValueError('Unknown joint '+t['follow'])
        d={k:([round(float(x),4) for x in v] if k!='follow' else v) for k,v in t.items() if k in ('point','grid','follow')}
        if 'grid' in d:d['forward']=float(t.get('forward',0))
        if len(d.get('point',[0]*3))!=3 or len(d.get('grid',[0]*2))!=2:raise ValueError('Check target '+name)
        out[name]=d
    return out
def look(frames,held,places,cam,neutral,degrees,fps,authored):
    """Place each target, fill unkeyed eye direction from it and report where keyed eyes disagree."""
    misses={};limit={};seen={};previous=None;since=0;ease=max(1,round(.07*fps))
    def needed(d,name):
        t=places[name]
        if cam is None or 'head' not in d['body'] or len(d['angles'])<3:
            if name!='lens':raise ValueError(f"Look target {name} at F{d['f']} needs camera, body.head and all three head angles")
            return None,None
        where=None
        if 'point' in t:where=np.array(t['point'],dtype=float)
        elif 'grid' in t:where=cam.scene(t['grid'],t['forward'])
        else:
            where=solve.joints(d,cam).get(t['follow'],(None,))[0]
            if where is None and name!=held[d['f']]:where=seen.get(name)  # leaving a joint that has just gone
            if where is None:raise ValueError(f"Look target joint {t['follow']} is missing at F{d['f']}")
        seen[name]=where
        return where,solve.aim(d['headPose']['position'],d['angles'],where)
    for i,d in enumerate(frames):
        name=held[i]
        if i==0 or name!=held[i-1]:previous,since=(held[i-1] if i else None),i
        if name in (None,'none'):continue
        where,turned=needed(d,name)
        d['look']={'target':name,**({'eyes':'keyed'} if i in authored else {})}
        if where is None:continue
        d['look']['point']=[round(float(v),4) for v in where]
        goal=np.array([turned[0]/degrees['gazeRight'],turned[1]/degrees['gazeUp']])
        if i in authored:
            ex=solve.face(d['expression'],d['arkit'],neutral)[0]
            for k,v in zip(('gazeRight','gazeUp'),goal):  # an axis nobody keyed comes from the target
                if k not in ex:ex[k]=d['expression'][k]=round(solve.clip(v,-1),5)+0.
            miss=math.hypot((ex['gazeRight']-goal[0])*degrees['gazeRight'],(ex['gazeUp']-goal[1])*degrees['gazeUp'])
            closed=max(ex.get('lidOpenA',1),ex.get('lidOpenB',1))<.15
            if miss>12 and not closed:misses.setdefault(name,{})[i]=miss
            continue
        d['look']['eyes']='aimed'
        if np.abs(goal).max()>1.02:limit.setdefault(name,[]).append(i)
        if previous not in (None,'none') and i-since<ease:
            start=needed(d,previous)[1];t=(i-since+1)/(ease+1);t=t*t*(3-2*t)
            goal=np.array([start[0]/degrees['gazeRight'],start[1]/degrees['gazeUp']])*(1-t)+goal*t
        d['expression']['gazeRight'],d['expression']['gazeUp']=(round(solve.clip(v,-1),5)+0. for v in goal)
    said=[f"Keyed eyes miss {k} by up to {max(m.values()):.0f} degrees at {solve.ranges(m)}. Check the camera tilt, head angles, eye keys or target." for k,m in misses.items()]
    return said+[f"The eyes cannot turn far enough to reach {k} at {solve.ranges(m)}. Check the camera tilt, head angles or target." for k,m in limit.items()]
def expand(src,n):
    data=[{g:{} for g in GROUPS} for _ in range(n)]
    for name,keys in src['channels'].items():
        g,k=name.split('.')
        if g not in GROUPS or k not in GROUPS[g]:raise ValueError('Unknown channel '+name)
        points=sorted((int(i),v) for i,v in keys.items())
        if not points or points[0][0]<0 or points[-1][0]>=n:raise ValueError('Bad key interval '+name)
        if any(v is None for _,v in points):raise ValueError('Resolve missing anchors in '+name)
        x=[i for i,_ in points]
        vals=np.array([v for _,v in points],dtype=float)
        samples=PchipInterpolator(x,vals,axis=0)(np.clip(np.arange(n),x[0],x[-1])) if len(x)>1 else np.repeat(vals,n,axis=0)
        for i,v in enumerate(samples):data[i][g][k]=v.round(4).tolist()
    return data
def build_score(src):
    n=int(src.get('count',len(src.get('frames',[]))))
    if n<2:raise ValueError("Need at least two frames")
    if odd:=set(src)-set(KNOWN):raise ValueError('Unknown field '+sorted(odd)[0]+'. Use '+', '.join(KNOWN))
    rate=Fraction(str(src['fps'])).limit_denominator(100000)
    if not 0<rate<=360:raise ValueError('Check sample rate')
    fps=float(rate)
    w=float(src['width']);h=float(src['height'])
    if not (0<w<=10000 and 0<h<=10000):raise ValueError('Check grid')
    title=note(src['title'],29)
    space=dict(width=w,height=h,axes='Origin top left. X right, Y down.',A='Starts screen left',B='Starts screen right',
               angles='Degrees. Turn by yaw, then pitch, then roll. Zero yaw is square to the picture, zero pitch is a level eye to ear line, zero roll is level eyes. Positive yaw right, pitch chin up, roll clockwise.',
               scene='Lens at the origin. One unit is one head height. X right, Y true up, Z level and back toward the lens. The camera points along minus Z, then pitches up by the tilt. Depth runs along that tilted line.',
               sides='For a character facing the lens, A is their own right and B their own left.')
    if 'support' in src:space['support']=float(src['support'])
    degrees={k:float(src.get('calibration',{}).get(k,v)) for k,v in solve.DEGREES.items()}
    if set(src.get('calibration',{}))-set(degrees) or not all(1<=v<=60 for v in degrees.values()):raise ValueError('Calibrate gazeRight, gazeUp and jawOpen in degrees only')
    cam=solve.Camera(src['camera'],w,h) if 'camera' in src else None
    rest=dict(src.get('neutral',{}))
    for k,v in rest.items():
        if k not in FACE+GROUPS['angles'] or k in ('gazeRight','gazeUp'):raise ValueError('Unknown resting control '+k)
        rest[k]=float(v)
        if k in FACE and not (-1 if k in SIGNED else 0)<=rest[k]<=1:raise ValueError('Resting value '+k)
    neutral={**solve.NEUTRAL,**rest}
    places=targets(src.get('targets',{}))
    events=[]
    for e in src['events']:
        f=int(e['start'])
        if f<0 or f>=n or (events and f<=events[-1]['start']):raise ValueError('Order the acting cues')
        if events:events[-1]['end']=f-1
        events.append(dict(start=f,end=n-1,title=note(e['title'],30),cue=note(e['cue'],132)))
    if not events or events[0]['start']!=0:raise ValueError('Begin the acting cues at F000')
    plates={}
    for key,rows in src.get('plates',{}).items():
        if key not in TOPICS:raise ValueError(key)
        plates[key]=[]
        for frame,title2,cue in rows:
            if not 0<=frame<n or (plates[key] and plates[key][-1][0]>=frame):raise ValueError("Check sheet keys "+key)
            plates[key].append([int(frame),note(title2,28),note(cue,118)])
    frames=[]
    raw=src['frames'] if 'frames' in src else expand(src,n)
    if n!=len(raw):raise ValueError("Frame count mismatch")
    if 'hand_order' in src and src['hand_order']!=DIGITS:raise ValueError('Map hand chains to canonical order first')
    idx=0
    contacts=src.get('contacts',{})
    held={}
    aims={int(k):v for k,v in src.get('lookAt',{}).items()}
    if any(not 0<=k<n for k in aims) or any(v not in (*places,'none') for v in aims.values()):raise ValueError('Check lookAt frames and target names')
    said=speech(src.get('speech',[]),n,fps)
    given={g:set() for g in GROUPS}
    looking=[];authored=set()
    for i,r in enumerate(raw):
        if r.get('f',i)!=i:raise ValueError(f"Out-of-order frame {i}")
        if idx+1<len(events) and i>=events[idx+1]['start']:idx+=1
        odd=set(r)-set(GROUPS)-{'f','seconds','cueId','contact'} or {f'{g}.{k}' for g in GROUPS for k in set(r.get(g) or {})-set(GROUPS[g])}
        if odd:raise ValueError(f'Unknown control {sorted(odd)[0]} at F{i}')
        d=dict(f=i,seconds=round(i/fps,8),cueId=idx)
        for group,fields in GROUPS.items():
            d[group]={}
            for key in fields:
                v=r.get(group,{}).get(key)
                if v is None:continue
                a=np.asarray(v,dtype=float)
                shape={'body':(2,),'cloth':(2,),'hands':(21,2)}.get(group,())
                if a.shape!=shape or not np.isfinite(a).all():raise ValueError(f'Check {group}.{key} F{i}')
                low,high=limits(group,key)
                if group not in ('body','hands','cloth') and not low<=a<=high:raise ValueError(f'{group}.{key} at F{i} must stay within {low} and {high}')
                d[group][key]=a.round(5).tolist()
                given[group].add(key)
        if not any(d[g] for g in ('body','hands','expression','arkit')):raise ValueError('Missing motion')
        if 'head' in d['body'] and cam is None:raise ValueError('Add camera with headHeight and lens. See the control specification')
        if (d['depth'] or any('follow' in t for t in places.values())) and cam is None:raise ValueError('Depth and look targets need camera')
        if d['angles'] and len(d['angles'])<3:raise ValueError(f'Key roll, yaw and pitch together at F{i}')
        if 'headSize' in d['depth']:
            size=d['depth'].pop('headSize')
            if 'head' in d['depth'] or size<=0:raise ValueError('Key depth.head or depth.headSize, not both')
            d['depth']['head']=round(cam.forward(size),5)
        if 'head' in d['body']:
            d['headPose']=dict(position=[round(float(v),5) for v in cam.scene(d['body']['head'],d['depth'].get('head',0.))])
            if d['angles']:d['headPose']['quaternion']=solve.quaternion(d['angles']['yaw'],d['angles']['pitch'],d['angles']['roll'])
        looking.append(aims.get(i,looking[-1] if looking else None))
        if any(k in d['expression'] for k in ('gazeRight','gazeUp')) or any(k.startswith('eyeLook') for k in d['arkit']):authored.add(i)
        if str(i) in contacts:held=contacts[str(i)]
        c=r.get('contact',held)
        d['contact']={key:note(c[key],32) for key in ('clasp','upperNotch','lowerV','support','grip','touch','footA','footB','state') if c.get(key)}
        if len(d['hands'])==2:
            d['contact']['tipDistance2D']={k:round(math.dist(d['hands']['A'][j],d['hands']['B'][j]),3)
                    for j,k in zip([4,8,12,16,20],['thumb','index','middle','ring','little'])}
        frames.append(d)
    own=set(given['arkit'])
    warnings=[]
    has_eyes=bool(given['expression']&{'gazeRight','gazeUp','lidOpenA','lidOpenB'}) or any(k.startswith('eye') for k in own)
    has_face=bool(given['expression'] or own)
    if has_face and 'neutral' not in src:raise ValueError('Add neutral with the resting face, or an empty object to accept a generic one')
    if has_eyes and not aims:raise ValueError('Add lookAt keyed by frame. Use lens, a named target, or none where it cannot be told')
    warnings+=look(frames,looking,places,cam,neutral,degrees,fps,authored)
    for d in frames:
        d['expression'],d['arkit']=solve.face(d['expression'],d['arkit'],neutral,d['surface'].get('cheekLift'))
        ex=d['expression']
        if 'gazeRight' in ex and 'gazeUp' in ex:
            d['eyes']=dict(yaw=round(ex['gazeRight']*degrees['gazeRight'],3)+0.,pitch=round(ex['gazeUp']*degrees['gazeUp'],3)+0.)
    for w0 in said:
        for f in range(w0['start'],w0['end']+1):
            d=frames[f]['speech']={k:w0[k] for k in ('word',) if k in w0}
            shape=[s for at,s in w0.get('shapes',[]) if at<=f]
            if shape:d['shape']=shape[-1]
    present={k for d in frames for k in d['arkit']}
    curves=dict(names=solve.ARKIT,keyed=[k for k in solve.ARKIT if k in own],mapped=[k for k in solve.ARKIT if k in present-own],
                open=[k for k in solve.ARKIT if k not in present])
    order=[('angles',GROUPS['angles']),('depth',['head']),('torso',TORSO),('expression',FACE),('arkit',curves['keyed']+curves['mapped'])]
    used=[f'{g}.{k}' for g,names in order for k in names if any(k in d[g] for d in frames)]
    if not given['torso'] and given['body']&{'chest','shoulderA','shoulderB'}:warnings.append('No torso curves. Add breath, chest turn and shoulder lift if they can be seen.')
    if cam and not given['depth']-{'headSize','head'} and given['body']&{'wristA','wristB','elbowA','elbowB'} | given['hands']:warnings.append('No arm depth. Key depth where an arm reaches toward or away from the lens.')
    if given['body']&{'head'} and not given['depth']&{'head','headSize'}:warnings.append('No forward and back head movement. Key depth.headSize or depth.head unless the head keeps its distance.')
    if has_face and not own:warnings.append('No separate face curves. Key arkit curves for cheeks, lower lids, inner brows or lip push where they show.')
    if given['expression']&{'jawOpen','lipGap'} and not said:warnings.append('No words or mouth shapes. Add speech if the mouth is talking or singing.')
    info=dict(title=title,format='Animation controls 3.0',fps=fps,rate=str(rate),frames_total=n,duration_seconds=n/fps,frame_origin=0,
              space=space,hand_order=DIGITS,hand_edges=EDGES,events=events,frames=frames,plates=plates,
              rigNotes=[note(t,185) for t in src.get('rigNotes',[])],
              neutral=neutral,neutralKeyed=bool(rest),faceDegrees=degrees,
              controlKey={k:solve.meaning(k,degrees) for k in used},
              arkit=curves,targets=places if aims else {},speech=said,
              mouthShapes={k:v for k,v in solve.SHAPES.items() if any(k==s for r in said for _,s in r.get('shapes',[]))})
    if cam:info['camera']=cam.info()
    audit(public(info))
    return info,warnings

def public(info):
    """Everything written by the author except the spoken words, which spoken() has checked."""
    rows=[{k:v for k,v in d.items() if k!='speech'} for d in info['frames']]
    return json.dumps({**info,'frames':rows,'speech':[]})

def flatten(x,p=''):
    if isinstance(x,dict):
        for k,v in x.items():yield from flatten(v,p+k+'.')
    elif isinstance(x,list):
        for i,v in enumerate(x):yield from flatten(v,p+(DIGITS[i] if len(x)==21 else 'xyzw'[i])+'.')
    else:yield p[:-1],x

def tables(info,out):
    fps=info['fps']
    (out/'Motion.json').write_text(json.dumps(info,allow_nan=False,separators=(',',':')),encoding='utf8')
    rows=[dict(flatten(d)) for d in info['frames']]
    keys=list(dict.fromkeys(k for r in rows for k in r))
    with (out/'Curves.csv').open('w',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=keys)
        w.writeheader()
        w.writerows(rows)
    if info['arkit']['keyed'] or info['arkit']['mapped']:
        with (out/'Face-Curves.csv').open('w',newline='',encoding='utf8') as f:
            w=csv.writer(f);w.writerow(['frame','seconds',*solve.ARKIT,'headYaw','headPitch','headRoll'])
            for d in info['frames']:
                w.writerow([d['f'],d['seconds'],*(d['arkit'].get(k,'') for k in solve.ARKIT),*(d['angles'].get(k,'') for k in ('yaw','pitch','roll'))])
    if info['speech']:
        with (out/'Words.csv').open('w',newline='',encoding='utf8') as f:
            w=csv.writer(f);w.writerow(['first_frame','last_frame_inclusive','in_s','out_exclusive_s','word','mouth_shapes'])
            for r in info['speech']:
                w.writerow([r['start'],r['end'],r['startSeconds'],r['endSeconds'],r.get('word',''),' '.join(f'F{f:03}:{s}' for f,s in r.get('shapes',[]))])
    def stamp(i):
        s,m=divmod(round(1000*i/fps),1000)
        return f'{s//3600:02}:{s//60%60:02}:{s%60:02},{m:03}'
    with (out/'Animator-Cues.csv').open('w',newline='',encoding='utf8') as cf,(out/'Cue-Markers.srt').open('w',encoding='utf8') as sf:
        w=csv.writer(cf);w.writerow(['cueId','first_frame','last_frame_inclusive','duration_frames','in_s','out_exclusive_s','beat','animator_note'])
        for k,e in enumerate(info['events']):
            a,b=e['start'],e['end']+1
            w.writerow([k,a,b-1,b-a,round(a/fps,8),round(b/fps,8),e['title'],e['cue']])
            sf.write(f"{k+1}\n{stamp(a)} --> {stamp(b)}\nF{a:03}  |  {e['title']}\n\n")
