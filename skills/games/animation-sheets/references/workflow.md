# Working procedure

## Establish timing

Resolve the scripts directory next to SKILL.md. In the commands below, substitute absolute paths for SCRIPTS, INPUT and WORK. Run in the job's own private directory. Only publish the contents of the final build.

~~~text
python -B SCRIPTS/analyze.py INPUT WORK/timing.json
python -B SCRIPTS/analyze.py INPUT WORK/checked.json --anchors WORK/anchors.json
python -B SCRIPTS/build.py WORK/score.json WORK/pack
python -B SCRIPTS/build.py WORK/score.json WORK/pack --sound WORK/line.wav --sound-start 0
~~~

The first command reports the display grid, duration, sample count, rational rate and presentation timestamps. Use the second only for visible points with reliable texture. For an ordered image sequence, set the clock from the supplied timing. For constant rate, preserve every frame and the exact rate. If retime is true, use the presentation timestamps to resample onto a uniform project clock, retaining the overall duration within one sample. Recheck anchors on that grid. Keep the private mapping apart from the deliverables.

For long sequences work by action or short contiguous blocks with shared endpoint anchors. The analysis helper holds grayscale frames in memory. The viewer embeds vector commands for every sample. Drawing takes about a second for every ten frames. Keep sections practical to open. Use the actual cuts and action beats when dividing, and preserve continuous frame offsets in a separate timing index for a multi-section delivery.

The fourth command above adds a sound that may be shared. --sound-start is the time in seconds in that file at which F000 falls. Use a negative value when the sound begins after F000. The builder says so if the sound does not cover the whole action.

## Set scale, camera and rest

Do this before keying. Mark an estimate as an estimate.

- **Head height.** Measure crown to chin in grid units on a level, front-facing frame. Allow for hair. Every depth, shoulder and target value is a share of it.
- **Lens.** Use a stated lens if there is one. Otherwise judge the perspective. A front phone camera at arm's length is about 24 to 30 mm, a rear phone camera about 24 to 28 mm, a cropped or stabilised picture longer. Strong growth of hands or nose toward the lens means a short lens and a short distance. The builder prints the distance after each build. Check it against the scene. An arm's length selfie should come out near 0.4 to 0.7 m.
- **Level.** Find the ground level from door frames, the horizon or furniture, then set the camera tilt. Judge pitch by the line from the lower eye rim to the ear hole against that level, which needs no correction. The control specification gives the correction for a face judged against the camera. If the ear is hidden, compare the height of the eyes with the ear tops at another frame.
- **Forward and back.** Measure the head size on several level frames. A nod shortens the head without moving it, so correct for the tilt before calling a change of size travel. The distance between the eyes is a good second measure when the head does not turn.
- **Rest.** Find the calmest open-eyed frame. Write down lid opening, corner level, brow height and head pitch. Later values are read against these.
- **Look target.** Name what the eyes are on for every stretch, with the frame the eyes start to move. Eyes usually arrive before the head. At the lens with a turned head, gaze is not zero. If the builder says the eyes miss the lens up or down by a steady amount, suspect the camera tilt first. A level camera with the head high in the picture means the eyes look down at the lens.

## Key and correct

- Inspect the beginning, end, direction changes and holds. Establish the supporting surface and stationary points. Separate staging-space travel from camera motion. Stabilise distracting drift privately, or specify the intended camera movement as a timing note.
- Lay in the head centre, roll, chest, pelvis, shoulders, elbows, wrist centres and any visible lower-body chains. Drive whole-body weight through the planted feet. Mark pivots and release order. Preserve the time between a torso reversal and the head following. Estimate depth conservatively. Avoid copying facial geometry, silhouette or garment design.
- For optical flow create anchors.json with one entry per point, for example {"chest":{"0":[140,310],"8":[147,307],"20":[168,308]}}. Use the design grid. Select points near the joints, compensating for the offset. The helper compares forward and reverse Lucas-Kanade paths. Inspect tracks, especially needs_keys. Re-anchor uncertain spans or solve the motion manually. Do not treat an interpolated hidden point as a measured contact.
- Label chains once at the start. Track wrists, knuckle arcs, occlusions, individual fingertips, crossed fingers, contact order, pad compression and the holes between fingers. Verify which digits form a gesture. Maintain fixed target bone lengths even when projection changes. Check the positions just before and after contact. Distinguish near touch, projected overlap and pressure.
- Inspect gaze shifts, brows and each eyelid separately. Identify the exact onset, peak and return. Separate jaw rotation, corner lift, lip seal, stretch, tooth bands and the visible tongue edge. Keep hidden mouth interiors unspecified. Avoid smoothing short events into adjacent holds.
- Then look at each side of the face alone. Left and right cheeks, lower lids, inner and outer brows, nose and lip push often differ in size and start. Key these as ARKit curves with the character's own left and right.
- Watch the collarbones and the chest edge at normal speed for the breath. Key the start of each breath in, its top and the slower release. A breath usually comes just before a phrase. Key shoulder lift and chest turn apart from the arms.
- For talking or singing, time the words with a word-level transcriber if one is available, then correct them by eye. Lips must be shut on PP and the lower lip must meet the teeth on FF. Place shapes on the frame where the mouth arrives. Follow the sound rule in SKILL.md.
- Use compression where a pad takes weight. Follow the short and long sides of bends, delayed recovery of skin folds, changing tendon emphasis, cheek lift and cloth shear. Place loose ends relative to their attachment. Mark lag, overshoot, collision and damping. Keep these as small suggested rig responses.
- Write a cue for each purposeful change. Use short imperatives with a body part, direction, timing or contact constraint. Place specific notes on the corresponding sheet even if several layers change at once. Select exact peak frames and inspect their neighbours. Do not substitute the general cue list for layer-specific notes.

## Review and delivery

The builder validates the controls, text, frame counts, rational rates, stream counts, viewer payload, CSV agreement, PDF text and archive entries. The word filter is a backstop. Read the generated prose. Remove process commentary and any biographical or identifying detail by meaning, including negative disclaimers. Limit the title to the action.

Render the PDF pages to inspect labels, diagrams, spacing and timing. Open the HTML locally or exercise its controls in a local runtime. Check the first and last samples, single-step, cue jumps, slow playback, repeat, and the saved frame data. Compare the annotated and pose passes at the same sample numbers. Visually check the motion at speed and slowly. Watch for foot sliding, drifting contacts, swapped hands, jitter, impossible joints and unintended facial beats. Correct the score before delivery.

Look closely at the control chart. Compare the resting face and two or three key frames with the performance. If a drawn full value is not what full meant while keying, correct the curve or the calibration, not the chart. In the rig views check that the three-quarter pose is one a body could hold, that hands meet where they should and that the head travels forward and back as intended.

The archive always contains Animation-Sheets.pdf, Key-Poses.png, Frame-Viewer.html, Motion-Preview.mp4, Pose-Only.mp4, Motion.json, Curves.csv, Animator-Cues.csv, Cue-Markers.srt, Animator-Guide.md and Model-Instructions.txt. It adds Control-Chart.png, Rig-Views.mp4 and Face-Curves.csv when the score has the controls for them, Words.csv with speech and Sound.wav with --sound. Nothing else belongs in it. The animated passes are silent, except that Motion-Preview.mp4 carries the sound when it is supplied. The sound is cut to the exact length of the action and stripped of its tags. Use only the fresh build. Retain the user's own files unmodified.
