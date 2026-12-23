---
name: realistic-3d-modeling
description: Build a realistic 3D character from reference images, from the first photo to a living character in Blender and Unreal Engine. Use whenever someone wants to turn reference images into a 3D person, match a head or face to a portrait, or create or improve realistic skin, eyes, teeth, hair, a body, clothing, cloth physics, a rig, facial expressions, lip sync, animation, a voice or live behaviour. Also use when a character looks uncanny, fake, stiff or "off", when the likeness is close but not right, when progress stalls, or when choosing tools and sources for any of this.
---

# Realistic 3D characters from reference images

This skill takes you from a set of reference images to a character who moves, talks and lives in Unreal Engine. It is a build order with a gate after each stage. The order matters more than any single technique: each stage hides the faults of the one before it, so a fault that is passed on is found late and paid for twice.

## Start here

Settle these before touching geometry. Ask once, together, for whatever is missing.

1. **References.** For the head: a front portrait, both three-quarter views, both profiles, one view from above and one from below, all with the same relaxed expression. For the body: front, side and back in close-fitting sportswear, plus hands and feet. Say which stages will rest on guesses if some are missing.
2. **Permission.** The person in the references is an adult who agreed, or the character is invented. Never reconstruct a real person without their consent, and do not build a realistic character from pictures of anyone who may be a minor. [Rules for sources](references/setup-and-sources.md#who-and-what-may-be-a-source)
3. **The identity view.** Which picture wins when the views disagree? Usually the portrait.
4. **The delivery.** Stills, film or a running game; the engine version, frame rate and hardware; whether the result will be public or commercial, which decides the licences you may use.
5. **The workspace.** One project folder under git, one environment per tool, and a short `STATUS.md` with the current best build, the open faults and the next step. [Set-up and tools](references/setup-and-sources.md)

## The build order

| Stage | Passes when | Guide |
| --- | --- | --- |
| 1. Sources and tools | Every view is listed with side, pose and occlusions; every source may be used; the tools run | [Set-up and sources](references/setup-and-sources.md) |
| 2. Bare head | One hairless clay head fits every view, including two that were held back, and holds through the full turn | [Head](references/head.md), [measuring](references/measuring.md), [face faults](references/face-faults.md) |
| 3. Bare body | Outline, landmarks, stance, hands, feet and the neck join hold in a plain base layer | [Body](references/body.md) |
| 4. Skin, eyes, teeth, light | It reads as skin at a hand's width, in conversation and at full length, in every light the character will meet | [Skin, eyes and light](references/skin-eyes-light.md) |
| 5. Hair, at rest | Volume, outline, hairline, locks and colour match from every angle | [Hair](references/hair.md) |
| 6. Clothes, at rest | Cut, drape and surface hold, and coverage holds in every test pose | [Clothing](references/clothing.md) |
| **Gate** | **The complete unrigged figure, reopened from the saved file, holds at reference cameras and light** | [Measuring](references/measuring.md#the-gate-before-rigging) |
| 7. Rig and engine | The engine reproduces the approved still, and skin keeps its volume in motion | [Rig and export](references/rig-and-export.md) |
| 8. Moving hair and clothes | They hang, swing and settle on the real clock without crossing the body | [Hair](references/hair.md#prove-the-motion), [clothing](references/clothing.md#give-loose-parts-a-swing) |
| 9. Face and movement | A smile reaches cheeks and lids, joints follow one another, steps carry weight | [Face and movement](references/face-and-motion.md) |
| 10. Voice and behaviour | One consistent voice, timed to the lips; actions start from their real cause | [Voice and behaviour](references/voice-and-behaviour.md) |
| 11. Delivery | It works the way the user starts it, at the agreed frame rate | [Play and delivery](references/play-and-delivery.md) |

Open a guide when you reach its stage. Each starts with the working order; the fault sections after it are for when that fault appears.

**Work on one stage at a time, and spend most of your patience on stages 2 and 3.** No texture, hair or garment repairs a wrong skull or torso. From stage 4 on, spend time where a viewer looks: first the face, then the hands, then the edges of hair and cloth.

## What decides success

These are the lessons that cost the most to learn. Follow them from the first day.

1. **Fit to all views at once, never to one portrait.** A single photo fixes the front and says almost nothing about depth. Heads fitted to a portrait alone matched it closely and stopped being that person after 10 to 20 degrees of turn. Restarting with the same single photo gave the same wrong head every time.
2. **Let the same detector look at the photo and at your render.** Landmark detectors have a bias of several millimetres. Run the detector on both pictures from the same camera and the bias cancels. This one change did more than any solver setting.
3. **Measure the whole face, width included.** A measure that covers only eyes, nose and mouth will report success while the lower face is 5 mm too wide. If a person says "the face is too round" and your numbers disagree, a measurement is missing.
4. **After the parametric fit, move the mesh itself.** A model's shape space gets close and then stalls. Smooth, small displacements driven by outlines and landmarks in all views, then by curves traced in the portrait, close the last 1 to 3 mm. That is where likeness lives.
5. **Judge shape in clay and everything else in matched light.** Placeholder eyes, hair or lighting that differ between two versions decide the comparison before the shape does.
6. **One change at a time, large enough to see.** Judged one by one, edits below about 1 mm, or 1 to 2 pixels at viewing size, rarely changed anyone's opinion. Predict what will look different and where; if you cannot see it at viewing size, do not send it for review.
7. **Two rounds without a visible gain means the method is wrong.** Change the evidence, the measurement or the technique, not the setting. [How](#when-progress-stalls)
8. **Keep every layer clean.** Skin holds no light, no hair and no shadow of hair; geometry holds no painted shading. Hide the layer above and look: hair colour baked into a forehead goes unnoticed until the hair moves.
9. **Look from every angle, every time.** Hair that matched the portrait was far too full from the side. A shoulder that looked right from the front was a hose from above.
10. **Fix rules, not poses.** "That pose looks odd" means that a joint limit, a neighbour joint or a skin rule is missing in every pose.
11. **Check it where the user will meet it.** Bring rough versions into the engine early. Load the real build, on the real clock, from its real trigger. A perfect clip that nothing triggers, or a fix in a file nobody loads, is not delivered.

## The loop for every change

1. **Name the fault** in plain words, with the view and the moment where it shows first.
2. **Find its stage** ([below](#when-a-finished-character-looks-wrong)) and list two or three possible causes. Pick the test that tells them apart.
3. **Change one cause.** Write down beforehand what should look different and what must stay the same.
4. **Compare like with like:** the unchanged version and the new one with the same camera, pose, gaze, light and exposure, beside the reference. Check the failing view, its mirror, and one view you did not work on.
5. **Look at the picture at full size before trusting the number.** If they disagree, find out why first.
6. **Keep or drop it.** Keep the stronger version, commit it with one line on what it changed, and update `STATUS.md`. Drop anything that trades one fault for another.

## When a finished character looks wrong

Do not start over and do not tune yet.

1. Reproduce it in a normal session and read which build and assets were loaded.
2. Place the fault:

| What you see | Stage |
| --- | --- |
| Wrong in clay, at rest | 2 or 3, shape |
| Right in clay at rest, wrong in one expression or pose | 9, expression shape, or 7, volume and joints |
| Right in clay, wrong once lit | 4 or 5, material and light |
| Right in stills, wrong in motion | 8 or 9, timing, cloth, hair |
| Right in a test, missing in play | 10, the trigger, or 11, what was loaded |

3. Open that guide. Reopen an earlier gate only when this table leads there, and then recheck every later stage that rests on it.

"It looks off" is good data. Pull the frames, name three or four visible causes, say which you will fix first, then show the result.

## When progress stalls

After two rounds on the same fault without a gain that is visible at viewing size:

1. **Test the measurement.** Plant the fault on purpose in a copy. If the score does not get worse, it cannot see this fault.
2. **Test the camera.** Lens, distance, pitch and head tilt all look like errors of shape.
3. **Test the reference.** Do two views demand different shapes? Show the competing crops and let the identity view win, or ask.
4. **Change the method.** Use other evidence, another base or another kind of deformation. Repeating a fit with the same inputs gives the same head.
5. **Before a third attempt, doubt the diagnosis.** Three smoothing settings with the same crease mean that the mesh is at fault, not the smoothing.

If two restarts fail, show the user the evidence, recommend a direction and carry on within their mandate.

## Work with the user

- **Their eye comes first.** They see the whole person; you see measurements. Turn each remark into a test, and do not argue it away with numbers.
- Show a still at each real milestone, reference beside result, same framing. Look at it at full size before sending it, and hold it back if it shows a fault.
- Say plainly what does not match yet, what you did not do and what you cannot judge. You cannot hear a voice or feel charm: give the measurements and an easy way for them to decide.
- Record audio or video only when asked. Otherwise use stills, contact sheets, logs and an invitation to look at it live.
- If a request cannot be met as asked, say so once, with the reason and what would work, and carry on with the rest.
- Keep review pictures neutral: a clothed character or a plain base layer, clay for head and shoulders, no framing that dwells on the body.

## Work in parallel, and stay small

- Parallel work helps only inside the current stage. During the head fit, separate cameras, geometry and measurement. Later, hair, clothes and movement make good separate jobs. Give each worker its own folder and file names, one question, frozen inputs and a rule for rejection. One lead checks everything on the combined build.
- Put the graphics card and the engine behind one queue, and pause it when the user opens the project. Never trust a speed measured while another job runs.
- Save versions as small commits, never as copies of the folder. Delete test pictures when a check ends. Models, environments and caches count too. Before removing anything, trace what running code still loads, then test from a cold start.

## What is proven and what is not

The methods were proven in one long build: one young adult with light skin and long wavy hair, in Blender 5.2 and Unreal Engine 5.8. The order of work, the tests and the tool choices should carry over to anyone. Values marked "example" describe that one character and must be measured again.

Not tried: older faces with folds and thinner skin, dark skin, grey, short or tightly curled hair, beards, glasses, heavier or very muscular builds. For each, make the smallest honest trial first, compare it beside a photo crop, and call it unproven until someone has judged it. Treat what glasses bend or hide as unseen, fit the eyes from views without glare, and build the frame as a rigid object seated on nose and ears.

## Improve this skill as you go

When a test or the user's feedback changes a decision, rewrite the step where the next person will need it. Merge it with what is there and delete advice that a later test disproved. Keep dates, project names and one-off measurements in the project's own notes, not here.
