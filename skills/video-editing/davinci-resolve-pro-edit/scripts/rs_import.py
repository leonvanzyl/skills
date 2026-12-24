# Run INSIDE Resolve (script_plugin run_inline): W = r'<work dir>'; BIN = '<Pro Edit timeline name>'
#   exec(open(W + r'\scripts\rs_import.py').read())
# Imports placement.json's import_files that exist and are not yet in the bin "Pro Edit/<BIN>", then dumps the bin
# (name, id, file_path) into import_result.json in the shape `place.py ids` expects ({"clips": [...]}). One call instead of
# one safe_import_media per batch; a missing render is listed, never silently skipped.
import json, os
pl = json.load(open(os.path.join(W, 'placement.json')))
mp = project.GetMediaPool(); root = mp.GetRootFolder()
def sub(parent, name):
    for f in parent.GetSubFolderList() or []:
        if f.GetName() == name: return f
    return mp.AddSubFolder(parent, name)
fold = sub(sub(root, 'Pro Edit'), BIN)
have = {c.GetClipProperty('File Path') for c in fold.GetClipList() or []}
todo = [p for p in pl['import_files'] if os.path.exists(p) and p not in have]
missing = [p for p in pl['import_files'] if not os.path.exists(p)]
mp.SetCurrentFolder(fold)
if todo: print('imported', len(mp.ImportMedia(todo) or []), 'of', len(todo))
clips = [dict(name=c.GetName(), id=c.GetUniqueId(), file_path=c.GetClipProperty('File Path')) for c in fold.GetClipList() or []]
json.dump(dict(success=True, clips=clips), open(os.path.join(W, 'import_result.json'), 'w'), indent=0)
print('bin has', len(clips), 'clips | still missing on disk:', [os.path.basename(p) for p in missing])
