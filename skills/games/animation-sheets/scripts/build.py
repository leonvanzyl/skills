"""Compile control data, audit the results, then publish a fresh motion package."""
import argparse,base64,csv,gzip,json,math,re,subprocess,sys,shutil,tempfile,zipfile
from pathlib import Path
from fractions import Fraction
sys.dont_write_bytecode=True
import pymupdf as fitz
import score,art,render

FILES=('Animation-Sheets.pdf','Key-Poses.png','Frame-Viewer.html','Motion-Preview.mp4',
       'Pose-Only.mp4','Motion.json','Curves.csv','Animator-Cues.csv','Cue-Markers.srt',
       'Animator-Guide.md','Model-Instructions.txt')
def write_guides(d,out):
    fps,n=d['fps'],d['frames_total']
    w,h=d['space']['width'],d['space']['height']
    clock=f"{n} frames at {d['rate']} fps. Start at F000, hold F{n-1:03} for one sample and finish at {n/fps:.6f} seconds."
    space=f"Use the {w:g} by {h:g} animation grid. X runs right and Y runs down from the top left. A and B begin on screen left and right respectively. Keep the same chains through crossings."
    if 'support' in d['space']:space+=f" The support line is at Y {d['space']['support']:g}."
    lines=[f"# {d['title']}",'## Timing',clock,space,
           "Keep the grid aspect ratio. Multiply X and Y by the same scale. Roll is clockwise positive. Positive yaw turns right. Positive pitch lifts the chin. Solve the camera-plane targets with fixed bone lengths.",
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
        lines.append("Zero gaze is straight ahead. Positive gazeRight points to B and positive gazeUp lifts the eyes. Zero lid opening is a blink. Blend the brows, jaw and lip corners separately. Teeth follow their supporting bones. Treat tooth and tongue visibility as silhouettes. A hidden tongue has no prescribed position.")
    if any(f['surface'] for f in d['frames']):
        lines.append("Surface weights run from zero to one. One is the strongest suggested correction in this action. Apply wrist and fingertip pressure locally and conserve volume. Use neck and forearm effort to guide restrained muscle changes. The fold, pull and shear controls describe material response. Loose endpoints already include their own delay.")
    lines.append("Relative controls are rig suggestions. Treat depth, occluded joints, pad compression and material response as estimates. Match the timing and contact silhouettes before adjusting these details.")
    (out/'Animator-Guide.md').write_text('\n\n'.join(lines)+'\n',encoding='utf8')
    prompt=[f"Animate {d['title']} on the target rig.",clock,space,
            "Use Motion.json for numerical targets and Animation-Sheets.pdf for the pose drawings. The events contain the acting notes. Preserve the timing of holds, reversals and overlapping actions. Keep appearance choices independent of the movement.",
            "Use the hand_order map for hand chains. Keep the small asymmetries in the gaze, lids, lips and fingers wherever keyed. Preserve projected contact while respecting target anatomy. Treat surface weights as animation directions. Leave missing controls unconstrained.",
            *d['rigNotes'],"Deliver only the intended scene and motion. Leave out control markers, captions, charts and guide lines."]
    (out/'Model-Instructions.txt').write_text('\n\n'.join(prompt)+'\n',encoding='utf8')

def check(cond,what):
    if not cond:raise ValueError(what)

def verify(out):
    d=json.loads((out/'Motion.json').read_text(encoding='utf8'))
    n=d['frames_total'];rate=Fraction(d['rate'])
    check(n==len(d['frames']),'Sample count')
    for f in FILES:
        p=out/f
        check(p.is_file() and p.stat().st_size>0,'Missing '+f)
        if p.suffix in ('.csv','.md','.txt','.srt','.json'):score.audit(p.read_text(encoding='utf8'))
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
    for frame in obj['draw']:
        for op in frame:
            if op[0]=='t':score.audit(op[3])
    for f in FILES[3:5]:
        details=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(out/f)]))
        streams=details['streams']
        check(len(streams)==1 and streams[0]['codec_name']=='h264','Unexpected stream')
        check(int(streams[0]['nb_frames'])==n and Fraction(streams[0]['avg_frame_rate'])==rate,'Preview clock mismatch')
        for tags in (streams[0].get('tags',{}),details['format'].get('tags',{})):
            for k in ['title','artist','comment','description','location','copyright']:check(k not in tags,'Unexpected metadata')
    return d

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('score',type=Path);p.add_argument('destination',type=Path)
    args=p.parse_args()
    spec=json.loads(args.score.read_text(encoding='utf-8-sig'))
    d=score.build_score(spec)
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
        render.sheets(work)
        render.viewer(work)
        verify(work)
        archive=work/'Animation-Pack.zip'
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as pkg:
            for f in FILES:pkg.write(work/f,f)
        with zipfile.ZipFile(archive) as pkg:
            check(tuple(pkg.namelist())==FILES and pkg.testzip() is None,'Archive validation failed')
        out.mkdir()
        for f in (*FILES,archive.name):shutil.copyfile(work/f,out/f)
    print(out/'Animation-Pack.zip',d['frames_total'],'frames',len(d['events']),'cues')
if __name__=='__main__':main()
