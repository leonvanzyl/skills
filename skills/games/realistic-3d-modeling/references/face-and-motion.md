# Face and movement

Stills cannot prove anything in this stage. Judge it moving, at normal speed, at half speed and from conversation distance.

**Contents:** [expressions](#1-make-expressions-human) · [timing](#2-stagger-everything) · [skin folds](#3-fold-the-skin-with-the-muscle) · [gaze](#4-gaze-lids-and-blinks) · [speech](#5-speech-on-the-face) · [gestures](#6-gestures-and-hands) · [walking and steps](#7-walking-and-steps-with-weight) · [original moves](#8-build-an-original-move) · [contact](#9-sit-reach-and-hold) · [laugh](#10-build-a-laugh)

In the example build, these took the deadness out of the character, in our estimate in this order: head and eyes that move with the speech, lips driven by the sound, captured body motion timed to stressed words, visible listening and quick replies, shadow and catchlight in the eyes, small idle movement.

## 1. Make expressions human

1. **Judge a smile in clay before touching its timing,** from the front and three-quarter. In a real smile the corners travel out and up, the cheeks rise and bulge, a soft fold forms beside the nose and the lower lids push up. Reject corners that only slide sideways and cheeks or lids that stay still. No timing rescues such a shape.
2. **Replace a poor shape without touching the resting face.** Take the movement from a better set (Audio2Face-3D ships 52 shapes) and add it as a correction:
   - match both heads by running one detector on clay renders from the front and both sides;
   - pin each source point to the skin it lands on and let the skin between bend smoothly with area-based weights. Averaging neighbours leaves creases;
   - keep upper and lower lip from borrowing from each other;
   - leave the lid rims to the shape that also moves the lashes;
   - restore the gap between the lips at full smile, or the teeth stay hidden.
3. **Compare every other expression with the correction on and off.** Only the intended ones may change, and "p", "b" and "m" must still close during a smile.
4. **Fit strength to distance.** A closed smile vanishes at three metres. Raise the strong expressions, and keep the resting face nearly neutral, or the character grins all day.
5. Real faces are uneven. Let one side lead slightly and pull a little harder.

## 2. Stagger everything

Correct poses still look mechanical when everything starts and stops together. Starting values:

- **Arm:** shoulder first, then elbow, wrist and fingers, each 15 to 50 ms later, little finger before index. Leave quickly, land softly, let the wrist overshoot a little.
- **Face:** lip corners lead, cheeks and lids follow 75 to 105 ms later and let go last. A smile takes about half a second to form and fades more slowly.
- **Looking somewhere:** eyes first, head about 0.2 s later, then the torso.
- **Holds:** a hand held up drifts one or two centimetres, sinks and is lifted again. Head, trunk and fingers never stop completely. A hand resting on the body may.
- **Change of face:** one smile through a whole movement is a mask. Give the character a new thought every second or two, faded over about a third of a second, and let the head go with it.

## 3. Fold the skin with the muscle

A strong feeling on perfectly smooth skin looks like plastic. Tie fine lines to the muscles that make them: forehead to the brow raisers, the frown to the brow lowerer, eye corners and lower lid to the cheek raiser, nose to the wrinkler. Reach full depth at the strongest expression the character really makes, keep folds shallow and uneven for a young face (about 0.2 mm), deeper for an older one, and change nothing at rest. If they do not show, amplify the difference between two renders of the same frame: lines in the right place with little contrast are being washed out by skin scattering, and no lines at all means they are not connected.

## 4. Gaze, lids and blinks

- Aim both eyes at one point, from each eye's own centre. Compare the direction of the irises with the target in motion as well as at rest.
- Let the eyes move between the other person's eyes and mouth about once a second. Look away while thinking and at the start of a phrase, and return before it ends.
- Upper lids follow the gaze up and down. The shadow under them moves along.
- Blink 20 to 30 times a minute in conversation, less at rest, with large turns of the gaze and at pauses. Close in about 75 ms, hold about 35, open in about 170.
- A blink has to close completely, with lashes attached. Check half-closed as well.
- Give listening a look of its own: steady eye contact, small nods, a thinking glance. It also fills the wait for a reply.

## 5. Speech on the face

1. Drive lips from the sound with a model that runs locally (Audio2Face-3D). Remap its shapes to your head by comparing lip landmarks, because names such as `mouthClose` mean different things in different rigs.
2. Force the lips shut on every "p", "b" and "m", and the lip to the teeth on "f" and "v". Test the real gap on the final mesh. Ease the lips closed in pauses.
3. Without such a model, use word times, a pronunciation dictionary and a blend of neighbouring sounds. Spelling rules misread common words, and a jaw that only follows loudness pumps.
4. Move the rest of the face: brows on rising accents, small head accents on stressed words, a breath before each phrase, cheeks that follow the jaw. A head that hardly moved was the clearest sign of a machine.
5. Keep teeth, gums and tongue on the same shapes. Judge it live with sound.

## 6. Gestures and hands

- Let a language model or a person decide what a gesture means and on which stressed word it lands. Take the movement itself from captures of a real speaker and shift it so that its peak meets the word. Purely procedural gestures left the hands still for 42 to 86 % of each line; real speakers rest them for 7 to 42 %.
- Transfer hands as joint angles on the character's own forearm. Forcing another person's hand direction onto it twists the wrist. Blend clips as angles too, and limit the turn of the forearm to about 80 degrees each way.
- Palms face inwards or upwards in talk. Relaxed fingers curl more towards the little finger. Hands come to rest between thoughts, and do not stay there.
- Check hands against body and clothes in every frame, after filtering.

## 7. Walking and steps with weight

Legs that only connect the hips to two moving footprints look robotic, however good the arms are.

1. **Weight first.** The hips travel over the standing foot before the other one may leave the floor.
2. **Peel, travel, place.** The heel rises, the foot travels in one soft arc with its highest point early, the ball or heel lands, the rest follows.
3. **Let the hips answer.** The free side drops 3 to 4 degrees, and the landing gives by about a centimetre. Begin the give about 0.1 s before contact and build it up smoothly, or it is a jolt of its own.
4. **Never let a leg reach full stretch.** Close to straight, a tiny change swings the knee wildly.
5. **Turn on one foot,** let the head lead and arrive first, then place the free foot.
6. **Borrow variety from captures as differences.** Subtract the actor's average stride and add what is left to the character's own verified step. Posture and proportions of the other person never reach the character. Take turning, starts, stops and moods in the same way.
7. **Measure slide at the sole.** The ball joint rolls over its contact and doubles the reading.

Then list every joint that turns faster than a person's can, with its moment. One enormous value is nearly always a limb flipping as a hand passes close to its shoulder; widening the path cures it. Compare knee and hip jolts with the previous version for calm movements too.

## 8. Build an original move

Use this for a gesture, exercise or dance that no licensed capture provides.

1. **Write the beats first:** what the character wants in each, with start and end. A sheet of coordinates produces motion without intention.
2. **Set key poses:** lean and turn of chest and head; for each hand the position, where fingers and palm face, where the elbow points, its shape and what it touches; gaze, lids, brows, mouth. A flat picture cannot give depth, so choose it.
3. **Solve shapes that two hands make together** by optimising the fingertips, then close the remaining gap on the skin.
4. **Rest hands on real surfaces,** shoes and furniture included, and route them around edges.
5. **Look at a contact sheet** of about fourteen frames and a close-up of the hands before rendering anything.
6. **Then stagger it, give the steps weight and change the face,** and compare with the previous version.
7. Blend into it over about half a second. A clip that starts at once adds a snap of its own.
8. Keep the user's approval between "finished" and "in the game".

## 9. Sit, reach and hold

- **Reach:** the eyes lead, the collarbone takes part, the torso turns a little with it. Limit the wrist first, then bring the body closer if the hand cannot get there.
- **Contact:** measure prop, finger pads, palm and sole in one frame of reference at the same tick, after the last update. Close the fingers before lifting, let things settle before letting go.
- **Feet:** a loaded foot does not slide, from first touch to lift-off, for each shoe.
- **Chairs and beds:** every seat has its own height, approach and facing. Match the last frame of sitting down with the first of whatever happens there. Pillows and cushions give way under weight.
- **Interrupt everything:** halfway through a reach, with full hands, while turning, and once more during the recovery. Velocity carries over, props are put down or kept, and nothing snaps.

## 10. Build a laugh

One event through the whole body, with voice, face and shoulders on the same beat.

1. Take the beat from the sound: four to five bursts a second, strong at first, thinning into a breath.
2. Each burst lifts the shoulders and nods the trunk a little. The head goes back at the start and settles forward.
3. Open the jaw less than instinct says. Cheeks and lower lids carry the laugh and stay raised after the mouth has relaxed.
4. Break eye contact or close the eyes once at the peak, then return to the other person.
5. Prepare a chuckle, a giggle and a full laugh. The same laugh twice in a row is noticed at once.
