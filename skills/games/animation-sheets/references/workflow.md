# Working procedure

## Establish timing

Resolve the scripts directory next to SKILL.md. In the commands below, substitute absolute paths for SCRIPTS, INPUT and WORK. Run in the job's own private directory. Only publish the contents of the final build.

~~~text
python -B SCRIPTS/analyze.py INPUT WORK/timing.json
python -B SCRIPTS/analyze.py INPUT WORK/checked.json --anchors WORK/anchors.json
python -B SCRIPTS/build.py WORK/score.json WORK/pack
~~~

The first command reports the display grid, duration, sample count, rational rate and presentation timestamps. Use the second only for visible points with reliable texture. For an ordered image sequence, set the clock from the supplied timing. For constant rate, preserve every frame and the exact rate. If retime is true, use the presentation timestamps to resample onto a uniform project clock, retaining the overall duration within one sample. Recheck anchors on that grid. Keep the private mapping apart from the deliverables.

For long sequences work by action or short contiguous blocks with shared endpoint anchors. The analysis helper holds grayscale frames in memory. The viewer embeds vector commands for every sample. Keep sections practical to open. Use the actual cuts and action beats when dividing, and preserve continuous frame offsets in a separate timing index for a multi-section delivery.

## Key and correct

- Inspect the beginning, end, direction changes and holds. Establish the supporting surface and stationary points. Separate staging-space travel from camera motion. Stabilise distracting drift privately, or specify the intended camera movement as a timing note.
- Lay in the head pivot, roll, chest, pelvis, shoulders, elbows, wrist centres and any visible lower-body chains. Drive whole-body weight through the planted feet. Mark pivots and release order. Preserve the time between a torso reversal and the head following. Estimate depth conservatively. Avoid copying facial geometry, silhouette or garment design.
- For optical flow create anchors.json with one entry per point, for example {"chest":{"0":[140,310],"8":[147,307],"20":[168,308]}}. Use the design grid. Select points near the joints, compensating for the offset. The helper compares forward and reverse Lucas-Kanade paths. Inspect tracks, especially needs_keys. Re-anchor uncertain spans or solve the motion manually. Do not treat an interpolated hidden point as a measured contact.
- Label chains once at the start. Track wrists, knuckle arcs, occlusions, individual fingertips, crossed fingers, contact order, pad compression and the holes between fingers. Verify which digits form a gesture. Maintain fixed target bone lengths even when projection changes. Check the positions just before and after contact. Distinguish near touch, projected overlap and pressure.
- Inspect gaze shifts, brows and each eyelid separately. Identify the exact onset, peak and return. Separate jaw rotation, corner lift, lip seal, stretch, tooth bands and the visible tongue edge. Keep hidden mouth interiors unspecified. Avoid smoothing short events into adjacent holds.
- Use compression where a pad takes weight. Follow the short and long sides of bends, delayed recovery of skin folds, changing tendon emphasis, cheek lift and cloth shear. Place loose ends relative to their attachment. Mark lag, overshoot, collision and damping. Keep these as small suggested rig responses.
- Write a cue for each purposeful change. Use short imperatives with a body part, direction, timing or contact constraint. Place specific notes on the corresponding sheet even if several layers change at once. Select exact peak frames and inspect their neighbours. Do not substitute the general cue list for layer-specific notes.

## Review and delivery

The builder validates the controls, text, frame counts, rational rates, stream counts, viewer payload, CSV agreement, PDF text and archive entries. The word filter is a backstop. Read the generated prose. Remove process commentary and any biographical or identifying detail by meaning, including negative disclaimers. Limit the title to the action.

Render the PDF pages to inspect labels, diagrams, spacing and timing. Open the HTML locally or exercise its controls in a local runtime. Check the first and last samples, single-step, cue jumps, slow playback, repeat, and the saved frame data. Compare the annotated and pose passes at the same sample numbers. Visually check the motion at speed and slowly. Watch for foot sliding, drifting contacts, swapped hands, jitter, impossible joints and unintended facial beats. Correct the score before delivery.

The archive must contain exactly Animation-Sheets.pdf, Key-Poses.png, Frame-Viewer.html, Motion-Preview.mp4, Pose-Only.mp4, Motion.json, Curves.csv, Animator-Cues.csv, Cue-Markers.srt, Animator-Guide.md and Model-Instructions.txt. Both animated passes are silent. Use only the fresh build. Retain the user's own files unmodified.
