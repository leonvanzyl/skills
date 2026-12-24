# Run INSIDE Resolve (script_plugin run_inline): W = r'<work dir>'; TL = '<timeline>'; ROWS = 'append_clip_infos.json'
#   exec(open(W + r'\scripts\rs_append.py').read())
# One AppendToTimeline of place.py's rows ({media_pool_item_id, start_frame, end_frame, record_frame, track_index, media_type};
# endFrame exclusive on 21.1.x), then checks every placed clip's start and length. Faster than the MCP for many rows, and the
# single-clip swap of a section-based rebuild (pipeline.md 8b): delete the old item, then rs_append its one new row.
import json, os, time
rows = json.load(open(os.path.join(W, ROWS)))
byname = {project.GetTimelineByIndex(i).GetName(): project.GetTimelineByIndex(i) for i in range(1, project.GetTimelineCount() + 1)}
tl = byname[TL]; project.SetCurrentTimeline(tl); mp = project.GetMediaPool(); S0 = tl.GetStartFrame()
pool = {}
def walk(f):
    for c in f.GetClipList() or []: pool[c.GetUniqueId()] = c
    for s in f.GetSubFolderList() or []: walk(s)
walk(mp.GetRootFolder())
infos = [{'mediaPoolItem': pool[r['media_pool_item_id']], 'startFrame': r['start_frame'], 'endFrame': r['end_frame'],
          'recordFrame': S0 + r['record_frame'], 'trackIndex': r['track_index'], 'mediaType': r['media_type']} for r in rows]
t0 = time.time(); res = mp.AppendToTimeline(infos)
print('appended', len([x for x in (res or []) if x]), 'of', len(infos), f'in {time.time() - t0:.1f}s')
placed = {}
for tt, mt in (('video', 1), ('audio', 2)):
    for k in range(1, tl.GetTrackCount(tt) + 1):
        for it in tl.GetItemListInTrack(tt, k) or []: placed[(k, mt, it.GetStart() - S0)] = it.GetDuration()
bad = [r for r in rows if placed.get((r['track_index'], r['media_type'], r['record_frame'])) != r['end_frame'] - r['start_frame']]
print('placed exactly:', len(rows) - len(bad), 'of', len(rows))
for r in bad[:10]: print('  MISMATCH', r, placed.get((r['track_index'], r['media_type'], r['record_frame'])))
print('save', resolve.GetProjectManager().SaveProject())
