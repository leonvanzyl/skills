"""A length-neutral 'fix' clip that holds one good V1 frame over a flash, with the censor blur baked in per programme
frame (censor.baked, as zoom.py does) - the PE Censor overlay stays clear over 'fix' beats (censor.zoom_frames).
usage: python scripts/fix_hold.py <id> <good_programme_frame> <first_flash_frame> <last_flash_frame>   -> M/<id>[_tag].mp4
(e.g. a clean screen held over a mis-click modal, with its private banner still blurred)"""
import sys, os
sys.path.insert(0, 'scripts')
import config as C, media as M, censor as X

bid, good, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
tag = sys.argv[5] if len(sys.argv) > 5 else ''
seq = M.source_map(good, good + 1)
f, it, src = seq[0]
planes = M.decode_at(seq, 0, C.TW, C.TH, vf=f'scale={C.TW}:{C.TH}:flags=lanczos', yuv=True)
out = os.path.join(C.MEDIA, f'{bid}{tag}.mp4')
enc = M.yuv_encoder(out, C.TW, C.TH, path=f)
for n in range(a, b + 1):
    p = X.baked(n, [x.copy() for x in planes])
    enc.stdin.write(b''.join(x.tobytes() for x in p))
enc.stdin.close(); enc.wait()
print(bid, os.path.basename(f), 'source frame', src, '->', out, b - a + 1, 'frames')
