# Control specification

Use a UTF-8 JSON object. This small numerical example shows the authoring syntax for a single movement. Provide the full set of relevant controls and sheet notes for each real job.

~~~json
{
  "title": "Head turn",
  "fps": "24",
  "count": 17,
  "width": 324,
  "height": 576,
  "camera": {"headHeight": 150, "lens": 28, "lensKnown": false, "tilt": -10},
  "neutral": {"lidOpenA": 0.72, "lidOpenB": 0.74, "cornerUpA": 0.05, "cornerUpB": 0.05, "pitch": -2},
  "targets": {"door": {"point": [1.5, 0.4, -1.0]}},
  "lookAt": {"0": "lens", "7": "door"},
  "channels": {
    "body.head": {"0":[160,161],"9":[174,159],"16":[173,161]},
    "body.neck": {"0":[160,249]},
    "body.chest": {"0":[160,280]},
    "body.torsoBase": {"0":[160,415]},
    "angles.roll": {"0":0,"9":6,"16":4},
    "angles.yaw": {"0":0,"9":18,"16":15},
    "angles.pitch": {"0":-2,"9":3,"16":0},
    "depth.headSize": {"0":150,"9":156,"16":154},
    "torso.breath": {"0":0.05,"10":0.2,"16":0.12},
    "torso.chestYaw": {"0":0,"12":4},
    "expression.lidOpenA": {"0":0.72,"6":0.72,"7":0.1,"9":0.75},
    "expression.lidOpenB": {"0":0.74,"6":0.74,"7":0.1,"9":0.76},
    "expression.jawOpen": {"0":0,"10":0,"13":0.3,"16":0.05},
    "expression.lipGap": {"0":0,"10":0,"13":0.35,"16":0},
    "arkit.cheekSquintRight": {"0":0,"9":0.25},
    "arkit.cheekSquintLeft": {"0":0,"9":0.1},
    "arkit.mouthPucker": {"0":0,"12":0,"14":0.5,"16":0.1}
  },
  "speech": [{"start":11,"end":16,"word":"oh","shapes":{"11":"sil","12":"oh","15":"ou"}}],
  "events": [
    {"start":0,"title":"Begin the turn","cue":"Keep the chest quiet. Lead toward B with the chin."},
    {"start":9,"title":"Settle","cue":"Ease back three degrees and hold the last pose."}
  ],
  "plates": {
    "poses":[[0,"Anchor","Hold the torso."],[9,"Turn","Let the chin lead."],[16,"Rest","Settle without bouncing."]],
    "body":[[0,"Set the pivot","Keep the neck centred."],[9,"Peak","Roll six degrees."],[16,"Recover","Reduce the roll to four degrees."]]
  },
  "rigNotes":["Keep the pivot at the base of the neck."]
}
~~~

## Authoring modes

Use a rational fps string such as 30000/1001 where applicable. Count starts at F000. Last index is count minus one. Positive X is right, Y down. Use width and height from the timing map. Use 576 units for height and width according to the display aspect. Optional numeric support is the Y coordinate of the support line. Do not place any coordinate outside the grid except an intentionally cropped joint.

Each channels entry maps a group.field name to an object of frame-number keys. Values can be numbers, XY pairs or a complete 21 by 2 hand array. The builder uses shape-preserving cubic interpolation, with constant extrapolation at the ends. Key both boundaries of a hold and use adjacent keys for fast changes. Dense curves are useful around impacts.

Alternatively supply frames instead of channels. Each entry is an object containing the groups below as nested objects. Example fragment is {"body":{"head":[150,160],"neck":[150,248]},"angles":{"roll":-5,"yaw":0,"pitch":2},"expression":{"lidOpenA":0.7,"lidOpenB":0.8}}. Provide actual numerical values per frame. Leave unknown channels out. A wholly missing hand can be omitted on individual frames. The builder regenerates frame indices, seconds, cue indices, graph topology and the public headers. Check for swaps or unsupported fields before export.

## Scale, rest and targets

These sit beside channels at the top level. The builder stops with a clear message if one is needed and missing.

- camera is required once body.head is keyed. headHeight is crown to chin in grid units, measured on a frame where the head is level. lens is the full-frame equivalent in millimetres, with the long side of the picture taken as 36 mm. Set lensKnown true only for a stated lens. tilt is in degrees, plus looks up. headMetres sets the real head height and defaults to 0.23. The builder adds the field of view and the distance.
- neutral is required once the face is keyed. Give the resting value of any expression control that does not rest at zero, and the resting pitch, roll or yaw. Read it from the calmest open-eyed frame. An empty object accepts lids at 0.75 and zero elsewhere, and the pack says so.
- lookAt is required once the eyes are keyed. It maps frames to a target name held until the next change. Use lens, a name from targets, or none where it cannot be told.
- targets names other things to look at. Give each one of these: {"point":[x,y,z]} in scene space, {"grid":[x,y],"forward":n} for a spot in the picture n head heights in front of the camera distance, or {"follow":"wristB"} for a body joint. Name a target by what it is, such as door or phone, never by a person's name.
- calibration is optional. It changes how many degrees gazeRight, gazeUp and jawOpen reach at 1. The defaults are 30, 25 and 20. Diagrams, charts and guides follow it.
- speech lists {"start","end","word","shapes"} in time order. End is inclusive. Give a word, shapes or both. shapes maps frames to one of the shapes below, each held until the next. Words may use any script. Leave out names, handles and addresses, because the word filter does not read them. Read the sound rule in SKILL.md first.

Scene space puts the lens at the origin. One unit is one head height, X runs to screen right, Y is true up and Z is level and runs back toward the lens. The camera points along minus Z, then pitches up by the tilt. Depth runs along that tilted line.

| Shape | Sound and mouth | Shape | Sound and mouth |
|---|---|---|---|
| sil | lips at rest | SS | s z, teeth together, lips a little wide |
| PP | p b m, lips shut | nn | n l, lips apart, tongue tip up |
| FF | f v, lower lip on the upper teeth | RR | r, lips slightly rounded |
| TH | th, tongue tip between the teeth | aa | ah, jaw open |
| DD | t d, tongue tip behind the upper teeth | E | eh, half open and wide |
| kk | k g, a little open, tongue back | ih | ee, small opening and wide |
| CH | ch j sh, teeth together, lips forward | oh | oh, open and round |
| | | ou | oo, small, round and pushed forward |

If gaze is not keyed, the builder aims the eyes at the target with a quick eased change and marks those frames aimed. If only one direction is keyed, it fills the other. If gaze is keyed, it reports every frame that misses the target by more than 12 degrees. Unknown fields and controls stop the build.

## Groups

- body holds XY pairs. head is the centre of the head, midway between crown and chin, not the neck pivot. neck is the base of the neck, chest the upper middle of the chest and torsoBase the middle of the pelvis. The full list is head, neck, chest, torsoBase and the paired chains shoulder, elbow, wrist, hip, knee, ankle, heel and toe with A or B suffixes. A starts on screen left. B starts on screen right. Keep these labels through crossings. The hand root overrides the wrist for drawing. Use either a standalone wrist or a matching hand root.
- angles holds roll, yaw and pitch of the head in degrees. Always key all three. Positive roll is clockwise, positive yaw toward screen right, positive pitch chin up. The order is yaw, then pitch, then roll. Zero yaw is square to the picture, so a head off to one side needs some yaw to face the lens. Zero pitch puts the line from the lower eye rim to the ear hole level with the ground, not the average pose. Zero roll is level eyes. Pitch judged against true level needs no correction. If pitch is judged by how square the face looks to the camera, take that value, subtract the tilt and subtract the angle by which the head sits above the middle of the picture. A camera tilted 15 degrees down sees a square-on face when the true pitch is 15.
- depth holds distance toward the lens in head heights for any body joint, with zero at the camera distance. Key depth.head, or key depth.headSize with the crown to chin size in grid units and let the builder convert it. Key wrists and elbows where an arm reaches. Unkeyed joints follow their parent and are drawn pale in the rig views.
- torso holds breath from 0 at the end of a relaxed breath out to 1 at the deepest breath in. Quiet breathing peaks near 0.2. chestYaw, chestPitch and chestRoll are in degrees with the head signs. shoulderLiftA, shoulderLiftB, shoulderForwardA and shoulderForwardB are in head heights from a relaxed shoulder. The body shoulder positions already include them.
- hands.A and hands.B each contain 21 XY pairs. Index 0 is wrist. Points 1 to 4 are thumb CMC, MCP, IP and tip. Points 5 to 8 are index MCP, PIP, DIP and tip. Repeat this order for middle at 9, ring at 13 and little at 17. Never use a row of zeroes to mark missing data.
- expression has 18 relative channels. Use gazeRight, gazeUp, lidOpenA, lidOpenB, browLiftA, browLiftB, browGather, jawOpen, lipGap, upperTeeth, lowerTeeth, lipPress, lipStretch, cornerUpA, cornerUpB, tongueShow, tongueLift and tongueOffset. All range from zero to one except signed gaze, corners and tongueOffset, which allow minus one to one. Zero gaze is straight ahead in the head, which is only at the lens when the head faces it. Zero lidOpen is closed and positive tongueOffset goes toward B in mouth half-widths. Supply both lids for eye diagrams and lipGap for mouth diagrams. Other absent values draw neutral. Do not infer depth from tongueShow.
- arkit holds any of the 52 standard ARKit face curves by name, from zero at the resting face to one. Left and Right are the character's own sides, so for a character facing the lens Right is A. Key the ones the simple controls cannot say: cheekSquint, cheekPuff, eyeSquint, browInnerUp, browOuterUp, mouthPucker, mouthFunnel, mouthRoll, mouthShrug, mouthDimple, noseSneer, jawForward, jawLeft, jawRight, mouthLeft, mouthRight and tongueOut. The builder works out the matching curves from lids, gaze, brows, jaw, lips and corners. A keyed curve replaces a worked out one. Do not key both forms of the same thing, such as lidOpenA with eyeBlinkRight. The pack lists which curves were keyed, worked out or left open. Leave a curve out if it cannot be seen.
- surface holds estimated weights from zero to one for foldA, edgePull, diagonalShear, wristLoadA, wristLoadB, gripPressure, fingertipPressure, forearmDrive, neckBrace, padCrease, cheekLift and looseLag. Use only applicable channels. The cloth swatch uses the first three. The surface sheet plots gripPressure, forearmDrive and neckBrace.
- cloth holds XY pairs for edgeA, edgeB, looseEndA and looseEndB. The two edge points describe a generic deformation boundary. Loose ends follow their wrist.
- Optional contact is a per-frame object of short state labels under support, grip, touch, footA, footB, state, clasp, upperNotch or lowerV. For sparse authoring use top-level contacts keyed by frame, each a complete replacement object held through the next change. Empty objects clear the state. Limit each label to 32 characters.

## Notes and sheets

Write short plain English in ASCII. Start each field with a letter or digit. Use ordinary punctuation. No links, usernames, file paths or backstories. The action title allows 29 characters. Each event has integer start, title up to 30 characters and cue up to 132 characters. Start at 0, then enumerate strictly increasing beat boundaries. The next start ends the previous cue. Each rigNotes entry allows 185 characters.

Each plates topic holds ascending [frame, heading, note] rows. The heading allows 28 characters and the note 118. Include at least the first and final samples on poses and choose the strongest intermediate keys. Use unique, concrete instructions on each sheet. These seven topics determine the page order.

1. poses covers the action in up to ten drawings per page.
2. body shows travel, phase offsets, support, torso and head roll.
3. hands isolates fingers, arcs, contact spacing and releases.
4. eyes shows gaze, brow changes and each stage of lid closure and reopening.
5. mouth separates lip line, jaw, teeth, tongue and corner changes.
6. cloth illustrates fold location, direction, tension, drag and settling.
7. surface notes pressure, skin recovery, tendon changes and muscle effort.

Choose up to nine keys per detail page. Extra keys paginate automatically. For a short study with all layers visible, aim for one overview and six detail pages. Additional pages are useful for complex movements. Never fill space with unrelated poses.
