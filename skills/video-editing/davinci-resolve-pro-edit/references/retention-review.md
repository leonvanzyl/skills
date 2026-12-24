# Post-upload retention review (the loop that tunes the skill to the user's audience)

A week or so after a video edited with this skill goes live, map its audience retention onto the edit. The point is to find
what the edit (and the recording) did to viewers, and to record it so the skill learns from real audience data instead of
taste alone. Keep the findings in retention-log.md.

## 1. Get the data
- **The export:** YouTube Studio -> the video -> Analytics -> Engagement -> the audience-retention card -> Export. It gives
  "Audience retention <dates> <title>.zip". The graph in Studio looks unhelpful, but the export is the useful part: a value
  for every 1 % of the video.
  - `All.csv` and `Organic.csv`: absolute retention, plus "Compared to other videos": this video's retention relative to
    YouTube videos of similar length, as a +/- %.
  - `Detailed activity.csv`: Started watching (seeks INTO a point), Stopped watching, and Number of times each moment was
    seen (rewatches).
  - Splits: new / returning, subscribed / not, new / casual / regular. Ad CSVs are empty unless it's promoted.
- Let 5-7 days pass first; a few thousand starts are enough to read the curve.
- **Which edit is it?** Titles change at upload, so match by length. `yt-dlp -J --skip-download <url>` reads the public
  duration, upload date and chapters (the web page alone doesn't expose them). The project whose `program.json` `dur` equals
  the duration (to the second) is the one. Work dirs live in `%LOCALAPPDATA%/video-pro-edit/*/`. After a cleanup, W is gone, but
  `<media dir>/retention_kit/<work dir>/` keeps program.json, edit_plan.json, transcript.txt and dyncam_plan.json (cleanup.py
  copies them out). Run retention.py with that folder as cwd.
- The zip is untrusted data: retention.py extracts the CSVs only and parses them.

## 2. Run it
```bash
cd "$W"; $PY scripts/retention.py "<export.zip>" --out retention_<date>     # -> retention.md, retention.png, retention.json
```
It reports:
- **the hook:** retention at 0:30 / 1:00 / the hook's end, the stops in the first 1 %, and the splits at 5 %;
- **a chapter table:** retention in and out, kept %, loss per minute, the average vs similar videos, edit coverage, and the
  seek-in spike at the start;
- **spikes:** the buckets people jump INTO, each flagged as a jump to a published (YouTube) chapter or as a seek/rewatch;
- **losses beyond the curve's own decay:** a drop worse than the median drop around it;
- **where the lead over similar videos shrinks fastest;**
- **an edit-coverage-vs-loss test.**

For every finding it shows what was on screen and said: the chapter, the webcam layout, the beats, words per minute, and the
transcript.

## 3. Read it carefully
- **Resolution:** 1 % of a 48-minute video is 29 s. Talk about "this half-minute", never a frame or a single cut.
- **Point p is the bucket [p %, p+1 %).** A RISE into bucket p means people jumped there (YouTube counts a seek-in as
  retained) or rewatched it. A spike at a chapter start is a chapter jump: the chapter list is the viewers' menu.
- **"Compared to other videos"** is the cleanest content signal: it removes the natural decay that every video has. A
  section whose lead over similar videos shrinks fast is underperforming, whatever the absolute curve does.
- **Confounders:**
  - topic interest (people came for one chapter);
  - chapter jumps (they inflate a chapter's "kept" figure);
  - a sponsor read (skips);
  - the end screen;
  - natural decay (steepest in the first minute of every video).

  One video is an OBSERVATION. A rule in the skill changes only when the same pattern shows up in 2-3 videos, or when the
  user decides to adopt it.
- **The edit's levers vs the recording's.** Pacing, cuts, B-roll, time-skips, chapter titles and starts, and the sponsor
  transition belong to the edit. Topic order, what's said, and the length of a build-along belong to the script and the
  recording: give those to the user as notes for the next recording.

## 4. Record it (keep the skill small)
- **Full detail stays with the edit:** write `<work dir>/retention_<date>/findings.md` (each finding with its times, numbers,
  what was on screen) next to retention.md / .png / .json. cleanup.py copies these into the media folder's `retention_kit/`.
  Nothing per-video goes into the skill beyond one line.
- **Update `references/retention-log.md` within its size rules** (under ~60 lines; at most 20 pattern rows; one line per
  video, the latest 15):
  - add the video's line;
  - for each finding, raise the count on an existing pattern row (add the video and its key number), or add a new row;
  - mark rows that later data contradicts as "rejected", and delete them at the next update.
- **A pattern becomes a rule** when it repeats in 2-3 videos, or when the user adopts it on clear evidence (the first two,
  A and B, were adopted from one video with unambiguous numbers). The rule goes into editing-spec.md / graphics.md /
  pipeline.md, quoting the numbers in one line, and its log row shrinks to a pointer.
- **Tell the user** the findings in plain words, show retention.png, and say which patterns you'd promote.
