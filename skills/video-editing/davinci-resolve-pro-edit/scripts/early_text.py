"""The final cut's subtitles and transcript, written to $M/final as soon as the cut exists (the user passes them to another
process; pipeline.md section 2). Captions: publish.py's cue rules (fillers and tags out, "five point five" -> "5.5",
<= 2 x 42 chars, <= 6 s) on program.json's words with the caption fixes (caption_fixes.json in W, then edit_plan.json
"caption_fixes" over it), plus each insert's own captions (fc/inserts.json entries with "captions": an SRT of the insert
FILE) shifted to where it plays. Transcript: the same cues joined into paragraphs, with timestamps.
File names carry the YouTube title (edit_plan publish.title; until then project.json "working_title" or argv[1]).
Re-run after every change to the cut; cleanup.py empties final/ later.
  python scripts/early_text.py ["Working title"]"""
import json, os, re, sys, glob
sys.path.insert(0, 'scripts'); import publish as PB

J = lambda p, d: json.load(open(p, encoding='utf-8')) if os.path.exists(p) else d
P = json.load(open('program.json')); PL = J('edit_plan.json', {}); PJ = J('project.json', {})
fixes = dict(J('caption_fixes.json', {}), **PL.get('caption_fixes', {}))
OUT = os.path.join(PJ['media_dir'], 'final'); os.makedirs(OUT, exist_ok=True)
NAME = PL.get('publish', {}).get('title') or (sys.argv[1] if len(sys.argv) > 1 else PJ.get('working_title', PJ.get('timeline', 'video')))
NAME = re.sub(r'[<>"/\\|?*]', '', NAME.replace(':', ' -')).strip()
fps = P['fps']
cs = [dict(c, src='speaker') for c in PB.cues(P['words'], fixes)]


def srt(path):
    cues = []
    for blk in re.split(r'\n\s*\n', open(path, encoding='utf-8-sig').read().strip()):
        ln = blk.strip().splitlines()
        m = next((re.match(r'(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)', x) for x in ln if '-->' in x), None)
        if not m: continue
        g = list(map(int, m.groups())); k = next(i for i, x in enumerate(ln) if '-->' in x)
        cues.append(dict(s=g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000, e=g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000, text='\n'.join(ln[k + 1:])))
    return cues


ins = J('fc/inserts.json', [])
for x in [x for x in ins if x.get('captions')]:
    name = os.path.basename(x['file']); a0, a1 = x['s'] / fps, x['e'] / fps
    for it in [it for it in P['items'] if it['name'] == name]:
        sh = it['t0'] - a0
        cs += [dict(s=c['s'] + sh, e=min(c['e'], a1) + sh, text=c['text'], src='insert') for c in srt(x['captions']) if a0 <= c['s'] < a1]
cs.sort(key=lambda c: c['s'])
for old in glob.glob(os.path.join(OUT, '* - captions.srt')) + glob.glob(os.path.join(OUT, '* - transcript.txt')):
    if not os.path.basename(old).startswith(NAME + ' - '): os.remove(old)              # a renamed title replaces the old files
with open(os.path.join(OUT, f'{NAME} - captions.srt'), 'w', encoding='utf-8') as f:
    for k, c in enumerate(cs, 1): f.write(f"{k}\n{PB.srt_tc(c['s'])} --> {PB.srt_tc(max(c['e'], c['s'] + 0.5))}\n{c['text']}\n\n")
fmt = lambda t: f'{int(t // 60)}:{t % 60:04.1f}'
d = P['frames'] / fps
lines = [f"{NAME} - transcript of the final cut ({int(d // 60)}:{d % 60:05.2f}, timeline {PJ.get('timeline', '')})", '']
para, p0, src0 = [], None, None
def flush():
    if para: lines.extend([f'[{fmt(p0)}]' + ('  (an insert playing)' if src0 == 'insert' else ''), ' '.join(para), ''])
for c in cs:
    txt = c['text'].replace('\n', ' ')
    if para and (c['src'] != src0 or (re.search(r'[.?!]["\']?$', para[-1]) and c['s'] - p0 > 25)): flush(); para = []
    if not para: p0, src0 = c['s'], c['src']
    para.append(txt)
flush()
open(os.path.join(OUT, f'{NAME} - transcript.txt'), 'w', encoding='utf-8').write('\n'.join(lines))
print(len(cs), 'cues ->', OUT, '|', NAME)
