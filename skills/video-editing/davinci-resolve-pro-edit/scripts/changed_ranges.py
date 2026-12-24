"""Scene-based rebuild, step 1: what changed between two versions of a pro edit?

  python scripts/changed_ranges.py snapshot <dir>            # save this version's state (+ a size/mtime manifest of every placed file)
  python scripts/changed_ranges.py diff <prev_dir> --tag v4 [--chunk 1800] [--handle 2]
      -> changes_<tag>.json + a summary: the changed timeline frame ranges, the dynamic-camera chunks that touch them,
         the content-layer ranges to re-render (= those chunks), and the voice ranges that need new stems.

What counts as a change (frames on the timeline, end exclusive):
  - V1 cut pieces (program.json items: file, source in/out, record in/out)       -> picture AND voice
  - every placed clip (placement.json clips: track, file, record/source frames) plus the file's size+mtime (an
    overwritten render counts)                                                    -> picture (video) / master layers (audio)
  - camera punch-ins (punch_ops.json)                                             -> picture
  - dynamic-camera keys (dyncam_plan.json: a key's move from t to t+dur)          -> picture
If the programme length differs, everything from the first difference onward is changed (a ripple) and the summary says
so: the caller falls back to full renders after that point."""
import json, os, sys, shutil
FPS = 50
FILES = ('placement.json', 'program.json', 'dyncam_plan.json', 'punch_ops.json', 'edit_plan.json', 'audio_clips.json')


def manifest(placement):
    m = {}
    for c in placement['clips']:
        f = c['file']
        if f not in m and os.path.exists(f):
            st = os.stat(f); m[f] = [st.st_size, int(st.st_mtime)]
    return m


def load(d):
    J = {f: json.load(open(os.path.join(d, f), encoding='utf-8')) for f in FILES if os.path.exists(os.path.join(d, f))}
    mf = os.path.join(d, 'manifest.json')
    J['manifest'] = json.load(open(mf)) if os.path.exists(mf) else manifest(J['placement.json'])
    return J


def merge(r, gap=0):
    out = []
    for a, b in sorted(r):
        if out and a <= out[-1][1] + gap: out[-1][1] = max(out[-1][1], b)
        else: out.append([a, b])
    return out


def diff(P, N, chunk, handle):
    total_p, total_n = P['program.json']['frames'], N['program.json']['frames']
    video, voice, layers, why = [], [], [], []
    # V1 cut pieces
    key = lambda it: (it['file'], it['src0'], it['src1'], round(it['t0'] * FPS), round(it['t1'] * FPS))
    kp = {key(i) for i in P['program.json']['items']}; kn = {key(i) for i in N['program.json']['items']}
    for k in kp ^ kn:
        r = [k[3], k[4]]; video.append(r); voice.append(r); why.append(('cut', os.path.basename(k[0]), r))
    # placed clips (video -> picture, audio -> master layers)
    def ck(c, man):
        f = c['file']; return (c['track_index'], c['media_type'], f, c['record_frame'], c['start_frame'], c['end_frame'],
                               tuple(man.get(f, (0, 0))), c.get('beat'))
    cp = {ck(c, P['manifest']) for c in P['placement.json']['clips']}
    cn = {ck(c, N['manifest']) for c in N['placement.json']['clips']}
    for k in cp ^ cn:
        r = [k[3], k[3] + k[5] - k[4]]
        (video if k[1] == 1 else layers).append(r); why.append(('clip' if k[1] == 1 else 'sfx', f'{k[7]} {os.path.basename(k[2])}', r))
    # punch-ins
    pk = lambda o: (o['rec'], json.dumps(o['transform'], sort_keys=True))
    for k in {pk(o) for o in P.get('punch_ops.json', [])} ^ {pk(o) for o in N.get('punch_ops.json', [])}:
        it = [i for i in N['program.json']['items'] if round(i['t0'] * FPS) <= k[0] < round(i['t1'] * FPS)]
        r = [k[0], round(it[0]['t1'] * FPS) if it else k[0] + FPS]; video.append(r); why.append(('punch', '', r))
    # camera keys
    kk = lambda k: (round(k['t'] * FPS), round(k.get('dur', 0) * FPS), k['to'], k.get('corner'))
    for k in {kk(k) for k in P['dyncam_plan.json']['keys']} ^ {kk(k) for k in N['dyncam_plan.json']['keys']}:
        r = [k[0], k[0] + k[1] + 1]; video.append(r); why.append(('camera key', f'{k[2]} {k[3] or ""}', r))
    ripple = None
    if total_p != total_n:
        # where does the timeline start to SHIFT? match pieces by source; the ripple starts right after the last piece that
        # kept its record time with every later matched piece moved (a length-neutral fix earlier is not a ripple)
        prev_t = {(i['file'], i['src0'], i['src1']): round(i['t0'] * FPS) for i in P['program.json']['items']}
        items = sorted(N['program.json']['items'], key=lambda i: i['t0'])
        d = [(round(i['t0'] * FPS) - prev_t[(i['file'], i['src0'], i['src1'])], round(i['t1'] * FPS))
             for i in items if (i['file'], i['src0'], i['src1']) in prev_t]
        last0 = max((k for k, (dd, _) in enumerate(d) if dd == 0), default=-1)
        ripple = d[last0][1] if last0 >= 0 else 0
        if all(dd == 0 for dd, _ in d): ripple = min(total_p, total_n)
        video.append([ripple, total_n]); voice.append([ripple, total_n])
    pad = lambda rs: merge([[max(0, a - handle), min(total_n, b + handle)] for a, b in rs])
    video, voice, layers = pad(video), pad(voice), pad(layers)
    chunks = sorted({s for a, b in video for s in range(0, total_n, chunk) if s < b and s + chunk > a})
    content = merge([[s, min(total_n, s + chunk)] for s in chunks])
    return dict(total_prev=total_p, total=total_n, ripple_from=ripple, chunk=chunk, video=video, voice=voice,
                sfx_layers=layers, chunks=chunks, content=content, why=sorted(why, key=lambda w: w[2][0]))


if __name__ == '__main__':
    a = sys.argv
    if a[1] == 'snapshot':
        d = a[2]; os.makedirs(d, exist_ok=True)
        for f in FILES:
            if os.path.exists(f): shutil.copy(f, d)
        json.dump(manifest(json.load(open('placement.json'))), open(os.path.join(d, 'manifest.json'), 'w'))
        print('snapshot ->', d); sys.exit()
    prev = a[2]; tag = a[a.index('--tag') + 1]
    chunk = int(a[a.index('--chunk') + 1]) if '--chunk' in a else 1800
    handle = int(a[a.index('--handle') + 1]) if '--handle' in a else 2
    R = diff(load(prev), load('.'), chunk, handle)
    json.dump(R, open(f'changes_{tag}.json', 'w'), indent=1)
    tc = lambda f: f'{int(f / FPS // 60)}:{f / FPS % 60:05.2f}'
    print(f"programme {R['total_prev']} -> {R['total']} frames" + (f"  RIPPLE from {tc(R['ripple_from'])}" if R['ripple_from'] is not None else ' (same length)'))
    for kind, what, r in R['why']: print(f'  {tc(r[0])}-{tc(r[1])}  {kind:10s} {what}')
    print('picture ranges:', [f'{tc(x)}-{tc(y)}' for x, y in R['video']])
    print('voice ranges (new stems):', [f'{tc(x)}-{tc(y)}' for x, y in R['voice']] or 'none - reuse the previous stem')
    print(f"camera chunks to re-render: {len(R['chunks'])} of {-(-R['total'] // chunk)} -> content ranges {[f'{tc(x)}-{tc(y)}' for x, y in R['content']]}")
