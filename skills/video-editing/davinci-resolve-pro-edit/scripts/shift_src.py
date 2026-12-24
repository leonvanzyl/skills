"""Re-time the plan from an old cut (<OLD>/program.json, a snapshot taken before the recut) to the recut (program.json)
through SOURCE frames (pipeline.md section 8): a time t in the old programme -> (file, source frame) -> the new item holding
that source frame -> new t. A boundary on an old item edge snaps to the same piece's edge in the new cut, so beats stay
cut-aligned and a piece that grew (restored sibilants) lengthens the beat that ends on it. Times whose source is gone map
to None. OLD = env SHIFT_OLD or --old <dir> (default v1map).
  python scripts/shift_src.py [--old v1map]            # report: every beat that moves, CHANGED ones (length differs / gone)
  python scripts/shift_src.py [--old v1map] --apply    # writes edit_plan.json (beats, chapters) and demo_notes.json (censor
                                                       # entries); beats that map to None are dropped (listed)
  python scripts/shift_src.py text [--old v1map] [--from S] [--min-sec N] <files...>
        # re-time the literal times inside notes, briefs and the plan generator: every m:ss(.ss) and every bare seconds
        # value with decimals >= N (default 100) at or after S (default 0). It maps every number as a START time, so a t1 on
        # an insertion boundary grows over the inserted lines: re-run the generator and diff its beats against --apply's.
Other scripts: `import shift_src as S; S.mp(t, end=False)`."""
import json, os, re, sys, bisect
sys.path.insert(0, 'scripts'); import config as C

FPS = C.FPS
OLD = sys.argv[sys.argv.index('--old') + 1] if '--old' in sys.argv else os.environ.get('SHIFT_OLD', 'v1map')
O = json.load(open(os.path.join(OLD, 'program.json'))); N = json.load(open('program.json'))
ostart = [it['rec0'] for it in O['items']]


def old_item(n, end=False):
    k = bisect.bisect_right(ostart, n - (1 if end else 0)) - 1
    return O['items'][k] if 0 <= k < len(O['items']) else None


def new_item_of(file, sf):
    for it in N['items']:
        if it['file'] == file and it['src0'] <= sf < it['src1']: return it
    return None


def mp(t, end=False):
    n = int(round(t * FPS)); it = old_item(n, end)
    if it is None: return None
    if not end and n == it['rec0']:                                      # an item start -> that piece's new start
        m = new_item_of(it['file'], it['src0']) or new_item_of(it['file'], it['src0'] + 2)
        return None if m is None else m['rec0'] / FPS
    if end and n == it['rec1']:                                          # an item end -> that piece's new end
        m = new_item_of(it['file'], it['src1'] - 1)
        return None if m is None else m['rec1'] / FPS
    sf = it['src0'] + (n - (1 if end else 0) - it['rec0'])
    m = new_item_of(it['file'], sf)
    return None if m is None else (m['rec0'] + sf - m['src0'] + (1 if end else 0)) / FPS


def V(t, end=False):
    r = mp(t, end=end)
    if r is None: r = mp(t, end=not end)
    return t if r is None else r


def shift_text(s, t_from=0.0, min_sec=100.0):
    def _mmss(m):
        t = int(m.group(1)) * 60 + float(m.group(2))
        if t < t_from: return m.group(0)
        n = V(t); dec = len(m.group(2).split('.')[1]) if '.' in m.group(2) else 0
        return f"{int(n // 60)}:{n % 60:0{3 + dec if dec else 2}.{dec}f}"
    def _sec(m):
        t = float(m.group(1))
        if t < max(t_from, min_sec): return m.group(0)
        dec = len(m.group(1).split('.')[1]); return f"{V(t):.{dec}f}"
    s = re.sub(r'(?<![\d.])(\d{1,2}):(\d{2}(?:\.\d+)?)(?![\d])', _mmss, s)
    return re.sub(r'(?<![\d:.])(\d{3,4}\.\d{1,2})(?![\d:])', _sec, s)


def _opt(name, default):
    return float(sys.argv[sys.argv.index(name) + 1]) if name in sys.argv else default


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'text':
        skip = {i + 1 for i, a in enumerate(sys.argv) if a in ('--old', '--from', '--min-sec')}
        files = [a for i, a in enumerate(sys.argv[2:], 2) if not a.startswith('--') and i not in skip]
        for f in files:
            s = open(f, encoding='utf-8').read(); n = shift_text(s, _opt('--from', 0.0), _opt('--min-sec', 100.0))
            open(f, 'w', encoding='utf-8').write(n); print(f, 'shifted', sum(1 for a, b in zip(s.split(), n.split()) if a != b), 'tokens')
        sys.exit(0)
    PL = json.load(open(os.path.join(OLD, 'edit_plan.json'), encoding='utf-8'))
    D = json.load(open(os.path.join(OLD, 'demo_notes.json'))) if os.path.exists(os.path.join(OLD, 'demo_notes.json')) else {'censor': []}
    moved, changed, gone, out = 0, [], [], []
    for b in PL['beats']:
        a, z = mp(b['t0']), mp(b['t1'], end=True)
        if a is None or z is None: gone.append(f"{b['id']} {b['kind']} {b['t0']}-{b['t1']} -> {a}-{z}"); continue
        if abs((z - a) - (b['t1'] - b['t0'])) > 1e-3:
            changed.append(f"{b['id']:5s} {b['kind']:5s} {b['t0']:8.2f}-{b['t1']:8.2f} -> {a:8.2f}-{z:8.2f} ({(z - a) - (b['t1'] - b['t0']):+.2f}s)")
        moved += abs(a - b['t0']) > 1e-3; out.append(dict(b, t0=round(a, 4), t1=round(z, 4)))
    print(moved, 'beats move;', len(changed), 'change length:'); print('\n'.join('  ' + c for c in changed))
    print(len(gone), 'beats lose their source (dropped):'); print('\n'.join('  ' + g for g in gone))
    ch = [dict(c, t=round(mp(c['t']), 4)) for c in PL.get('chapters', []) if mp(c['t']) is not None]
    cens, cgone = [], []
    for e in D.get('censor', []):
        a, z = mp(e['t0']), mp(e['t1'], end=True)
        if a is None and z is None: cgone.append(e.get('what', '')[:60]); continue
        if a is None or z is None: print('  censor partly cut - CHECK BY HAND:', e['t0'], e['t1'], e.get('what', '')[:60]); continue
        cens.append(dict(e, t0=round(a, 4), t1=round(z, 4)))
    print(len(cgone), 'censor entries gone with the cut:', cgone)
    if '--apply' in sys.argv:
        json.dump(dict(PL, beats=sorted(out, key=lambda b: (b['t0'], b['id'])), chapters=ch), open('edit_plan.json.tmp', 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        os.replace('edit_plan.json.tmp', 'edit_plan.json')
        json.dump(dict(D, censor=cens), open('demo_notes.json.tmp', 'w'), indent=1); os.replace('demo_notes.json.tmp', 'demo_notes.json')
        print('written edit_plan.json + demo_notes.json')
