# Voice and behaviour

Add these once face and body can carry them. A good voice on a still face makes the face look worse.

## Give the character a voice

1. **Design it from a written description:** age, pitch, pace, warmth, accent. Do not copy a real person's voice without consent.
2. **Compare candidates on the character's own lines:** plain talk, a laugh, a sigh, a whisper, excitement and one long sentence. Measure words understood, sameness from line to line and speed. Say plainly that a person has to judge how natural it sounds, and offer a switch between voices.
3. **Keep it the same person.** Put one line that the voice spoke itself in front of every request. Leave it out for whispers and shouts, which it would pull back to a talking voice.
4. **Start early.** Speak at the first natural pause while the rest is still being made. Cut only where there is a real pause, never inside a laugh.
5. **Get word times** by aligning text and sound afterwards. Lips, gestures and captions hang on them.
6. **Find lost time step by step:** queue, prompt, tokens a second, decoding, alignment. Typical causes are other work on the graphics card, an operating system that slows idle background programs, and small sounds queued ahead of the reply.
7. **Let the game start the service.** A separate program that nobody started reads as "the voice is offline". Fall back to another voice when a line fails, and show that it happened.
8. Keep service keys outside the project and out of the logs.

## Give the character something to say

1. Turn speech into text locally and always offer typing as well.
2. Ask the language model for short spoken phrases, each with emotion, strength, posture and at most one gesture tied to a word. Voice each phrase as soon as it is complete.
3. Allow sounds such as a laugh or a sigh only where the feeling is real. Most replies need none.
4. **Tell the model what is true right now:** place, clothes, activity, weather, what happened today, what was said before. Characters break when they describe a room or an outfit that is not there. Let actions report back, so that a reply never claims something that did not happen.
5. Let the user interrupt at any moment. Test an interruption, a silence, a declined offer and a lost connection.
6. Time the chain from the last word heard to the first word spoken. Under about four seconds felt like conversation; cover the wait with listening and thinking looks.
7. Separate offers, requests and commands. An offer waits, and declining it or walking away has no consequences.

## Give the character a life

- **Tie every action to its real cause** and log why it was skipped. Moves that looked perfect in tests never played, because the state they waited for was recorded after an early return. Record states before any early return, and take thresholds from logged values.
- Give credit for eating, resting or washing only when the contact really happens.
- Resume at the first unfinished step after an interruption. Let props be put down, doors close and taps stop.
- Test a whole day at higher speed, across midnight, with a blocked path, a skipped meal and a visitor.
- The user's command always wins over routine.
- Use different distances for starting and stopping to follow, with a short delay, or the character jitters at the border.
- Keep inspection cameras and test helpers outside what the character senses.
