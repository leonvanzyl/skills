"""The file name of a final render: the video's YouTube title (Leon, 2026-11-17: "the video file itself should have the
YouTube video's title. YouTube likes it when the file names match the title of the video"), plus an optional version.
The title comes from edit_plan.json "publish.title" (the one PUBLISH.md shows); characters Windows can't hold in a file
name are made safe (":" -> " -", the others dropped), spaces collapsed, trailing dots/spaces removed.
usage: python scripts/final_name.py [v2] [--ext .mp4]      -> prints e.g. "AI Coding Agents - The 4 Levels to a Dark Factory (CodeDen) v2.mp4"
       F="$M/final/$($PY scripts/final_name.py v1 --ext .mp4)"
Captions / transcript in final/ use the same name without the version: "<title> - captions.srt", "<title> - transcript.txt"."""
import json, re, sys


def safe(title):
    t = title.replace(':', ' -')
    t = re.sub(r'[\\/*?"<>|]', '', t)
    t = re.sub(r'\s+', ' ', t).strip().rstrip('. ')
    return t


def name(version=None, ext=''):
    P = json.load(open('edit_plan.json', encoding='utf-8'))
    title = (P.get('publish') or {}).get('title')
    if not title:
        raise SystemExit('edit_plan.json has no publish.title - write the YouTube title into the plan first')
    return safe(title) + (f' {version}' if version else '') + ext


if __name__ == '__main__':
    a = sys.argv[1:]
    ext = a[a.index('--ext') + 1] if '--ext' in a else ''
    rest = [x for i, x in enumerate(a) if x != '--ext' and (i == 0 or a[i - 1] != '--ext')]
    print(name(rest[0] if rest else None, ext))
