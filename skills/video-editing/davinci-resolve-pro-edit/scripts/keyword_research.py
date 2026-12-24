"""YouTube keyword research for a video's tags and SEO description: what people actually type into YouTube search.

Usage (project root):
  python keyword_research.py "<main seed>" ["<seed>" ...] [--exclude "tutorial,course,setup"] [--out analysis/keywords.md]
                             [--deep] [--max-chars 435] [--gl us]
Seeds = the video's searchable names and themes: products/companies/models in the story, the hook, the topic
("openai dots", "openclaw", "hermes agent", "grok bot", "ai agents", "self hosted ai agent", …).

For every seed it asks YouTube's public search autocomplete (no login, no key) for the seed itself, the seed + a few
intent modifiers ("vs", "explained", "tutorial", "review", "news", "use cases"), and with --deep the seed + a…z. Each
suggestion is scored by how often and how high it appears across those queries (plus a bonus when it contains one of the
seeds), so the top of the list = real, popular phrasings. It writes a ranked table to <out> and prints:
  - the primary keyword (the top phrase containing the FIRST seed = the video's main subject) — put it in the FIRST
    sentence of the SEO paragraph;
  - a ready comma-separated tag line built from the ranking (broad → specific, ≤ --max-chars, default 435 because the
    channel's upload defaults add ~65 characters and YouTube's limit is 500).
Tags must describe what the video IS: --exclude search intents it doesn't serve (a music video is not a "tutorial",
"course", "setup", "install" or "trading" result; a setup tutorial is not a "vs", "news" or "review" one unless it
compares or reviews) and review the list by hand (other languages, homonyms, odd long-tails) before using it.
Shared with agent-music-video (copied 2026-11-28 for davinci-resolve-pro-edit's PUBLISH.md tags).
"""
import json, re, sys, time, urllib.parse, urllib.request
from collections import defaultdict
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

args = sys.argv[1:]
def opt(name, default=None, flag=False):
    if name in args:
        i = args.index(name)
        if flag: del args[i]; return True
        v = args[i + 1]; del args[i:i + 2]; return v
    return default
out = opt("--out", "analysis/keywords.md"); deep = opt("--deep", flag=True); max_chars = int(opt("--max-chars", "435"))
gl = opt("--gl", "us")
exclude = [w.strip().lower() for w in (opt("--exclude", "") or "").split(",") if w.strip()]
seeds = [s.strip().lower() for s in args if s.strip()]
if not seeds: sys.exit(__doc__)

MODS = ["", " vs", " explained", " tutorial", " review", " news", " use cases", " how to"]
URL = "https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&hl=en&gl={gl}&q={q}"

def suggest(q):
    req = urllib.request.Request(URL.format(gl=gl, q=urllib.parse.quote(q)), headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            t = urllib.request.urlopen(req, timeout=15).read().decode("utf-8", "replace")
            m = re.search(r"\((.*)\)\s*$", t, re.S)
            d = json.loads(m.group(1) if m else t)
            return [x[0] if isinstance(x, list) else x for x in d[1]]
        except Exception:
            time.sleep(0.8 * (attempt + 1))
    return []

score = defaultdict(float); hits = defaultdict(int); src = defaultdict(set)
queries = [(s, s + m) for s in seeds for m in MODS]
if deep: queries += [(s, f"{s} {c}") for s in seeds for c in "abcdefghijklmnopqrstuvwxyz"]
for seed, q in queries:
    for rank, sug in enumerate(suggest(q)):
        k = re.sub(r"\s+", " ", sug.strip().lower())
        if not k or any(w in k for w in exclude): continue
        score[k] += 1.0 / (1 + rank * 0.35); hits[k] += 1; src[k].add(seed)
    time.sleep(0.12)
for k in score:
    if any(s in k for s in seeds): score[k] *= 1.25
ranked = sorted(score, key=lambda k: (-score[k], len(k)))
primary = next((k for k in ranked if seeds[0] in k), ranked[0] if ranked else seeds[0])
if not ranked: sys.exit("no suggestions returned (network blocked?) — fall back to WebSearch + competitor titles")

# tag line: seeds first (exact names), then the ranked phrases, ≤ max_chars, no near-duplicates
tags, seen = [], set()
for k in seeds + ranked:
    key = re.sub(r"[^a-z0-9]", "", k)
    if key in seen or len(k) > 40: continue
    line = ", ".join(tags + [k])
    if len(line) > max_chars: continue
    tags.append(k); seen.add(key)
tagline = ", ".join(tags)

rows = "\n".join(f"| {i + 1} | {k} | {score[k]:.2f} | {hits[k]} | {', '.join(sorted(src[k]))} |" for i, k in enumerate(ranked[:80]))
md = (f"# YouTube keyword research\n\nSeeds: {', '.join(seeds)} · region {gl} · {len(queries)} autocomplete queries"
      f"{' (deep)' if deep else ''}{(' · excluded: ' + ', '.join(exclude)) if exclude else ''}\n\n**Primary keyword:** {primary}\n\n**Tag line ({len(tagline)} chars):**\n```\n{tagline}\n```\n\n"
      f"| # | phrase | score | hits | from seeds |\n|---|---|---|---|---|\n{rows}\n")
import os
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
open(out, "w", encoding="utf-8").write(md)
print(f"primary keyword: {primary}")
print(f"top phrases: {', '.join(ranked[:15])}")
print(f"tag line ({len(tagline)} chars): {tagline}")
print(f"-> {out}")
