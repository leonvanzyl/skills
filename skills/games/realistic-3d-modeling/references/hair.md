# Hair

Strand hair is most of the outline of a head, so it decides likeness almost as much as the face does. The steps were proven on long, softly waved hair.

**Contents:** [build](#build-it-in-this-order) · [colour](#match-the-colour-in-every-light) · [motion](#prove-the-motion) · [surroundings](#check-it-against-its-surroundings) · [short and curly hair](#short-or-curly-hair-and-beards) · [faults](#faults-and-their-tests)

## Build it in this order

1. **Fix skull and hairline first** ([head, step 8](head.md#8-skull-hairline-and-ears)). Hair on a low crown looks flat on top and wide at the sides.
2. **Pose the body as it will stand in the engine.** If head or shoulders are scaled or lowered at runtime, hair combed in the bind pose is pushed out into curtains.
3. **Measure the shape from all views:** height above the skull at the crown, outline and inner edge at about ten heights, depth in front of and behind the shoulder, from the front, both turns, both profiles and behind. **Match the volume from every angle.** The common error is hair that suits the portrait and is much too full from the side: real hair often lies almost flat along the skull and gains volume only below the ears.
4. **Root it completely:** hairline with fine, short, sparse hairs, parting, sideburns, behind the ears, nape. Missing roots show the moment the hair moves.
5. **Comb it over the skull from the parting,** then down. Where it meets the ear, copy the photo: hair usually crosses the upper rim and goes behind near the lobe.
6. **Build locks before strands.** Long hair reads as broad, smooth ribbons, 2 to 4 cm wide, of nearly parallel strands with a soft highlight and a dark gap between them. Nest locks, clumps and wisps. Give each lock its own wave length, phase, tilt and end length. All in step looks crimped, all at random looks cross-hatched.
7. **Put waves into the strands, not into the guides.** Gravity in the solver pulls guides straight, and stiffness does not bring the wave back.
8. **Add the broken hairs last:** about a hundred short ones along crown and parting that rise a few millimetres, and a few at the sides. None looks like a wig cap; many long ones look like wire.
9. **Export, import and read back.** Compare every guide and strand in the engine with the authored shape. About one guide in a hundred folds over the head for no visible reason; give it the shape of a settled neighbour.
10. **Wet version, if needed:** the same strands close to the scalp, waves reduced to a third, clumps closing to points, outside the skin at neck and shoulders.

Never clamp strands to a keep-out shape: neighbours collapse into one rope. Move them with smooth maps that keep their order, then restore each segment's length from the root.

## Match the colour in every light

Judge hair only against skin in the same picture. Measure brightness and the ratios of red to green and green to blue for both, in the photo and in the render, and do it in a dim window, bright day, open shade and warm lamps. Then find the cause before touching the pigment:

| What you see | Cause |
| --- | --- |
| Wrong hue in every light, crown and lengths alike | Pigment. Correct it once for all lights together |
| Skin shifts along with the hair | Exposure or white balance |
| Crown brighter and olive indoors | Sky light leaking through walls. In Unreal, the rays of Lumen's probes for hair start too far out, behind the wall. Make the radiance cache finer near the character (`r.Lumen.ScreenProbeGather.RadianceCache.ClipmapWorldExtent` smaller, `NumClipmaps` higher) |
| Only the lengths go pale in open shade | The sky reaches them as if nothing stood in between. In Unreal set `r.HairStrands.SkyLighting.IntegrationType 1` and choose `r.HairStrands.SkyLighting.SampleCount` by its cost |
| Only the lengths glow beside a lamp | That lamp casts no shadow. Give the nearest one or two a shadowed copy that lights hair only |
| Speckled shadows on hair | One noisy ray per pixel. Shadow maps were cleaner and faster for hair |
| Low contrast in the highlights | Light and the large shape of the locks. Roughness and clumping settings hardly move it |

Photo averages of hair are pulled towards ash by shadow. Trust the lit part, and trust the user's eye over the average. Darken roots without changing the hue, because darkening red most turns red hair brown. Confirm that per-strand colour really reaches the render by drawing a few strands in a loud colour: Cycles ignored material slots on hair curves, so the colour belongs in a per-point attribute.

## Prove the motion

Do this after the character is rigged, in the engine, on the real clock.

1. Give the solver a constant step of its own, for example 1/120 s, whatever the display does. Hair that passed every test at a fixed 30 frames a second flew apart at 60 to 90.
2. Test standing, walking, a fast turn, a dance, lying down, both arms raised, arms crossed over a lock, and a stall in the middle of a movement.
3. Record strand length against rest, remaining wave, height over the crown and speed of the tips after the movement. Length matters: added weight can stretch strands by a fifth while everything looks calm.
4. Raise one arm, then both, and hold. A lock lying on the shoulder is lifted along and stands out like a brush. Give the hair more weight while an arm is up, quick to come and slow to go.
5. Fit collision shapes to the pose in the engine. Guard spheres that stick out behind the neck push the hair away for ever.
6. Pin a tied tail at the tie, let the loose end swing, and simulate fine wisps separately.

## Check it against its surroundings

- **Clothes:** collision shapes fitted to a thin top let locks sink into a jumper. Read from each garment how far it stands off the body and move the shapes out by that much.
- **Pillow, chair back, window behind the head, camera very close.**
- **Skin under it:** hide the hair and look at the scalp, forehead and neck ([skin, step 1.4](skin-eyes-light.md#1-bake-the-skin-colour-from-the-photos)). A few strands inside the skin are normal in motion; whole locks are not.
- **From behind.** Nobody checks, and everyone sees it.

## Short or curly hair, and beards

Not proven here. The order still holds, but build one palm-sized patch first and compare two constructions beside a photo crop before covering the head. Expect scalp coverage, hairline, ear edge and the outline from behind to matter more than hang and sway. Vary curl radius, phase and direction per clump. For stubble, let pigment carry what is shorter than a millimetre. Call curls in motion unproven until tested.

## Faults and their tests

| Fault | Test |
| --- | --- |
| Too full, "helmet" | Compare the outline from the side and behind, then the height above the skull, then the spread below the ears |
| Flat strips, "hair cards" | The strands of a lock wander too much or the lock is a flat band. Pull each strand about 60 % towards its lock and keep the full wave |
| Even, almost straight mass | The solver has pulled the waves straight. Put them into the strands |
| Curtains beside the face | Draped in another pose than the one in the engine |
| Bright grid or dark lanes across the crown | Long first segments, or thin coverage of the scalp. Look from above |
| Tucked hair with a bare temple | The strands were moved behind the whole ear. Route them over the rim |
| Hair hovers over the shoulder | Compare the starting shape with the weight in the solver, at rest and after a turn |
| Flicker | Compare repeated visits to the same view, then neighbouring angles. Strands need about one pixel of width, with thinness carried by opacity |
| Dark ragged border beside locks on pale cloth | The shadow of a wide lamp breaks into specks. Trace that one lamp's shadow |
