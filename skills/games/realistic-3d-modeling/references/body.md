# Body

Measure the body references while the head is being fitted, and build the body once the head has passed. Approve the bare body before any garment exists: in the example build a loose top hid narrow, low shoulders and a torso without anatomy for many rounds, and the cause of the poor scores stayed invisible.

"Bare" here means a plain, opaque base layer such as fitted shorts and a top. Keep it on in every picture you show. It hides nothing that matters for proportion.

**Contents:** [fit](#1-fit-the-proportions) · [hands and feet](#2-hands-and-feet) · [head join](#3-join-head-and-body) · [one moving system](#4-move-bones-joints-and-skin-as-one-system) · [soft tissue](#5-soft-tissue) · [faults](#faults-and-their-tests)

## 1. Fit the proportions

1. **Use the right photos.** Close-fitting sportswear, front, side and back, standing relaxed. If every photo shows loose clothes, ask once for better ones. Without them read joint positions, limb lengths and stance from the clothed views, take widths only where cloth lies tight, fill the rest from a parametric body of the same height, age and build, and list what is inferred.
2. **Start from a parametric body** such as MakeHuman / MPFB (its assets are CC0). Check first whether your body mesh already descends from one: then its shape controls fit vertex for vertex. Fit its parameters first, for natural forms, and add only small, broad corrections afterwards. Free-form outline fitting matched every silhouette and still looked unnatural.
3. **Correct camera and stance before judging width.** Solve height, pitch and distance for each view, then lean, pelvis and arm angle. A low camera makes a body look heavy, and a head that leans forward makes a neck look short. In the example build, correcting the lean alone halved the outline error.
4. **Measure at anatomical heights:** shoulder, chest, waist, hip, mid-thigh, knee, calf, upper arm, forearm, wrist, neck. Take the width in front and side views, across the limb's own axis, with hands excluded. Compare each width on its own: two sections that are both too wide give a perfect ratio.
5. **Check the stance from the side:** thigh and shin lean, hip over ankle, curve of the spine, position of the head. A body can match 96 % of a front silhouette with its knees bent.
6. **Compare with people of the same height, age and build** as a plausibility check, never as a target.

Working limits that held up: outline within 1 % of body height, widths within 3 %, landmark heights within 1 % of body height, posture within 2 degrees.

If views disagree, fit what most share and report each view's remainder. Take the skin colour from the approved face, not from the body photos.

## 2. Hands and feet

Hands draw more attention than any other body part and are the fault that users mention longest.

- Compare back, palm, both edges, relaxed and cupped, then the wrist up to the elbow. An equal area can hide a wrong contour, so report the worst place as well as the mean.
- In a relaxed hand the fingers curl more from index to little finger, the thumb rests beside the index finger, and the palm keeps a hollow.
- Check the web between thumb and index finger, the ball of the thumb from the edge, knuckle creases, and nails as rigid plates that move with the bone.
- For feet check heel, both ankle bones, arch and single toes from above, below and both sides, then the contact with the floor.
- Test every hand shape on both hands. A mirrored hand turns some rotations the other way.

## 3. Join head and body

1. **Align.** Put the head's neck section on the body's neck ring and check eye height and total height. Measure both necks in the plane of the ring, which tilts forward, not on a horizontal slice.
2. **Cut and weld.** Slice the head cleanly along the ring. Snap the body's top edge to the nearest point of the head's cut edge, let that shift fade out over about 40 mm, and blend the surface directions over about 15 mm. Deleting whole faces leaves a staircase.
3. **Make it one object.** Light that scatters under the skin does not cross between separate objects, so an open seam shows as a thin dark ring.
4. **One colour across the join:** the neck and body take the median colour of the face map near the jaw. Two nearly equal colours still show as a line from below.
5. **Look at it** with hair hidden, from behind, from below and at 60 and 90 degrees, then through a head turn. An exact weld can still have a visible kink in the rows beside it.
6. **Neck weights come from the head model.** Face, lips and teeth belong entirely to the head bone; only the edge of the chin and the neck blend. Weights by height bands dragged the lower face along with the neck in every head turn.

## 4. Move bones, joints and skin as one system

Do this once the bare body holds at rest and before any garment is fitted. When someone says that a pose looks odd, a rule is missing in every pose. Fix the rule.

1. **Seat the joints by anatomy.** Fit an anatomical skeleton inside the body and place its bones by their depth under the skin. An elbow that bends like a hose had its axis in the middle of the limb. The real axis runs through the bony knobs near the back.
2. **Let the neighbours join in.** From about 25 degrees of lift, a raised arm takes roughly a third of its movement from collarbone and shoulder blade. The blade slides forwards when the arm crosses the body and backwards when the arm goes behind. Without this the shoulder is a doll's ball.
3. **Limit the joints** with ranges from captured motion, applied after all other layers. Measure the roll of an arm by way of a sideways arm: measured straight from hanging, it has no direction overhead, and limits fail there.
4. **Choose the source of the skin shape per joint.** A scan-based body model gave good shoulders and knees, a puffy elbow and a torn hip. Where it fails, let the bones decide: the tip of the elbow goes with the forearm, the knobs with the upper arm.
5. **Smooth only where skin is soft.** Open creases that are sharper than one triangle edge and leave the rest. Smoothing a whole limb shrinks it. The outside of an elbow stays sharp, its crook stays soft.
6. **Take muscles from anatomy too.** Raise the skin by the thickness of the belly beneath it, softened by the fat above. Let them shorten and bunch under load, keep each muscle on its own limb, and reduce them under cloth. Judge the size at viewing distance: 3 to 4 mm was invisible, about 8 mm reads close up.
7. **Judge along the hinge.** From any other side a sharp V looks like a soft U.
8. **Sweep a thousand poses,** including arms, legs and trunk mixed at random. List stretch, squeeze and kinks by region and look at the worst of each. Many high values are honest creases.
9. **Keep one rule for engine and offline.** If garments are trained on an offline copy of the body, prove first that both agree on joints and skin.

## 5. Soft tissue

Cheeks, upper arms, belly, chest, thighs and calves lag a little behind the bones. Without it a runner looks like a statue; with too much, like jelly.

- Drive it by the acceleration of the bone beneath it, in that bone's own frame, with a damped spring at about 2 to 5 Hz that settles within half a second. A few millimetres are enough in conversation.
- Firm clothing reduces it. Set separate values for supported and unsupported conditions, from published measurements of people of the same build, and keep identity references in charge of shape and size.
- Compare the paths of single skin points relative to the ribs or the bone, never the picture alone. Check that everything returns to rest exactly.
- Keep it subtle, use it for every body part alike, and leave it out of review framing.

## Faults and their tests

| Fault | Test |
| --- | --- |
| Too broad or heavy | Camera height, then lean, then arm angle, then clothes, and only then girth |
| Mannequin-smooth torso | Look for collarbones, ribs, navel, spine and shoulder blades in the photos and in clay. Broad anatomy first, relief last |
| Thin or tube-like forearm | Count the points around it and the influences per point in the exported file. Then twist the hand palm down and measure the section area ([rig](rig-and-export.md#forearm-twist)) |
| Sharp edge or facets on a limb | Compare the outline over a turn at higher sampling. Refine locally and follow the smooth curve |
| Arms pass into the body | Render the whole figure. A pose written for one rest position was applied to another. Close crops hid this for ten rounds |
| Floating or sunken feet | Compare the sole at several heights above the floor under heel and ball, for each shoe |
| Dark ring at the neck | An open edge below the cut, or separate objects with scattered light |

Render the full figure after every change of body or pose, even when the change was limited to one part.
