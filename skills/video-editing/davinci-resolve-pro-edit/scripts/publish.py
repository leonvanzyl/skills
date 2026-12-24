"""Publishing files for the long-form upload, from the programme's word timings and edit_plan.json:
  <media_dir>/captions.srt   YouTube captions (verbatim minus fillers and noise tags; "five point five" -> "5.5"; the plan's
                             "caption_fixes" phrases applied; <= 2 lines of 42 chars, <= 6 s per cue)
  <media_dir>/PUBLISH.md     the title, the description and the tags, ready to paste (the user's format, 2026-11-28)
The description is built in this order (editing-spec section 7):
  1. publish.sponsor     the sponsor's call to action - link and code verbatim from the brief (or Channel Plan's saved
                         affiliate links); left out when the video has no sponsor
  2. publish.description the SEO description: 2-3 natural, keyword-rich sentences, the primary keyword first
  3. the two community links exactly as written (LINKS: Agentic Labs first, then the free community)
  4. publish.links       the video's own resources (product site, repo, docs), one per line - optional
  5. the chapters        publish.chapters [{t, title}] = the MAIN talking points only (each t one of the plan's chapter
                         starts); falls back to the plan's "chapters" (which also drive the markers and section lower
                         thirds, at a finer grain) - checked against YouTube's rules (first at 0:00, at least 3, each at
                         least 10 s) and against the main-points grain (about one per 2.5 minutes at most)
Tags come from publish.tags (a list) - keyword-researched with scripts/keyword_research.py and reviewed by hand - written
as one comma-separated line of at most 435 characters (the channel's upload defaults add the rest of YouTube's 500).
usage: python scripts/publish.py"""
import sys, os, re, json
sys.path.insert(0, 'scripts'); import config as C, media as M

LINKS = ['🚀 My exclusive AI engineering courses, live Q&As, workshops & deep dives: https://skool.com/agentic-labs',
         '🎁 Free RAMP course + all the resources from my videos: https://skool.com/leonvanzyl']
TAG_CHARS = 435            # YouTube allows 500; the channel's upload defaults add ~65
MAIN_EVERY = 150           # description chapters: the main talking points only, about one per 2.5 minutes at most
FILLERS = {'um', 'uh', 'erm', 'hmm', 'mm'}


def srt_tc(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'


def yt_tc(t):
    t = int(t); h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f'{h}:{m:02d}:{s:02d}' if h else f'{m}:{s:02d}'


NUM = {w: i for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen '
                                   'sixteen seventeen eighteen nineteen twenty'.split())}


def _bare(w):
    return re.sub(r"[^a-z0-9'-]", '', w.lower())


def merge_words(words, phrases):
    """verbatim tokens -> readable tokens, BEFORE cues are cut (so a phrase never straddles two cues):
    'five point five' -> '5.5', then the plan's caption_fixes (multi-word phrases welcome) -> their replacement"""
    ws = [dict(w) for w in words]
    fixes = sorted(([_bare(t) for t in a.split()], b) for a, b in phrases.items())
    fixes.sort(key=lambda f: -len(f[0]))      # the longest phrase wins (a one-word fix must not pre-empt a phrase that starts with it)
    out, k = [], 0
    while k < len(ws):
        w = ws[k]
        if k + 2 < len(ws) and _bare(w['w']) in NUM and _bare(ws[k + 1]['w']) == 'point' and _bare(ws[k + 2]['w']) in NUM:
            tail = re.sub(r'^.*?([.,?!]*)$', r'\1', ws[k + 2]['w'])
            out.append(dict(w, w=f"{NUM[_bare(w['w'])]}.{NUM[_bare(ws[k + 2]['w'])]}{tail}", e=ws[k + 2]['e'])); k += 3; continue
        hit = None
        for toks, rep in fixes:
            if [_bare(x['w']) for x in ws[k:k + len(toks)]] == toks: hit = (toks, rep); break
        if hit:
            last = ws[k + len(hit[0]) - 1]
            tail = re.sub(r'^.*?([.,?!]*)$', r'\1', last['w'])
            rep = hit[1]
            if not out or re.search(r'[.?!]$', out[-1]['w']): rep = rep[:1].upper() + rep[1:]   # a fix that starts a sentence keeps its capital
            out.append(dict(w, w=rep + tail, e=last['e'])); k += len(hit[0]); continue
        out.append(w); k += 1
    return out


def split2(text, width=42):
    """one line, or two balanced lines of at most `width` characters (None if it can't fit)"""
    if len(text) <= width: return text
    ws = text.split(); best = None
    for k in range(1, len(ws)):
        a, b = ' '.join(ws[:k]), ' '.join(ws[k:])
        if len(a) <= width and len(b) <= width and (best is None or abs(len(a) - len(b)) < best[0]): best = (abs(len(a) - len(b)), a + '\n' + b)
    return best[1] if best else None


def cues(words, fixes):
    ws = merge_words([w for w in words if not w.get('tag') and re.sub(r'[^a-z]', '', w['w'].lower()) not in FILLERS], fixes)
    out, cur = [], []
    txt = lambda ws_: ' '.join(w['w'] for w in ws_)

    def flush():
        if cur: out.append(dict(s=cur[0]['s'], e=cur[-1]['e'], text=split2(txt(cur)) or txt(cur)))
    for w in ws:
        if cur and (w['s'] - cur[-1]['e'] > 0.6 or w['e'] - cur[0]['s'] > 6.0 or split2(txt(cur + [w])) is None):
            flush(); cur = []
        cur.append(w)
        if re.search(r'[.?!]$', w['w']) and len(txt(cur)) > 20:
            flush(); cur = []
    flush()
    return out


def main():
    P = M.program(); PL = M.plan()
    fixes = PL.get('caption_fixes', {})               # phrase -> replacement, e.g. {"agent-decoding": "agentic coding"}
    cs = cues(P['words'], fixes)
    os.makedirs(C.MEDIA, exist_ok=True)
    with open(os.path.join(C.MEDIA, 'captions.srt'), 'w', encoding='utf-8') as f:
        for k, c in enumerate(cs, 1):
            f.write(f"{k}\n{srt_tc(c['s'])} --> {srt_tc(max(c['e'], c['s'] + 0.5))}\n{c['text']}\n\n")
    pub = PL.get('publish', {})
    plan_ch = sorted(PL.get('chapters', []), key=lambda c: c['t'])
    ch = sorted(pub.get('chapters') or plan_ch, key=lambda c: c['t'])
    problems = []
    if ch and ch[0]['t'] > 0.01: problems.append('the first chapter must start at 0:00')
    if 0 < len(ch) < 3: problems.append('YouTube needs at least 3 chapters')
    for a, b in zip(ch, ch[1:] + [dict(t=P['dur'])]):
        if b['t'] - a['t'] < 10: problems.append(f"chapter '{a['title']}' is under 10 s")
    if len(ch) > P['dur'] / MAIN_EVERY + 1:
        problems.append(f"{len(ch)} chapters in {yt_tc(P['dur'])}: too many - list only the main talking points in publish.chapters "
                        f"(at most ~{int(P['dur'] / MAIN_EVERY + 1)})")
    starts = [c['t'] for c in plan_ch]
    if pub.get('chapters') and starts:
        for c in ch:
            if min(abs(c['t'] - t) for t in starts) > 0.05:
                problems.append(f"description chapter '{c['title']}' ({yt_tc(c['t'])}) is not one of the plan's chapter starts")
    title = pub.get('title', 'TODO: SEO title (<= 60 chars, main search term first)')
    desc = pub.get('description', 'TODO: 2-3 line SEO description of what the viewer learns')
    sponsor = pub.get('sponsor')                       # str or list of lines; None = no sponsor
    sponsor = [sponsor] if isinstance(sponsor, str) else (sponsor or [])
    links = pub.get('links') or []
    tags = [t.strip() for t in pub.get('tags', []) if t.strip()]
    tagline = ', '.join(tags)
    if not tags: problems.append('no tags: research them (scripts/keyword_research.py) into publish.tags')
    if len(tagline) > TAG_CHARS: problems.append(f'tags are {len(tagline)} chars (max {TAG_CHARS})')
    if len(title) > 60: problems.append(f'title is {len(title)} chars (max 60)')
    body = []
    if sponsor: body += sponsor + ['']
    body += [desc, '', LINKS[0], '', LINKS[1], '']
    if links: body += list(links) + ['']
    if ch: body += ['Chapters:'] + [f"{yt_tc(c['t'])} {c['title']}" for c in ch]
    while body and body[-1] == '': body.pop()
    lines = [f"# Publishing copy: {title}", '', '**Title**', '```', title, '```', '',
             '**Description**', '```'] + body + ['```', '', f'**Tags** ({len(tags)} tags, {len(tagline)} characters)', '```',
             tagline or 'TODO: tags', '```', '', f'Captions: `captions.srt` ({len(cs)} cues) - upload it in YouTube Studio > Subtitles.']
    open(os.path.join(C.MEDIA, 'PUBLISH.md'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(f"captions.srt: {len(cs)} cues | PUBLISH.md: {len(ch)} chapters, {len(tags)} tags ({len(tagline)} chars) | title {len(title)} chars"
          f"{' | sponsor CTA' if sponsor else ''}")
    for p in problems: print('  PROBLEM', p)


if __name__ == '__main__':
    main()
