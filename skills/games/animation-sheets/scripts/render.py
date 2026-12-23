"""Draw the sheets, offline viewer and silent motion passes."""
import base64,gzip,json,math,os,subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import pymupdf as fitz
import numpy as np
import art as a
import rig
from score import TOPICS

TEMPLATE=Path(__file__).resolve().parents[1]/'assets'/'viewer.html'
SECTIONS={
'key':('What the numbers mean','Each control from its lowest to its highest value. Pairs move together here. A is on screen left, the own right side of a character facing the lens.',[]),
'rig':('Front and three-quarter views','The same rig in three dimensions. The second view turns it 40 degrees toward B. Pale limbs have no keyed depth, so set their reach on the target rig.',[]),
'poses':('Key poses','Read across the rows. Follow the timing, supporting points and direction changes.',[]),
'body':('Weight and travel','Positive roll turns clockwise. X increases toward B. Dotted segments continue beyond the frame.',['body.head','angles.roll','angles.pitch','depth.head','torso.breath','body.chest','torso.shoulderLiftA']),
'hands':('Hands and contact','Each detail follows the hands. The left panel of the viewer gives absolute positions. Dashed lines indicate thumb guides.',['surface.gripPressure','surface.forearmDrive']),
'eyes':('Gaze, lids and brows','Use independent eyelids. Positive horizontal aim points toward B. Keep eye aim separate from head roll.',['expression.gazeUp','expression.lidOpenA','expression.lidOpenB']),
'mouth':('Jaw, lips and tongue','White indicates the tooth bands. Pink inside the opening indicates the tongue edge. Keep the jaw and lip controls separate.',['expression.lipGap','expression.jawOpen','expression.tongueShow']),
'cloth':('Cloth and follow-through','The swatch is a deformation guide. Tune the depth and drag to suit the target material.',['surface.foldA','surface.edgePull','surface.looseLag']),
'surface':('Contact and soft tissue','Use these weights as suggestions for the target rig. Preserve volume and let pressure release before the next action.',['surface.forearmDrive','surface.padCrease','surface.neckBrace'])}
def chart(g,cells):
    """Control key page: the resting face first, then each control at its low, middle and high values."""
    w,h,gap=444,190,12
    for k,cell in enumerate(cells):
        if cell is None:continue
        x=42+(w+gap)*(k%3);y=147+(h+8.5)*(k//3)
        if cell=='rest':
            tall=2*h+8.5;g.rect(x,y,w,tall,a.white);a.label(g,x+15,y+23,'RESTING FACE  /  EVERY CONTROL STARTS HERE',a.sea,14)
            st=rig.Stage(g,x+136,y+206,300);rig.head(st,rig.sample([],0));st.draw()
            a.label(g,x+15,y+tall-14,'A',a.rust);a.label(g,x+245,y+tall-14,'B',a.sea)
            rest=a.info['neutral'];rows=[(n,v) for n,v in rest.items() if v or n in ('roll','yaw','pitch')]
            step=min(21,220/max(1,len(rows)))
            for j,(n,v) in enumerate(rows):
                g.txt(x+272,y+58+j*step,n,14,a.gray);g.txt(x+w-15,y+58+j*step,f'{v:g}',14,a.dark,3,'right')
            g.txt(x+272,y+58+len(rows)*step+8,'All others rest at 0' if a.info['neutralKeyed'] else 'Generic resting values',13,a.gray)
            continue
        if cell=='weights':
            g.rect(x,y,w,h,a.white);g.txt(x+15,y+24,'Surface weights',17,a.dark,1)
            names=[n for n in a.SURF[3:] if any(n in f['surface'] for f in a.frames)]
            g.para(x+15,y+48,w-30,', '.join(names)+'. 0 is none and 1 is the strongest moment of this action. They have no fixed shape.',14,a.gray,0,19)
            continue
        g.rect(x,y,w,h,a.white);a.fit(g,x+15,y+23,cell[0]+('' if len(cell)<2 else ' and B' if cell[0].endswith('A') else ' and Right'),17,w-30)
        a.fit(g,x+15,y+41,rig.wording(cell[0]),13,w-30,a.gray,0)
        values=rig.steps(cell[0]);each=(w-20)/len(values)
        for j,v in enumerate(values):
            left=x+10+each*j
            if j:g.line((left,y+52),(left,y+h-8),a.grid,.8)
            rig.picture(g,cell,v,left+4,y+50,each-8,h-72)
            g.txt(left+each/2,y+h-8,f'{v:g}',13,a.dark,3,'center')
def keypages():
    face=any(f['expression'] for f in a.frames);items=rig.cells()
    if any(n in f['surface'] for f in a.frames for n in a.SURF[3:]):items.append('weights')
    pages=[];first=True
    while items or (first and face):
        page=[None]*12;free=list(range(12))
        if first and face:page[0]='rest';free=[k for k in free if k not in (0,3)]
        for k in free:
            if items:page[k]=items.pop(0)
        pages.append(page);first=False
    return pages
def sheets(out):
    pages=[]
    for topic in TOPICS:
        rows=a.info['plates'].get(topic,[])
        if not rows and topic=='poses':
            rows=[[e['start'],e['title'],e['cue']] for e in a.info['events']]
        if not rows:continue
        count=10 if topic=='poses' else 9
        for j in range(0,len(rows),count):pages.append((topic,rows[j:j+count]))
    lead=sum(p[0]=='poses' for p in pages)
    keys=[('key',c) for c in keypages()]
    if rig.views_ready():
        rows=a.info['plates'].get('poses') or [[e['start'],e['title'],e['cue']] for e in a.info['events']]
        keys+=[('rig',rows[j:j+6]) for j in range(0,min(len(rows),12),6)];framing=rig.frame_all()
    pages[lead:lead]=keys;charts=[]
    doc=fitz.open()
    toc=[]
    for pn,(topic,rows) in enumerate(pages,1):
        g=a.Board(1440,990)
        name,sub,series=SECTIONS[topic]
        toc.append([1,name,pn])
        a.label(g,42,39,a.info['title'].upper()+'     /     ANIMATOR SHEETS',a.sea,17)
        g.txt(1398,39,f'{a.fps:.6g} FPS    /    {a.n} FRAMES',15,a.gray,3,'right')
        g.txt(41,90,name,41,a.dark,1);g.txt(42,123,sub,18,a.gray)
        series=[k for k in series if k in a.lines][:5]
        top=151
        if series:
            g.rect(42,145,1356,145,a.white)
            a.chart(g,56,155,1314,112,series)
            for k in range(9):
                pos=200+k/8*1170
                g.txt(pos,279,'F%03d'%round(k*(a.n-1)/8),13,a.gray,3,'center')
            top=303
        overview=topic=='poses'
        if topic=='key':chart(g,rows);charts.append(g);rows=[]
        cols=5 if overview else 3
        cols=min(cols,len(rows)) or 1
        width=1368/cols
        height=(939-top)/(math.ceil(len(rows)/cols) or 1)
        for k,(f,title,desc) in enumerate(rows):
            x=42+width*(k%cols);y=top+height*(k//cols);w=width-12;h=height-12
            g.rect(x,y,w,h,a.white);a.label(g,x+15,y+23,f'F{f:03d}')
            g.txt(x+w-16,y+23,f'{f/a.fps:.3f} s',15,a.gray,3,'right')
            font=16
            while font>11:
                test=a.Board()
                end=test.para(0,0,w-30,desc,font,a.gray,0,font*1.19)
                if end<=(81 if overview else h*.34):break
                font-=.5
            textY=y+h-end-31
            box=[x+16,y+34,w-32,textY-y-52]
            if box[3]<23:raise ValueError('Shorten sheet note '+title)
            cx,cy=box[0]+box[2]/2,box[1]+box[3]/2
            if topic=='rig':
                for j,angle in enumerate((0,rig.VIEW)):rig.view(g,f,box[0]+j*box[2]/2,box[1],box[2]/2,box[3],framing,angle)
            elif topic=='hands':a.handview(g,f,*box)
            elif topic=='eyes' and a.haseyes(f):a.eyesymbol(g,a.frames[f],cx,cy+box[3]*.17,min(box[2]/200,box[3]/68,1.85))
            elif topic=='mouth' and a.hasmouth(f):a.lipsymbol(g,a.frames[f],cx,cy,min(box[2]/155,box[3]/70,1.85))
            elif topic=='cloth' and a.hasswatch(f):
                sw=min(box[2],box[3]*2.3);a.swatch(g,a.frames[f],cx-sw/2,box[1],sw,box[3])
            elif topic=='surface':
                for ix,key in enumerate(['gripPressure','forearmDrive','neckBrace']):
                    val=a.frames[f]['surface'].get(key)
                    if val is None:continue
                    yy=box[1]+(ix+.5)*box[3]/3
                    g.txt(x+15,yy+4,key,14,a.gray);g.rect(x+146,yy-5,w-170,7,a.ice)
                    if val:g.rect(x+146,yy-5,(w-170)*val,7,[a.sea,a.rust,a.plum][ix])
            else:a.pose(g,f,*box)
            a.fit(g,x+15,textY+9,title,20,w-32)
            last=g.para(x+15,textY+31,w-30,desc,font,a.gray,0,font*1.19)
            if last>y+h+.2:raise ValueError('Overflow '+title)
        g.line([42,942],[1398,942],a.soft)
        a.label(g,42,972,'A  SCREEN LEFT',a.rust);a.label(g,246,972,'B  SCREEN RIGHT',a.sea)
        a.label(g,489,972,f'F000 = FIRST FRAME    /    {a.n/a.fps:.3f} s')
        g.txt(1396,972,f'{pn:02} / {len(pages):02}',16,a.dark,3,'right')
        pg=g.page(doc)
        if pn==1:pg.get_pixmap(matrix=fitz.Matrix(1.5,1.5)).save(str(out/'Key-Poses.png'))
    doc.set_toc(toc)
    doc.set_metadata({'title':a.info['title']+' | Animator sheets'})
    doc.save(out/'Animation-Sheets.pdf',deflate=True,garbage=4)
    doc.close()
    if charts:
        with fitz.open() as tall:
            page=tall.new_page(width=1440,height=990*len(charts))
            for j,g in enumerate(charts):
                with fitz.open() as one:g.page(one);page.show_pdf_page(fitz.Rect(0,990*j,1440,990*(j+1)),one,0)
            page.get_pixmap(matrix=fitz.Matrix(1.5,1.5)).save(str(out/'Control-Chart.png'))
    return [g.cmd for g in charts]

def movie(path,w,h):
    return subprocess.Popen(['ffmpeg','-v','error','-n','-f','rawvideo','-vcodec','rawvideo','-s',f'{w}x{h}','-pix_fmt','rgb24',
        '-r',a.info['rate'],'-i','-','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','15','-pix_fmt','yuv420p',
        '-movflags','+faststart','-map_metadata','-1',str(path)],stdin=subprocess.PIPE)
def frame_images(job):
    i,pw,ph,framing=job
    stage=a.dash(i);diagram=a.Board(pw,ph,a.white);a.pose(diagram,i,0,0,pw,ph,True)
    boards=[stage,diagram]+([rig.turntable(i,framing)] if framing is not None else [])
    return stage.cmd,[bytes(g.pix().samples) for g in boards]
def put(passes,frames,done):
    frames.append(done[0])
    for p,data in zip(passes,done[1]):p.stdin.write(data)
def addsound(out,path,start):
    """Fit the sound to the action exactly, without tags, and lay it under the annotated pass."""
    wav=out/'Sound.wav';silent=out/'Motion-Preview.mp4';joined=out/'joined.mp4'
    run=lambda *k:subprocess.run(['ffmpeg','-v','error','-n',*map(str,k)],check=True,stdin=subprocess.DEVNULL)
    clean=['-map_metadata','-1','-map_chapters','-1','-fflags','+bitexact','-flags:a','+bitexact']
    lead=f'adelay={round(-start*1000)}:all=1,' if start<0 else ''
    run('-ss',max(0,start),'-i',path,'-map','0:a:0','-vn','-af',lead+'apad','-t',f'{a.n/a.fps:.6f}','-ar','48000','-c:a','pcm_s16le',*clean,wav)
    run('-i',silent,'-i',wav,'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart','-map_metadata','-1',joined)
    joined.replace(silent)
def viewer(out,charts,sound=None):
    ratio=a.W/a.H
    ph=1152 if ratio<=1 else 810
    pw=max(2,2*round(ph*ratio/2))
    if pw>1920:pw,ph=1920,max(2,round(960/ratio)*2)
    preview=movie(out/'Motion-Preview.mp4',1440,810)
    clean=movie(out/'Pose-Only.mp4',pw,ph)
    passes=[preview,clean];framing=None
    if rig.views_ready():passes.append(movie(out/'Rig-Views.mp4',1440,810));framing=rig.frame_all()
    frames=[];workers=min(4,max(1,(os.cpu_count() or 2)//2)) if a.n>40 else 1
    try:
        if workers==1:
            for i in range(a.n):put(passes,frames,frame_images((i,pw,ph,framing)))
        else:
            with ProcessPoolExecutor(workers,initializer=a.load,initargs=(a.info,)) as pool:
                for at in range(0,a.n,8*workers):  # short batches keep the raw pictures out of memory
                    jobs=[(i,pw,ph,framing) for i in range(at,min(a.n,at+8*workers))]
                    for done in pool.map(frame_images,jobs):put(passes,frames,done)
    finally:
        for p in passes:
            if p.stdin:p.stdin.close()
            p.wait()
    if any(p.returncode for p in passes):raise RuntimeError('Encoding failed')
    if sound:addsound(out,*sound)
    payload=json.dumps({'data':a.info,'draw':frames,'key':charts},separators=(',',':'),allow_nan=False).encode()
    packed=base64.b64encode(gzip.compress(payload,compresslevel=5,mtime=0)).decode()
    template=TEMPLATE.read_text(encoding='utf8').replace('@@TITLE@@',a.info['title']).replace('@@LAST@@',str(a.n-1))
    template=template.replace('@@GRID@@',f'{a.W:g} x {a.H:g}').replace('@@PACK@@',packed)
    (out/'Frame-Viewer.html').write_text(template,encoding='utf8')
