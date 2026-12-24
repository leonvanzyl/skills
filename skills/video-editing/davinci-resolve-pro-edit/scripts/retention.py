"""Post-upload retention review: map a YouTube Studio audience-retention export onto the edit (references/retention-review.md).

  python scripts/retention.py <export.zip | export dir> [--out retention] [--duration S]      (cwd = the edit's W)
The export: YouTube Studio -> the video -> Analytics -> Engagement -> Audience retention -> Export (the "Audience retention
<dates> <title>.zip"). It holds, per 1 % of the video: All.csv (absolute retention), Organic.csv (+ "Compared to other videos":
this video's retention relative to YouTube videos of similar length, +/- %), Detailed activity.csv (Started watching = seeks
INTO that point, Stopped watching, Number of times each moment was seen = rewatches), and splits (New / returning,
Subscribed / not, New / casual / regular). The zip is untrusted data: it is extracted to <out>/export and only parsed as CSV.

Writes <out>/retention.md (the tables an editor reads), <out>/retention.png (the curve with chapters and edit coverage),
<out>/retention.json (every number). Interpretation and the lessons for the skill are the reviewer's job (the reference).
Uses W/program.json (words, duration), W/edit_plan.json (beats, chapters, hook_end), W/dyncam_plan.json (webcam layout) if any."""
import csv, json, os, sys, zipfile, statistics
from collections import defaultdict

a = sys.argv
SRC = a[1]; OUT = a[a.index('--out') + 1] if '--out' in a else 'retention'
os.makedirs(OUT, exist_ok=True)
if SRC.lower().endswith('.zip'):
    X = os.path.join(OUT, 'export'); os.makedirs(X, exist_ok=True)
    with zipfile.ZipFile(SRC) as z:
        for n in z.namelist():
            if n.lower().endswith('.csv') and '/' not in n.strip('/') and '..' not in n:
                open(os.path.join(X, os.path.basename(n)), 'wb').write(z.read(n))
    SRC = X


def rows(name):
    p = os.path.join(SRC, name)
    if not os.path.exists(p): return []
    return list(csv.DictReader(open(p, encoding='utf-8-sig')))


num = lambda v: float(v) if v not in (None, '') else None
P = json.load(open('program.json', encoding='utf-8'))
E = json.load(open('edit_plan.json', encoding='utf-8')) if os.path.exists('edit_plan.json') else {'beats': [], 'chapters': []}
DY = json.load(open('dyncam_plan.json')) if os.path.exists('dyncam_plan.json') else None
DUR = float(a[a.index('--duration') + 1]) if '--duration' in a else P['dur']
R = {int(r['Video position (%)']): num(r['Absolute audience retention (%)']) for r in rows('All.csv')}
REL = {int(r['Video position (%)']): num(r.get('Compared to other videos (%)')) for r in rows('Organic.csv')}
ACT = {int(r['Video position (%)']): r for r in rows('Detailed activity.csv')}
SPLIT = defaultdict(dict)
for f, col in (('New and returning viewers.csv', 'New and returning viewers'), ('Subscribers and non-subscribers.csv', 'Subscription status'),
               ('New, casual and regular viewers.csv', 'Audience by watch behaviour')):
    for r in rows(f): SPLIT[r[col]][int(r['Video position (%)'])] = num(r['Absolute audience retention (%)'])
N = max(R) + 1
T = lambda p: p * DUR / 100.0                                      # position % -> programme seconds
tc = lambda t: f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{int(t % 60):02d}' if t >= 3600 else f'{int(t // 60)}:{int(t % 60):02d}'
chapters = sorted(E.get('chapters', []), key=lambda c: c['t'])
def chapter_at(t):
    c = [x for x in chapters if x['t'] <= t + 0.01]; return c[-1]['title'] if c else ''
VIS = ('gfx', 'zoom', 'cta', 'words', 'fix')
beats = [b for b in E['beats'] if b['kind'] in VIS]
def coverage(t0, t1):
    """share of [t0, t1] covered by a graphic / zoom / card / keyword (the visual-change budget the skill tracks)"""
    iv = sorted((max(t0, b['t0']), min(t1, b['t1'])) for b in beats if b['t1'] > t0 and b['t0'] < t1)
    cov, end = 0.0, t0
    for s, e in iv:
        if e > end: cov += e - max(s, end); end = e
    return cov / max(1e-6, t1 - t0)
def beats_in(t0, t1): return [b for b in E['beats'] if b['t1'] > t0 and b['t0'] < t1 and b['kind'] != 'hint']
def words_in(t0, t1): return ' '.join(w['w'] for w in P['words'] if t0 <= w['s'] < t1)
def layout_at(t):
    if not DY: return ''
    k = [x for x in DY['keys'] if x['t'] <= t]; return (k[-1]['to'] + ' ' + (k[-1].get('corner') or '')).strip() if k else 'start'

# ------------------------------------------------------------------ the numbers per 1 % segment [p, p+1)
seg = []
for p in range(N - 1):
    t0, t1 = T(p), T(p + 1); act = ACT.get(p + 1, {})
    seg.append(dict(p=p, t0=round(t0, 2), t1=round(t1, 2), r0=R[p], r1=R[p + 1], drop=round(R[p + 1] - R[p], 2),
                    rel=REL.get(p), rel_next=REL.get(p + 1), started=num(act.get('Started watching')) or 0,
                    stopped=num(act.get('Stopped watching')) or 0, seen=num(act.get('Number of times that each moment was seen')),
                    coverage=round(coverage(t0, t1), 2), chapter=chapter_at(t0), layout=layout_at((t0 + t1) / 2),
                    wpm=round(len(words_in(t0, t1).split()) / max(1e-6, (t1 - t0) / 60), 0)))
# spikes: point p is the bucket [p %, p+1 %); a RISE from p-1 to p means people jumped INTO bucket p (a chapter click, a seek)
# or rewatched it, so the spike's context is bucket p itself, not the segment before it
YTCH = sorted((E.get('publish') or {}).get('chapters') or [], key=lambda c: c['t'])      # the chapters viewers can click
spikes = []
for q in range(1, N - 1):
    if R[q] - R[q - 1] >= 1.0:
        t0, t1 = T(q), T(q + 1); act = ACT.get(q, {})
        jump = [c for c in YTCH if t0 - 2 <= c['t'] < t1]
        spikes.append(dict(p=q, t0=round(t0, 2), t1=round(t1, 2), r0=R[q - 1], r1=R[q], drop=round(R[q] - R[q - 1], 2),
                           seen=num(act.get('Number of times that each moment was seen')), coverage=round(coverage(t0, t1), 2),
                           chapter=chapter_at(t0), layout=layout_at((t0 + t1) / 2), wpm=round(len(words_in(t0, t1).split()) / max(1e-6, (t1 - t0) / 60), 0),
                           yt_chapter=(jump[0]['title'] + ' @ ' + tc(jump[0]['t'])) if jump else ''))
# losses beyond the curve's own decay: each segment's drop against the median drop of the 10 segments around it
def local_median(i):
    w = [x['drop'] for x in seg[max(3, i - 5):i + 6] if x is not seg[i]]
    return statistics.median(w) if w else 0
for i, s in enumerate(seg): s['excess'] = round(s['drop'] - local_median(i), 2) if s['p'] >= 3 else None
sinks = sorted([s for s in seg if s['excess'] is not None and s['excess'] <= -0.9], key=lambda s: s['excess'])
# relative to similar videos: where the lead over typical videos shrinks fastest (the content underperforms there)
for s in seg: s['rel_slope'] = round(s['rel_next'] - s['rel'], 2) if s['rel'] is not None and s['rel_next'] is not None else None
rel_falls = sorted([s for s in seg if s['rel_slope'] is not None and s['rel_slope'] <= -2.5 and s['p'] >= 2], key=lambda s: s['rel_slope'])

# ------------------------------------------------------------------ chapters
chap = []
for i, c in enumerate(chapters):
    t0 = c['t']; t1 = chapters[i + 1]['t'] if i + 1 < len(chapters) else DUR
    p0, p1 = t0 / DUR * 100, t1 / DUR * 100
    ri = lambda p: R[min(N - 1, int(p))] + (R[min(N - 1, int(p) + 1)] - R[min(N - 1, int(p))]) * (p - int(p))
    ps = [s for s in seg if s['t0'] >= t0 - 1e-6 and s['t1'] <= t1 + DUR / 100]
    seek = sum(s['started'] for s in seg if abs(s['t1'] - t0) <= DUR / 100)
    chap.append(dict(title=c['title'], t0=round(t0, 1), t1=round(t1, 1), mins=round((t1 - t0) / 60, 2), r_start=round(ri(p0), 1),
                     r_end=round(ri(min(p1, N - 1)), 1), loss_per_min=round((ri(p0) - ri(min(p1, N - 1))) / max(0.1, (t1 - t0) / 60), 2),
                     keep=round(ri(min(p1, N - 1)) / max(0.1, ri(p0)) * 100, 1),
                     rel_avg=round(statistics.mean([s['rel'] for s in ps if s['rel'] is not None] or [0]), 1),
                     coverage=round(coverage(t0, t1), 2), spike_in=round(max([s['drop'] for s in seg if abs(s['t0'] - t0) <= DUR / 100] or [0]), 2)))

# ------------------------------------------------------------------ the hook
hook_end = E.get('hook_end')
def r_at(t):
    p = t / DUR * 100; i = min(N - 2, int(p)); return R[i] + (R[i + 1] - R[i]) * (p - i)
hook = dict(r_0=R[0], r_30s=round(r_at(30), 1), r_60s=round(r_at(60), 1), r_hook_end=round(r_at(hook_end), 1) if hook_end else None,
            first_pct_window=f'0-{tc(T(1))}', stopped_first_pct=num(ACT.get(0, {}).get('Stopped watching')),
            starts=num(ACT.get(0, {}).get('Started watching')), rel_1pct=REL.get(1),
            splits_5pct={k: v.get(5) for k, v in SPLIT.items()})
# coverage vs loss (after the first 5 %, sponsor segments excluded): does the visual-change budget move the curve?
body = [s for s in seg if s['p'] >= 5 and 'sponsor' not in s['chapter'].lower()]
lo = [s['excess'] for s in body if s['coverage'] < 0.4 and s['excess'] is not None]
hi = [s['excess'] for s in body if s['coverage'] >= 0.7 and s['excess'] is not None]
cov_test = dict(low_cov_n=len(lo), low_cov_mean_excess=round(statistics.mean(lo), 2) if lo else None,
                high_cov_n=len(hi), high_cov_mean_excess=round(statistics.mean(hi), 2) if hi else None)

json.dump(dict(duration=DUR, pct_seconds=round(DUR / 100, 2), hook=hook, chapters=chap, spikes=spikes, sinks=sinks, rel_falls=rel_falls,
               coverage_test=cov_test, segments=seg, splits={k: v for k, v in SPLIT.items()}),
          open(os.path.join(OUT, 'retention.json'), 'w', encoding='utf-8'), indent=1)

# ------------------------------------------------------------------ the report
L = []; w = L.append
w(f'# Retention review\n\nDuration {tc(DUR)}; each point of the export = 1 % = {DUR / 100:.1f} s, so everything below is '
  f'that coarse: read it as "in this half-minute", never as a frame.\n')
w('## The hook\n')
w(f"- Retention {hook['r_0']} % at 0:00 -> {hook['r_30s']} % at 0:30 -> {hook['r_60s']} % at 1:00"
  + (f" ({hook['r_hook_end']} % at the hook's end, {tc(hook_end)})" if hook_end else '') + '.')
w(f"- {int(hook['stopped_first_pct'] or 0)} of {int(hook['starts'] or 0)} starts stopped in the first {DUR / 100:.0f} s; "
  f"vs similar videos at 1 %: {hook['rel_1pct']:+} %." if hook['rel_1pct'] is not None else '')
w('- At 5 %: ' + ', '.join(f'{k} {v} %' for k, v in hook['splits_5pct'].items() if v is not None) + '\n')
w('## Chapters\n')
w('| chapter | start | min | retention start -> end | kept | loss / min | vs similar videos | edit coverage | seek-in spike |')
w('|---|---|---|---|---|---|---|---|---|')
for c in chap:
    w(f"| {c['title']} | {tc(c['t0'])} | {c['mins']} | {c['r_start']} -> {c['r_end']} | {c['keep']} % | {c['loss_per_min']} | "
      f"{c['rel_avg']:+} % | {int(c['coverage'] * 100)} % | {c['spike_in']:+} |")
def ctx(s, n=260):
    b = beats_in(s['t0'], s['t1'])
    bl = ', '.join(f"{x['id']} {x['kind']}" for x in b[:8]) or 'no graphic / zoom / card'
    return (f"chapter: {s['chapter']} | webcam {s['layout'] or '-'} | coverage {int(s['coverage'] * 100)} % | {int(s['wpm'])} wpm | "
            f"beats: {bl}\n  > \"{words_in(s['t0'], s['t1'])[:n]}...\"")
w('\n## Spikes (people jump INTO this point or rewatch it)\n')
for s in spikes:
    j = f" **= the YouTube chapter \"{s['yt_chapter']}\" (a chapter jump)**" if s['yt_chapter'] else ' (no chapter starts here: a seek or a rewatch)'
    w(f"- **{tc(s['t0'])}-{tc(s['t1'])}** retention {s['r0']} -> {s['r1']} ({s['drop']:+}), seen {int(s['seen'] or 0)}x{j}; {ctx(s)}")
w('\n## Losses beyond the normal decay (drop vs the median drop around it)\n')
for s in sinks[:15]:
    w(f"- **{tc(s['t0'])}-{tc(s['t1'])}** {s['r0']} -> {s['r1']} ({s['drop']:+}, excess {s['excess']:+}), stopped {int(s['stopped'])}; {ctx(s)}")
w('\n## Where the lead over similar videos shrinks fastest\n')
for s in rel_falls[:12]:
    w(f"- **{tc(s['t0'])}-{tc(s['t1'])}** vs similar videos {s['rel']:+} -> {s['rel_next']:+} ({s['rel_slope']:+}); {ctx(s, 180)}")
w('\n## Edit coverage vs loss (after 5 %, sponsor excluded)\n')
w(f"- segments with < 40 % graphic/zoom coverage: n={cov_test['low_cov_n']}, mean excess loss {cov_test['low_cov_mean_excess']}")
w(f"- segments with >= 70 % coverage: n={cov_test['high_cov_n']}, mean excess loss {cov_test['high_cov_mean_excess']}")
w('  (correlation only: topic interest, chapter jumps and the natural decay confound it)\n')
open(os.path.join(OUT, 'retention.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')

try:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(2, 1, figsize=(18, 8), sharex=True, gridspec_kw={'height_ratios': [3, 1]})
    xs = [T(p) / 60 for p in range(N)]
    ax[0].plot(xs, [R[p] for p in range(N)], lw=2, label='retention %')
    for k, v in SPLIT.items():
        if k in ('New viewers', 'Returning viewers'): ax[0].plot([T(p) / 60 for p in sorted(v)], [v[p] for p in sorted(v)], lw=0.8, alpha=0.6, label=k)
    for c in chapters:
        for x in ax: x.axvline(c['t'] / 60, color='grey', lw=0.5, alpha=0.6)
        ax[0].text(c['t'] / 60, ax[0].get_ylim()[1] * 0.98, c['title'][:28], rotation=90, va='top', fontsize=7, alpha=0.8)
    ax[0].legend(loc='upper right', fontsize=8); ax[0].set_ylabel('% of viewers')
    ax[1].bar([s['t0'] / 60 for s in seg], [s['coverage'] for s in seg], width=DUR / 100 / 60, align='edge', alpha=0.5, label='edit coverage')
    ax[1].plot([s['t0'] / 60 for s in seg if s['rel'] is not None], [s['rel'] / 100 for s in seg if s['rel'] is not None], color='C3', lw=1, label='vs similar videos / 100')
    ax[1].legend(loc='upper right', fontsize=8); ax[1].set_xlabel('minutes')
    plt.tight_layout(); plt.savefig(os.path.join(OUT, 'retention.png'), dpi=90)
except Exception as e:
    print('plot skipped:', e)
print('->', os.path.join(OUT, 'retention.md'), '|', len(spikes), 'spikes,', len(sinks), 'excess losses,', len(rel_falls), 'relative falls')
