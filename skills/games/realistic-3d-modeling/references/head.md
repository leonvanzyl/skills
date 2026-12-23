# Head

The goal is one bare head that is this person from every side, before hair, skin or a rig exist. Expect it to take longer than any other stage, and do not leave it early.

**Contents:** [views](#1-prepare-the-views) · [base](#2-choose-the-base) · [cameras](#3-solve-one-camera-per-view) · [first fit](#4-first-fit-the-parametric-head) · [second fit](#5-second-fit-move-the-mesh-itself) · [third fit](#6-third-fit-trace-the-inner-curves) · [depth check](#7-check-depth-with-marks-on-the-skin) · [skull, hairline, ears](#8-skull-hairline-and-ears) · [gate](#9-the-bare-head-gate) · [what must follow](#10-carry-the-change-through) · [what went wrong before](#mistakes-that-cost-the-most)

The order below goes from what most views agree on to what only one view can show. Each step starts from the result of the one before it.

## 1. Prepare the views

1. List every view with its side, rough yaw and pitch, expression, and what hair, hands or shadow hide. Store a hash of each original and never edit the originals.
2. Name the **identity view**, usually the front portrait. It decides when views disagree. Generated or retouched reference sets do disagree, often in the chin, nose bridge and age. Fit what most views share and report what each view contradicts.
3. Hold back **two views** that no fit may see: one three-quarter view and one from above or below. They tell you whether a change is real. They join the fit at the very end.
4. Set the scale. Use a known measurement of the person if there is one. Otherwise assume an adult pupil distance of about 62 mm and write down that it is an assumption.
5. Run a segmentation that separates skin, hair, ears, neck, clothes and background in each view. You need it for outlines, for the light and later for the skin colour. Check it by eye: hair over the cheek and shadow under the jaw are the usual errors.

## 2. Choose the base

Start from a parametric head that already has a full cranium, ears, eyelids with an inner rim, a mouth cavity, teeth, UVs, expressions and skin weights. Everything built later hangs on that topology, so keeping it saves you the UVs, blend shapes and bindings each time the shape changes. [Google's GNM head](setup-and-sources.md#tools-that-worked) worked well.

- Set the model's prior to this person's sex, age and ancestry, or make it neutral. A prior left on someone else's defaults pulls the face towards them.
- Build two or three starts that really differ (another base model, another solver, another set of landmarks) and compare them in clay. Choose by the held-back views.
- Leave out heads made from a single photo, image projection, billboards and view-dependent tricks. They hold in one view only.

## 3. Solve one camera per view

Camera errors look exactly like shape errors. A few degrees of pitch lengthen a nose; a yaw error makes one cheek too full. Solve the cameras first, and again after every larger change of shape.

1. **Fix the lens.** Fit all views with three different focal lengths, for example 1.2, 1.6 and 2.4 times the image height, and keep the one that serves the held-back views best. Do not let the lens float: it drifts and hides shape errors. If the picture was cropped, move the principal point with the crop.
2. **Steady the landmarks.** Run a dense face detector (MediaPipe, 478 points) on about 18 slightly shifted, scaled, turned and brightened copies and take the median. The spread tells you how far to trust each point.
3. **Find where the landmarks lie on your mesh.** Render the head from five yaws between −40 and +40 degrees, run the detector on the renders and lift each hit onto the surface.
4. **Start each camera from several yaws** with OpenCV's `solvePnP` and keep the best. One start often lands in a mirrored or twisted pose.
5. **Repeat about five times:** draw the head at the current camera, with simple skin, lip, brow and eye colours and with light fitted to the photo; run the same detector on the drawing; lift those points onto the surface; solve the camera against the photo's points. Whatever the detector always gets wrong is now wrong in both pictures and drops out.
6. **Profiles need another way.** Detectors read a 90 degree profile as about 60 and invent the hidden points. Pick six to eight points by eye (brow, bridge, nose tip, under the nose, both lips, chin, ear), solve from those, then refine on the outline from brow to chin. Even so, the same profile came out anywhere between 75 and 92 degrees depending on the method, so give profile depth a wide margin and lock these cameras during the second fit. Views from straight above and behind are fitted on outlines only.
7. **Check every camera by overlay** before you believe any number that comes from it. In front and three-quarter views expect a median error of about 1 mm.

To tell yaw from a lopsided face, look at the total width: it hardly changes with a few degrees of yaw, while the left and right halves trade places.

## 4. First fit: the parametric head

Solve one identity and all cameras together over all fitted views.

- Use a robust loss, so that a few wrong points do not steer the result, and a prior on the shape. Around 120 identity components were enough; more changed the held-back error by under 2 %.
- Leave out the detector's jawline points, because they slide along the cheek as the head turns. Use real outlines for the jaw instead.
- Separate expression from shape. Reference faces are rarely neutral. Let a small set of lower-face expression components, shared by all views, take up a slight smile or parted lips, and tie the contact rows of upper and lower lip together so that they cannot cross.
- Correct the detector bias as in step 3 and refit twice. In the example build this cut the nose error by 40 %, more than any other setting.

**Stop when the held-back views stop improving.** The remaining error is outside the model's shape space. More components, other weights or a restart will not reach it. Go to the second fit.

## 5. Second fit: move the mesh itself

This is the step that turns "similar" into "that is them". The mesh gets one smooth displacement that brings landmarks and outlines together in every view at once.

1. **Spread control nodes over the skin:** about 3 mm apart at eyes, nose and mouth, 10 mm on cheeks and forehead, 18 mm at the back. Around 1,700 nodes served a full head. Let each node act along the surface, not through the air, so that the upper lip never drags the lower lip and one eyelid never drags the other.
2. **Pull on landmarks** with the difference between photo and drawing, both read by the same detector. Trust points that sit on something real (lids, lips, nose, brows, chin) and give the points in between about a tenth of the weight.
3. **Pull on outlines.** Take the points where your surface ends and something at least 5 mm further back begins. From each, search along the outward normal in the photo for the strongest edge near the segmentation border. This gives a signed distance to skin against background, neck, clothing and hair. Hair lies over the cheek: an edge further in than your surface is a weak hint, one further out is solid.
4. **Weigh the views.** Give the identity view about three times the weight, extreme views about two thirds, and leave eyelid points out where the view is steep.
5. **Penalise bending** and solve the camera corrections in the same system. Sweep the stiffness once. Several values usually serve the held-back views equally well; take the stiffest of those.
6. **Keep what nobody sees still:** the skull under hair, the back, the bottom of the neck.
7. **Let rigid parts follow.** Each eyeball moves with its lids, teeth with the roots of the lips, and the lids keep their old gap to the eyeball.
8. Draw, detect and solve again, four to six rounds, a minute or two in total. The outline error can jump between rounds, so keep the best round and not simply the last.

What to expect, from the example build: nothing moved more than 3 to 6 mm, the outline error in the front view fell from 1.0 to 0.4 mm, and the landmark error of the two held-back views fell from 0.6 and 1.1 to about 0.5 and 0.9 mm. Those few millimetres made the face visibly closer to the portrait after days in which nothing else had. If the fitted views improve and the held-back ones get worse, the surface is too soft or a camera is wrong.

## 6. Third fit: trace the inner curves

Detectors are too coarse for the shapes that carry expression, and only the identity view shows them finely enough. Keep this a separate step: mixed into the second fit, the curves improved the lids and made the upper lip and one nostril worse.

1. Enlarge the portrait about six times with a pixel grid and trace by eye: both eye openings, the line between the lips, the upper and lower border of the lips, the nostril rims, the centre and size of each iris. At portrait resolution you can read these to about half a pixel, roughly 0.2 mm.
2. Move the matching edges of the mesh onto the curves point by point, with a change that fades out over about 4 mm. Reduce the detector's weight on lids and lips to about a third once these curves exist.
3. Set eyeball position, gaze and iris size from the traced irises. People rarely look exactly along their nose: a gaze that is a few degrees off reads as vacant.
4. Check lids against the eyeball, lips against each other, and the lining behind both. In the example build all curves ended within 0.2 mm.

Do this only after the second fit. Traced first, the curves bend a wrong face around right eyes.

## 7. Check depth with marks on the skin

Freckles, moles and scars are the only exact point matches between photos. Lay the portrait on the surface and draw it from another solved camera. Where a freckle lands beside itself, the depth there is wrong, or the two pictures disagree. This check is independent of detector and outline. Use it as a referee. As a term in the fit it barely helped. About 1 mm is a good result with generated reference sets, which move freckles around.

## 8. Skull, hairline and ears

Hair hides the skull, so it is often too low, and everything on top of it is then wrong as well.

- **Skull.** Wherever a parting shows bare scalp, that scalp must lie on your surface. The parting runs in one plane, so its height can be calculated from two views. In the example build bare scalp showed 5 to 10 mm beyond the crown of the model, which had shortened the whole head.
- **Hairline.** Trace it in the front and both three-quarter views. A hairline that is too low shortens the face as surely as a wrong skull.
- **Ears.** Compare them on their own in the front and both profiles: how far they stand off the head, the tilt, the size, and whether the lobe hangs free. Detectors ignore them and viewers do not.

## 9. The bare-head gate

Render hairless, evenly lit clay with identical neutral eyes and closed lips, at every reference camera and at 0, ±10, ±20, ±45 and ±90 degrees, from above, below and behind, with the reference beside each. Then turn the head slowly through the full circle.

It passes when:

- every view, held-back ones included, agrees in outline and features within about 1.5 mm, or the exception is named and explained;
- widths at brow, cheekbone, mouth height, jaw and chin are measured, not only eyes, nose and mouth;
- both profiles agree from forehead to throat;
- nothing in the first 20 degrees of turn changes who it is, because that is where wrong depth shows first;
- the light from the other side reveals no ridges, dents or flat patches;
- lips are closed from every angle, and you cannot see through a socket, nostril or mouth;
- the user has looked at it beside the references.

If the silhouette or a profile fails, go back to step 3. Never polish a base that fails here.

## 10. Carry the change through

After any change of head shape, check everything that hangs on it: eyes in their lids, lashes and brows on their skin, teeth and tongue behind the lips, expression shapes, blink and lip closure, hair roots and hairline, ears and earrings, the neck join, collars. Then bring the head into the engine early, with rough materials, and compare it there from the same cameras. Ship later shape changes as a small file of offsets on the same topology, with a switch back to the previous head.

## Mistakes that cost the most

| Mistake | What it did | Instead |
| --- | --- | --- |
| Fitting one portrait | Ten rounds of heads that failed at the first turn | Fit all views together |
| Restarting with the same inputs | The same head again, to a thousandth of a millimetre | Change the evidence or the method |
| Comparing your model's own landmarks with detected ones | Offsets of several millimetres that looked like shape errors | The same detector on both pictures |
| Measuring only eyes, nose and mouth | A lower face 5 to 8 mm too wide passed every score | Include widths and outlines at every height |
| Normalising by eye spacing or face height | The ruler changed with the edit | Work in millimetres at the solved camera |
| Scoring candidates each at its own best camera | The camera absorbed the shape error | One shared camera per view for all candidates |
| Sculpting until the shading matched the photo | Ridges that appeared when the light moved | Move shape by outlines and curves, and test it with reversed light |
| Depth or normals predicted from one photo as proof of the profile | Moving the crop shifted the chin by centimetres | Real side views |
| Detail while the shape was still wrong | Rounds of work on creases, lashes and hair for a head that had to go | Pass the gate first |
| Many small local edits by hand | Later edits only repaired earlier ones | One smooth fit over all evidence |
