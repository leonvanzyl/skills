# Clothing

Clothes come after the final body. Every change of body means draping them again, so cutting early is the most expensive mistake in this stage. Keep each cut in a script, so that a garment can be remade in one run.

**Contents:** [build](#build-a-garment) · [swing](#give-loose-parts-a-swing) · [layers](#order-the-layers) · [in the engine](#finish-it-in-the-engine) · [faults](#faults-and-their-tests)

## Build a garment

1. **Decide the design and what it must cover.** Mark the skin that has to stay hidden in every pose. This list is the gate in step 7 and may not shrink to let a cut pass.
2. **Cut it like clothing.** Lay a taut form over the body, cut it along seam lines, flatten the panels to patterns in centimetres with the grain along one axis, and mesh them evenly. Ready-made shells offset from the skin never fold like cloth. Trims either ride on the skin or are sewn to the cloth.
3. **Let it settle.** Simulate the resting drape until it truly stops; too short a time freezes folds in mid-fall. Pin the waist of skirts and gowns, or the whole dress slides down. A GPU solver written on NVIDIA Warp was about ten times faster than the CPU version. Spend that on longer settling, not on more triangles: finer cloth crossed itself more often and looked no better.
4. **Take the surface from a scan** of real cloth of known size, at true scale. Procedural weave looks generated up close. If the cloth is crisp near and smears at a distance, look at which texture level was loaded. Shade the hollows of knits mainly by occlusion, because strong tint looks like a print.
5. **Teach it to follow the body.** Drape several hundred to two thousand poses: the character's own movements, both arms raised, seated, crouched, deep bends. Untangle places where the cloth passes through itself, take the drapes back to the bind pose and reduce them to about 40 shapes that a small network drives from the joints. Use the skin the engine really shows, with every corrective layer: one missing shoulder layer hid a strap under 6 mm of skin.
6. **Add thickness, hems and seams** after the drape, then bake surface directions and occlusion. A garment without thickness at its edges looks like paper.
7. **Pass the coverage gate.** Look outward from every protected skin point in several directions, in every pose, seated, crouched and lying included. A line of sight that meets neither cloth nor the character's own body is a hole, and one hole fails the garment. Hidden skin may be masked away; skin the engine draws must have cloth in front of it. Test the gate as well: cut small holes on purpose and confirm that it finds them.
8. **Check the fit separately.** Coverage says nothing about straps, armholes, necklines and waistbands that sink into the skin or stand off it. Measure skin lying in front of cloth over the whole garment, then look from the front, both turns, both sides and behind. A fault on one side only points to the body or the pose, not to the cut.

## Give loose parts a swing

Learned folds only follow the pose, so the cloth looks glued on. Add a light net on top:

- Place up to about sixty points where the cloth hangs free. Let them swing in world space as damped pendulums around the learned drape, tie neighbours together, let wind press on the face of the cloth, keep them off the body and stop them from stretching downwards.
- The rate follows the hanging length. The reach follows the room between cloth and body.
- **Make it visible.** Swing held to a small share of its range was invisible, and the user saw no cloth physics at all. A loose trouser hem that moves about 6 cm in a walk and 1 cm in a breeze reads as cloth. Fitted jeans should hardly swing; show their weight in folds at knee, hip and ankle.
- Limit the learned folds to a share of their trained range, or one hard landing throws them outside it. Do not limit the swing in the same way.
- Add forearms and hands as bars that press the cloth in and drag it a little.
- Before looking at any motion, move the points at random offline and measure how far each edge stretches. Torn seams and dimples come from weights that end abruptly, not from the solver.

## Order the layers

Two cloths that swing separately pass through each other, even when their resting drapes are clean. Draw the lower garment in beneath the edges of the upper one as geometry. A depth trick fools the picture and not the shadows. Check each overlapping pair at the waistband, at armholes and with both arms up.

## Finish it in the engine

1. Dress the character in it at the start of a normal session. Finished clothes nobody meets are not delivered.
2. Watch the first frame after a change of outfit: the engine may draw a stand-in once. Change outfits out of sight or behind a cut, and reset cloth and hair.
3. Judge it in motion: bend, jump, both arms up, brisk walk, sit down and rise, in sun, shade and lamp light.
4. Rerun the motion checks after every new garment. Hands that rested beside bare legs end up inside loose trousers.
5. After import, count how many points of the garment are really bound. With zero, the engine silently showed an old version.

## Faults and their tests

| Fault | Test |
| --- | --- |
| Skin shows through | Which pose, which side? Compare with the simulated drape in that pose before changing the cut |
| Strap or edge cuts into the skin | Was the cloth trained on the skin that the engine shows? |
| Dark crease that is not a fold | Weld the UV splits for the test. Then opposing triangles, then shading directions |
| Cord kinks with the arm down | A jump in the weights along the cord. Smooth them through both ends |
| Creases across a tight front | Let the cloth bridge the gap instead of following every hollow |
| Print or stripes drift | Measure stretch along and across the grain. Straightening the line by crushing the cloth is worse |
| Looks like a hip breaking through | Often it is a hand brushing the hem. Find out which body part touched it |
| Thin edges collapse after export | Check them again in the exported file at real scale. Compression rounds them away |
| Hem or lining turns inside out | Look for the first reversed triangle on the roll, at real thickness |
