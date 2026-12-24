# Run INSIDE Resolve (script_plugin run_inline): W = r'<work dir>'; TL = '<clean cut timeline>'
#   exec(open(W + r'\scripts\sep\rs_build_cc.py').read())
# Builds the clean cut INTO the timeline TL (a duplicate of the template, so the user's voice chain on A1 comes with it):
# clears any items on V1/V3/A1 (and the insert audio track) first, so it also rebuilds IN PLACE after a recut (pipeline.md 8),
# then ONE AppendToTimeline of cc_rows.json (endFrame exclusive on 21.1.x), names V3 "Camera", checks every item, and
# re-applies the inserts' clip volume from edit_plan.json sponsor.clip_db (a number, or {file name: dB}): a rebuild re-creates
# those clips at 0 dB and the master then plays the read ~5 dB hot.
import json, os, time
P = json.load(open(os.path.join(W, 'project.json')))
TL = globals().get('TL', P.get('timeline'))
IT = P.get('insert_audio_track', 4); IT_NAME = globals().get('INSERT_TRACK_NAME', 'PE Sponsor')
rows = json.load(open(os.path.join(W, 'cc_rows.json')))
pm = resolve.GetProjectManager(); project = pm.GetCurrentProject(); mp = project.GetMediaPool()
tl = next(project.GetTimelineByIndex(i) for i in range(1, project.GetTimelineCount() + 1) if project.GetTimelineByIndex(i).GetName() == TL)
project.SetCurrentTimeline(tl)
print('timeline', tl.GetName(), 'fps', tl.GetSetting('timelineFrameRate'))
pool = {}
def walk(f):
    for c in f.GetClipList() or []: pool[c.GetUniqueId()] = c
    for s in f.GetSubFolderList() or []: walk(s)
walk(mp.GetRootFolder())
has_ins = any(r['seg'] == 'insert' for r in rows)
tracks = [('video', 1, 1), ('video', 3, 1), ('audio', 1, 2)]
if has_ins:
    while tl.GetTrackCount('audio') < IT: tl.AddTrack('audio', 'stereo')
    if tl.GetTrackName('audio', IT) in ('', 'Audio %d' % IT, 'A%d' % IT): tl.SetTrackName('audio', IT, IT_NAME)
    print('insert audio on A%d' % IT, tl.GetTrackName('audio', IT)); tracks.append(('audio', IT, 2))
old = [it for tt, idx, _ in tracks for it in (tl.GetItemListInTrack(tt, idx) or [])]
if old: print('deleting', len(old), 'existing items', tl.DeleteClips(old, False))
start = tl.GetStartFrame()
infos = [{'mediaPoolItem': pool[r['id']], 'startFrame': r['s'], 'endFrame': r['e'], 'recordFrame': start + r['rec'],
          'trackIndex': r['track'], 'mediaType': r['mt']} for r in rows]
t0 = time.time(); res = mp.AppendToTimeline(infos)
print('appended', len([x for x in (res or []) if x]), 'of', len(infos), f'in {time.time() - t0:.1f}s')
tl.SetTrackName('video', 3, 'Camera')
bad = 0
for tt, idx, mt in tracks:
    want = sorted([r for r in rows if r['track'] == idx and r['mt'] == mt], key=lambda r: r['rec'])
    got = sorted(tl.GetItemListInTrack(tt, idx) or [], key=lambda it: it.GetStart())
    print(tt, idx, 'want', len(want), 'got', len(got))
    for r, it in zip(want, got):
        if it.GetStart() - start != r['rec'] or it.GetDuration() != r['e'] - r['s']:
            bad += 1
            if bad < 8: print('  MISMATCH rec', r['rec'], 'len', r['e'] - r['s'], '->', it.GetStart() - start, it.GetDuration())
print('mismatches', bad, '| end frame', tl.GetEndFrame() - start)
_pl = os.path.join(W, 'edit_plan.json')
_db = (json.load(open(_pl, encoding='utf-8')).get('sponsor') or {}).get('clip_db') if os.path.exists(_pl) else None
for it in (tl.GetItemListInTrack('audio', IT) or []) if (has_ins and _db is not None) else []:
    _v = _db.get(it.GetName()) if isinstance(_db, dict) else _db
    if _v is not None: print('insert clip volume', it.GetName(), it.SetProperty('AudioVolume', _v), it.GetProperty('AudioVolume'))
print('save', pm.SaveProject())
