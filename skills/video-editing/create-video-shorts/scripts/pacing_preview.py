"""A short's CUT alone (webcam full frame + the finished voice, no graphics) -> ../edit/previews/<name>.mp4, in seconds: let the user hear
the pacing before any graphic is rendered, since a timing change moves every graphic. usage: python scripts/pacing_preview.py s1 [s2 ...]"""
import json, os, subprocess, sys
sys.path.insert(0, 'scripts'); import config as C
CUT = json.load(open('cut.json', encoding='utf-8')); os.makedirs('../edit/previews', exist_ok=True)
for sk in sys.argv[1:]:
    c = CUT[sk]; x, y, w, h = C.FULL_SLICE; ins, fc, lab = [], [], ''
    for i, p in enumerate(c['pieces']):
        a, d = p['pic0'] - p['off'], p['pic1'] - p['pic0']; pre = max(0, a - 1)
        ins += ['-ss', f'{pre:.4f}', '-t', f'{d + 2:.4f}', '-i', C.SRC]
        fc.append(f'[{i}:v]trim=start={a - pre:.4f}:duration={d:.4f},setpts=PTS-STARTPTS,crop={w}:{h}:{x}:{y},scale=720:1280,fps=60[v{i}]'); lab += f'[v{i}]'
    out = f'../edit/previews/{sk}_pacing.mp4'; n = len(c['pieces'])
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-i', f'{sk}/voice.wav', '-filter_complex', ';'.join(fc) + f';{lab}concat=n={n}:v=1:a=0[v]', '-map', '[v]', '-map', f'{n}:a', '-c:v', 'libx264',
                    '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-t', f"{c['END']:.3f}", '-movflags', '+faststart', out], check=True); print(out, round(c['END'], 2), 's')
