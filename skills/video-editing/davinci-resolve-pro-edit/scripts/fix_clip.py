"""A length-neutral 'fix' clip from ANOTHER moment of a source file (pipeline.md section 8): when the cut left the wrong
screen under a line (an already-connected page under "click on that connect button"), take the right frames from the same
take. Frame-exact, native YUV planes scaled to the timeline. Place it as a 'fix' beat over the line (censor it if needed).
  python scripts/fix_clip.py <id> <source file> <first source frame> <n frames>   -> $M/<id>.mp4"""
import sys, os
sys.path.insert(0, 'scripts')
import config as C, media as M
if len(sys.argv) != 5: sys.exit(__doc__)
bid, f, s0, n = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
out = os.path.join(C.MEDIA, f'{bid}.mp4'); enc = M.yuv_encoder(out, C.TW, C.TH, path=f)
for p in M.decode([(f, None, s0 + k) for k in range(n)], C.TW, C.TH, vf=f'scale={C.TW}:{C.TH}:flags=lanczos', yuv=True):
    enc.stdin.write(b''.join(x.tobytes() for x in p))
enc.stdin.close(); enc.wait(); print(bid, os.path.basename(f), s0, n, '->', out)
