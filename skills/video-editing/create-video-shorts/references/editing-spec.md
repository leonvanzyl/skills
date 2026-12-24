# Editing spec (the quality contract)

This is the complete creative and technical spec behind the shorts. Every rule here was proven on real output: follow all of it, don't simplify or skip any rule to save time (speed comes from parallelism, see speed.md, never from cutting corners). Where the user's request says something different, the user wins.

You're editing my raw talking-head recording into a finished, ready-to-post 9:16 short (Instagram Reel, TikTok, YouTube Short). Do all of it yourself, end to end, in code: ffmpeg, Python, Node and HyperFrames (npx --yes hyperframes). No video editor app. Sound effects are real recordings from the skill's royalty-free library (assets/sfx), with synthesized stand-ins only when the library is missing. No music (section 7). You may install what you need locally inside this project (npm packages in the project folder, pip into a local venv), without asking. Never install system-wide software.

WORK FULLY AUTONOMOUSLY
- Don't ask me anything after this message. Run every step start to finish and finish with final.mp4 exported.
- Every judgement call (which take, layout choices, a fact that disagrees with its sources, a product UI you can't capture) is yours: make the best call, keep going, and log it in the report.
- If something fails, try another way (a different tool, method or fallback) rather than stopping. A missing tool is not a reason to stop: install it locally or use an alternative.
- If a real product UI is behind a login, rebuild it from public screenshots or docs and note it in the report.
- If the cover title field is empty, write one from the hook yourself.
- Only stop early if the video file is missing or unreadable. A missing clean-audio file is not a reason to stop: use the video's embedded track.

INPUTS
- Camera video: in this project folder
- Clean audio: in this project folder if there is one; otherwise the video's embedded audio track
- Cover title (frame 0): from the user's request; if none is given, you come up with one
- How many shorts (when the user doesn't say): Leon's rule (2026-10-14) - the most critical, most interesting moments for
  TikTok, Instagram and YouTube Shorts, usually 3-5 and never more than 5 per video. What makes a moment (the reference
  shorts, examples/harness-engineering/README.md):
  - one self-contained idea a stranger understands with no context from the long video; no two shorts on the same idea
  - a hook with something concrete in it: a number or a jump ("from only 6.7% ... to almost 70%"), a surprising cost, a
    question everyone has, a striking visual. If the best hook comes later in the source, move it to the front.
  - a payoff: the speaker's own summary or punchline as the outro line, even from much later in the video
  - things to show: real pages, UI, footage or numbers for most lines (a moment that would be only talking head and
    generic diagrams is a weaker pick)
  - about 35-50 s; cut asides and repeats, keep the personality
- EVERY SHORT TELLS ITS OWN SELF-CONTAINED STORY (Leon's rule, 2026-11-14, after viewers commented that his shorts "made
  no sense"). Assume the viewer will NEVER watch the full video: the short alone must make sense, with a natural start and
  a natural end. This outranks run lengths, layout rotation and everything else in the plan:
  - A natural start: a question, a claim or a situation a stranger can follow ("Is n8n dead?", "Workflow tools like n8n
    are predictable..."), never a mid-thought ("So that's why...", "And then...", an "also" that leans on what came before).
  - A natural end that closes the loop the start opened: the answer to the opening question, the verdict, the result.
    When the payoff line answers the hook, prefer the take that restates it ("To answer the question, is n8n dead? Well,
    the answer is no.").
  - Every reference resolves INSIDE the short: "it", "this", "that one", "the answer", "instead", "again", "the previous
    one", "as I said". If its antecedent isn't in the short, add the line that carries it or drop the reference.
  - Never keep an answer without its question: a reply he reads out from a chatbot or the UI ("Yes, I'm connected...", "I
    suggest...", "Should I build this now?") keeps the prompt that asked for it, and "instead of X" keeps the X.
  - A demo keeps its steps in order with no unexplained jump: ask -> it builds -> change -> approve -> it runs -> result.
    Cut whole steps rather than the half-sentences that connect them.
  - When a run would be too long, trim an aside or end a sentence early at a complete clause; never trim the context words
    (the question, the "instead of", what the approval is for) to make a run fit.
  - THE STORY TEST, after every cut: read the short's re-transcribed proof (verify_voice.py) from top to bottom as a
    stranger who has seen nothing else. Every line must follow from the ones before it, and the last line must land.
    If any line raises "wait, what?", fix the plan before any graphic is briefed. Log the test in the report.
- The full video on YouTube (URL or title): from the user's request, otherwise found as section 8b says

DELIVERABLES (in a new folder edit/)
- final.mp4: 1080x1920, 60 fps, H.264 high quality, AAC 48 kHz stereo
- stems/voice.wav, stems/sfx.wav, stems/riser.wav (all full length, so I can remix)
- A short report (see the end)
- edit/PUBLISH.md: the publishing package for every short, for YouTube Shorts, TikTok and Instagram Reels (section 8b)
- thumbnail.jpg next to final.mp4: one clean, eye-catching frame from the short, its thumbnail and cover on all three (section 8c)

1. SYNC AND TRANSCRIBE
- Cross-correlate the camera audio and the clean audio at 16 kHz mono to find the offset (confirm it with a clear correlation peak). Use only the clean audio from here on; the camera audio is discarded. If there is no separate clean audio, confirm the embedded track's channels line up (zero offset) and report it.
- Transcribe the clean audio VERBATIM with CrisperWhisper (`listen.py`; never plain Whisper, my rule), then force-align each kept line (wav2vec2) for exact word edges. Raw Whisper word times are not accurate enough to cut on. Group the words into takes.

2. THE CUT
- I re-record lines until I'm happy, so keep the LAST complete take of every line. Use an earlier take only if the last one has an audible defect in the words (stutter, clipped or wrong word, restart mid-sentence). List every swap in the report.
  - Spot the bad take: two lines that open with the same words, or a near-duplicate right before a better retake, mean the first is the bad take.
  - A take that transcribes as nonsense is the recogniser failing, not me: re-transcribe that window alone (`qc_look.py recheck`) before dropping it.
  - Ends must land: end a line on a complete clause, never inside its falling intonation (it sounds abrupt even when the proof reads word-perfect). Before dropping a thought because its take trails off, search the recording around it for a complete take.
- Remove restarts, self-corrections, "okay", stray syllables and muttered comments after a take. With several attempts inside one take, keep from the last ("So what happened, so what happened is..." -> from the second "So"). A mouth click or lip smack before a line's first word (a >3 kHz burst 30-50 dB over its surroundings) stays out: start the line after it (the line's `on`, pipeline.md §2).
- **Listen verbatim before planning** (`listen.py all`, the pro-edit foundation cut's method): CrisperWhisper transcribes every phrase of the source alone and writes what was really said ([UM], [lipsmack], "bi-", restarts). Read ALL of `fc/listing.txt` like a paper edit, then pick the takes. Plain Whisper tidies stumbles away, so a plan made on it keeps faults it cannot see.
- **Whole sentences, with air** (Leon, 2026-12-22, on joins of 120 ms: "sentences end abruptly ... give it a bit more breathing room ... unusable"):
  - A word ends where its SOUND ends, body or hiss above 3.5 kHz, and then decays by itself. A line starts at its first sound with 60 ms of quiet before it. Never fade a word off to fit a gap.
  - The gap between two lines is ~0.30 s after a sentence, ~0.22 s after a clause. His own pauses stay as they are up to 0.40 s; a longer one comes down to those values. Neighbouring lines in the recording keep his own pause.
  - **A new subject gets more air than a sentence that carries on:** `"topic": true` on the line that opens it (0.45-0.55 s). With one gap for everything, the changes of subject had the SHORTEST pauses (Skydive QC, 2026-12-24).
  - **Never chop a breath.** Where two lines run on in the recording the audio plays straight through; a tail fade ends in the dip BEFORE his next in-breath, and a line keeps its own in-breath when it fits. A fade half-way through a breath, then digital silence, is what makes a cut sound cut (`cut2.py` does all three; the log says SOLID / BREATH).
  - **One sentence from two takes** (`"join": true`): join INSIDE a closed p / t / k, where both takes are silent, with no gap. At a word edge in connected speech it stutters ("So can you o- open up"). Prove it with `asr.py` on three windows around the join.
  - **A layout switch near a take join happens ON the join.** A few frames apart, the next take's face flashes on the camera before the cut. `cut2.py` snaps it and prints LOOK for any that is left.
  - Drop a stretched "Aaand" / "um" that opens a line: start at the next word.
  - Levels are judged against HIS speech level, never a fixed dBFS: a mic 12 dB down turned whole quiet words ("all", "and", "the") and every soft s / ch / st into "silence".
  - Start on the word he really starts with ("So what makes...", not "What makes..." cut out of it): a word sliced out of connected speech sounds chopped however exact the cut is. The same for ends: finish the clause.
  - A raw mic is compressed gently and limited, never just gained up (it clipped by 5 dB).
- Picture cuts are hard cuts. No zooms, punch-ins or moves on my footage, ever. If the source already contains punch-ins, framing jumps or cuts (e.g. it's a finished edit), detect them and keep every camera run clear of them, including the frames the picture holds after the line's audio ends: a source cut there shows one frame of another moment.
- The picture cuts ~70 ms before the next word, inside the quiet between the takes: the outgoing shot holds through the breath, but never into his next sound in the recording (it shows him starting another take).
- **Hold the visual while he points at it.** "Look at that" needs the thing on screen until the words are over, then the camera.
- **Name the product in the hook** when he does not say what it is: a small tag beside its mark ("ChatGPT Skydive").
- **Act out the meaning on mute.** A person waving both arms under "limited mobility" says the opposite of the line: watch every people scene without sound.
- The biggest change in a graphic lands on the word that names it ("changes"), and a click sound on the flash the viewer sees, never on a list of its own.
- **Verify by ear, twice:** the finished voice goes through `listen.py check` (verbatim, line by line: fillers, cut-off or doubled words, a word missing at a cut) and `verify_voice.py` (plain). Every LOOK line is fixed or explained. A word both hear in the source but not in the cut was cut out, whatever the captions say.
- END = the last word's sound + ~0.4 s, so the last line lands. Every layer ends exactly on END.

3. EYE CONTACT
Sample about 8 frames per kept take (then 100 ms steps around any head turn) and look at them. My camera shows only while I'm looking at the lens. If I look away mid-line, the camera hides from the last on-lens frame: split the run at the nearest word boundary before the turn and make the rest a full visual; it comes back at the first word boundary after I look back. A take read off to the side the whole way through is a full visual. Blinks and sub-0.3 s eye glances are not "looking away". Expect a lot of reading while I walk through my own prompt pages or a demo, so pick short lines said to the lens for the camera runs; a frontal pose can also be the monitor just under the lens, so check full-resolution eye crops. The outro may end on a glance down; it stays full cam.

4. THE THREE LAYOUTS
Canvas 1080x1920. Every short rotates through all three, with hard cuts on the joins:
a) Full cam: my footage cover-fitted (the centre slice of a landscape source).
b) Split, cam at the bottom: the graphic above with its content in y 40-900 (the main element's bottom edge at 880-900), the captions in the gap, and my webcam as a PLAIN picture in a straight, full-width panel below (y 1140-1920). Leon, 2026-12-22: "it kind of tries to mask out my head, and then it kind of overlays my head on top of the main content. Do not do that. You can just use my webcam." So no matte, no cut-out, no card tricks, nothing of me over the graphic. The panel is framed from my measured eyes (compose.py `plain_split`): the whole face, hair to chin, eyes at ~45 % of the panel. Check one full-resolution frame per split run. (The old head pop-out exists only as project.json `"split": {"style": "popout"}`, on request.)
c) Full visual: a full-frame graphic.
Rules:
- The hook (first sentence) is always the split. The outro (the CTA line onwards) is always full cam. Direct-to-camera lines (opinions, punchlines) are full cam. Screen recordings, news pages and product UI that needs zooming inside it are full visuals. A single screenshot, a card, a logo row or a short list is the split.
- No run over ~8 s, two runs in a row never share a layout, and all three layouts are used.
- Write the plan as runs tiling [0, END] before building any graphic.

5. GRAPHICS (HyperFrames, one composition per run; use parallel subagents)
The style is the channel's own design system ("Leon YouTube", bundled in `references/design-system/`, the system his slides are built in; the engine's default `theme: 'stage'`): a graphite stage lit from above, with cards floating in it, and a camera that moves through it. The B-roll looks like his deck come alive.
- Stage: #18191C at the top to #0B0C0E at the bottom under a soft overhead spotlight, two faint light beams, a vignette, and the horizon wave of azure dots (in a split just above the camera card, in a full visual under the caption band). No light theme (the old white world is `theme: 'paper'`, only on request).
- Surfaces: glass for diagrams and statements (`kind: 'glass'`: stage-800 at 62% with a 24 px backdrop blur, a white hairline, the long panel shadow; `highlight: True` adds the accent hairline and bloom, one element per scene); white paper / windows for product UI, chats, files and captures (`window`, `paper`, `media`, `capture`); the speaker's glossy icon tiles (`tile_html`) for personality. Radii: glass 32, window / paper 24, capture 36, tiles 28.5%.
- Type: Figtree 600 for everything you read (headline 96 at -0.03em, title 54 at -0.025em, subtitle 46 in the accent, body 32 in text-secondary), Geist Mono 500 for uppercase labels (0.14em tracking); nothing under 30 px. On the stage: white, #A3A6AD, #7E818A. On paper: ink #111214 and #5F636B.
- One accent per scene: azure #2F95FF by default, ember #FF8A5B for limits, costs and warnings; mint #4FD6A0 for passes and checks, iris #9C7CFF for tiles. A highlight band on a captured light page is an azure wash under a multiply screenshot.
- A world camera moves over the cards: a glide (sine.inOut, scale change 0.04 at most), a step to the next item (0.5 s power3.inOut, starting 0.25 s before the word that names it), a push onto the card being talked about (1.2-2 s power2.inOut, up to ~1.6x), a pull back to reveal the bigger picture (1-2 s), and at most ONE whip per run (0.45 s out power3.in, 0.6 s in power3.out). Frame 0 of every run is the landing state, sharp, with the camera at rest.
- Depth of field: the card being read is in focus; neighbours blur up to 14 px and dim 30% as the camera pushes. A new hero sends the old one back to a 9 px blur at 40% opacity. Never blur a word the viewer needs to read.
- Motion blur: blur the camera viewport along its screen velocity on every frame (sigma = 0.29 x speed x 0.75/60, capped at 24 px), then render at 240 fps and blend 3 of every 4 frames down to 60 fps (ffmpeg tmix=frames=3,fps=60). Blur only mid-move; a blurred frame at rest is a bug.
- Animate the action, never label it: no label pills, step chips or word rows restating the narration. A named product is its real UI, captured live (hyperframes capture or a headless screenshot) and doing the action: typing, streaming, clicking. While a product window is the subject, only a camera INSIDE the window moves (1.15-1.4x, 0.4-0.7 s power2.inOut); the world camera holds still. Named-product intro: its official logo large and centred first, then the UI.
- "Claude Code" means the Claude desktop app UI, never a terminal, unless I'm talking about the terminal.
- Anything that HAPPENED (a release, a quote, a number, a headline) shows its real source page - the article, docs, X post, pricing page or repo - with the exact line I cite highlighted as I say it. When I mention one of my own videos, show its real YouTube watch page or thumbnail. Named products get their official logo. Check every figure I say against two or more reputable sources and report any disagreement. (Leon on the long-form edit that did this everywhere: "I absolutely love that.") A real capture sits sharp in a fixed frame (x 24, y 200, 1032x1040, radius 36, white, shadowed) on a blurred, enlarged, WASHED near-white clone of itself (blur 40px, saturate .7, brightness 1.05, a 72% white wash over it) that moves with the footage. The frame never moves; the footage pans and zooms inside it.
- Full visuals keep content above y 1230 (main element's bottom edge at 1200-1230). Splits keep it in y 40-900 and fade the world out from y 900 over 160 px.
- Keep every scene sparse: one dominant subject, at most one supporting cue, smooth eased motion, never frantic.
- **B-roll to the pro-edit bar** (Leon, 2026-12-22): about half of a short's graphic runs are detailed, lit, animated Three.js 3D scenes
  (graphics.md "3D scenes"), the rest the real recording, pages and UI. Plan them in the brief: object, action, the word it lands on.
- A physical thing or place (hardware, a desk setup, a room, a device) is always 3D on the kit, never flat shapes or Blender. People are Clay figures, never realistic faces; nothing clips through a surface, nobody
  walks through furniture, arms stay natural (`references/3d-kit.md`).
- Anything that steps (a counter, typed text, a footage frame) changes 8.3 ms past an output frame, never inside the 240 fps
  blend (graphics.md, "Timing on the output grid").
- Nothing private on screen: emails and accounts in UI chrome, keys and tokens (blur them and tell me at once to rotate them: the recording keeps them), other clients' or sponsors' projects, another chat or window in a flash. A finished edit's blurred regions stay blurred. List what must never be shown in the graphics brief, and keep the private words out of the report and the copy.
- Duration of each composition = its run exactly. Check each render with a contact sheet before using it.

6. COVER, CAPTIONS, CTA (the channel's design system, as on the long-form edits)
- Cover: frame 0 only. My title in white Figtree 600 (104 px, -0.03em) on a graphite glass card (stage-800, accent hairline and bloom, the long panel shadow, radius 36) with the azure accent line drawn beneath the words, centred at y ~432 (inside y 262-603 for two lines). On frame 0 the intro graphic keeps everything below y 620.
- Captions burned in from the FINAL voice track's word timings, starting at 17 ms (frame 0 stays clean). 1-3 words per chunk, Figtree bold 74, white, a 10 px graphite stroke (#0B0C0E), no box. Keep clear word spacing (the stroke must never swallow the spaces). After every 2-3 normal chunks, one or two meaningful words (a product name, number, benefit, the CTA keyword) become a keyword chip - the long-form keyword pop Leon locked in: a graphite glass chip (stage-800 at 88%, accent hairline + bloom, top highlight, radius 28) with the words in white Figtree 600 (70 px, -0.025em) and the azure line drawn in beneath them; it pops in over 0.18 s and the line sweeps in from 0.08 s over 0.32 s. Never two chips in a row, never function words. Never the old yellow serif ("ugly").
- Caption position per run, never on my face, the card edge or a visual: split = centred in the gap, y 941-1114; full cam and full visual = lower third, y 1290-1560; a visual with low content = top, y 365-634; outro = just above the CTA card, centred at y 1250 (y ~1200-1300; the old centre band 1037-1306 sat on the chin of a webcam face filling the frame). A caption that spans a layout cut moves with the cut: position it from the run of the frame it's on.
- CTA card, outro only, lower third (box 43, 1344, 994x276). Leon's rule (2026-10-14): EVERY short ends by sending viewers to the full video - never a comment keyword, whatever my outro line says. The card (`cta_mode: 'full_video'`, the default): graphite glass (stage-800, white hairline and top highlight, the long panel shadow), my glossy azure play tile, "Watch the full video" typed in white Figtree 600 with a blinking azure caret, and an azure arrow button pointing DOWN at the full-video link under the short (YouTube's related video; "link in bio" on TikTok / Instagram), with a soft glow, pressed once the line is typed (it darkens to azure-ink). Nothing else: no panel, no background, no "DM me", no platform text. (The old comment box typing a CTA keyword stays available as `cta_mode: 'comment'` + `cta_keyword`, only on request.)

7. AUDIO: VOICE AND REAL SOUNDS, NO MUSIC, MIXED TO THESE LEVELS
Sound effects are real recordings from the skill's royalty-free library (assets/sfx: Freesound CC0 and the Mixkit free licence, commercial use and YouTube allowed, no attribution; every source in its manifest), rotated so no sound plays twice in a row. Leon called the synthesized ones "bland and generic". Clean, modern and premium, never cartoony. Synthesized stand-ins only when the library is missing.
- Voice (stems/voice.wav): the J-cut track from step 2, loudness-normalized to -14 LUFS integrated.
- SFX (stems/sfx.wav), one sound per meaningful VISIBLE event only (something lands, changes or is pressed on screen at that moment; the QC flags a sound over a still frame):
  - a soft bubbly click on real button presses and taps
  - a short soft key press on typing (a light tick stream for longer typing or data streaming)
  - a dull soft pop on a card, tile or device landing
  - a gentle two-note notification chime on an answer, modal or confirmation
  - a marker-pen highlight swish on every highlight band drawn in (a `scaleX` reveal)
  - a whoosh whose loudest moment lands exactly on the midpoint of each whip, and only on whips: at most one per run, three per short.
  - a minimal hit (the library's `hit_minimal`) on the hook -> first-point join, with the riser.
  - Nothing on layout cuts, camera steps, pushes, glides or zooms. A logo lockup and any CTA under it get a whoosh or nothing, never a UI sound. An optional sound (a highlight) never stacks within 0.15 s of another.
  - Levels by LOUDNESS (the loudest 400 ms, K-weighted) against the voice's speaking loudness, never by peak (Leon's A/B/C test, 2026-10-16: at the same peak a chime sounded 14 dB louder than a click): pops and scribbles -14 LU (the scribble's hiss tamed), whooshes and chimes -12, the hit -16, clicks -21, key strokes -27 (`sfxlib.SHORTS_TARGET`; shorts.json `sfx_levels` overrides).
  - A safety net, not a diet: shorts are meant to be busier than the long-form (17-25 sounds a minute shipped and were approved). `sfxlib.select` only stops pile-ups: accents (chime / ding / hit) 8 s apart, nothing within 0.25 s of another sound, at most 10 sounds in 10 s; the CTA and the hook hit always play (shorts.json `sfx_rules` overrides).
- Intro riser (stems/riser.wav): the library's cinematic build, cut right after its peak, whose loudest moment lands exactly on the join where the hook ends and the first point starts. It's the one sound allowed to rise into a cut. Peak about -12 dB against the voice peak.
- No music (Leon, 2026-12-08: "we no longer want music in these shorts"): no music bed, no generated track, no music stem; the
  mix is the voice, the SFX and the riser. Only when I ask for music in a particular short: shorts.json `"music": {"on": true,
  "file": "<a track I give you>"}` (calm; upbeat ones sounded "advertizy"), 15 LU under the voice and ducked while I speak;
  without a file, the synthesized bed. Never generate a track with an AI music model, and never install one.
- Final mix: about -14 LUFS integrated, true peak at or below -1 dBFS (a 4x oversampled limiter at -1.3 dBTP that touches only the transients; never rescale a whole file for a few hot samples).

8. REPORT (edit/.../report.md)
- Inputs and sync (offset and correlation peak), transcription method.
- The cut: every kept line with its source timecodes, every take swap, every trim, and the join and pause verification results.
- Eye contact: where the camera hides and why.
- The layout plan: runs tiling [0, END], with layout, times and durations, plus the camera and split geometry used.
- Graphics: one line per composition (what it shows, real sources used, camera moves, whips).
- Cover, captions (highlight words) and the CTA.
- Audio: every SFX event with its time, the library sound used and its level (sfx_log.json), the riser, and the final loudness and peak.
- Fact check: each figure I say, with 2+ sources, and any disagreement.
- The thumbnail: its time and run, what it shows, and why it beat the other candidates.
- The full video the TikTok and Instagram copy points to, and where its title came from (section 8b).
- The QC review (section 9): what it flagged, what was fixed and re-checked on the new file, what was dismissed and why.
- Every judgement call you made.

8b. PUBLISHING PACKAGE (edit/PUBLISH.md)
Every short goes out on YouTube Shorts, TikTok and Instagram Reels, and each platform gets its own copy. One Markdown file for the whole project, with one section per short, in order. If the file already exists from an earlier run, add or update only the sections for the shorts you made; leave the others as they are. Write it after the short is final, from what the short actually says. On every platform, every claim must be backed by the short and hold against the fact check.

The full video. TikTok and Instagram viewers are sent to the full video on YouTube, and the Short links to it with YouTube's Related video field. Use the URL or title I give. Otherwise, when the shorts are cut from a finished long-form edit, take its title from that edit's publishing copy (a davinci-resolve-pro-edit run writes it to pro-edit-media/PUBLISH.md next to the sources). With neither, point to my channel, Leon van Zyl, without a title. Whenever you have the URL or video ID, use the title the video actually went live with (YouTube oEmbed: `https://www.youtube.com/oembed?url=<watch URL>&format=json`); the file name and the draft title often differ from it. Log which one you used in the report. Never invent a URL or a handle.

YouTube Shorts
- Title: Leon's Smart Title Strategy (his words, 2026-12-24):
  - "Keep under 60 characters." (59 at most; count them)
  - "Use simple, universal language."
  - "Include superlatives when possible." (when the short earns it)
  - "Write for humans, not algorithms."
  - "Grade A readability score (7-8 year old level)."
  - "Exaggeration is acceptable. Clickbait is not." The test: does the short deliver the thing the title names? A strong verb or a superlative about it is fine; an event, number or result the short doesn't show is not.
- NO TITLE FORMULA. Until 2026-12-24 this section demanded a "power word" from a list; 6 of 13 titles in a row said Hidden or Secret, and Leon noticed: "The titles seem to follow a very fixed formula ... we definitely shouldn't hard code the title formula." So there is no word list, no template and no example title here, on purpose: whatever is written here gets copied.
- How to write it, per short:
  1. Say in one plain sentence what happens in THIS short that a friend would repeat to someone else. Use its real things: the tool, the result, the number, the odd detail.
  2. Write at least 12 titles from that sentence, strongest honest version first. Change the shape each time, not a word: a plain claim about the named tool, a result, a command, his own story, a contrast, a number the short shows, a verdict.
  3. The swap test: put another product in the title. If it still works, it is a template with a name dropped in: throw it away. A title that is only true of this short survives.
  4. Read `references/titles_used.md`. Drop anything that shares a hook word, an opening or a shape with the recent titles there, or with the other shorts of this set.
  5. Read the rest aloud. A seven-year-old should know every word except the product's name; one idea, one breath.
  6. Pick the one a stranger would click. In the report, list the runner-ups with one clause on why the winner won. After delivery, add the titles to `titles_used.md`.
  - The main keyword is in EVERY title, early: the exact name of the thing the video is about, the one people search for. The maker or the parent product alone is not enough (Leon, 2026-12-24, on titles that said only "ChatGPT": "missing the main keyword ... It needs to include Skydive"). Curiosity is about how or why, never about what the short is on. Prefer a statement to a question: questions lost most of Leon's own long-form title tests (not tested on Shorts).
  - No emojis, no hashtags (they go in the description).
- Description: one or two lines (about 200 characters at most). Natural, keyword-rich wording that says what the viewer learns or sees, using the same search terms as the title.
- Then a blank line, then these two lines exactly as written, in this order, each followed by a blank line:
  🎁 Get the resources from this video + my free AI builder course: https://skool.com/leonvanzyl
  🚀 Go deeper inside Agentic Labs: AI coding courses, live Q&A, weekly challenges, and direct access to me: https://skool.com/agentic-labs
- Then the hashtags as the description's last line: exactly three, each about this short's content: the tool or model, its maker, the topic (e.g. #ClaudeCode #Anthropic #AICoding). CamelCase, no spaces or punctuation inside a tag. No filler that says nothing about the video (#shorts, #viral, #fyp, #trending). Different shorts may share a tag, but pick each short's three for its own content.
- Related video: the full video, to set in YouTube Studio's Related video field. Links in a Short's description aren't clickable (since 2023); this is the one link a Short gets.

TikTok (a video has one caption and no title; TikTok search reads the whole caption)
- First line: the hook, under 100 characters so it shows before "more". The YouTube title's idea the way Leon would say it to a friend, not the title again. The same rules: simple words, true, no stock phrase.
- Then one or two lines with the words people type into TikTok search for this topic (the tool, the task, the problem), said naturally. Specifics beat adjectives: the real numbers, names and results from the short.
- Then the CTA, always the full video (Leon's rule), on its own line: 🎬 Watch the full video on YouTube: "<full video title>" (link in bio). With no title: 🎬 Watch the full video on my YouTube channel, Leon van Zyl (link in bio).
- Then 3-5 hashtags on the last line: the same subject tags as YouTube, plus one or two TikTok communities that fit (#TechTok, #CodingTok). No #fyp, #foryou or #viral.
- About 300 characters in all. No URLs: caption links aren't clickable on TikTok.

Instagram Reels
- First line: the hook, under 125 characters (Instagram cuts the caption there with "more"). Same idea as the YouTube title, written for Instagram and worded differently from the TikTok hook. The same rules: simple words, true, no stock phrase.
- Then two or three short lines, one idea each, each separated by a blank line: what the viewer learns or sees, with the natural keywords people search for. Instagram search and Google both read captions.
- Then the CTA line, as on TikTok: 🎬 Watch the full video on YouTube: "<full video title>" (link in bio).
- Then 3-5 hashtags on the last line. Instagram allows at most 5 (enforced since December 2025); more gets the post blocked or trimmed.
- No URLs: caption links aren't clickable on Instagram.

Layout of each section (every piece of copy in its own fenced code block, so it copies cleanly):
  ## Short NN: <slug>  (file: edit/short-NN_<slug>/final.mp4)
  **Thumbnail** (short-NN_<slug>/thumbnail.jpg, from <time> s: <what it shows>). The YouTube thumbnail and the Instagram cover; on TikTok, upload it as the cover or pick the frame at <time> s.

  ![Short NN thumbnail](short-NN_<slug>/thumbnail.jpg)

  ### YouTube Shorts
  **Title**
  ```
  <title>
  ```
  **Description**
  ```
  <1-2 line description>

  🎁 Get the resources from this video + my free AI builder course: https://skool.com/leonvanzyl

  🚀 Go deeper inside Agentic Labs: AI coding courses, live Q&A, weekly challenges, and direct access to me: https://skool.com/agentic-labs

  #Tag1 #Tag2 #Tag3
  ```
  **Related video:** <full video title or URL, or "the full video, once it's on YouTube">

  ### TikTok
  **Caption**
  ```
  <hook line>
  <1-2 keyword lines>

  🎬 Watch the full video on YouTube: "<full video title>" (link in bio)

  #Tag1 #Tag2 #Tag3 #Tag4
  ```

  ### Instagram Reels
  **Caption**
  ```
  <hook line>

  <idea 1>

  <idea 2>

  🎬 Watch the full video on YouTube: "<full video title>" (link in bio)

  #Tag1 #Tag2 #Tag3 #Tag4
  ```

8c. THUMBNAIL (edit/short-NN_<slug>/thumbnail.jpg)
One frame from the finished short: the YouTube thumbnail, the Instagram cover and the TikTok cover. The candidates are chosen while the short is built, never by scanning it afterwards.
- Clean: the picture alone, with no captions, CTA box or cover title. The platforms put the title next to it, and a caption cut off mid-sentence reads as noise.
- What it shows: what the short is about, recognisable at a glance. The product's official logo, its real UI doing the thing, the number or headline the short is built on, a striking result (the game it built, the chart that jumped). The most eye-catching element the short has, not the most typical frame.
- Best is a split, where my head pops out above that element: face plus subject. Next best is a full visual with the element large. Not the outro, not a plain full cam (no subject), and not run 0's opening frames, which leave the top 620 px empty for the cover title.
- The landing state only: the hero fully on screen, sharp and in focus, the camera at rest. No motion blur, no card mid-entrance or half faded, no blurred neighbour in front, nothing cut off by the frame edge.
- My face, when it shows: eyes into the lens and a subtle expression (relaxed or closed mouth, no blink, no mid-syllable grimace).
- It must read at feed size (about 180 px wide): one dominant subject, high contrast, nothing that only works full screen. Keep the subject and my eyes inside the centre 1080x1350 (y 285-1635): Instagram's feed shows the centre 4:5 and its profile grid the centre 3:4.
- How:
  - While building: every graphics composition marks its eye-catching still moments (`thumb` windows, graphics.md). build_gfx.py clips them to where nothing moves.
  - finish.sh then renders only those frames, clean, in parallel while it concatenates. Each is placed in the longest word gap of its window, so the mouth is at rest.
  - LOOK at chk/<sk>_thumbs.png, which shows each frame at full and feed size with the Instagram crop marked, and pick one with `thumbnail.py <sk> --pick <t> NN slug`.
  - If none is strong, add moments with `thumbnail.py <sk> t1,t2` rather than settling.
- The file: 1080x1920 JPEG under 2 MB (YouTube's limit for custom thumbnails), in the short's delivery folder next to final.mp4.

9. QUALITY GATE AND REVISIONS
- No short reaches me without the fresh-eyes QC review (pipeline.md §6b): a NEW agent reviews every finished short by measurement, about a minute of scans plus the looking. Fix its must-fix and should-fix items; bring its taste items to me with the evidence. My review should find taste, not bugs.
- Re-check a must-fix before acting on it (a long-form "mouth click" was its own typing SFX), and re-scan every fixed spot on the new file.
- A revision lists every visible change per short with its time; when it touches several shorts, it ships with a "what changed" reel (`changes_reel.py`) so I check the fixes in a minute instead of re-watching them all.
