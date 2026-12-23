# Skin, eyes, teeth and light

Start when the bare head and body have passed. Work in this order: skin colour, light, fine relief, eyes, teeth, then states such as blush and sweat. If the light is wrong, every material will be tuned to hide it.

**Contents:** [skin colour](#1-bake-the-skin-colour-from-the-photos) · [light](#2-rebuild-the-light) · [pores](#3-pores-and-fine-relief) · [eyes](#4-eyes) · [teeth](#5-teeth) · [blush, sweat, water](#6-blush-sweat-and-water) · [other renderers](#7-match-the-engine-to-the-approved-still) · [faults](#faults-and-their-tests)

## 1. Bake the skin colour from the photos

A map projected from the references beats generated or painted skin, provided that light, hair and shadow stay out of it.

1. **Project.** For every texel of the outer skin, find its 3D point and project it into each view with the solved camera. Use it only where the point is visible, faces the camera and lies on skin, lips, nose or ear in the segmentation. Select texels by material or vertex group: some head models pack mouth and eyes into the same UV square, and they will overwrite the face.
2. **Take the light out.** Estimate the light of each photo from the fitted surface (a smooth spherical-harmonics fit on clean skin) and divide it out. Match exposure and white balance between views on the same patches of skin.
3. **Split broad colour from fine detail** at about 1 % of face height. Average the broad colour over all views that see the place, weighted strongly towards the view that faces it. Take the fine detail from **one** view, the best-facing one, identity view first. Averaging several photos cancels the freckles, because no two photos line up exactly. Leave profiles out if their cameras are uncertain.
4. **Keep hair out of the skin.** This is the fault that looks fine in stills and ruins the character as soon as the hair moves.
   - Grow the hair mask by a few millimetres, and give no weight to anything near it. Thin strands over forehead and temples pass as skin, and so does their shadow.
   - Reject samples that are clearly more orange, or darker, than that view's clean skin. Limit this test to skin and ears; on lips it removes the lip colour.
   - Fill everything under the hairline, on temples, scalp, behind the ears and on the back of the neck from the nearest clean skin, blended over about 30 mm. Paint a soft scalp tone under the hair instead of the photo's hair colour.
   - **Check it with the hair hidden, in even light, from all sides,** and again with the hair pushed aside. There must be no strands, orange patches, dark streaks or hard edges anywhere.
5. **Fade out below the jaw.** The neck in photos is full of shadow and hair. Continue the face colour down instead.
6. **Set the brightness.** Photos are dim exposures; their brightness baked as colour makes skin brown. Move the median to a realistic value for the person's skin, using measured albedo or a calibrated chart where you have one.
7. **Freckles, moles and under-eyes** carry identity. Keep the marks people would recognise at full strength, the rest a little softer. Under-eye darkness is a neutral grey-brown; violet reads as a bruise.

**Generated textures** come with light and gloss painted in. Remove both before use, and never let them replace marks that the photos show.

## 2. Rebuild the light

1. Read the light from the portrait: which cheek is lit, where the catchlight sits, how dark the shadow side is. A key on the wrong side reverses the whole face.
2. Model the source at its real size and distance. One window with a dim room behind the camera gives a face its form; a flat studio key makes it look computer-made.
3. Lock exposure and white balance while comparing. Match the picture first with white balance and exposure, and touch the skin only when both are right.
4. Then test every place the character will stand in: window, bright day, open shade, warm lamps at night. In shade, exposure and white balance must follow the character, or skin turns grey under a roof that lets in only sky.
5. Scenery lights skin too. After any change of background compare the skin at fixed and at free exposure.

## 3. Pores and fine relief

- A 4K map over a whole body holds about 0.6 mm per pixel, which looks airbrushed up close. Carry pores and fine pigment in tiled maps at two sizes, projected from the resting body so that no seam shows. Relief of 0.02 to 0.04 mm is enough.
- **Prove that relief reaches the picture.** Show the engine's surface-direction view beside the finished frame at the closest distance. If the pores are there and the frame is smooth, stronger relief will not help: the scattering blur is wiping them out. In Unreal, run it at full resolution (`r.SSS.HalfRes 0`) and narrow it with distance (`r.SSS.Scale`), so that it stays about the same size on the skin.
- Judge at a hand's width, in conversation and at full length.
- Vary by region: forehead and nose shinier with larger pores, cheeks softer, lips with fine vertical lines, a trace of fine hair along the jaw against the light.

## 4. Eyes

Eyes make or break the likeness. Fix them in this order.

1. **Position and gaze** from the traced irises ([head, step 6](head.md#6-third-fit-trace-the-inner-curves)). Turn each eye to the lens by geometry.
2. **Brightness of iris and white against the skin**, measured in the portrait. The white is a warm grey, far darker than people expect. Irises that are too bright look startled. The photo already includes the shadow of the lid: do not count it twice.
3. **Shadow of the upper lid on the eyeball**, soft and curved. Without it the eye stares.
4. **Iris** from photo crops: fibres, a dark outer ring with a soft edge, colour at about half the strength you would choose. Give it depth behind the cornea.
5. **Wetness:** gloss only on the cap in front of the iris. A glossy shell over the whole eyeball veils it.
6. **Catchlight** where the portrait has it. If the renderer cannot catch the window in the cornea, add a small light that only the cornea sees.
7. **Rim and corner:** keep the wet edge of the lower lid, the pink corner and the thickness of the lids. Leaving them out draws a black line around the eye.
8. **Lashes and brows** as single hairs, thin and tapered, denser towards the outer corner. Re-seat them after every change of lid.

View one eye at full resolution beside the photo before changing anything. In a full figure an eye is only a few dozen pixels.

## 5. Teeth

Teeth show in every smile and most speech. Give neighbouring crowns nearly parallel sides that meet, and narrow them only near the gum. Vary height and angle slightly. Colour is a warm off-white, darker towards the corners of the mouth, because lips and cheeks shade them. Refit teeth and tongue to each new mouth, and make the mouth cavity dark and closed.

## 6. Blush, sweat and water

Add them last, as separate layers. Colour comes from blood, sheen comes from moisture; they start and fade at different speeds and in different regions. Lay droplets on the local surface, or they stretch into scars. If wet skin looks dry outdoors, compare sun with sky on one patch: nothing glints without a sun stronger than the sky. Protect freckles and the match between face and neck.

## 7. Match the engine to the approved still

Render the approved Blender camera in the engine and compare patches: lit cheek, shadow side, neck, hair, eye white. Look at brightness and the ratio of red to green. An engine's film curve can double skin brightness and grey it. Correct the curve and light first, then the material. The engine can sample its own sky or bounce light through walls; check with single lights switched off.

## Faults and their tests

| Fault | Test |
| --- | --- |
| Waxy or plastic skin | Turn reflections off. If it stays waxy, the cause is missing contrast in fine colour, too much scattering or missing pores, not gloss |
| Orange patches, strands or a hard edge on forehead, temples or ears | Hair or hair shadow in the skin map. Go back to step 1.4 |
| Pale lips | The colour filter for hair also ran on the lips |
| Freckles too faint or rusty | Several photos averaged, or colour raised along with brightness |
| Mask edge at jaw or ears | Unseen skin was filled with one flat colour |
| Brown or dark neck | Render once without hair. Hair beside the throat was blocking the window; the material was innocent |
| Band along the cheek | View base colour, light and surface directions separately ([face faults](face-faults.md#skin-that-gives-the-shape-away)) |
| Grey skin in shade | Exposure and white balance, not pigment |
| Glassy eyes | Gloss on the white, or a catchlight that is too large |
| Speckled catchlight | The renderer rarely samples the reflection. Use a dedicated light instead of more samples |
| A patch glows in one expression | An offset was applied only in the skin shader, so shadow passes do not know it. Make it a morph target |
