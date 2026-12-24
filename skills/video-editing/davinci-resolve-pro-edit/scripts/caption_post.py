"""Caption post-pass on the FINISHED captions.srt (after publish.py): fixes that span cue boundaries or come from the
cue builder's punctuation, which the plan's caption_fixes (applied word-wise while building cues) can't reach.

  python scripts/caption_post.py <captions.srt> [--copy <final captions path>]   (cwd = W; run after publish.py)
Applies, per cue (lines joined with a space, re-wrapped at the old break position):
  1. POST: the plan's caption_post_fixes (exact phrase replacements; fill them from the lint below / the QC review)
  2. generic clean-up: '..' -> '.', ',?' / '.?' -> ',' / '.', ' ,' -> ','
Prints every change, then a lint: cues that still have a lower-case start after a full stop, or a capitalised word right
after a lower-case word mid-sentence (likely a missing full stop), for a human look."""
import re, sys, shutil
import json, os
# the edit's own phrase fixes: edit_plan.json "caption_post_fixes": [["wrong phrase", "right phrase"], ...] (exact, per cue,
# lines joined). Ollama + Qwen 4 guide examples: ['run Followed by', 'run, followed by'], ['Create Then we can', 'create. Then we can'],
# ['Using double dash. think equal to low,?', 'Using --think=low,'], ['smol --web Let's open', 'smol --web. Let's open']
_pl = json.load(open('edit_plan.json', encoding='utf-8')) if os.path.exists('edit_plan.json') else {}
POST = [tuple(x) for x in _pl.get('caption_post_fixes', [])]
GENERIC = [(r'\.\.+(?=\s|$)', '.'), (r',\?', ','), (r'\.\?', '.'), (r'\s+,', ',')]

path = sys.argv[1]
s = open(path, encoding='utf-8').read().replace('\r', '')
cues = s.strip().split('\n\n'); out = []; changed = 0
for c in cues:
    L = c.split('\n'); head, text = L[:2], L[2:]
    joined = ' '.join(text); brk = len(text[0]) if len(text) > 1 else None; new = joined
    for a, b in POST: new = new.replace(a, b)
    for a, b in GENERIC: new = re.sub(a, b, new)
    if new != joined:
        changed += 1; print(f'{head[1][:12]}  {joined!r}\n              -> {new!r}')
        if brk:                                                     # re-wrap at the space nearest the old break
            sp = [m.start() for m in re.finditer(' ', new)]
            k = min(sp, key=lambda i: abs(i - brk)) if sp else None
            text = [new[:k], new[k + 1:]] if k else [new]
        else: text = [new]
    out.append('\n'.join(head + text))
open(path, 'w', encoding='utf-8').write('\n\n'.join(out) + '\n')
print(changed, 'cues changed ->', path)
lint = []
for c in out:
    L = c.split('\n'); t = ' '.join(L[2:])
    if re.search(r'[.!?] [a-z]', t) or re.search(r'\b[a-z]{3,} (?!I\b|I\'|Qwen|Ollama|Smol|Claude|ChatGPT|OpenAI|Anthropic|Hermes|Excel|Mac|Apple|VRAM|GPU|RAM|CSV|URL|API|PS\b)[A-Z][a-z]+', t):
        lint.append(f'{L[1][:12]}  {t}')
print('lint (look at these):', len(lint)); print('\n'.join(lint[:30]))
if '--copy' in sys.argv: shutil.copy(path, sys.argv[sys.argv.index('--copy') + 1]); print('copied ->', sys.argv[sys.argv.index('--copy') + 1])
