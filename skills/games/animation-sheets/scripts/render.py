"""Draw the sheets, offline viewer and silent motion passes."""
import base64,gzip,json,math,subprocess
from pathlib import Path
import pymupdf as fitz
import numpy as np
import art as a
from score import TOPICS

TEMPLATE=Path(__file__).resolve().parents[1]/'assets'/'viewer.html'
SECTIONS={
'poses':('Key poses','Read across the rows. Follow the timing, supporting points and direction changes.',[]),
'body':('Weight and travel','Positive roll turns clockwise. X increases toward B. Dotted segments continue beyond the frame.',['body.head','body.chest','angles.roll']),
'hands':('Hands and contact','Each detail follows the hands. The left panel of the viewer gives absolute positions. Dashed lines indicate thumb guides.',['surface.gripPressure','surface.forearmDrive']),
'eyes':('Gaze, lids and brows','Use independent eyelids. Positive horizontal aim points toward B. Keep eye aim separate from head roll.',['expression.gazeUp','expression.lidOpenA','expression.lidOpenB']),
'mouth':('Jaw, lips and tongue','White indicates the tooth bands. Pink inside the opening indicates the tongue edge. Keep the jaw and lip controls separate.',['expression.lipGap','expression.jawOpen','expression.tongueShow']),
'cloth':('Cloth and follow-through','The swatch is a deformation guide. Tune the depth and drag to suit the target material.',['surface.foldA','surface.edgePull','surface.looseLag']),
'surface':('Contact and soft tissue','Use these weights as suggestions for the target rig. Preserve volume and let pressure release before the next action.',['surface.forearmDrive','surface.padCrease','surface.neckBrace'])}
def sheets(out):
    pages=[]
    for topic in TOPICS:
        rows=a.info['plates'].get(topic,[])
        if not rows and topic=='poses':
            rows=[[e['start'],e['title'],e['cue']] for e in a.info['events']]
        if not rows:continue
        count=10 if topic=='poses' else 9
        for j in range(0,len(rows),count):pages.append((topic,rows[j:j+count]))
    doc=fitz.open()
    toc=[]
    for pn,(topic,rows) in enumerate(pages,1):
        g=a.Board(1440,990)
        name,sub,series=SECTIONS[topic]
        toc.append([1,name,pn])
        a.label(g,42,39,a.info['title'].upper()+'     /     ANIMATOR SHEETS',a.sea,17)
        g.txt(1398,39,f'{a.fps:.6g} FPS    /    {a.n} FRAMES',15,a.gray,3,'right')
        g.txt(41,90,name,41,a.dark,1);g.txt(42,123,sub,18,a.gray)
        series=[k for k in series if k in a.lines]
        top=151
        if series:
            g.rect(42,145,1356,145,a.white)
            a.chart(g,56,155,1314,112,series)
            for k in range(9):
                pos=200+k/8*1170
                g.txt(pos,279,'F%03d'%round(k*(a.n-1)/8),13,a.gray,3,'center')
            top=303
        overview=topic=='poses'
        cols=5 if overview else 3
        if len(rows)<cols:cols=len(rows)
        numrows=math.ceil(len(rows)/cols)
        width=1368/cols
        height=(939-top)/numrows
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
            if topic=='hands':a.handview(g,f,*box)
            elif topic=='eyes' and a.haseyes(f):a.eyesymbol(g,f,cx,cy+box[3]*.17,min(box[2]/200,box[3]/68,1.85))
            elif topic=='mouth' and a.hasmouth(f):a.lipsymbol(g,f,cx,cy,min(box[2]/155,box[3]/55,1.85))
            elif topic=='cloth' and a.hasswatch(f):
                sw=min(box[2],box[3]*2.3);a.swatch(g,f,cx-sw/2,box[1],sw,box[3])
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

def movie(path,w,h):
    return subprocess.Popen(['ffmpeg','-v','error','-n','-f','rawvideo','-vcodec','rawvideo','-s',f'{w}x{h}','-pix_fmt','rgb24',
        '-r',a.info['rate'],'-i','-','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','15','-pix_fmt','yuv420p',
        '-movflags','+faststart','-map_metadata','-1',str(path)],stdin=subprocess.PIPE)
def viewer(out):
    ratio=a.W/a.H
    ph=1152 if ratio<=1 else 810
    pw=max(2,2*round(ph*ratio/2))
    if pw>1920:pw,ph=1920,max(2,round(960/ratio)*2)
    preview=movie(out/'Motion-Preview.mp4',1440,810)
    clean=movie(out/'Pose-Only.mp4',pw,ph)
    frames=[]
    try:
        for i in range(a.n):
            stage=a.dash(i)
            preview.stdin.write(stage.pix().samples)
            frames.append(stage.cmd)
            diagram=a.Board(pw,ph,a.white)
            a.pose(diagram,i,0,0,pw,ph,True)
            clean.stdin.write(diagram.pix().samples)
    finally:
        for p in (preview,clean):
            if p.stdin:p.stdin.close()
            p.wait()
    if preview.returncode or clean.returncode:raise RuntimeError('Encoding failed')
    payload=json.dumps({'data':a.info,'draw':frames},separators=(',',':'),allow_nan=False).encode()
    packed=base64.b64encode(gzip.compress(payload,compresslevel=5,mtime=0)).decode()
    template=TEMPLATE.read_text(encoding='utf8').replace('@@TITLE@@',a.info['title']).replace('@@LAST@@',str(a.n-1))
    template=template.replace('@@GRID@@',f'{a.W:g} x {a.H:g}').replace('@@PACK@@',packed)
    (out/'Frame-Viewer.html').write_text(template,encoding='utf8')
