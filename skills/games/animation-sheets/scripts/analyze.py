"""Private timing and anchor analysis. Run in a fresh working directory."""
import argparse
from fractions import Fraction
from pathlib import Path
import json, subprocess, math
import cv2 as cv
import numpy as np

def inspect(path):
    flags = "stream=width,height,avg_frame_rate,r_frame_rate:stream_side_data=rotation:frame=best_effort_timestamp_time,duration_time"
    probe = json.loads(subprocess.check_output(["ffprobe","-v","error","-select_streams","v:0",
        "-show_entries",flags,"-of","json",str(path)]))
    stream = probe["streams"][0]
    frames = probe["frames"]
    if not frames: raise ValueError("No frames")
    fps = Fraction(stream["avg_frame_rate"] if stream.get("avg_frame_rate","0/0") not in ("0/0","0") else stream["r_frame_rate"])
    w,h = stream["width"],stream["height"]
    rot = next((int(r["rotation"]) for r in stream.get("side_data_list",[]) if "rotation" in r),0)
    if rot%180: w,h=h,w
    times = np.array([float(f.get("best_effort_timestamp_time",i/float(fps))) for i,f in enumerate(frames)])
    times -= times[0]
    if np.any(np.diff(times)<=0):raise ValueError("Non-monotone time. Resolve the timeline before keying.")
    delta = np.abs(times-np.arange(len(times))/float(fps))
    return dict(fps=str(fps),count=len(frames),width=round(w/h*576,4),height=576,
        pixelSize=[w,h],retime=bool(np.max(delta)>max(.002,.08/float(fps))),
        seconds=np.round(times,7).tolist(),end=float(times[-1])+float(frames[-1].get("duration_time") or 1/float(fps)))

def flow(path,meta,keys):
    if meta["retime"]:raise ValueError("Retime to a uniform clock first. Check the timestamp map.")
    frames=[]
    cap=cv.VideoCapture(str(path))
    try:
        while True:
            ok,f=cap.read()
            if not ok:break
            if len(frames)==0 and list(f.shape[1::-1])!=meta["pixelSize"]:raise ValueError("Rotation or dimensions differ")
            gray=cv.cvtColor(f,cv.COLOR_BGR2GRAY)
            size=(round(meta["width"]),576)
            frames.append(cv.resize(gray,size,interpolation=cv.INTER_AREA))
    finally:cap.release()
    if len(frames)!=meta["count"]: raise ValueError("Decoded count mismatch")
    def follow(first,last,xy):
        q=np.array([xy],np.float32)
        step=1 if last>first else -1
        track={first:q[0].copy()}
        for i in range(first,last,step):
            opts=dict(winSize=(21,21),maxLevel=3)
            u,valid,err=cv.calcOpticalFlowPyrLK(frames[i],frames[i+step],q,None,**opts)
            if not valid[0,0] or err[0,0]>32:break
            v,ok,_=cv.calcOpticalFlowPyrLK(frames[i+step],frames[i],u,None,**opts)
            if not ok[0,0] or np.linalg.norm(v-q)>1.4 or not (0<=u[0,0]<size[0] and 0<=u[0,1]<size[1]):break
            q=u
            track[i+step]=u[0].copy()
        return track
    cv.setNumThreads(3)
    result={}
    for name,anchors in keys.items():
        a=sorted((int(k),v) for k,v in anchors.items())
        if len(a)<2 or a[0][0]<0 or a[-1][0]>=len(frames):raise ValueError("Use two or more valid keys per track")
        positions=dict(a)
        problems=[]
        for (start,p),(end,q) in zip(a,a[1:]):
            left=follow(start,end,p)
            right=follow(end,start,q)
            for f in range(start+1,end):
                t=(f-start)/(end-start)
                if f not in left or f not in right or np.linalg.norm(left[f]-right[f])>5:
                    problems.append(f)
                    positions[f]=None
                else:
                    positions[f]=np.round(left[f]*(1-t)+right[f]*t,3).astype(float).round(3).tolist()
        result[name]={"points":dict(sorted(positions.items())),"needs_keys":problems}
    return result

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("path",type=Path)
    ap.add_argument("out",type=Path)
    ap.add_argument("--anchors",type=Path)
    a=ap.parse_args()
    meta=inspect(a.path)
    if a.anchors:
        meta["tracks"]=flow(a.path,meta,json.loads(a.anchors.read_text(encoding="utf-8-sig")))
    with a.out.open('x',encoding='utf8') as f:json.dump(meta,f,allow_nan=False)
    print(meta["count"],meta["fps"],"retime",meta["retime"],"review",sum(len(t["needs_keys"]) for t in meta.get("tracks",{}).values()))
