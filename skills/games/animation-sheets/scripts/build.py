"""Compile control data, audit the results, then publish a fresh motion package."""
import argparse,base64,csv,gzip,json,math,re,subprocess,sys,shutil,tempfile,wave,zipfile
from pathlib import Path
from fractions import Fraction
sys.dont_write_bytecode=True
import pymupdf as fitz
import score,art,render,rig

FILES=('Animation-Sheets.pdf','Key-Poses.png','Frame-Viewer.html','Motion-Preview.mp4',
       'Pose-Only.mp4','Motion.json','Curves.csv','Animator-Cues.csv','Cue-Markers.srt',
       'Animator-Guide.md','Model-Instructions.txt')
# Present when the score holds the controls they describe.
EXTRA=('Control-Chart.png','Rig-Views.mp4','Face-Curves.csv','Words.csv','Sound.wav')
def conventions(d):
    """How to read the numbers. Shared by the guide and the model instructions."""
    out=[];frames=d['frames'];has=lambda g:any(f[g] for f in frames);c=d.get('camera')
    if c:
        out.append(f"Camera. The head is {c['headHeight']:g} grid units tall, crown to chin, at the camera distance. The lens is {c['lens_mm_35']:g} mm on a full-frame camera, long side of the picture to 36 mm, {'known' if c['lensKnown'] else 'estimated'}. "
            f"That gives a view {c['fovHorizontal']:g} degrees wide and {c['fovVertical']:g} degrees high, with the head {c['distance_heads']:.2f} head heights or about {c['distance_metres']:.2f} m away for a {c['headMetres']:g} m head. Camera tilt is {c['tilt']:g} degrees, plus looks up.")
        out.append("Scene space. The lens is the origin and one unit is one head height. X runs to screen right, Y is true up and Z is level and runs back toward the lens, so a head in front of the lens has a negative Z. The camera sits at the origin, points along minus Z and then pitches up by the camera tilt. Depth is measured along that tilted line. headPose.position is the centre of the head. Multiply by the target head height.")
    if has('angles'):
        out.append("Head angles. Turn by yaw about the upright axis, then pitch about the ear to ear axis, then roll about the nose axis. Zero yaw is square to the picture, so a head off to one side needs some yaw to face the lens. Zero pitch puts the line from the lower eye rim to the ear hole level with the ground. Zero roll puts the eyes level. "
            "As a matrix with X right, Y up and Z out of the face it is Ry(yaw) Rx(-pitch) Rz(-roll). headPose.quaternion holds the same turn as x, y, z, w.")
    if has('depth'):
        out.append("Depth. depth values are in head heights along the camera axis. Zero is the camera distance and plus comes toward the lens. Joints with no depth value are unspecified.")
    if d['controlKey']:
        out.append("Control key. Control-Chart.png draws each control from its lowest to its highest value. controlKey in Motion.json says the same in words, by group and name.")
    if rig.views_ready():
        out.append(f"Rig views. The Rig-Views file shows this same rig in three dimensions, square on and turned {rig.VIEW} degrees toward B, without lens perspective. Pale limbs have no keyed depth, so set their reach on the target rig.")
    if has('expression'):
        rest=', '.join(f'{k} {v:g}' for k,v in d['neutral'].items())
        out.append(f"Resting face. {'Keyed for this character' if d['neutralKeyed'] else 'Generic values'}. {rest}. Every other control rests at 0.")
        g=d['faceDegrees']
        out.append(f"Eyes and jaw. gazeRight 1 turns the eyes {g['gazeRight']:g} degrees toward B, gazeUp 1 turns them {g['gazeUp']:g} degrees up and jawOpen 1 turns the jaw {g['jawOpen']:g} degrees. Zero gaze is straight ahead in the head, not at the lens. eyes holds the same turn in degrees.")
    if has('arkit'):
        k=d['arkit'];line=lambda v:', '.join(v) or 'none'
        out.append("Face curves. Face-Curves.csv has the standard 52 ARKit curves, then headYaw, headPitch and headRoll in degrees. Match columns by name, because some tools order them differently. Left and Right are the character's own sides, so Right is A for a character facing the lens. Zero is the resting face. "
            f"Keyed directly: {line(k['keyed'])}. Worked out from the simpler controls, so treat them as a starting point: {line(k['mapped'])}. Blank and yours to decide: {line(k['open'])}.")
    if any('look' in f for f in frames):
        placed=any('point' in f.get('look',{}) for f in frames);ways={f['look'].get('eyes') for f in frames if 'look' in f}
        out.append("Look target. look.target names what the eyes are on."+(" look.point places it in scene space. The lens is at 0, 0, 0. Aim each eye at that point from its own centre so that near targets converge." if placed else '')
            +(" Where look.eyes is keyed, the gaze keys set the timing of each change." if 'keyed' in ways else '')
            +(" Where look.eyes is aimed, the gaze was worked out from the target with a short fixed ease, so time the change yourself." if 'aimed' in ways else '')+" Frames without look have no fixed target.")
    if has('torso'):
        out.append("Torso. breath runs from 0, the end of a relaxed breath out, to 1, the deepest breath in, and quiet breathing peaks near 0.2. Chest angles use the head order and signs. shoulderLift and shoulderForward are in head heights from a relaxed shoulder, and the shoulder positions already include them. Do not add them twice.")
    if d['speech']:
        out.append("Speech. speech in Motion.json and Words.csv give the first and last frame of each word. "+("Each mouth shape holds until the next one. "+'. '.join(f'{k} is {v}' for k,v in d['mouthShapes'].items())+'.' if d['mouthShapes'] else ''))
    if d.get('sound'):
        s=d['sound'];out.append(f"Sound. Sound.wav starts at F000 and has the exact length of the action. It is heard from F{s['first']:03} to F{s['last']:03}.")
    return out
def write_guides(d,out):
    fps,n=d['fps'],d['frames_total']
    w,h=d['space']['width'],d['space']['height']
    clock=f"{n} frames at {d['rate']} fps. Start at F000, hold F{n-1:03} for one sample and finish at {n/fps:.6f} seconds."
    space=f"Use the {w:g} by {h:g} animation grid. X runs right and Y runs down from the top left. A and B begin on screen left and right respectively. Keep the same chains through crossings."
    if 'support' in d['space']:space+=f" The support line is at Y {d['space']['support']:g}."
    lines=[f"# {d['title']}",'## Timing',clock,space,
           "Keep the grid aspect ratio. Multiply X and Y by the same scale. Roll is clockwise positive. Positive yaw turns right. Positive pitch lifts the chin. Solve the camera-plane targets with fixed bone lengths.",
           *(['## What the numbers mean']+said if (said:=conventions(d)) else []),
           '## Acting notes']
    for e in d['events']:
        lines.append(f"**F{e['start']:03} to F{e['end']:03} | {e['title']}**  \n{e['cue']}")
    lines+=['## Rig notes']+d['rigNotes']+[
         "In Motion.json, frames[f] contains the controls at f / fps seconds. Each cueId indexes events. Event bounds include both endpoints. Curves.csv gives one row per frame. Blank fields are unspecified. Cue-Markers.srt gives timed labels and Animator-Cues.csv includes the directions.",
         "Use the viewer's main pose for global travel. The detail panel follows active hands. Step with the arrow keys, hold Shift to move ten frames, or use the action menu. Repeat jumps back to the opening pose.",
         "Use the larger arcs to set timing before animating small corrections. Maintain support contacts and respect the order of releases. Estimate hidden depth on the target rig. Avoid smoothing across abrupt contacts, blinks or gaze changes."]
    if any(f['hands'] for f in d['frames']):
        lines.append("Each hand uses 21 projected points. Point 0 is the wrist. Points 1 to 4 are the thumb base, knuckle, hinge and tip. Index, middle, ring and little fingers use four points each from knuckle to tip. See hand_order and hand_edges. Keep target bone lengths. Use fingertip distance together with the contact notes to place the pads.")
    if any(f['expression'] for f in d['frames']):
        lines.append("Zero lid opening is a blink. Blend the brows, jaw and lip corners separately. Teeth follow their supporting bones. Treat tooth and tongue visibility as silhouettes. A hidden tongue has no prescribed position.")
    if any(f['surface'] for f in d['frames']):
        lines.append("Surface weights run from zero to one. One is the strongest suggested correction in this action. Apply wrist and fingertip pressure locally and conserve volume. Use neck and forearm effort to guide restrained muscle changes. The fold, pull and shear controls describe material response. Loose endpoints already include their own delay.")
    lines.append("Relative controls are rig suggestions. Treat depth, occluded joints, pad compression and material response as estimates. Match the timing and contact silhouettes before adjusting these details.")
    (out/'Animator-Guide.md').write_text('\n\n'.join(lines)+'\n',encoding='utf8')
    prompt=[f"Animate {d['title']} on the target rig.",clock,space,
            "Use Motion.json for numerical targets and Animation-Sheets.pdf for the pose drawings. The events contain the acting notes. Preserve the timing of holds, reversals and overlapping actions. Keep appearance choices independent of the movement.",
            *conventions(d),
            "Use the hand_order map for hand chains. Keep the small asymmetries in the gaze, lids, lips and fingers wherever keyed. Preserve projected contact while respecting target anatomy. Treat surface weights as animation directions. Leave missing controls unconstrained.",
            *d['rigNotes'],"Deliver only the intended scene and motion. Leave out control markers, captions, charts and guide lines."]
    (out/'Model-Instructions.txt').write_text('\n\n'.join(prompt)+'\n',encoding='utf8')

def check(cond,what):
    if not cond:raise ValueError(what)

def verify(out,files):
    d=json.loads((out/'Motion.json').read_text(encoding='utf8'))
    said={art.saying(f) for f in d['frames']}
    n=d['frames_total'];rate=Fraction(d['rate'])
    check(n==len(d['frames']),'Sample count')
    for f in files:
        p=out/f
        check(p.is_file() and p.stat().st_size>0,'Missing '+f)
        if f=='Motion.json':score.audit(score.public(d))
        elif f=='Curves.csv':score.audit(p.read_text(encoding='utf8').split('\n')[0])
        elif p.suffix in ('.csv','.md','.txt','.srt') and f!='Words.csv':score.audit(p.read_text(encoding='utf8'))
    with fitz.open(out/'Animation-Sheets.pdf') as doc:
        check(len(doc)>0,'No pages')
        for p in doc:
            score.audit(p.get_text())
            check(not p.get_images(),'Unexpected raster')
        for value in doc.metadata.values():score.audit(value or '')
    with (out/'Curves.csv').open(encoding='utf8',newline='') as fh:
        rows=list(csv.DictReader(fh))
    check(len(rows)==n,'CSV row count')
    for i,row in enumerate(rows):
        frame=d['frames'][i]
        check(frame['f']==i and abs(frame['seconds']-i/d['fps'])<1e-6,'Timing')
        check(all(row[k]==str(v) for k,v in score.flatten(frame)),'CSV sample mismatch')
        ev=d['events'][frame['cueId']]
        check(ev['start']<=i<=ev['end'],'Cue coverage')
    page=(out/'Frame-Viewer.html').read_text(encoding='utf8')
    blob=page.split("const pack='")[1].split("'")[0]
    text=re.sub(r'<(script|style)\b[^>]*>.*?</\1>', '', page, flags=re.S|re.I)
    score.audit(re.sub('<[^>]+>',' ',text))
    check('@@' not in page and not re.search(r'(?:src|href)\s*=\s*["\x27]https?://',page,re.I),'External link or placeholder')
    expanded=gzip.decompress(base64.b64decode(blob)).decode()
    obj=json.loads(expanded)
    check(obj['data']==d and len(obj['draw'])==n,'Viewer sample mismatch')
    for frame in obj['draw']+obj['key']:
        for op in frame:
            if op[0]=='t' and op[3] not in said:score.audit(op[3])
    for f in [f for f in files if f.endswith('.mp4')]:
        heard='Sound.wav' in files and f=='Motion-Preview.mp4'
        details=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(out/f)]))
        streams=details['streams']
        check([s['codec_type'] for s in streams]==['video']+['audio']*heard and streams[0]['codec_name']=='h264','Unexpected stream')
        check(int(streams[0]['nb_frames'])==n and Fraction(streams[0]['avg_frame_rate'])==rate,'Preview clock mismatch')
        for tags in (*(s.get('tags',{}) for s in streams),details['format'].get('tags',{})):
            for k in ['title','artist','comment','description','location','copyright']:check(k not in tags,'Unexpected metadata')
    if 'Sound.wav' in files:
        with wave.open(str(out/'Sound.wav')) as w:check(abs(w.getnframes()/w.getframerate()-n/d['fps'])<.002,'Sound length')
    return d

def hear(path,start,n,fps):
    """Which frames the sound covers, checked before anything is drawn."""
    check(path.is_file(),'Check the sound file')
    found=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=duration:format=duration','-of','json',str(path)]))
    check(found.get('streams'),'The sound file has no audio')
    length=float(found['streams'][0].get('duration') or found['format']['duration'])
    first=max(0,math.ceil(-start*fps-1e-6));last=min(n,math.floor((length-start)*fps+1e-6))-1
    check(first<=last,'The sound does not reach the action. Check --sound-start')
    return dict(first=first,last=last),[f'The sound covers only F{first:03} to F{last:03}. The rest is silent.']*(first>1 or last<n-2)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('score',type=Path);p.add_argument('destination',type=Path)
    p.add_argument('--sound',type=Path,help='Sound the user may share. Only its audio is used, never its name')
    p.add_argument('--sound-start',type=float,default=0,help='Seconds into that file at which F000 falls. Negative when the sound begins after F000')
    args=p.parse_args()
    spec=json.loads(args.score.read_text(encoding='utf-8-sig'))
    d,warnings=score.build_score(spec)
    if args.sound:
        d['sound'],gaps=hear(args.sound,args.sound_start,d['frames_total'],d['fps']);warnings+=gaps
    out=args.destination.resolve()
    if out.exists():raise FileExistsError("Choose a fresh output directory")
    for cmd in ('ffmpeg','ffprobe'):
        check(shutil.which(cmd),'Missing '+cmd)
    out.parent.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(prefix='motion-',dir=out.parent) as stage:
        work=Path(stage)
        art.load(d)
        score.tables(d,work)
        write_guides(d,work)
        charts=render.sheets(work)
        render.viewer(work,charts,(args.sound.resolve(),args.sound_start) if args.sound else None)
        files=(*FILES,*(f for f in EXTRA if (work/f).exists()))
        verify(work,files)
        archive=work/'Animation-Pack.zip'
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as pkg:
            for f in files:pkg.write(work/f,f)
        with zipfile.ZipFile(archive) as pkg:
            check(tuple(pkg.namelist())==files and pkg.testzip() is None,'Archive validation failed')
        out.mkdir()
        for f in (*files,archive.name):shutil.copyfile(work/f,out/f)
    print(out/'Animation-Pack.zip',d['frames_total'],'frames',len(d['events']),'cues')
    if c:=d.get('camera'):print(f"Camera {c['distance_heads']:.2f} head heights or {c['distance_metres']:.2f} m from the head, {c['lens_mm_35']:g} mm, tilt {c['tilt']:g}")
    for w in warnings:print('CHECK',w)
if __name__=='__main__':main()
