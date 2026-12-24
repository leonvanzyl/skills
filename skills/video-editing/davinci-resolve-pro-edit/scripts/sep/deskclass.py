"""Where does a DESKTOP recording show the user's script? It must never be seen (separate-sources.md).
The script is usually a doc read off the screen (a Claude doc, a Google Doc). Brightness fails (demo apps are light pages too),
so this template-matches the script window's own header or doc title, at 15 scales 0.6-1.4 (he zooms between takes), 2 fps.
  python scripts/sep/deskclass.py sheet [n]                      # look/desk_sheet.jpg: n frames of every DESKTOP file, to find
                                                                 # a frame with the script and read the title's box off it
  python scripts/sep/deskclass.py tpl <desktop file> <t> x0 y0 x1 y1 [--region x0 y0 x1 y1]
                                   # cut the template (box in 1280x720 px) at second t; the search region defaults to the box
                                   # +300 px -> deskclass_tpl.png + .json, and look/desk_tpl.jpg to check
  python scripts/sep/deskclass.py run [file names or stamps ...] # all DESKTOP files (or just these, merged in) -> deskclass.json
deskclass.json {desktop file name: [score per 0.5 s]}: 1.0 = the script (match > 0.75), else match * 0.5; build_rows.py treats
> 0.45 as script, listx.py tags >= 30 % of a phrase as SCR. Look at one frame of every file that scores 0 % before trusting it."""
import json, subprocess, sys, os
import numpy as np, cv2
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as K

W, H, RATE = 1280, 720, 2
SCALES = (0.6, 0.67, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.4)


def desktops():
    return sorted(f for f in K.SRC.glob(K.DESKTOP + '*') if f.suffix.lower() in K.VIDEO_EXT)


def grab(f, t, w=W, h=H, gray=True):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{t:.2f}', '-i', str(f), '-frames:v', '1', '-vf',
                          f'scale={w}:{h}' + (',format=gray' if gray else ''), '-f', 'rawvideo', '-pix_fmt', 'gray' if gray else 'bgr24', '-'],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w) if gray else np.frombuffer(raw, np.uint8).reshape(h, w, 3)


def frames(f):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-threads', '4', '-i', str(f), '-vf', f'fps={RATE},scale={W}:{H},format=gray',
                          '-f', 'rawvideo', '-'], stdout=subprocess.PIPE)
    n = W * H
    while True:
        b = p.stdout.read(n)
        if len(b) < n: break
        yield np.frombuffer(b, np.uint8).reshape(H, W)


def one(f):
    meta = json.load(open('deskclass_tpl.json'))
    tpl = cv2.imread('deskclass_tpl.png', cv2.IMREAD_GRAYSCALE).astype(np.float32)
    x0, y0, x1, y1 = meta['region']
    tpls = [cv2.resize(tpl, None, fx=s, fy=s, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR) for s in SCALES]
    sc = []
    for fr in frames(f):
        reg = fr[y0:y1, x0:x1].astype(np.float32)
        sc.append(round(max(float(cv2.matchTemplate(reg, t, cv2.TM_CCOEFF_NORMED).max()) for t in tpls
                            if t.shape[0] <= reg.shape[0] and t.shape[1] <= reg.shape[1]), 3))
    return f.name, sc


def run(names):
    files = desktops()
    if names: files = [f for f in files if f.name in names or K.stamp(f.name) in names]
    out = json.load(open('deskclass.json')) if names and os.path.exists('deskclass.json') else {}
    with ProcessPoolExecutor(min(8, len(files))) as ex:
        for name, sc in ex.map(one, files):
            c = np.array(sc)
            out[name] = [round(float(x), 3) for x in np.where(c > 0.75, 1.0, c * 0.5)]
            on = np.where(c > 0.75)[0]
            print(name, len(c), 'frames | script', f'{(c > 0.75).mean() * 100:.0f}%', '| ambiguous 0.5-0.75',
                  f'{((c > 0.5) & (c <= 0.75)).mean() * 100:.0f}%', f'| first {on[0] / RATE:.1f}s last {on[-1] / RATE:.1f}s' if len(on) else '')
    K.jsave(out, 'deskclass.json')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    os.makedirs('look', exist_ok=True)
    if cmd == 'sheet':
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 6; rows = []
        for f in desktops():
            d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)],
                                     capture_output=True, text=True).stdout)
            tiles = [grab(f, d * (k + 0.5) / n, 384, 216, gray=False).copy() for k in range(n)]
            cv2.putText(tiles[0], K.stamp(f.name), (6, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
            rows.append(np.hstack(tiles))
        cv2.imwrite('look/desk_sheet.jpg', np.vstack(rows)); print('look/desk_sheet.jpg', len(rows), 'files')
    elif cmd == 'tpl':
        f, t = Path(sys.argv[2]), float(sys.argv[3]); x0, y0, x1, y1 = map(int, sys.argv[4:8])
        fr = grab(f if f.exists() else K.SRC / f, t)
        cv2.imwrite('deskclass_tpl.png', fr[y0:y1, x0:x1])
        pad = 300; region = [max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)]
        if '--region' in sys.argv: region = list(map(int, sys.argv[sys.argv.index('--region') + 1:][:4]))
        json.dump(dict(src=str(f), t=t, box=[x0, y0, x1, y1], region=region), open('deskclass_tpl.json', 'w'))
        v = cv2.cvtColor(fr, cv2.COLOR_GRAY2BGR); cv2.rectangle(v, (x0, y0), (x1, y1), (0, 255, 255), 2)
        cv2.rectangle(v, tuple(region[:2]), tuple(region[2:]), (255, 128, 0), 1); cv2.imwrite('look/desk_tpl.jpg', v)
        print('deskclass_tpl.png', x1 - x0, 'x', y1 - y0, '| search region', region, '| check look/desk_tpl.jpg')
    elif cmd == 'run':
        run(sys.argv[2:])
    else:
        sys.exit(__doc__)
