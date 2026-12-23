# Control specification

Use a UTF-8 JSON object. This small numerical example shows the authoring syntax for a single movement. Provide the full set of relevant controls and sheet notes for each real job.

~~~json
{
  "title": "Head turn",
  "fps": "24",
  "count": 17,
  "width": 324,
  "height": 576,
  "channels": {
    "body.head": {"0":[160,161],"9":[174,159],"16":[173,161]},
    "body.neck": {"0":[160,249]},
    "body.chest": {"0":[160,280]},
    "body.torsoBase": {"0":[160,415]},
    "angles.roll": {"0":0,"9":6,"16":4},
    "angles.yaw": {"0":0,"9":18,"16":15}
  },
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

Alternatively supply frames instead of channels. Each entry is an object containing the groups below as nested objects. Example fragment is {"body":{"head":[150,160],"neck":[150,248]},"angles":{"roll":-5},"expression":{"lidOpenA":0.7,"lidOpenB":0.8}}. Provide actual numerical values per frame. Leave unknown channels out. A wholly missing hand can be omitted on individual frames. The builder regenerates frame indices, seconds, cue indices, graph topology and the public headers. Check for swaps or unsupported fields before export.

## Groups

- body holds XY pairs for head, neck, chest, torsoBase and the paired chains shoulder, elbow, wrist, hip, knee, ankle, heel and toe with A or B suffixes. A starts on screen left. B starts on screen right. Keep these labels through crossings. The hand root overrides the wrist for drawing. Use either a standalone wrist or a matching hand root.
- angles holds roll, yaw and pitch in degrees. Positive roll is clockwise, positive yaw toward screen right, positive pitch chin up.
- hands.A and hands.B each contain 21 XY pairs. Index 0 is wrist. Points 1 to 4 are thumb CMC, MCP, IP and tip. Points 5 to 8 are index MCP, PIP, DIP and tip. Repeat this order for middle at 9, ring at 13 and little at 17. Never use a row of zeroes to mark missing data.
- expression has 18 relative channels. Use gazeRight, gazeUp, lidOpenA, lidOpenB, browLiftA, browLiftB, browGather, jawOpen, lipGap, upperTeeth, lowerTeeth, lipPress, lipStretch, cornerUpA, cornerUpB, tongueShow, tongueLift and tongueOffset. All range from zero to one except signed gaze, corners and tongueOffset, which allow minus one to one. Zero gaze is straight ahead, zero lidOpen is closed and positive tongueOffset goes toward B in mouth half-widths. Supply both lids for eye diagrams and lipGap for mouth diagrams. Other absent values draw neutral. Do not infer depth from tongueShow.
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
