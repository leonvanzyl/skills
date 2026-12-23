# Rig and export to Unreal

Begin when the complete unrigged figure has passed its [gate](measuring.md#the-gate-before-rigging). The first task is dull and decisive: make the engine show exactly the approved still. Everything that moves comes after that.

**Contents:** [transfer](#transfer-in-this-order) · [silent losses](#silent-losses) · [weights](#weights-and-volume) · [expressions](#expressions) · [checks in motion](#check-the-moving-surface) · [faults](#faults-and-their-tests)

## Transfer in this order

1. **Freeze the source.** Commit the approved Blender file. Export from the evaluated mesh, in the approved rest pose, with every expression at zero and nothing hidden, because exporters skip hidden objects.
2. **Write a manifest beside the export:** number of points, triangles, bones, influences per point, morph targets with their largest movement in millimetres, materials in order, bounds, units.
3. **Static mesh first.** One FBX without a skeleton settles scale, axes, surface directions, UV sets and material order. Import with the original normals and without removing degenerate triangles. Bind materials by name, since the order can change.
4. **Skeletal mesh.** FBX with skeleton, all influences and morph targets. Set the morph threshold low, or small lid and lip shapes vanish.
5. **Hair** as Alembic with root-first strands, already in the engine's units and axes. Brows and lashes travel as a small skinned mesh on the same skeleton. Check that simulation is on for the groom and for its component.
6. **Materials.** Base colour as sRGB, normals and roughness as linear, and no second flip of the green channel. Remove any light compensation made for another viewer. Bake procedural materials to maps; an exporter will otherwise pick the first image it finds.
7. **Data no importer understands,** such as corrective shapes and learned cloth, goes into small binary files that a plugin adds at run time as morph targets.
8. **Read everything back and compare it with the manifest.** Then play a simple animation and compare joint positions with Blender. A rest pose proves nothing about playback.
9. **Compare the picture** with the approved still at the same camera and light ([skin, step 7](skin-eyes-light.md#7-match-the-engine-to-the-approved-still)).

## Silent losses

None of these prints an error.

| Loss | How it shows |
| --- | --- |
| Influences cut from eight to four | Arms and shoulders pinch |
| Points reordered on import | Corrections land in the wrong place |
| Scale of 100 on the root in the rest pose but not in the animation | The character shrinks or explodes on play |
| Expressions exported with a default weight of 1 | The face loads with every expression on |
| Skin weights shifted by one bone | One limb follows its neighbour |
| Cached skin not refreshed after a change of weights | The old shape stays on screen |
| Bounds too small | The body vanishes at the edge of the picture while shadow and hair stay |
| A material copy keeps the old texture | Only the wet or dressed version looks old |
| Twist or helper bones left out | Forearm and wrist collapse |

## Weights and volume

- Take the head's weights from the head model, and blend only the edge of the chin and the neck ([body](body.md#3-join-head-and-body)).
- Compare the exported file, not the scene. A coarse arm or dropped influences read as stiff tubes, and no animation repairs that. Refine the limb and follow its smooth surface.
- **Pick the skinning method per region.** Plain linear skinning loses volume in twist and at deep bends. Optimised centres of rotation (Le and Hodgins, 2016) or corrective shapes restore it. Use the same method on both sides of every join.
- Put corrective shapes on a driver that depends on the pose, not on one clip. Shapes tuned to a single animation cause spikes in all others.

### Forearm twist

Turn the palm from up to down and measure the area of a section through the middle of the forearm. A poor rig falls to about half of its resting area, like a sweet wrapper. Spread the twist over two or more bones along the forearm with a smooth ramp, and expect to keep nearly all of it.

## Expressions

- Carry expressions as morph targets from the head model's own set. Subdivide each shape by itself.
- Brows, lashes, teeth and tongue take part in the same shapes, or lashes float over a closed lid.
- Every offset must be a morph target or skinning. An offset made in the skin shader is unknown to the shadow pass and leaves pale patches in a laugh.
- Check a head turn of 40 degrees to both sides at a close camera after any change of weights. Then blink, a wide smile, "p", "b", "m" and an open mouth.

## Check the moving surface

1. Read the skinned points from the graphics card and test those. Bone positions, resting shapes and single stills each missed real crossings.
2. Test between the key frames, at 24, 30, 60 and 120 frames a second, on entry, on release and when a movement is interrupted.
3. Track lengths on both sides of a fold and look for flipped triangles through the whole range.
4. Compare muscles and corrections on and off with identical bones. The off switch must give the old picture exactly.
5. If a hand, prop or cloth trails by one frame, compare the order of updates before changing any shape.
6. Keep the character's gaze target fixed while an inspection camera moves. Otherwise the camera changes the pose that you are checking.

## Faults and their tests

| Fault | Real cause in most cases | Test |
| --- | --- | --- |
| Face warps when the head turns, teeth through the cheek | Lower face weighted to the neck | A slow turn, close up |
| Spike at the elbow | A correction made for another clip | Switch off each layer in turn |
| Tube-like forearm | Coarse mesh, lost influences, twist in one place | Section area at full twist |
| Hand reaches its target and looks broken | Wrist bent past its limit to get there | Measure the wrist, not only the contact |
| A change has no effect | Another asset or an old module is loaded | Print the names and hashes of what is loaded |
| Different result on every run | Shaders, textures or simulation not settled | Wait for them, then capture |
