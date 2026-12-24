"""Diff an independent Whisper transcript of the master against the edit's own words (program.json), and scan
for stutters / repeated phrases across cuts.

Usage (pro-edit venv):
    python whisper_diff.py <program.json> <whisper_words.json> <out_dir> [--srt captions.srt]

Writes out_dir/word_diff.json + word_diff.txt:
  diffs    : aligned spans where the two transcripts disagree (after normalising numbers, case, punctuation,
             hyphens and common contractions), with programme times, both texts and the nearest cut.
  stutters : the same word twice in a row in the Whisper words ("the the"), or an n-gram (n>=2) that ends a piece
             and starts the next one (a repeated phrase across a cut), or a 4-gram said twice within 20 s.
  srt      : caption cues whose text disagrees with the Whisper words in the cue's time span (if --srt).
Programme-words-vs-Whisper disagreements are leads, not verdicts: read each one in context.
"""
import difflib
import json
import os
import re
import sys

NUM = {"zero": "0", "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "seven": "7",
       "eight": "8", "nine": "9", "ten": "10", "eleven": "11", "twelve": "12", "fifteen": "15", "sixteen": "16",
       "twenty": "20", "thirty": "30", "forty": "40", "fifty": "50", "sixty": "60", "ninety": "90",
       "hundred": "100", "thousand": "1000", "million": "1000000"}
CONTR = {"it's": "it is", "that's": "that is", "we'll": "we will", "i'll": "i will", "you'll": "you will",
         "let's": "let us", "we're": "we are", "you're": "you are", "i'm": "i am", "don't": "do not",
         "can't": "cannot", "there's": "there is", "here's": "here is", "what's": "what is", "i've": "i have",
         "we've": "we have", "you've": "you have", "doesn't": "does not", "isn't": "is not", "won't": "will not",
         "didn't": "did not", "i'd": "i would", "they're": "they are", "wouldn't": "would not"}


def norm_tokens(words):
    """-> list of (token, word_index)."""
    out = []
    for i, w in enumerate(words):
        t = w["w"].lower().replace("’", "'")
        t = re.sub(r"[^a-z0-9'\- .]", "", t)
        for part in re.split(r"[\s\-]+", t):
            part = part.strip(".'")
            if not part:
                continue
            if part in CONTR:
                for p in CONTR[part].split():
                    out.append((p, i))
                continue
            out.append((NUM.get(part, part), i))
    return out


def srt_cues(path):
    txt = open(path, encoding="utf-8-sig").read()
    cues = []
    for block in re.split(r"\n\s*\n", txt.strip()):
        lines = block.strip().splitlines()
        if len(lines) < 3:
            continue
        m = re.match(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", lines[1])
        if not m:
            continue
        g = [int(v) for v in m.groups()]
        s = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000
        e = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
        cues.append({"s": s, "e": e, "text": " ".join(lines[2:])})
    return cues


def main():
    prog_path, wh_path, out_dir = sys.argv[1:4]
    os.makedirs(out_dir, exist_ok=True)
    prog = json.load(open(prog_path, encoding="utf-8"))
    pw = prog["words"]
    ww = json.load(open(wh_path, encoding="utf-8"))["words"]
    cuts = sorted({it["t0"] for it in prog["items"] if it["t0"] > 0})
    pt = norm_tokens(pw)
    wt = norm_tokens(ww)
    sm = difflib.SequenceMatcher(None, [t for t, _ in pt], [t for t, _ in wt], autojunk=False)
    diffs = []
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if op == "equal":
            continue
        pi = sorted({pt[k][1] for k in range(a0, a1)})
        wi = sorted({wt[k][1] for k in range(b0, b1)})
        if pi:
            t0, t1 = pw[pi[0]]["s"], pw[pi[-1]]["e"]
        elif wi:
            t0, t1 = ww[wi[0]]["s"], ww[wi[-1]]["e"]
        else:
            continue
        near = min(cuts, key=lambda c: abs(c - t0))
        ctx_i = pt[a0][1] if a0 < len(pt) else len(pw) - 1
        diffs.append({"t": round(t0, 2), "t1": round(t1, 2), "op": op,
                      "program": " ".join(pw[i]["w"] for i in pi), "whisper": " ".join(ww[i]["w"] for i in wi),
                      "whisper_p": [ww[i].get("p") for i in wi],
                      "context": " ".join(w["w"] for w in pw[max(0, ctx_i - 6):ctx_i + 7]),
                      "near_cut": near, "d_cut": round(abs(near - t0), 2)})

    stutters = []
    for k in range(1, len(ww)):
        a = re.sub(r"[^a-z0-9']", "", ww[k - 1]["w"].lower())
        b = re.sub(r"[^a-z0-9']", "", ww[k]["w"].lower())
        if a and a == b and ww[k]["s"] - ww[k - 1]["e"] < 1.0:
            stutters.append({"t": ww[k - 1]["s"], "kind": "double word", "text": f"{ww[k - 1]['w']} {ww[k]['w']}",
                             "context": " ".join(x["w"] for x in ww[max(0, k - 6):k + 6])})
    wtok = [(t, ww[i]["s"]) for t, i in wt]
    for c in cuts:
        before = [t for t, s in wtok if c - 4 <= s < c][-8:]
        after = [t for t, s in wtok if c <= s < c + 4][:8]
        for n in (4, 3, 2):
            grams_b = {tuple(before[i:i + n]) for i in range(len(before) - n + 1)}
            hit = [g for g in (tuple(after[i:i + n]) for i in range(len(after) - n + 1)) if g in grams_b]
            if hit:
                stop = {("of", "the"), ("in", "the"), ("on", "the"), ("to", "the"), ("and", "the"), ("it", "is"),
                        ("this", "is"), ("we", "can"), ("you", "can"), ("we", "will"), ("let", "us")}
                if n == 2 and all(h in stop for h in hit):
                    break
                stutters.append({"t": c, "kind": f"{n}-gram on both sides of a cut",
                                 "text": " | ".join(" ".join(h) for h in hit),
                                 "context": " ".join(before) + "  ||CUT||  " + " ".join(after)})
                break
    seen = {}
    for i in range(len(wtok) - 3):
        g = tuple(t for t, _ in wtok[i:i + 4])
        s = wtok[i][1]
        if g in seen and 0 < s - seen[g] < 20 and len(set(g)) > 2:
            stutters.append({"t": round(seen[g], 2), "kind": "4-gram repeated within 20 s",
                             "text": " ".join(g), "t_second": round(s, 2)})
        seen[g] = s

    srt_bad = []
    if "--srt" in sys.argv:
        cues = srt_cues(sys.argv[sys.argv.index("--srt") + 1])
        for cu in cues:
            spoken = [w for w in ww if cu["s"] - 0.15 <= (w["s"] + w["e"]) / 2 <= cu["e"] + 0.15]
            a = [t for t, _ in norm_tokens([{"w": x} for x in cu["text"].split()])]
            b = [t for t, _ in norm_tokens(spoken)]
            r = difflib.SequenceMatcher(None, a, b, autojunk=False)
            if r.ratio() < 0.85:
                ops = [(op, " ".join(a[a0:a1]), " ".join(b[b0:b1])) for op, a0, a1, b0, b1 in r.get_opcodes()
                       if op != "equal"]
                srt_bad.append({"s": cu["s"], "e": cu["e"], "srt": cu["text"],
                                "whisper": " ".join(w["w"] for w in spoken), "ratio": round(r.ratio(), 2),
                                "ops": ops})

    json.dump({"diffs": diffs, "stutters": stutters, "srt": srt_bad},
              open(os.path.join(out_dir, "word_diff.json"), "w", encoding="utf-8"), indent=1)
    with open(os.path.join(out_dir, "word_diff.txt"), "w", encoding="utf-8") as f:
        f.write(f"match ratio {sm.ratio():.4f}; {len(diffs)} diff spans; {len(stutters)} stutter leads; "
                f"{len(srt_bad)} caption cues < 0.85\n\n")
        for d in diffs:
            m, s = divmod(d["t"], 60)
            f.write(f"{int(m):02d}:{s:05.2f} {d['op']:7s} P[{d['program']}] W[{d['whisper']}] cut@{d['d_cut']} "
                    f"| {d['context']}\n")
        f.write("\nSTUTTERS / REPEATS\n")
        for s_ in stutters:
            f.write(json.dumps(s_) + "\n")
        f.write("\nSRT\n")
        for c in srt_bad:
            f.write(json.dumps(c, ensure_ascii=False) + "\n")
    print(f"match ratio {sm.ratio():.4f}; {len(diffs)} diffs; {len(stutters)} stutter leads; {len(srt_bad)} srt cues")


if __name__ == "__main__":
    main()
