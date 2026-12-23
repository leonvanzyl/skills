# Measuring and deciding

Measurements exist to answer one question: is this version closer to the references than the last one, in a way a viewer can see? Use this guide whenever you compare a render or an engine frame with a reference.

## Rules that keep a measurement honest

1. **Same camera, same tool, both pictures.** Render at the solved camera of the reference and run the same detector, parser or outline tool on both images. Never score your model's own annotation against a detection.
2. **One camera per view for all candidates.** If each version is scored at its own best camera, the camera absorbs the error you are looking for.
3. **A fixed ruler.** Convert pixels to millimetres at the depth of the head. Eye spacing and face height change with the edit, so they make poor rulers. Ratios are fine for a first look at a screenshot whose camera you do not know, but call the result a lead.
4. **Signed and by region.** Report nose, eyes, mouth, brows, jaw, cheeks, ears and outline separately, with direction. A whole-face average hides the fault that everyone sees.
5. **Draw it on the picture.** Plot every point, border and outline on the image before you trust the figure. Most surprising results were a border that had jumped from cheek to ear or from hair to jaw.
6. **Always remeasure the unchanged version** beside the new one, in the same run.

## What to measure on a head

| Measure | How | Watch out for |
| --- | --- | --- |
| Features, front and turns | Dense landmarks on render and photo, median error per region in mm | Lid and lip points move with their neighbours; prefer traced curves there |
| **Widths at brow, cheekbone, mouth height, jaw and chin** | Distance between left and right outline at fixed heights | Hair covers the sides; use the views that show them. Easy to forget, and the fault viewers name first |
| Outline, all views | Signed distance along the surface normal to the nearest photo edge | Hair over the cheek pulls it inwards |
| Profile | Outline from forehead to throat, read in bands: brow, nose, upper lip, lower lip, chin | A camera shift moves all bands together. Angles and ratios from extreme points are unstable |
| Under-jaw and throat | The step from chin to neck in both profiles and from below | The profile outline there is often hair |
| Mouth | Width and thickness from the border of the red of the lips, taper towards the corners | Landmark corners follow the whole face; one mouth 10 % too wide passed that way |
| Eyes | Opening from traced lids, iris centre and size, share of iris covered | Detectors trained on photos misjudge rendered eyes |
| Nose | Width at the wings, spacing of the nostrils, distance from eyes to nose base | Width and nostril spacing are separate faults |
| Depth | A freckle or mole seen in two views, drawn from one into the other | Generated references move their freckles |

Clay is right for outlines and sections. For parsers and detectors, use simple flat colours for skin, lips, brows and eyes, because they guess lips and nostrils from shading on grey clay.

## Test the measurement before you use it

- **Plant a fault.** In a copy, droop the nose tip by 2 to 3 mm, thicken the upper lip, widen the jaw by 5 %. Keep a measure only if it gets worse for the fault it claims to see and stays still for the others.
- **Calibrate detectors and judges** on one example that you know is good and one that you know is bad. A tagger that missed the laughter in a real recording of laughter had been reporting zeros that meant nothing.
- **Take the pass mark from the photos.** Measure two photos of the person taken from similar angles. Their difference is the noise no model can beat. Pass at about twice that. With too few photos, ask for a gain that is visible at viewing size.
- **Do not rely on** face-recognition scores for shape: they are trained to ignore it, dislike clay, and most weights are for research only.

## Held-back evidence

Keep two references away from the fit and hash the candidate before you score them. Use them to choose between methods and stiffness values. When settings stop changing the held-back score, improve the measurement or the method. At the very end, refit the winner with all views.

Render angles that lie between the references as well. A head can agree at 0, 45 and 90 degrees and still have a dent at 20.

## Comparing by eye

1. Lay out reference, previous version and new version in one row, same crop, same scale, with labels. Add an overlay at half strength and a crop of the region you changed.
2. Inspect at the size at which people will see it, then at full resolution. Enlarge by rendering larger, not by scaling a small picture up.
3. Reverse the main light. Shape follows the light, painted shadow does not.
4. If two versions look the same, the result is "no visible change". Report that, whatever the numbers say.
5. Bundle proven small gains and test the bundle. Judged one by one, they nearly always tie.

**Outside reviewers,** human or AI, are useful for naming faults and unreliable for grades: the same unchanged head moved by one to two points out of ten between rounds. Use their named faults and their choice between two versions. Always include the unchanged version, and slip in a copy with a planted fault to see whether they look closely. A large panel is no substitute for the user looking at two pictures.

## When a result surprises you

| Reading | What it really was |
| --- | --- |
| Feet slide 13 mm a step | The probe followed the ball joint, which rolls above its contact. The sole slid 5 mm |
| Hair passes every test and flies apart in play | Every test ran at a fixed time step |
| The game or a model is far too slow | Another job was using the graphics card |
| A new move "works" | Its clip was staged. In play, nothing ever triggered it |
| A garment covers | It was checked standing. It failed in a crouch |
| A shader change does nothing | The patch was never applied. Search the compiled shader |
| The first capture looks wrong | Shaders and textures had not finished loading |
| One version's jaw looks narrower | The capture camera had shifted sideways |

## The gate before rigging

Before stage 7, reopen the saved Blender file from disk with head, body, skin, hair and clothes together, and compare it with the references at their cameras and in their light.

- [ ] Front, both turns, both profiles, above, below and rear, then the whole figure at full length
- [ ] Close-ups: eyes, mouth, ears, hairline, hands, feet, neck join, hems
- [ ] Even light, reference light, reversed light
- [ ] Hair hidden once: clean skin beneath it, no gap at the neck
- [ ] Clothes hidden once: the body in its base layer still holds
- [ ] Everything inferred is listed, and nothing unassessed is presented as passed
- [ ] The user has seen it

Rigging starts only when this passes, because every later fault will otherwise be blamed on the rig. Commit this state: it is what the engine has to reproduce.
