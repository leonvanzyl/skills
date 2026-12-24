"""The QC reviewer's follow-up looks at the spots qc.py flagged (or any others): frames, audio, a CrisperWhisper re-check.

  $PY scripts/review/qc_look.py frames <video> <out.png> <t> [<t> ...] [--around N] [--crop x,y,w,h] [--w 270]
        frames at short times (s), labelled; --around N adds N frames either side of each time (one row per time);
        --crop is in 1080x1920 canvas px and is shown at full resolution (privacy, a caption chip, a name, a face)
  $PY scripts/review/qc_look.py audio <wav> <out.png> <t> [<t> ...] [--words <sk>] [--win 0.3]
        waveform + spectrogram (0-16 kHz) around each time; --words <sk> draws that short's words (cut.json) and joins
  $PY scripts/review/qc_look.py recheck <wav> <t0:t1> [<t0:t1> ...]
        CrisperWhisper on each window ALONE (verbatim: keeps repeats and fillers): believe a doubled word or a
        missing syllable only when the window alone still hears it (a whole-file pass invents doubles)
Run from the work folder (W); paths may be absolute."""
import glob, json, os, site, subprocess, sys

import numpy as np

FPS, SR = 60, 48000


def frames(a):
    video, out = a[0], a[1]
    around = int(a[a.index('--around') + 1]) if '--around' in a else 0
    crop = [int(v) for v in a[a.index('--crop') + 1].split(',')] if '--crop' in a else None
    w = int(a[a.index('--w') + 1]) if '--w' in a else 270
    ts = [float(t) for i, t in enumerate(a[2:], 2) if not t.startswith('--') and a[i - 1] not in ('--around', '--crop', '--w')]
    from PIL import Image, ImageDraw, ImageFont
    try:
        f = ImageFont.truetype('arial.ttf', 15)
    except OSError:
        f = ImageFont.load_default()
    rows = []
    for t in ts:
        row = []
        for k in range(-around, around + 1):
            n = max(0, int(round(t * FPS)) + k); pre = max(0.0, n / FPS - 1.0)
            vf = f'crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]}' if crop else f'scale={w}:-2'
            # output seeking lands on the exact frame (input seeking alone can land one early)
            raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{pre:.4f}', '-i', video, '-ss', f'{(n - 0.25) / FPS - pre:.4f}',
                                  '-vf', vf, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'],
                                 capture_output=True).stdout
            if not raw:
                continue
            import io
            im = Image.open(io.BytesIO(raw)).convert('RGB'); d = ImageDraw.Draw(im)
            lab = f'{n / FPS:.3f}s f{n}' + (f' {k:+d}' if around else '')
            d.rectangle([0, 0, d.textlength(lab, font=f) + 6, 19], fill=(0, 0, 0)); d.text((3, 1), lab, fill=(255, 255, 0), font=f)
            row.append(im)
        if row:
            rows.append(row)
    if not rows:
        sys.exit('no frames decoded')
    tw, th = rows[0][0].size; cols = max(len(r) for r in rows)
    S = Image.new('RGB', (cols * (tw + 3), len(rows) * (th + 3)), (40, 40, 40))
    for ri, r in enumerate(rows):
        for ci, im in enumerate(r):
            S.paste(im, (ci * (tw + 3), ri * (th + 3)))
    S.save(out); print(out, S.size)


def audio(a):
    import soundfile as sf
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    wav, out = a[0], a[1]
    win = float(a[a.index('--win') + 1]) if '--win' in a else 0.3
    sk = a[a.index('--words') + 1] if '--words' in a else None
    ts = [float(t) for i, t in enumerate(a[2:], 2) if not t.startswith('--') and a[i - 1] not in ('--words', '--win')]
    x, sr = sf.read(wav, dtype='float32', always_2d=True); x = x.mean(1)
    words, joins = [], []
    if sk:
        c = json.load(open('cut.json', encoding='utf-8'))[sk]
        words = [(w['w'], w['s'], w['e']) for w in c['words']]; joins = sorted({p['T_in'] for p in c['pieces'][1:]})
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from scipy.signal import spectrogram
    cols = min(3, len(ts)); rows = (len(ts) + cols - 1) // cols
    fig, ax = plt.subplots(rows * 2, cols, figsize=(cols * 6, rows * 4), gridspec_kw={'height_ratios': [1, 2] * rows})
    ax = np.atleast_2d(ax)
    if ax.shape[1] != cols:
        ax = ax.T
    for k, t in enumerate(ts):
        r, cc = divmod(k, cols); aw, asg = ax[r * 2, cc], ax[r * 2 + 1, cc]
        a0 = max(0.0, t - win); seg = x[int(a0 * sr):int((t + win) * sr)]; tt = a0 + np.arange(len(seg)) / sr
        aw.plot(tt, seg, lw=0.4, color='#333'); pk = max(1e-4, float(np.abs(seg).max()))
        aw.set_ylim(-pk, pk); aw.set_xticks([]); aw.set_yticks([]); aw.set_title(f'{t:.3f}s (peak {20 * np.log10(pk):.0f} dBFS)', fontsize=8)
        fq, st, S = spectrogram(seg, sr, nperseg=256, noverlap=192); S = 10 * np.log10(S + 1e-14)
        asg.pcolormesh(a0 + st, fq / 1000, S, vmin=S.max() - 80, vmax=S.max(), shading='auto', cmap='magma'); asg.set_ylim(0, 16)
        for j in joins:
            if a0 <= j <= t + win:
                aw.axvline(j, color='red', lw=1); asg.axvline(j, color='red', lw=1)
        asg.axvline(t, color='gold', lw=0.8, ls='--')
        for w_, s_, e_ in words:
            if e_ >= a0 and s_ <= t + win:
                asg.axvspan(max(a0, s_), min(t + win, e_), ymax=0.05, color='cyan', alpha=0.5)
                asg.text(max(a0, s_), 14.6, w_, color='white', fontsize=7, clip_on=True)
    for k in range(len(ts), rows * cols):
        r, cc = divmod(k, cols); ax[r * 2, cc].axis('off'); ax[r * 2 + 1, cc].axis('off')
    fig.tight_layout(); fig.savefig(out, dpi=80); print(out)


def recheck(a):
    import soundfile as sf
    from scipy.signal import resample_poly
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); from asr import Ear
    x, sr = sf.read(a[0], dtype='float32', always_2d=True); x = resample_poly(x.mean(1), 1, sr // 16000).astype(np.float32); ear = Ear()
    for wnd in a[1:]:
        t0, t1 = (float(v) for v in wnd.split(':')); text, ws = ear.hear(x, t0, t1)
        print(f'{t0:.2f}-{t1:.2f} | {text}\n     ' + ' '.join(f"{w['w']}@{w['s']:.2f}" for w in ws), flush=True)


if __name__ == '__main__':
    cmd, rest = sys.argv[1], sys.argv[2:]
    {'frames': frames, 'audio': audio, 'recheck': recheck}[cmd](rest)
