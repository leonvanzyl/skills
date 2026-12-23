"""Rebuild a public motion score from numerical controls and approved acting notes."""
import csv, json, re, math, copy
from pathlib import Path
from fractions import Fraction
import numpy as np
from scipy.interpolate import PchipInterpolator

DIGITS=['wrist']+[d+'_'+j for d in ['thumb','index','middle','ring','little'] for j in
    (['CMC','MCP','IP','tip'] if d=='thumb' else ['MCP','PIP','DIP','tip'])]
EDGES=[[d,d+1] for d in range(1,21) if d%4]+[[0,d] for d in [1,5,9,13,17]]+[[5,9],[9,13],[13,17]]
BODY='head neck chest torsoBase'.split()+[k+q for q in 'AB' for k in 'shoulder elbow wrist hip knee ankle heel toe'.split()]
FACE='gazeRight gazeUp lidOpenA lidOpenB browLiftA browLiftB browGather jawOpen lipGap upperTeeth lowerTeeth lipPress lipStretch cornerUpA cornerUpB tongueShow tongueLift tongueOffset'.split()
SURF='foldA edgePull diagonalShear wristLoadA wristLoadB gripPressure fingertipPressure forearmDrive neckBrace padCrease cheekLift looseLag'.split()
CLOTH='edgeA edgeB looseEndA looseEndB'.split()
GROUPS={'body':BODY,'angles':['roll','yaw','pitch'],'hands':['A','B'],'expression':FACE,'surface':SURF,'cloth':CLOTH}
TOPICS='poses body hands eyes mouth cloth surface'.split()
BAD=re.compile(r'(?i)\b(?:videos?|clips?|footage|source\w*|references?|recordings?|originals?|tiktok|youtube|instagram|actors?|dancers?|performer\w*|subjects?|identit\w*|age[ds]?|aging|teen\w*|youth\w*|minor[s]?|adult[s]?|child\w*|kid[s]?|young\w*|elder\w*|women|men|man|woman|girl\w*|boy[s]?|baby|toddler\w*|gender|ethnic\w*|biometric\w*|filmed|captured|extracted|derived|download\w*|trace[sd]?|track(?:ed|ing)|optical flow|mp4s?|mov|webm|avi|urls?|usernames?|selfie|real person|modelled on|inspired by|based on|provided media|sampled from)\b|\b\d+\s*(?:yo|y/o|years?|yrs?|months?)[- ]*(?:old)?\b|https?://|www\.|@|[A-Z]:\\|(?:^|\s)/(?:Users|home|mnt|tmp)/')
def audit(txt):
    m=BAD.search(txt)
    if m:raise ValueError("Rewrite as a pure acting direction. Flagged term "+repr(m.group(0)))
def note(value,limit):
    s=' '.join(value.split())
    if not s or len(s)>limit or not re.fullmatch(r"[A-Za-z0-9][a-zA-Z0-9 .,'()+%/!?-]*",s):
        raise ValueError(f"Use plain English direction within {limit} characters. Check {s[:50]!r}")
    audit(s)
    return s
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
    rate=Fraction(str(src['fps'])).limit_denominator(100000)
    if not 0<rate<=360:raise ValueError('Check sample rate')
    fps=float(rate)
    w=float(src['width']);h=float(src['height'])
    if not (0<w<=10000 and 0<h<=10000):raise ValueError('Check grid')
    title=note(src['title'],29)
    space=dict(width=w,height=h,axes='Origin top left. X right, Y down.',A='Starts screen left',B='Starts screen right',
               angles='Degrees. Positive roll clockwise, yaw right, pitch chin up.')
    if 'support' in src:space['support']=float(src['support'])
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
    for i,r in enumerate(raw):
        if r.get('f',i)!=i:raise ValueError(f"Out-of-order frame {i}")
        if idx+1<len(events) and i>=events[idx+1]['start']:idx+=1
        d=dict(f=i,seconds=round(i/fps,8),cueId=idx)
        for group,fields in GROUPS.items():
            d[group]={}
            for key in fields:
                v=r.get(group,{}).get(key)
                if v is None:continue
                a=np.asarray(v,dtype=float)
                shape={'body':(2,),'cloth':(2,),'hands':(21,2)}.get(group,())
                if a.shape!=shape or not np.isfinite(a).all():raise ValueError(f'Check {group}.{key} F{i}')
                if group in ('expression','surface') and not (-1 if key in ('gazeRight','gazeUp','tongueOffset','cornerUpA','cornerUpB') else 0)<=a<=1:raise ValueError(f'Weight {key} F{i}')
                d[group][key]=a.round(5).tolist()
        if not d['body'] and not d['hands'] and not d['expression']:raise ValueError('Missing motion')
        if str(i) in contacts:held=contacts[str(i)]
        c=r.get('contact',held)
        d['contact']={key:note(c[key],32) for key in ('clasp','upperNotch','lowerV','support','grip','touch','footA','footB','state') if c.get(key)}
        if len(d['hands'])==2:
            d['contact']['tipDistance2D']={k:round(math.dist(d['hands']['A'][j],d['hands']['B'][j]),3)
                    for j,k in zip([4,8,12,16,20],['thumb','index','middle','ring','little'])}
        frames.append(d)
    info=dict(title=title,format='Animation controls 2.0',fps=fps,rate=str(rate),frames_total=n,duration_seconds=n/fps,frame_origin=0,
              space=space,hand_order=DIGITS,hand_edges=EDGES,events=events,frames=frames,plates=plates,
              rigNotes=[note(t,185) for t in src.get('rigNotes',[])])
    audit(json.dumps(info))
    return info

def flatten(x,p=''):
    if isinstance(x,dict):
        for k,v in x.items():yield from flatten(v,p+k+'.')
    elif isinstance(x,list):
        for i,v in enumerate(x):yield from flatten(v,p+(DIGITS[i] if len(x)==21 else 'xy'[i])+'.')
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
    def stamp(i):
        s,m=divmod(round(1000*i/fps),1000)
        return f'{s//3600:02}:{s//60%60:02}:{s%60:02},{m:03}'
    with (out/'Animator-Cues.csv').open('w',newline='',encoding='utf8') as cf,(out/'Cue-Markers.srt').open('w',encoding='utf8') as sf:
        w=csv.writer(cf);w.writerow(['cueId','first_frame','last_frame_inclusive','duration_frames','in_s','out_exclusive_s','beat','animator_note'])
        for k,e in enumerate(info['events']):
            a,b=e['start'],e['end']+1
            w.writerow([k,a,b-1,b-a,round(a/fps,8),round(b/fps,8),e['title'],e['cue']])
            sf.write(f"{k+1}\n{stamp(a)} --> {stamp(b)}\nF{a:03}  |  {e['title']}\n\n")
