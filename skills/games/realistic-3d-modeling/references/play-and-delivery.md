# Play and delivery

Everything before this can pass and the user can still see the old character. This stage proves the result where they will meet it.

## Prove it in the running game

1. **Give each behaviour its own named check** that starts the game unattended, stages the situation, takes a few stills from fixed cameras and logs the numbers that matter. Count what the check saw, and fail at zero.
2. **Give each new part an off switch,** so that old and new can be compared under the same light at any time. Off must give exactly the old picture.
3. **Run it on the real clock as well as at a fixed step.** Hair, cloth and springs can pass one and fail the other.
4. **Trigger it from its real cause** as well as staging it.
5. **Start the way the user starts:** the normal launcher, no test flags, services not running yet. New clothes and moves turn up in the first minutes of a normal session.
6. **When someone says a feature is missing,** read which module, assets and data their session loaded before tuning anything.
7. **Watch the first frame** of every new body, garment and groom. Wait for shaders and textures before capturing.
8. **Look at the pictures.** Lay stills out as a contact sheet at viewing size with one enlarged crop. A log that says "played" does not say that it looked right.

## Share the engine safely

- One job at a time: builds, imports and runs wait behind one lock, and everything pauses while the user has the project open.
- Stop only programs that you started. A hung run can keep modules and assets locked even after it was ended; sometimes only a restart of the computer frees them. Say so.
- If an import is interrupted, a mesh may be new while its data is old. Restore all files of that asset together.
- Import into new folders and refuse to overwrite. Keep the previous version until the new one has been seen in play.

## Speed

- Measure on a quiet graphics card, old against new, back to back, then once more beside everything that runs with the game, such as lip sync and a local voice.
- Report graphics card, resolution, settings, frames per second and the slowest frames, not only the average.
- Hair, its shadows and scattered skin light usually cost most. Reduce them with distance before touching the close view.
- Measure loading and the first seconds separately.

## Film or stills

Record only when the user asks. Put the camera at the distance of a conversation; nobody sees lip sync in a wide shot. Check a finished film by decoding it: picture not black, sound present, length and frame count right. Compare detail on raw frames, because video compression hides and invents it. List every third-party source with its required credit, and check that non-commercial material is not in the picture, before it is published.

## Decide and hand over

- Compare the frozen previous version and the new one, in reference light and in the game: full figure, close-ups, opposite angles, one movement that was not part of the work.
- Keep the strongest version that fixes the fault and protects what was good. Keep a way back.
- Hand over the editable sources, maps, hair, rig, animation, exports, build steps, licences, and a list of what is inferred, what has not been assessed and what does not match yet.
- Do not call it identical unless a side-by-side at full size shows it. The user makes the final call.

## Clean up

Delete test pictures and rejected trials once a decision is recorded. Before removing anything else, trace what the running build loads: imports, constructed paths, exporters, fallbacks. Then start everything from cold, because a running server hides missing files. For large public downloads keep link, version, licence, size and hash, so that they can be fetched again.
