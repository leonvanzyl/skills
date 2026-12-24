# Editing spec (the quality contract)

This is the creative and technical spec for the pro edit. It carries the create-video-shorts spec over to long-form
YouTube: the same taste, style, camera language, sound design and fact checking, re-tuned for a 10-30 minute video
that people watch sitting down. Every number here was either tuned on real shorts output or measured on a real
long-form test edit. Follow all of it. Where the user's request says something different, the user wins.

Contents: [0 Principles](#0-principles) · [1 Foundation cut](#1-the-foundation-cut) · [2 Hook and body](#2-hook-and-body) ·
[3 Beats](#3-the-beats) · [4 Geometry](#4-geometry-169) · [5 Graphics](#5-graphics-style) · [6 Audio](#6-audio) ·
[7 Captions, chapters, publishing](#7-captions-chapters-publishing) · [8 Assembly](#8-assembly-in-resolve) · [9 Report](#9-report)

## 0. Principles
- **The recording carries a long-form video.** The viewer came for the speaker and the screen. Every enhancement must
  help them see what is being talked about, or (in the hook only) pull them in. If a beat only decorates, drop it.
- **Hook loud, body visual.** The hook may be as energetic as a short. The body keeps moving too: the viewer is
  constantly SHOWN what is being said - a zoom with a highlight, the real article or page, an explainer graphic, a
  logo, the speaker's own video - so theory never sits on a static slide. No music, no keyword pops (a lower third
  that names a sponsor, product or person, or opens a new major section, is fine) and no layout gymnastics after the hook: the energy comes from showing, not from decoration.
- **Real over invented.** Anything that happened (a release, a number, a quote, pricing, a benchmark, a docs
  statement) is shown as its real source: the real page, the real UI, the real numbers from the recording.
- **The fact check decides what is said and shown.** A wrong or outdated claim that cuts cleanly comes out of the clean
  cut before the programme map, and the user hears about it at once ("say if you'd rather keep it"). A claim he keeps, or
  a slip that can't be cut, stays in his voice: the graphic carries the correct label ("the graphic is the correction")
  or an ember Correction lower third. Never zoom on or mark a wrong claim. Check the demo's payoff too (a "per the current
  docs" answer was 3 days stale), and the sponsor's claims and limits (a figure no page backs is shown without the
  number; an Instagram-only automation cut "or a TikTok"). Chapter titles, graphics and the copy follow every
  correction. A growing number ("over 280 PRs") is fine on screen.
- **Animate the action, never label it.** No pills, chips or text rows restating the narration.
- **Nothing on V1 or A1 changes** except static punch-in transforms on camera items. Every addition is its own clip
  on its own named track, so the user can nudge, disable or delete any of it in Resolve.
- **Work autonomously** from the go-ahead to the assembled timeline. Make every judgement call yourself (which take,
  which beats, a figure that disagrees with its sources, a page behind a login), keep going, and log it in the
  report. Stop only if the timeline or its media can't be read. Count back any list the user gives (clips, steps,
  sections) before building: keep an item that looks redundant and say why (one dropped montage clip cost a recut).

## 1. The foundation cut
The pro edit sits on a clean foundation cut: every thought said once, in its best take, without fillers, stumbles
or noises (`references/foundation-cut.md`, `references/editorial-rules.md`).
- If the chosen timeline is already a clean cut (made by this skill, by davinci-resolve-video-edit - its name ends in
  "Clean Cut vN" - or cut by the user), **reuse it as it is**. Never re-cut what the user already approved; they may
  have added transitions, sounds or titles to it.
- Otherwise make the foundation cut first, then continue on the new "Clean Cut" timeline.

## 2. Hook and body
**hook_end** is the first sentence boundary where the content starts ("First, let's...", "So let's jump in",
"Let me show you..."), normally 20-45 s in, never past ~60 s. Snap it to the V1 cut there. If the editor put a
transition on that cut, hook_end is the cut in the middle of the transition.

**The hook (0 -> hook_end): short-form energy.**
- Something changes every 2-4 s. Rotate the tools: screen zooms with highlights, punch-ins on camera shots,
  full-visual graphics, and at most one or two splits (camera card with the head pop-out).
- Two beats in a row never share a layout or a tool. Every sentence of the hook gets a treatment.
- 3-6 keyword pops on the words that carry the promise (numbers, product names, the outcome). Never two in a row,
  never function words, never over a graphic that already shows the word.
- On a full-frame camera line that carries the promise or a turn, a word BEHIND the speaker (`behind` beat, section
  3) can replace the pop: at most one or two per video.
- No music and no riser by default (section 6, "The house sound"). When the user asks for hook music, it runs under
  the whole hook and the riser lands exactly on hook_end.
- Up to three whips (whoosh) in the hook.
- **No sponsor in the hook:** no sponsor branding or pricing in the hook or its roadmap. In a dedicated sponsored video the product doing the job is fine, but its logos wait for the disclosure line.

**The body (hook_end -> end): always showing something.** (The standard since the Harness Engineering edit, which
Leon called "energetic... things move... constantly showing examples and B-roll... phenomenal".)
- Every stretch gets the visual that helps most: a zoom with marks on the slide, code or UI being talked about; the
  REAL source (article, docs, X post, pricing page, repo) at every citation, with the cited line highlighted and shown
  in context - the page's own title and the whole cited paragraph, every line complete, never pushed in so far that
  lines are cut off (graphics.md, "Cited pages"); an
  explainer graphic wherever the speaker explains how something works (a system, a flow, a comparison, a number);
  official logos when products are named; the speaker's own YouTube watch page / thumbnail at every "I have a video on".
- Density, measured on that edit (16 min, mostly slides and theory): 34 zooms + 27 graphics + 4 CTA cards in a
  15-minute body - a new visual beat about every 14 s, and about 80% of the runtime covered by a zoom or a graphic.
  Aim for that on theory and slides: no static slide or plain talking head for more than ~30 s unless the plain
  shot is genuinely the best view (a personal story told to camera, a demo where the full screen is clearer).
- Explainers are the heart of it: the processes the speaker describes in words (here the software-factory swarm,
  task ingestion and allocation to agents, the harness levels, context budgets) become animated diagrams in the
  channel's style, cued word by word. One continuous "world" may span two graphics back to back (an invisible cut);
  otherwise the recording or a zoom sits between graphics.
- **On the speaker's own slides, read along:** a zoom follows the narration through the slide (a box on each card or
  row as it is named, a band on the line being read) and pulls back before the next V1 item continues the slide. It
  moves only on cue words, so 62 of them in 37 minutes read as calm, not busy.
- A section lower third at the start of every major talking point / chapter (section 3, `words`), so the viewer always
  knows where they are in a long tutorial - and nowhere else.
- No music. No keyword pops (section lower thirds are not pops). No splits. A whip (with its whoosh) only into or out of a full-visual resource, at
  most one every couple of minutes. Sound design follows the visual events, sparingly (section 6, "The house sound"):
  varied landings on animations, a highlight swish on a zoom's first mark, a soft whoosh on a graphic's camera moves.
- CTA cards whenever the speaker points to the community, a download or a link (section 3).
- **A sponsor read sits at a seam inside the promised structure** (Leon: "around about the 2-minute mark but it needs
  to make logical sense... after the hook, after the intro, and maybe after we've added a little bit of value"): the
  first section boundary after some value, with promised parts still owed (after levels 1-2 of 4), so the open loop
  carries viewers through the read and its "But first..." follows a finished thought. Say why in the report. The read
  itself goes in untouched (pipeline.md 7b).
- **Compress build-along stretches; don't decorate them** (retention data, adopted 2026-12-08; references/retention-log.md
  row B). On a long tutorial, the build-along chapters (setup, installs, the agent building the app, clicking through a
  console) held viewers far less well than the workflow/strategy chapters, and they already had MORE graphics and zooms,
  so more B-roll is not the fix. In those stretches:
  - cut harder in the foundation cut: repeated steps, a second walk-through of the same thing, the agent's waits, and setup
    narration that restates what's on screen. Keep each step's result and the one line that says why it matters;
  - put a designed time-skip (graphics.md) over every agent wait you cut;
  - keep the "why" on screen (a short explainer or lower-third line), not just the clicks;
  - tell the user in the report how many minutes of build-along remain, and suggest moving the workflow material earlier
    next time (a script note).

## 3. The beats
Every beat is an entry in `edit_plan.json` with a programme time range [t0, t1] snapped to frames. Cues sit on
words: a move starts 0.25 s before the word that names its target; a mark lands on the word.

**zoom - push into the screen recording (hook and body).** The workhorse.
- The camera starts at the V1 framing (k = 1), so the cut into the clip is invisible. It pushes in 0.6-0.9 s
  (power2.inOut), holds while the thing is discussed (a slow glide is fine), steps between targets (0.5-0.7 s), and
  pulls back to k = 1 before the clip ends when the next V1 item continues the same screen. It may end zoomed only
  when V1 cuts to a different shot anyway.
- **A zoom's t1 lands ON the V1 cut it ends at** (the cut frame, not the frame before): 11 zooms on the Ollama guide ended one
  frame early, and that last frame snapped to the full unzoomed screen, a one-frame pop the QC luma scan's "singles" test
  found. Check every zoom's end against the next cut.
- k stays gentle (Leon: "some of the zooms are just too extreme ... hard to see where I am on the app"): app UI
  <= 1.25 (1.30 for a small dialog), framed so the app's navigation / sidebar stays in view (a page without one keeps
  its focus); terminal and web B-roll 1.15-1.4; slides up to ~1.6. Drop a push with no mark: the marks say what he is
  doing. Balance zooms with the wide view on interactive UI ("a little bit over the top"), and put no box marks on chat
  windows. Never so far that text goes soft.
- Frame targets so they stay clear of the webcam: in every zoom and every screen-scene graphic the PiP is held still
  exactly where V1 has it. `look.py --zoom k,fx,fy` shows the view (magenta) and what the PiP will cover (red).
- Marks (at most one or two on screen at once, on the word, gone when the talk moves on). **A mark covers the WHOLE thing named** (Leon, 2026-12-04: "sometimes that blue highlight box doesn't actually highlight everything"): every line of a multi-line sentence, the whole button / field / paragraph - never one line of several, never cut mid-sentence. Review every mark on its frame before rendering (`mark_track.py`'s sheets, pipeline.md section 5). End a mark >= 0.35 s before the screen under it changes (its fade takes 0.3 s; boxes outlived their dropdowns):
  - `box`: an accent outline (azure, `config.MARK`) with a soft accent glow, for a control, button, menu item or
    value. Lands with a small settle.
  - `band`: a marker-pen sweep for a line of text, a row or a number being read. An accent wash on dark UI and a
    soft blue multiply tint on light pages, chosen automatically.
  - `spot`: dims everything else (45%) to isolate a region on a busy screen.
  - `underline`: a sweeping accent bar under a phrase in a paragraph.
- A beat never crosses a V1 title, generator or transition the editor added, and stays inside one scene and on one
  page: a V1 cut from a slide to a repo listing is still "screen", so look at the frame after every V1 cut inside a
  zoom and end the beat on the cut (or plan it on the new page).
- SFX: nothing on the moves. In the body only a zoom's FIRST mark sounds: a highlight swish when a band or underline
  sweeps, a soft ding when a box lands (dings at least 15 s apart; section 6), a `click` only where the recording
  shows a real press.

**punch - static punch-in on camera items (hook and body).** Full-frame camera shots only.
- A static zoom (1.10-1.20) on the V1 item itself, with the eyes on ~38% of the frame height and the face's x kept.
  It is a native Resolve transform, so it stays editable and graded with the shot.
- Hook: alternate framings on consecutive camera items (a jump cut becomes a punch-in). Body: only on emphasis
  lines (an opinion, a verdict, a punchline), never on two items in a row.
- No moves on the camera footage and no punch-ins inside an item (the spec's "no zooms on my footage" rule for
  moving pushes still holds; a clean cut to a tighter framing is allowed).

**gfx - full-visual graphics (HyperFrames).** Three layouts:
- `fv`: the whole frame (camera scenes, or when the screen is irrelevant).
- `fvp`: the whole frame except the webcam corner, which stays exactly as in V1 (screen scenes). Default for the
  body, so the speaker never disappears mid-tutorial.
- `split` (hook only): the graphic on the left, a camera card on the right with the speaker's head and shoulders
  popping out above the card's top edge.
- `fvc` (camera scenes): the whole frame with the camera in a corner window. With separate webcam + desktop
  recordings the window is the dynamic camera's (384 px square, 40 px margin, top-right unless the beat's
  `"dyncam_corner"` says otherwise): brief the graphic to keep that square clear. `fv` hides the camera.
- Resources: when the speaker cites or mentions something outside the recording (docs, a blog post, a repo, a
  paper, a tweet, a pricing page, an announcement), capture the real page and show it in the capture frame with the
  inner camera moving to the passage and a band on the sentence referenced. When the recording already shows the
  page, prefer a zoom on the recording.
- A named product: its official logo large and centred first, then the real UI doing the action. "Claude Code"
  means the Claude desktop app UI, never a terminal, unless the speaker is talking about the terminal.
- Length: the phrase it illustrates, typically 4-10 s. Frame 0 is the landing state (content visible, camera at
  rest), because it hard-cuts in.

**words - keyword pops and lower thirds: the "broadcast bar". LOCKED DESIGN (Leon's pick, 2026-11-23).**
One element, three uses: a **keyword pop** in the hook (the words that carry the promise, no label), a **section lower
third** at every new major talking point (the section's name, no label - rules below), and a **lower third** anywhere
(a sponsor, product or person named on screen, on-screen text a brief requires, or an ember correction, with a label).
Leon chose it ("B. Broadcast bar") from eight variants played over a real opening: "Can you update the skill to use
that lower third from now on... whatever it is, it needs to use this format". It is built from the "Leon YouTube" design
system (bundled in `references/design-system/`: graphite stage, Figtree, Geist Mono labels, azure #2F95FF primary, ember
#FF8A5B second, one accent per element):
- **the bar:** 7 x plate-height layout px, radius 4, in the accent, with a glow (blur ~18 px, accent at 80%); it grows
  up from its foot over 0.32 s (power3.out), first. With `"pulse_at"` (beat-relative s) its glow brightens to ~34 px
  and back over 0.5 s on the word it names (the sponsor's name as it is spoken);
- **the plate:** 9 px right of the bar, graphite glass (stage-800 rgb(24,25,28) at 90%: an alpha overlay can't blur
  what is under it), square left edge, radius 20 on the right, a white hairline at 9% and a top highlight at 7%, no
  drop shadow; 124 px tall with a label, 96 without; padding 34 left, 48 right. It wipes open from the bar (a right-edge
  clip) 0.18 s in, over 0.5 s (power3.inOut);
- **the words:** Figtree 600 white, 54 layout px, tracking -0.025em; the optional `"label"` UNDER them in Geist Mono 500
  uppercase, 18 px, 0.14em tracking, text-muted #7E818A, any "·" in the accent ("Sponsor · by Codenotary"). Each line
  slides in 24 px from the left and fades up over 0.45 s (power3.out), 0.36 s and 0.44 s in;
- **out:** the plate wipes back into the bar over 0.32 s (power3.in), then the bar drops to its foot (0.22 s), gone on
  the beat's last frame. Beats under 2.2 s run every move faster (down to half the times above).
- **where:** no `xy` = bottom-left, the bar at x 64, centre y 932. Under a panel (a CARD layout), `"xy": [<panel's left
  edge>, 932], "align": "left"`, so the bar lines up with the panel; `xy` without `align` is the unit's centre. Always
  clear of the face, the webcam window and any graphic text.
- **timing:** start t0 ~0.3 s before the word: the words are readable ~0.4 s after t0. A lower third holds for the
  phrase (3-4 s for a sponsor name); a hook pop for its few words.
- **sponsors:** the sponsor's name as a labelled lower third on the disclosure line, every time (Leon expects it). A
  sponsor's link and code are lower thirds too, not CTA cards: the link on the disclosure, "Code: LEON" while he types
  it at checkout, "Link in the description" on the CTA lines.
- **SFX:** a soft pop as the bar lands and a highlight swish as the plate wipes open (`events/<id>.json`).

**Section lower thirds: one at every new major talking point. STANDARD (Leon, 2026-11-25).** First asked for in the Nod
review ("show that lower-third pop-up when we move into a new section ... just when we move into the major talking points
and sections"), then made the rule: "I really like the pop-up whenever we move into a new chapter ... show that pop-up on
any new major talking point or section ... used relatively sparingly, like you did in this video. It's only whenever we
move into the next major talking point or chapter."
- **where:** the start of every chapter after the hook / intro (chapter 01 gets none - the hook opens it). Every
  published (description) chapter gets one except the sponsor and the wrap-up: two planned as sub-points opened untitled. The chapters
  ARE the major talking points, so plan them at that grain: Nod had 20 chapters in 17:28 -> 19 section lower thirds,
  about one a minute, the closest two 15 s apart. Never for a sub-point, a step inside a section or a topic only touched
  on; at most one extra inside a long chapter, where the speaker starts a major step and names it (Nod: "Set up Telegram"
  inside "Connect Telegram and WhatsApp"). A "section" under ~15 s is not a major talking point: merge the chapter.
- **text: the section's name ONLY - no `label`.** Leon, 2026-11-25: "you've got a subtitle called 'Chapter 1', 'Chapter
  2' ... That should not be there. We only need the main title, the main text". So the plate is the 96 px one-line
  version; no "Chapter NN", no group or step line. 1-5 plain words in sentence case: rewrite a YouTube chapter title that
  is long or written for search ("Nod vs OpenClaw, Hermes Agent, GrokBot and Dots" -> "Nod vs. the other agents",
  "ChatGPT subscription vs API key" -> "Choose your AI provider", "First tasks: email and calendar" -> "Your first chat").
  Azure accent (ember is for corrections).
- **timing:** t0 = the chapter's start + 0.2 s (a chapter starts on the section's first word, at a V1 cut), held 3.2 s.
  End it >= 0.1 s before a CTA card lands in the same bottom-left spot (shorten it, or start the card later), and keep
  >= 3 s between it and any other `words` beat.
- **over other layers:** fine over a zoom or a graphic (PE Overlays sits above them): brief the graphics agents that a
  graphic starting on a chapter keeps x 64-1000, y 870-1000 (layout px) free of text for its first 3.5 s, and look at a
  frame of each. Under a FULL camera or a CARD it sits at its bottom-left home; `dyncam_plan.py targets` adds every
  bottom-left `words` beat, so the camera draft never parks the window bottom-left under one.
- **derive them from the plan's chapters** in the plan generator (one loop over `chapters`, a dict title -> short text),
  never hand-timed, so a recut or a re-timed chapter carries its lower third; after `publish.py`, check that every
  chapter after the first has exactly one.

`overlay.py` draws it; `examples/lower-thirds/` holds the eight variants it was chosen from.
Rejected: the graphite-glass chip with an accent line drawn under the words (2026-10-13 to 2026-11-23, replaced by
this), yellow Instrument Serif italic with a black stroke ("not professional for a tech channel"), and a white chip with
a clay highlighter ("not sure it matches the channel brand"). The CTA card below is a different element and unchanged.

**cta - the community card (body).** The long-form version of the shorts' comment box, in the channel's design
system: a graphite glass card (stage-800 at ~96%, white hairline and top highlight, radius 28, the long panel shadow)
at the bottom left, the avatar in a circle, a Geist Mono uppercase label (muted), the URL typed in Figtree 600 white
with an azure caret starting on the word that names the place, then an azure button (with a soft glow) that darkens
to azure-ink on the press. 4-6 s. Pop on landing, key ticks while typing, click on the
press. Use the user's real URLs (skool.com/leonvanzyl for the free community, skool.com/agentic-labs for Agentic
Labs) unless the video names another. Type 0.4-0.6 s after the card lands (a `type_at` on a late word showed an
empty card for seconds) and hold the card until the typing and the press finish (one left mid-URL). The circle always
holds an avatar or a logo: an empty one looks unfinished. No card for something already on screen: when he says
"install it with npx cubefarm" over the README, zoom on the real line.

**behind - a word behind the speaker (`tb..`, "PE Text Behind"). APPROVED (Leon, skydive 2026-12-21: "Love the text
effects").** A huge word rises behind the person in a full-frame camera shot: the room dims ~30%, the letters rise one by
one behind the head (Figtree 900, white; the payoff word in azure; a soft glow and the person's shadow on it), the person
stays in front on an RVM matte. It can swap on the spoken word ("We keep hearing about the PROBLEMS with AI... something
POSITIVE": the old word lifts away 0.2 s before the new one rises). Rules:
- **Sparingly: 0-2 per video**, on a core moment - the hook / intro's opinion lines, a big turn - never as decoration.
  It replaces the keyword pop for that line (never both), and no other overlay plays while the word is up (end a lower
  third before it lands: the GPT-6.1 Terra label ended at 40.9 s for SPEED at 41.1 s).
- **Full-frame camera shots only** (FULL in the camera plan, or a full-frame camera item), the word = a word being said,
  rising ~0.1 s before it, gone 0.3 s before the next camera move or cut.
- **Placement:** across the head's height; the head may hide a letter or two (the viewer hears the word), never the middle
  of a short word - put a short word beside the head so only its last letter tucks behind ("SPEED", box
  [0.015, 0.10, 0.478, 0.45]). Nothing in FRONT of the speaker is matted (a mic arm): keep the word clear of it.
- A soft swipe per word (the house palette), written by the tool.

**censor - what must not be seen (`x..`, "PE Censor").** Scanned for across the whole programme while planning
(SKILL.md step 4). When in doubt, blur it and say so in the report. Besides messages and account numbers:
- emails and accounts in UI chrome: account cards, Share dialogs, model pickers, tab titles, Chrome's "Save password?"
  popup, a project picker's ID column; the server host in Chrome's hover link preview (self-hosted app demos);
- secrets (a `claude setup-token` token, an OAuth client secret, a localhost `?k=` session key): blur them AND tell the
  user at once to rotate them - the raw recording keeps them;
- whatever reveals staging ("main is the broken version you're recording with"), other sponsors' or clients' projects
  in a picker, another window or chat session in a flash or a timelapse;
- sponsor rules: other vendors' products, the app's own upgrade or discount banners, third-party model names, credit
  totals the sponsor hasn't confirmed, live pricing that contradicts the offer (show only the sponsor's exact words).
  Run the sponsor's product for real and show its honest moments; leave misfires out and tell the user.

## 4. Geometry (16:9)
Layout px are 1920x1080; renders are made at the timeline's resolution (x2 on UHD).
- **Webcam PiP:** wherever the recording has it (`scenes.py` finds it per source file). Held still in every zoom
  and `fvp` graphic by pasting the same frame's pixels back, so it never jumps on a cut.
- **Separate webcam + desktop recordings: the dynamic camera** (`dynamic-camera.md`). FULL / CARD (756x936 at
  1100,72 beside a 1000x562.5 content panel at 64,258) / SMALL (384 px square, 40 px margin, radius 22) / HIDDEN, eased
  morphs at cuts, top-right by default (YouTube's bottom strip holds the controls, captions and watermark; AI tools keep
  the prompt and newest output at the bottom), another corner only where the content needs it.
- **Capture frame** (radius 32, white, shadowed, on its washed, blurred clone): fv x 160, y 72, 1600x936;
  fvp x 64, y 72, 1440x936; split x 64, y 90, 1112x900. The frame never moves; the footage pans inside it.
- **Split:** squircle card x 1236, y 318, 760x842, radius 120, bleeding off the right and bottom edges. The whole
  face fits inside the card with the hair ~96 px above its top edge; the matte and the card come from the same
  frames. The world keeps its content in x 64-1176 and fades out from x 1180 over 120 px.
- **Content bounds:** fvp content stays left of x 1504 while the PiP is top right. Nothing important within 48 px
  of any edge.
- **Keyword pops** centre (960, 905). **CTA card** x 64, y 836, 900x176.

## 5. Graphics style
**The channel's own design system** ("Leon YouTube", bundled in `references/design-system/` - read its
`readme.md` and tokens before designing anything new): his slides are a product keynote on a graphite stage, and the
B-roll is that deck come alive. The engine's default `theme: 'stage'` paints it (`references/graphics.md`); the old
bright white world (`theme: 'paper'`) was rejected for this channel ("it needs to be done right", 2026-10-13).
- Ground: the stage - stage-800 #18191C fading to stage-950 #0B0C0E under a soft overhead spotlight, two faint light
  beams, the animated horizon WAVE of dots glowing in the accent (Stage.jsx `paintWave`, time-driven), a vignette.
- Surfaces: `glass` panels for explanations and diagrams (stage-800 at 62% + 24 px backdrop blur, white hairline,
  inset top highlight, shadow 0 50 120 -40 black 85%; one `highlight` per scene = accent hairline + bloom); white
  `window`/`paper` for real product UI, chats, files, issues, repos and captures (window radius 22, card 24, the
  dark window/card shadows). No glass inside glass, no paper inside glass.
- Type: Figtree 600 (display 140 -0.035em, headline 96 -0.03em, statements 54 -0.025em), Figtree 500 accent
  subtitle (46), body 30 in text-secondary #A3A6AD, Geist Mono uppercase labels (22, 0.14em, muted #7E818A, parts
  joined by a middle dot), code in Geist Mono with the code token colours. Nothing under 22 px on the stage; pills
  on paper may go to 14. Tabular numerals.
- Colour: one accent per scene - azure #2F95FF (default) or ember #FF8A5B (costs, security, warnings, refusals);
  mint #4FD6A0 for passes and checks; iris only on icon tiles. Winners white or accent, losers text-secondary.
  Status on paper as pills (azure/mint/ember wash + ink). No clay, no pure red, no Poppins.
- **AI agents are always real logos** (Leon, 2026-12-04): anything that represents an AI agent - an agent, a swarm, workers, scouts, reviewers - is the official Claude Code or Codex mark (the OpenAI mark if Codex reads less well), never a generic bubble, robot or icon.
- Personality: the design system's glossy 3D icon tiles (`tile_html`: azure code, iris bolt, mint eyes/check, ember
  bars) and real product logos on paper chips or glass tiles.
- **3D is detailed, lit and animated: real Three.js scenes from the kit** (the user's rule, 2026-12-07; approved as the
  standard on 2026-12-08: "The 3D objects look incredible... a sort of level up from the skill we had before"; never Blender).
  Use it wherever a physical thing or a place explains the point: hardware, a desk setup, a room, an office, a shop, a device.
  The standard 2D B-roll stays fine for everything else. Every 3D object or place in a graphic (how-to: graphics.md "3D
  scenes", `references/3d-kit.md`, `examples/3d/`):
  - **Model detail:** real sub-parts and bevels, not boxes. A gaming PC has a tempered-glass side, a motherboard, a GPU, RAM and
    fans inside, with RGB that cycles. A GPU looks like a current RTX card (shroud, fans, backplate, power connector). A keyboard
    has individual keycaps, a mouse has buttons and a wheel, a mug has a handle and a rim, a chair has a five-star base and gas
    lift, a plant has many leaves in a real pot. Stylized is fine; low-poly toy shapes are not ("way too trivial").
  - **Light, shine and shadow:**
    - a turning studio environment, a warm key + cool rim, bevelled edges that catch highlights, real glass and sheen;
    - soft shadow maps + ambient occlusion on a shadow-catcher floor: never a drawn ellipse, polygon or dark blob ("the
      shadows look terrible");
    - bloom on lights only, and glow on accents only, never behind text or logos.
  - **Something always animates:** screens play real footage, fans spin, RGB cycles, LEDs blink, people move, the camera
    glides and moves on the cue words, eased (landings `bezier(.16,1,.3,1)`, camera `bezier(.65,0,.35,1)`), then holds.
  - **On the graphite stage:** the canvas is transparent over the HTML stage. 2D UI, logos and labels sit on top as
    HyperFrames cards, near-frontal.
  - **People are Clay characters** (the house style, Leon's pick on 2026-12-08; graphics.md "3D scenes"): stylized, never
    near-realistic (realistic CC0 faces "look really weird"). They are proportioned, dressed and animated (idle, typing,
    walking, gesturing).
  - **Physically right** (review 2):
    - nothing clips into a table or a wall: papers landing on a desk "clipping through the table" at 13:09;
    - nobody walks through furniture or other people (13:15);
    - arms are never stretched or crossed; hands rest where a person would put them.
    The per-frame `check3d` prints 0 before any full render.
- **Illustrations are 3D, never flat** (the user's rule, 2026-11-28: "keep these illustrations interesting. Instead of
  creating a flat thing with circles and squares ... create a top-down 3D version of it"). Any place or physical setup in an
  explainer (a restaurant, office, shop, warehouse, server room, desk setup, home, street) is a Three.js cut-away diorama on
  the kit: real floor, cut-away walls with lit windows, real furniture, real shadows, plants and stylized people (the Ollama
  guide's office + server room and The Oak and Barrel). Tell the story on top of it: the parts that matter light up in the
  accent, with 2D badges pinned on them. Abstract ideas (flows, pipelines, comparisons) stay glass diagrams with tiles, logos
  and real UI; that's the approved style. `scripts/iso.py` is legacy (its flat look was rejected).
- Layout: the webcam lane stays clear (content left of x 1504 in `fvp`); text on the bare stage ends above y≈780
  (the wave's crest glows lower) - anything lower sits on glass or paper. Everything fits inside its card at full
  size, pills and badges included: a "Scheduled" pill that hung over the edge of a fixed-width card was the user's
  note on the Hermes guide. Widen the card or wrap the text; never let it overflow.
- Elements that belong together line up: a logo sits on its own quote or card (in the card's header), never floating
  350 px away from it.
- Camera: glide (sine.inOut, scale change <= 0.04), step (0.5 s power3.inOut, 0.25 s before the word), push
  (1.2-2 s power2.inOut, up to ~1.6x), pull (1-2 s), at most one whip per graphic (0.45 s out power3.in, 0.6 s in
  power3.out). While a product window is the subject only its inner camera moves (1.15-1.4x, 0.4-0.7 s).
- Depth of field: the card being read is sharp; neighbours blur up to 14 px and dim 30% as the camera pushes; an old
  hero drops to a 9 px blur at 40%. Never blur a word the viewer needs to read.
- Motion blur on every move: graphics render at 4x the timeline rate with per-frame directional blur and blend 3 of
  every 4 frames; zooms use a 4-sample 270-degree shutter. A blurred frame at rest is a bug.
- Sparse scenes: one dominant subject, at most one supporting cue, smooth eased motion, never frantic.

## 6. Audio
Real recorded sounds from the royalty-free SFX library (the skill's `assets/sfx`, built by `sfx_library.py`,
licences in its manifest; `sfxlib.py` rotates the recommended picks and lands each sound on its onset or, for
whooshes and risers, its peak), synthesized stand-ins only when the library is missing. Clean, modern and premium,
never cartoony. Levels are baked into the files, because Resolve's scripting API cannot set clip volume. The user
found synthesized SFX "bland and generic" (2026-10-13).
- **The house sound: Leon's defaults, in every approved plan since the Nod guide (2026-11).** Fewer, lower, varied
  sounds. Put these keys in the plan; the rest of this section is the engine baseline they override:
  - `"music": {"off": true}`, `"riser": false`: no hook music unless he asks ("I do not want you to add hook music at
    all"); offer it, never assume it;
  - `sfx_rules`: `exclude_types` ding, chime, sting, whoosh, whoosh_soft, click, notification, glitch ("no bells or dings
    ... pops and swipes are fine"); `pop_max` 2, `pop_gap` 2.0, `min_sep` 0.8, `density` [5, 15], `first_per_src`
    ["ding"], `family_gap` {accent 15, highlight 2}: about 5 sounds a minute;
  - `sfx_levels` pop -16, highlight -18, key / tick / move -20, swipe / tap -19; `sfx_hook_bonus` 0 ("slightly below
    what you would usually do");
  - `sfx_prefer` low samples only (highlight: paper_swish, marker_underline; pop: ui_pop, bubble_pop, plop; typing:
    key_mech_b, key_mech_a; whoosh: air_short, wind_sweep, deep_low, air_full): marker strokes and laptop keys sit near 10 kHz;
  - `sfx_vary` true (`sfx_vary_types` pop, highlight, move, swipe, tap), `hook_pop_max` 1, `hook_pop_gap` 2.0: each
    sound its own variant, one pop per hook graphic ("reusing the same pop noises ... blatantly obvious");
  - `landing_palette` [pop, swipe, tap] with `landing_gap` 2.5, and `sfx_moves` true: a soft low whoosh mid-move on every
    push / step / pull / whip inside a graphic, never on glides ("I would expect a subtle woosh with that animation").
    Minimal means few and varied, not silent on motion.
- **Voice:** the timeline's own A1, untouched, with the user's own voice chain (EQ, voice isolation, de-esser,
  dynamics) on its track - it comes with a duplicated timeline and must be put back on a rebuilt one (section 8).
  Levels below are measured against the RAW voice (`voice48.wav`): its robust peak (the 99th percentile of 100 ms
  peaks), its speaking loudness and its hook loudness. The master sets the processed voice back to that reference.
- **SFX**, one per meaningful visible event: a real click on presses, key ticks on typing (single-key samples, one
  per character), a soft pop when a card lands, a success chime on an answer or confirmation, a marker swish when a
  highlight band or underline sweeps (zoom marks, graphic reveals, the lower third's plate wiping open), a soft bell ding
  when a box mark lands, a soft whoosh peaking on the cut into each full-visual graphic (not between two graphics of
  one continuous world), a whoosh on the whip midpoint, and a tasteful hit (sting) on hook_end. A highlight or ding
  never stacks within 0.15 s of another event. Nothing on zooms' camera moves, punch-ins or glides (a graphic's push /
  step / pull / whip gets a soft whoosh with `sfx_moves`).
  `auto_sfx: false` in the plan turns the derived events off.
- **No dings, bells or chimes (since 2026-10-20).** After the OpenCode 2.0 edit Leon wrote "The dings / bells / high
  pitches is a bit much. Swooshes, swipes, pops are fine." `LONGFORM_RULES` now has `exclude_types=('ding', 'chime')`:
  box marks land silently, success moments have no chime - hook included. Pops, clicks, key ticks, highlight swishes,
  whooshes, the riser and the hit stay. A plan brings them back with `"sfx_rules": {"exclude_types": []}`. (The rules
  below still describe how dings/chimes are paced when a plan turns them back on.)
- **How often (the body).** Leon's pick in an A/B/C test (2026-10-16), after a viewer wrote "the new sound effects get
  annoying fast - ding, scribble, ding, ding, ding". Texture sounds (pops, clicks, keys, soft whooshes) may be
  frequent; accents (ding, chime, hit) are rare and mean something. `sfxlib.select` with LONGFORM_RULES: only the first
  ding and the first scribble of a zoom or graphic; at most 5 pops per animation, 0.6 s apart (every animation keeps
  its sounds: the variant that cut them to 2-3 "overcorrected"); dings / chimes at least 15 s apart; scribbles 4 s
  apart; never two sounds within 0.35 s; at most 7 sounds in any 15 s. About 10.5 sounds a minute in the body
  (Harness Engineering had 12.6, with 35 dings and 31 scribbles). The hook, CTA cards and keyword pops keep every
  sound. Plan `sfx_rules` overrides any of it.
- **How loud.** By LOUDNESS (the loudest 400 ms, K-weighted) against the voice's speaking loudness, never by peak: at
  the same peak a bell or the marker scribble sounds 6-10 dB louder than a click, which had put chimes almost level
  with the voice. Targets in LU under the voice as heard (`sfxlib.LONGFORM_TARGET`, plan `sfx_levels`): hit and chime
  -10, ding and soft whoosh -11, pop and whoosh -12, scribble -14 (its hiss tamed, about -4 dB above 7 kHz), click and
  keys -16; the hook +3 LU (`sfx_hook_bonus`; the music masks it). The files carry these levels exactly: the master
  (section 6, "Final loudness") never sends the layers through Resolve's bus, so `sfx_bus_lift` stays 0. (It was 4.5
  when the mix went through a bus compressor that lifted the quiet layers; `master.py build` still honours a plan
  that sets it.)
- **Riser:** the library's riser (cut right after its peak) or a 2.6 s synthesized swell, landing exactly on
  hook_end, -12 dB. The one sound allowed to rise
  into a cut.
- **Music - the hook only, and only when the user asks for it:** a track he supplies (`music.file`, with `file_offset` where
  its lift should start) or the synthesized bed (`music.py`: lofi, chillhop, ambient, synthwave, house; Leon called the
  chillhop one "very boring", so ask him for a track first). **Never an AI music model:** none is installed, and nothing in
  this skill may download or run one (Leon, 2026-12-24). Soft intro, the lift lands at the end of the hook's first sentence (`drop`),
  15 LU under the hook's voice (`under_voice_lu`), ducked ~5 dB more under speech, and it **fades out over 2-3 s
  starting at hook_end**. Nothing after that: long-form viewers tire of a bed under a tutorial. The one exception: a
  silent timelapse of several seconds gets a steady low groove (~5 LU under the speech, its own track) even with music
  off - Leon asked for "a cool little beat" under them.
- **Final loudness - the master and the final file** (pipeline.md section 9). The deliverable is
  `$M/final/<YouTube title> vN.mp4` - named after the video's YouTube title (`scripts/final_name.py`; the user: "YouTube
  likes it when the file names match the title of the video"; a version suffix is fine) - made outside Resolve's mixer:
  - the user's own tracks rendered by Resolve through their chain and bus (the base stem), set back to the raw
    voice's speaking loudness; the pro edit's tracks rebuilt from their files at unity, so the balance is exactly
    the one designed above;
  - a true-peak limiter (4x oversampled, 1.5 ms look-ahead, 80 ms release) driven to **-14.0 LUFS integrated**
    with a -1.5 dBTP ceiling, so the AAC encode still lands **under -1 dBTP**; on last-call it worked more than
    0.5 dB only 6.6% of the time, 5.2 dB at most;
  - the timeline's picture rendered with the user's own export preset, Resolve's "YouTube - 2160p" (4K, H.264 High,
    ~11 Mb/s at 4K60, ~2 GB for 25 minutes), its video stream copied, audio AAC 384 kb/s. Not a higher bitrate: the
    97 Mb/s, 18 GB first delivery took "an incredibly long time to upload";
  - measured on the DECODED final file: -14 +-0.3 LUFS, true peak <= -1 dBTP (any AAC overshoot gets a 0.5 s dip
    and a re-mux), sync 0 samples, every SFX type within +-0.5 LU of its target, hook and body loudness, the
    quietest and loudest 30 s.
  Never hand over loudness as "normalise in Deliver": on last-call Deliver's normalisation left the upload "very
  soft", and Resolve's AI Audio Assistant mangled the game music.

## 7. Captions, chapters, publishing
- **Captions** are not burned in. `publish.py` writes `captions.srt` from the final word timings (fillers and noise
  tags removed, at most two lines of 42 characters, at most 6 s per cue) for YouTube Studio.
- **Chapters, two grains:**
  - The plan's `chapters` give a blue timeline marker and a section lower third at every major talking point (about
    one a minute, section 3).
  - The description's timestamps (`publish.chapters`) cover only the MAIN talking points. Merge the sub-points under
    their section, and start each one on one of the plan's chapter times. That's about one every 2.5-3 minutes: 8-11
    for a 25-minute tutorial. The user, on the Hermes guide's 23: "too many ... the labels need to only cover the
    main talking points and chapters".
  - YouTube's rules apply to both: the first at 0:00, at least three, each at least 10 s long.
  - Titles are specific and searchable ("Opus 5.5 results", not "Part 3").
  - **Chapters are the viewers' menu** (retention data, adopted 2026-12-08; references/retention-log.md row A). On a
    long tutorial, every rise in the retention curve was viewers jumping to a published chapter's start: they skip to the topic they came for. So:
    - name each chapter after the concrete thing a viewer wants ("AGENTS.md and VISION.md", "Software factories"), never
      a generic "Setup" or "Part 2";
    - make each published chapter's first 10-15 s work for someone who just landed there. The section lower third
      (section 3), plus a quick orienting visual of what this chapter does or delivers (the end result, or the one-line
      'why'), before the details;
    - if the recording's chapter opening only makes sense with the previous chapter ("so now that we've done that..."),
      start the published chapter on the first self-contained sentence, and note it for the user.
- **PUBLISH.md** holds the title, the description and the tags (the user's format, 2026-11-28). `publish.py` builds
  it from the plan's `publish` block after the edit is final, from what the edit actually says.
  - **Title:** 60 characters or fewer, the main search term first (the tool, model or topic people type into
    search), no claim the video doesn't back up, no emojis or hashtags.
  - **Description**, in this order:
    1. The sponsor's call to action, when the video has a sponsor (`publish.sponsor`). Copy the link and code
       verbatim from the brief or from Channel Plan's saved affiliate links; never shorten or invent them. For
       example: `🔥 Host Hermes Agent on Hostinger: https://hostinger.com/leonhermes - use code LEON for an extra 10% off`.
    2. The SEO description (`publish.description`): two or three natural, keyword-rich sentences (about 300
       characters) on what the viewer learns. Put the researched primary keyword in the first sentence, and keep it
       accurate against the fact check.
    3. These two lines, exactly as written and in this order, each followed by a blank line:
       🚀 My exclusive AI engineering courses, live Q&As, workshops & deep dives: https://skool.com/agentic-labs
       🎁 Free RAMP course + all the resources from my videos: https://skool.com/leonvanzyl
    4. The video's own links (`publish.links`): the product's site, repo and docs, one per line.
    5. "Chapters:" and the main-point timestamps.
  - **Tags** (`publish.tags`): researched, not guessed. Run `scripts/keyword_research.py "<main subject>" "<seed>" ...`
    (YouTube's own search autocomplete; vidIQ if it's connected) and review the list by hand. Keep the primary
    keyword and its spellings, the how-to and tutorial phrasings people type, the products, integrations and sponsor
    the video really covers, and the category. Drop homonyms, other languages and anything the video doesn't serve.
    Write them as one comma-separated line of at most 435 characters (the channel's upload defaults fill YouTube's 500).
- **A sponsor segment delivered on its own** (a 60-90 s midroll for another video): its publishing copy is the sponsor
  block for the host video's description (the sponsor's links and offer), not a title or tags; its chapters are
  section markers only.

## 8. Assembly in Resolve
- The pro edit is a **duplicate of the clean cut** named "<clean cut base name> - Pro Edit vN", so everything the
  editor put on it (transitions, sounds, titles, grades, and the voice chain, track faders and clip volumes) is
  kept. The clean cut itself is never modified.
- When a restructure forces a rebuilt timeline (a recut built from source ranges), tell the user before building
  that it won't carry their voice effects, track levels or clip volumes, and run the voice-chain check (pipeline.md
  9a) once it exists: if their timeline's voice is PROCESSED and the new one RAW, they copy their chain onto its A1
  before anything is levelled or delivered.
- New tracks go above whatever exists: "PE Graphics" (zoom and graphic clips), "PE Overlays" (alpha: keyword pops,
  CTA cards), "PE Censor" (alpha blur over private details, always topmost, only when the plan has a censor beat),
  "PE SFX", "PE Music", "PE Riser" (stereo).
- Clips are placed at exact frames; punch-ins are transforms on V1 items; chapters and a "Listen: hook -> content"
  marker go on the timeline. Verify the build (`references/resolve-assembly.md`) before reporting.

## 8b. Quality gate and revisions (since the Ollama + Qwen 4 guide, v4)
- **No version reaches the user without the fresh-eyes QC review** (references/qc-review.md): a new agent, measurement-led,
  about 30 minutes per 20 minutes of video. Fix its must-fix and should-fix items; take its taste items to the user with
  evidence. The user's review should find taste, not bugs (Leon: v4 "looks really cool").
- **Every revision ships with a "what changed" reel** (`<title> vN - what changed.mp4`): each visible change with its timestamp
  and a one-line label, so the user checks the fixes in ~2 minutes instead of re-watching the video.
- **Revisions rebuild only the changed sections** (pipeline.md 8b), with the output proven identical outside them.
- **Designed time-skips** where the edit skips a wait (graphics.md): ~1 s on the cut with the voice running and the work
  completing on screen. Never a silent fast-forward.
- **Brightness:** large white surfaces in our graphics are off-white and ease in. White pages in the recording are flagged to
  the user (graphics.md "Brightness rule").
- **Every instant change in a graphic switches at 0.02n + 0.010** (graphics.md "Timing on the output grid"); `ghost_audit.py`
  checks it.

## 9. Report
`report.md` next to the renders:
- Inputs: the timeline, the clean cut used (or made), sources and scenes (camera vs screen, the PiP window).
- The hook: hook_end and why, every beat in it with its cue words.
- The body: every beat with its time, what it shows, the sources used, and why it earns its place.
- Graphics: one line per composition (what it shows, real sources, camera moves, whips).
- Audio: the music (style, mood, key, tempo, seed, drop, level, fade), the riser, every SFX with its time and level.
- **The final file** first in the audio part: its path, resolution and bitrate, integrated loudness, true peak, LRA,
  sync, the voice-chain verdict, the voice gain, each SFX type's offset from its target, hook / body loudness, the
  quietest and loudest 30 s, any AAC overshoot dipped, and every `fit` flag (what Resolve's own mix does differently
  - so Resolve playback won't match the file). All of it is in `levels/master_report.json`.
- Fact check: each figure the speaker says, with 2+ sources, and any disagreement.
- The Resolve build: timeline name, tracks, clip counts, verification results, anything the user must do (upload
  the final file, not a new export from Resolve; delete the archived duplicate timelines if they like).
- Disk: what the project uses (the cleanup dry run's total) and that the cleanup runs once the user says the video
  is uploaded (pipeline.md section 10) - it removes every render, the final file too.
- Every judgement call.
- For a revision: what changed (with the reel's path), what the QC review found and how each item was resolved, the audio
  repairs that live only in the master, and what was left for the user to decide.
