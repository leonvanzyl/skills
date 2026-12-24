# Run INSIDE Resolve (script_plugin run_inline): W = r'<work dir>'; exec(open(W + r'\scripts\sep\rs_media_ids.py').read())
# media_ids.json {file name: media pool id} for every WEBCAM/DESKTOP file of sync.json and every insert file of
# fc/inserts.json (looked up next to the sources): reuses clips already in the media pool, imports the rest into the bin
# BIN (default 'Sources'; DRY = True only reports what it would import). phrases.py and build_rows.py read it.
import json, os
project = resolve.GetProjectManager().GetCurrentProject(); mp = project.GetMediaPool(); root = mp.GetRootFolder()
sync = json.load(open(os.path.join(W, 'sync.json')))
want = [p for v in sync.values() for p in (v['webcam'], v['desktop'])]
ins_p = os.path.join(W, 'fc', 'inserts.json')
if os.path.exists(ins_p):
    src_dir = os.path.dirname(want[0]) if want else W
    for x in json.load(open(ins_p)):
        p = x['file'] if os.path.isabs(x['file']) else os.path.join(src_dir, x['file'])
        if p not in want: want.append(p)
have = {}
def walk(f):
    for c in f.GetClipList() or []:
        fp = c.GetClipProperty('File Path')
        if fp: have[os.path.normcase(os.path.normpath(fp))] = c
    for s in f.GetSubFolderList() or []: walk(s)
walk(root)
todo = [p for p in want if os.path.normcase(os.path.normpath(p)) not in have]
missing = [p for p in todo if not os.path.exists(p)]
todo = [p for p in todo if os.path.exists(p)]
if todo and globals().get('DRY'): print('DRY: would import', [os.path.basename(p) for p in todo]); todo = []
if todo:
    b = next((f for f in root.GetSubFolderList() if f.GetName() == globals().get('BIN', 'Sources')), None) or mp.AddSubFolder(root, globals().get('BIN', 'Sources'))
    mp.SetCurrentFolder(b); print('imported', len(mp.ImportMedia(todo) or []), 'of', len(todo)); have = {}; walk(root)
ids = {os.path.basename(p): have[os.path.normcase(os.path.normpath(p))].GetUniqueId() for p in want if os.path.normcase(os.path.normpath(p)) in have}
json.dump(ids, open(os.path.join(W, 'media_ids.json'), 'w'), indent=0)
print(len(ids), 'of', len(want), 'files -> media_ids.json', '| NOT on disk:' if missing else '', [os.path.basename(p) for p in missing])
