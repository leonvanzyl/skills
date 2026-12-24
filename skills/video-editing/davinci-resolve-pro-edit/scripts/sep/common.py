"""Shared helpers for the separate-recordings clean cut (references/separate-sources.md). cwd = W for every script.
project.json keys used: fps (timeline rate), sources_dir (the folder with the pairs), webcam_prefix / desktop_prefix
(OBS source-record names: "WEBCAM " / "DESKTOP " by default), timeline (the template timeline, e.g. YTHD60).
Audio of every file is cached as 16 kHz mono f32 in audio_sync/ (sync_pairs.py writes it; the rest decode on demand)."""
import json, os, subprocess
import numpy as np
from pathlib import Path

_P = json.load(open('project.json', encoding='utf-8')) if os.path.exists('project.json') else {}
FPS = _P.get('fps', 50)
SR, HOP = 16000, 160                                   # 10 ms analysis windows
SRC = Path(_P.get('sources_dir', '.'))
WEBCAM = _P.get('webcam_prefix', 'WEBCAM ')
DESKTOP = _P.get('desktop_prefix', 'DESKTOP ')
TIMELINE = _P.get('timeline', 'YTHD60')
INSERT_TRACK = _P.get('insert_audio_track', 4)         # A-track for inserts with their own sound ("PE Sponsor" / "PE Explainer")
CACHE = Path('audio_sync')
VIDEO_EXT = ('.mp4', '.mkv', '.mov', '.m4v')


def jload(p, default=None):
    if not os.path.exists(p):
        if default is not None: return default
        raise SystemExit(f'{p} missing')
    return json.load(open(p, encoding='utf-8'))


def jsave(obj, p, indent=0):
    tmp = p + '.tmp'; json.dump(obj, open(tmp, 'w', encoding='utf-8'), indent=indent, ensure_ascii=False); os.replace(tmp, p)


def desktop_of(webcam):
    """the DESKTOP file name (or path) of a WEBCAM file name (or path)"""
    d, n = os.path.split(str(webcam))
    n = n.replace(WEBCAM, DESKTOP, 1)
    return os.path.join(d, n) if d else n


def stamp(name):
    """'WEBCAM 2026-12-07 10-15-23.mp4' -> '2026-12-07 10-15-23'"""
    return Path(name).stem.replace(WEBCAM.strip(), '').replace(DESKTOP.strip(), '').strip()


def audio(f):
    CACHE.mkdir(exist_ok=True)
    out = CACHE / (Path(f).stem.replace(' ', '_') + '.f32')
    if not out.exists():
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(f), '-vn', '-ac', '1', '-ar', str(SR), '-f', 'f32le', str(out)], check=True)
    return np.fromfile(out, dtype=np.float32)


def _db(x):
    n = len(x) // HOP
    return 20 * np.log10(np.sqrt((x[:n * HOP].reshape(n, HOP) ** 2).mean(1)) + 1e-9)


_rms, _hf = {}, {}
def rms_db(f):
    """broadband level per 10 ms window, dBFS"""
    if f not in _rms: _rms[f] = _db(audio(f))
    return _rms[f]


def hf_db(f):
    """energy above 4 kHz per 10 ms window, dBFS (sibilants, releases)"""
    if f not in _hf:
        import scipy.signal as ss
        _hf[f] = _db(ss.sosfilt(ss.butter(4, 4000, 'hp', fs=SR, output='sos'), audio(f)))
    return _hf[f]


def fc():
    """the foundation cut: tight pieces, items by clip index, segments by clip index, the verified edl"""
    tight = jload('fc/tight.json') if os.path.exists('fc/tight.json') else []
    items = {it['i']: it for it in jload('fc/items.json')['items']}
    segs = {s['i']: s for s in jload('fc/segments.json')}
    edl = jload('fc/edl.json') if os.path.exists('fc/edl.json') else []
    return tight, items, segs, edl


def inserts():
    """fc/inserts.json: [{"before"|"after": seg, "file": name, "s": frame, "e": frame (exclusive), "why", "captions"?}]"""
    return jload('fc/inserts.json', [])


def piece_starts(tight, ins=None):
    """programme start (s) of every tight piece, the inserts included (they play before/after their anchor clip)"""
    ins = inserts() if ins is None else ins
    rec, out = 0, []
    for k, p in enumerate(tight):
        if k == 0 or tight[k - 1]['seg'] != p['seg']: rec += sum(x['e'] - x['s'] for x in ins if x.get('before') == p['seg'])
        out.append(rec / FPS); rec += p['e'] - p['s']
        if k == len(tight) - 1 or tight[k + 1]['seg'] != p['seg']: rec += sum(x['e'] - x['s'] for x in ins if x.get('after') == p['seg'])
    return out


def mmss(t): return f'{int(t // 60)}:{t % 60:05.2f}'
