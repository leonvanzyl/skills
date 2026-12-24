# Graphics: the HyperFrames world engine

Every split or full-visual run is one standalone HyperFrames composition, `gfx/<sk>_r<i>.html`.

It is generated from a compact Python config by `scripts/build_gfx.py <sk>`, which imports `scripts/gfx_<sk>.py`. Each page contains the shared `gfx/engine.js`, which implements the spec's style, camera, depth of field and motion blur, plus one `window.CFG` object. The worked example for a whole short is `SKILL/examples/gfx_s1.py`. Copy its patterns.

Contents: [Build helpers](#build-helpers) · [CFG](#cfg) · [Cards](#cards) · [Camera moves](#camera-moves) · [Depth of field](#depth-of-field) · [Captures](#real-captures-full-visual) · [What to show](#what-to-show-leons-reviews) · [Layout and story](#layout-and-story-rules) · [3D](#3d-scenes-the-standard-for-anything-physical-raised-to-the-pro-edit-bar-leon-2026-12-22) · [Shine](#shine-glow-and-motion-on-2d-cards) · [Output grid](#timing-on-the-output-grid-measured) · [Split rules](#split-rules) · [SFX](#sfx-events) · [Agents](#graphics-agents-briefs-and-conventions) · [Check](#checking)

## Theme: the channel's design system (default)
`theme: 'stage'` (the default; `'paper'` restores the old bright white world, only on request) paints Leon's "Leon YouTube"
design system, the one his slides use: the graphite stage with soft light from above, two faint beams, a vignette and
the horizon wave of azure dots (`wave: {level: 'low'|'middle'|'high', k: 1}` or `False`; a split's wave peeks over the
camera card, a full visual's runs under the caption band). `accent: 'azure'` (default) or `'ember'` (limits, costs, warnings).
- Card kinds: `glass` (diagrams, statements, lists; `highlight: True` = accent hairline + bloom, one per scene), `window` /
  `paper` / `media` / `capture` (white, for product UI, chats, files and real pages), `tile`, `phone`, `logo`, `plain`.
- CSS classes: `.display .h1 .h2 .sub .body .caption .label (.accent/.white) .mono .ink .ink2 .pill (.mint/.ember/.neutral)
  .hair .band .caret`; tokens `var(--azure)`, `var(--accent)`, `var(--text-secondary)`, `var(--ink)` ... Figtree 600 and Geist Mono
  are loaded from `gfx/assets/`. Nothing under 30 px.
- `tile_html(color, glyph, size, tilt, svg=None)`: his glossy icon tiles (azure / iris / ember / mint; glyphs code, arrow,
  check, shield, sparkle, bolt, bars, eyes, or your own white `<svg>`).
- Text on the bare stage is white; text on paper is ink. Dark product UI sits in a white window frame or on glass.
- The 9:16 code to copy first: THIS skill's `examples/harness-engineering/` (five shorts Leon called "spot on"):
  `gfx_a.py` (real pages and posts banded on the word, real app footage from the raw recordings with logo chips and an
  inner camera), `gfx_b.py` (concept diagrams at true scale, real CLI / docs, the keyframe library), `gfx_c.py` (one
  continuous world across a whole short). The long-form reference edit in the davinci-resolve-pro-edit skill,
  `examples/harness-engineering/`, has more of the same patterns in 16:9: re-lay them out for 9:16.
- **Footage layering:** HyperFrames `<video>` elements are root children ABOVE the world viewport (z-index 3). So anything
  drawn over live footage (a highlight band, a logo chip) must be a root-level layer above it (z-index 4/5), and a band
  that should ride moving footage needs a layer that copies the video's transform and clip every frame (`vov()` in
  `gfx_a.py`). In a split, mask the footage by hand to the world's fade (y 900 -> 1060) so it never shows in the caption band.
- **One continuous world for a multi-run concept** (a factory, a pipeline, a loop): write the world as one pure function
  of the short's own time F (run `T0` + t) and let every composition render its window of it (`gfx_c.py` `world()`), so
  the story carries across the cuts, even across a full-cam run in between.
- **Heavy pages:** a full-resolution clip plus its blurred backdrop clone can run Chrome out of memory. Give the backdrop
  its own 640 px wide copy; render with `NODE_OPTIONS=--max-old-space-size=16384`.
- **Render a standalone composition** with `hyperframes render -c <file>.html` (`snapshot` only reads `index.html`): look
  through 10 fps drafts and sheets, `still3d.cjs` for single frames. The engine drives everything from one GSAP proxy
  tween (`tl.fromTo(state, {t:0}, {t:dur})`): a tween setter runs on every seek, an `onUpdate` callback may not.

## Build helpers (`scripts/build_gfx_common.py`)
- **`words(sk, ri)`:** returns `(run, words)`. Word times are relative to the run start, taken from `cut.json`.
- **`W(words, 'text', n=1)`:** the start time of the n-th occurrence of a word, with punctuation stripped. Use it for every cue, e.g. a step starts at `W(ws, 'opus') - 0.25`.
- **`page(rid, cfg, extra_html='', extra_css='', videos=(), backdrop=None, extra_js='')`:** writes the composition.
  - `videos=[(card_id, 'assets/clip.mp4', fw, fh)]` gives a card live footage. Video must be a root child in HyperFrames; the engine positions it and clips it to the card every frame.
  - `backdrop=('img'|'video', src, fw, fh)` adds the washed clone behind a capture.
- **`capture_card(id, fw, fh, x=540, y=720, inner0=…, inner=[…], img=…)`:** the spec's fixed capture frame: x 24, y 200, 1032×1040, radius 36, when the world camera rests at (540, 720, s=1) in `fv` mode.
- **`LOGO_HTML`:** `<img src="assets/claude-logo.svg">`. Copy the product's official logo into `gfx/assets/` in `prep_assets.py`, and swap the file per product.
- **`D`:** asset dimensions, merged from `gfx/asset_dims.json` and every `gfx/asset_dims_<tag>.json`. Parallel graphics subagents each write their own file, so they never race. Modules are `scripts/gfx_<tag>.py`; `build_gfx.py <tag>` builds one, and with no tag it builds them all.

## CFG
```python
cfg = dict(
  id='s1_r3', dur=r['dur'],            # duration = the run exactly
  mode='fv' | 'split',                  # split: content in y 40-900, world fades out from 900 over 160 px (built in)
  anchor=[540, 720],                    # default: split [540,470], fv [540,720] - where the camera point lands on screen
  cam0=dict(x=540, y=720, s=1),         # frame-0 camera = the landing state (sharp, at rest)
  cards=[...], moves=[...], heroes=[...],
  pushRef=1.0,                          # camera scale that counts as "not pushed" (neighbour blur grows as s exceeds it)
  reveals=[dict(el='hlb2', t=2.1, dur=0.5, type='scaleX'|'fade'|'pop'|'fadeout')],
  typings=[dict(el='cmd', t0=0.3, cps=14, text='claude update', caret=True)],   # typed text with the accent caret
  sfx=[dict(t=1.35, type='whoosh'|'click'|'pop'|'chime'|'key')],                 # run-relative; audio.py mixes them
)
```
`extra_js` can define `window.CFG_RENDER = function(t, cam){...}`. It is called every frame after the engine renders; use it for custom, time-driven UI such as the moving menu highlight in `gfx_s1.py`. Keep it a pure function of `t`.

## Cards
```python
dict(id='bench', kind='media'|'doc'|'tile'|'phone'|'capture'|'logo'|'plain',
     x=540, y=1300, w=1040, h=438,         # world px, centre-based
     img='assets/x.png' | html='<div>…</div>',
     radius=None,                          # default per kind: media 3% of w, doc 40, tile 72, phone 84, capture 36
     bg='#fff', land=dict(t=0.3, dur=0.55), exit=dict(t=5, dur=0.35),
     fw=..., fh=..., inner0=dict(fx, fy, k), inner=[dict(t, dur, fx, fy, k, ease)],  # footage camera INSIDE the card
     overlay='<div …>',                    # html in footage px: moves with the inner camera (e.g. a highlight on a UI row)
     backdrop={'tIn': -1},                 # washed clone behind this capture (tIn/tOut fade)
     noDof=True, forceSharp=True)
```
- **Shadows:** every non-logo card gets the spec's three-layer shadow automatically.
- **Landing:** a landing uses power3.out: scale 0.92 → 1, +70 px → 0, fade in. Add a `pop` SFX at `land.t`. A heavy object lands with `thud` (a low hit), never with a UI pop. Nothing lands at frame 0, and the HERO is already on screen at frame 0: the cut lands on it. Landing the hero at 0.05 s leaves empty frames after the cut. Only supporting cards (logo tiles, a message arriving) land later.
- **Highlight bands on screenshots:** blend modes are isolated per card. Put the band `div` (class `band`: an azure wash) under the screenshot inside the same card `html`, and give the `<img>` `mix-blend-mode:multiply`; reveal it with a `scaleX` reveal on the word (audio.py adds the marker swish). On an overlay layer, `overlayBlend: 'multiply'` does the same. See the `bench` card in `gfx_s1.py`.
- **Highlights on dark UI:** a multiply band vanishes on a dark app. Instead, pre-render the real text re-inked dark on the azure wash as an overlay revealed by a left-to-right wipe, or use an azure outline with a soft azure glow, with a hole over bright elements.
- **Blend modes are isolated** inside a card with a filter or opacity: the band goes under the multiply screenshot INSIDE
  the same card. A highlight over moving footage lives in the footage's layer (`vov()`), or it slides off the content.
- **Large white surfaces** (a PDF, a doc page filling the frame) are a soft off-white, ~92% brightness and a touch warm
  (multiply by ~(0.93, 0.92, 0.90)), and ease in over ~0.5 s: a hard cut from the graphite stage to pure white strains the
  eye on a phone in the dark. Paper chips, small cards and captured pages in the capture frame stay as they are; a white
  web page in footage is flagged in the report, not dimmed silently.

## Camera moves
`moves` is a list of `dict(t, dur, kind, to=dict(x, y, s), ease=None)`. Geometric scale interpolation is built in.

| kind | use | default ease | spec timing |
|---|---|---|---|
| `glide` | slow drift while holding | sine.inOut | scale change ≤ 0.04 |
| `step` | to the next item | power3.inOut | 0.5 s, starting 0.25 s before the word that names it |
| `push` | onto the card being talked about | power2.inOut | 1.2–2 s, up to about 1.6× |
| `pull` | back out to reveal the bigger picture | power2.inOut | 1–2 s |
| `whip` | `dict(t, kind='whip', to=…, via=…)` | power3.in / power3.out | 0.45 s out, 0.6 s in, at most one per run and three per short |

Add a `whoosh` SFX at the whip midpoint, which is `t + 0.45`.

While a product window is the subject, keep the world camera still and move only its `inner` camera (1.15–1.4×, 0.4–0.7 s, power2.inOut).

## Depth of field
`heroes=[dict(t, id)]` names the card being read from each time `t`. The engine handles:
- **Push blur:** as the camera pushes, neighbours blur up to 14 px and dim 30%.
- **Old hero:** the previous hero goes to a 9 px blur at 40% opacity.
- **All sharp:** `id='none'` switches depth of field off, e.g. when a pull-back should show every card sharp.
- **Readability:** never blur a word the viewer needs to read.

## Motion blur
Built in: the viewport and each footage layer are blurred along their screen velocity every frame (σ = 0.29 × speed × 0.75/60, capped at 24 px). `render_full.sh` renders at 240 fps, then `tmix=frames=3,fps=60`. A frame at rest is sharp; if it isn't, something is still moving.

## Real captures (full visual)
Anything that happened (a release, a number, pricing, benchmarks, your own usage stats) is shown as the real page or the real UI:
- **Pages:** 2x screenshots by the research subagent.
- **Your UI:** stills or synced clips of your screen recording, cut by `prep_assets.py`.

The frame never moves; the footage pans and zooms inside it with `inner` keyframes (`fx`, `fy` = footage px at the frame centre; `k` = CSS px per footage px). The engine clamps `inner` so the view never leaves the footage. Crops must avoid the webcam window. Dark UI is fine inside the white frame.
- **Clips:** cut frame-exactly at 60 fps with dense keyframes (`-g 12`); `page()` re-times every `<video>` onto the render's
  capture grid by itself (`grid_clip`, below). A wide chat column at 4K leaves its text ~21 px: frame the line the viewer
  must read at 30 px or more and let the rest crop at the frame edge.
- **Web or terminal B-roll recorded for the short:** 2x stills with Puppeteer's `page.screenshot()` at device scale 2 (a
  bare CDP capture gives CSS px), one `userDataDir` per parallel Chrome, Chrome JPEGs converted explicitly (BT.601 full
  range). A real terminal session without touching the desktop: record the CLI in a ConPTY pseudo-terminal (pywinpty,
  `~/.venvs/broll`) logging every byte with timestamps, strip the agent's own `CLAUDE*` env vars, then replay it into
  xterm.js (DOM renderer, so zoomed text stays sharp) with Windows Terminal's CascadiaMono and Campbell colours. A typed
  "/" lists the user's recent commands: start the shot after the autocomplete narrows.
- **Faithful rebuilds** where the real moment wasn't recorded or is mostly censored (a first-run screen, an OAuth dialog):
  build it inside the real app's chrome (crops of his frames or the vendor's own screenshots for palette and font), rows
  measured off a real frame, fictional handles, letter avatars, no faces, masked values; run the real product on the
  fictional input where you can, so every number is real. A clean rebuild beats seconds of blur.

## What to show (Leon's reviews)
- **The real thing beats a stylised one.** Open on the product's real recording. Sped-up footage shows the app wide in 2-3
  calm moments, never "jumping all over the place... very cropped". The video's own demo footage and the script's own
  B-roll notes make the best graphics.
- **Leon's own products** when a line lists what agents can build (PulseBooks, cognaitiv.ai, CodeDen, Last Call), not
  mock-ups. Coding tools on screen are Claude Code, Codex, OpenCode and Cursor, never Gemini.
- **Brands only when the speaker names them** in this video; never another video's sponsor. Read every capture's small
  print against the brief (a pricing row once carried a claim the sponsor forbids); crop out other sponsors, account
  cards, emails, and every readable name on a site he criticises.
- **Logos:** the product's own mark, never a repo mascot or banner (ask when research finds only those); logos side by
  side are OPTICALLY equal (OpenAI's file carries wide margins); each logo sits on the card it labels.
- **A cited quote shows its whole lines:** the page's title strip plus the cited paragraph cropped from the same capture
  and stacked (PIL), the sentence banded, body text >= 30 px; if it won't fit, show less of the page, never cut a line.
- **Physical things and places are 3D** (below), never flat circles and rectangles ("really crappy"). A dark UI cut from
  footage carries black rectangles: redraw it in the canvas style.

## Layout and story rules
- **Different things look different:** two places (a VPS and this PC) are a rack in a cloud zone and a desk with a
  monitor, never two identical cards; make ownership explicit ("Your agent" badges, vendors' marks on their cloud).
- **No empty placeholder slots** in the first frames (dark cards waiting for videos, an empty grid): each card lands into
  open stage on its word. A spinner is a thin ring with one line of text.
- **Follow the story:** the user's error before its cause; in the hook, raw tool output becomes a clean simplified card.
  Name a concept frame ("the agent harness") on screen as he says it, as a tab joined to the frame.
- **Nudges and hand-offs:** an element nudged for a gesture returns, or everything aimed at it includes the nudge (check a
  still of every "slots in" moment for equal gaps). The same element across a cut never jumps in size or place: match-move
  it, or give the incoming composition a deliberate entrance. Text crossfades are staggered (out, then in); no text is cut
  at the frame edge during a push. Connector lines end on their objects every frame and retract before either end leaves.
- **Sheen and glow:** a card's sheen keeps running until the card is covered or leaves (one that stops early reads as a
  glitch); light the accents, never the content (no glow behind text or logos). A scene change inside a composition is a
  blur-out (~12 px, ~0.2 s) or a camera move, never a hard cut.
- **True scale:** budgets and sizes read best as true-scale bars (one cell = 1K tokens), true numbers drawn, the captions
  keeping his words.

## 3D scenes: the standard for anything physical (raised to the pro-edit bar, Leon 2026-12-22)
Leon on the long-form edits: "really good at doing B-roll work with advanced 3D", "a sort of level up"; on shorts whose B-roll was
flat footage and glass cards: redo them to that bar. So a short PLANS its 3D, it doesn't leave it to chance:
- **About half of a short's graphic runs are lit, animated Three.js scenes** (three to five per short), the rest the real thing
  (his recording, real pages, real UI). Say which is which in the brief, with the object, the action and the word it lands on.
- **Where 3D earns its place:** the hook (his real footage running on a 3D monitor in a room, the camera pushing in or out); a
  mechanism told as a physical act (screenshots = an instant camera whose prints pile up; a hard task = a weight others help
  lift); a product or character from the video as a real object (its logo as a solid, the thing he built stepping out of the
  screen); people as Clay figures doing what he describes. Real footage still carries every "look at this" line.
- **One world per short:** the same room, objects and character return, and a mechanism told over several runs is one scene
  whose clocks carry across the cuts. A recurring model (a product's mark, his creation) is built ONCE by one agent in
  `gfx/assets/<project>3d/` with stills and an API note, and the others import it. Start that agent before the cut is final:
  models don't depend on timings.
- **What makes it look expensive:** bevels that catch a highlight line, clearcoat and a slowly turning studio environment, a warm
  key + cool rim, VSM + GTAO contact shadows, a soft halo behind the hero, bloom on emissives only, real sub-parts, and something
  always moving (steam, fans, screens, a glide). Text and UI stay 2D cards above the canvas; screens show real frames.
- **Direction:** the subject fills the frame; the camera starts 0.25 s before the word, moves decisively (10-20 deg or a clear push
  in ~1 s) and holds; an action has anticipation, contact and settle; a character the speaker names acts on his words.
The kit, the portrait framing, the Clay people and the physical checks are in `references/3d-kit.md`; the runnable example is
`examples/3d/`. Never Blender. A 3D page renders only after `check3d.cjs` prints 0 problems (render_full.sh enforces it); one 3D render
at a time on the machine (it takes every slot by itself). A 3D object inside a 2D composition can be a transparent still
(`still3d.cjs --alpha`), with a variant (lit / unlit) cross-faded on the cue.

## Shine, glow and motion on 2D cards
- **Cards pop:** a lit gradient face (lighter top-left), a crisp 1-2 px border, a big soft shadow plus a small tight one, a 1 px
  inner top highlight and an azure halo (mint when done). A plain dark card disappears on the stage.
- **Sheen:** a diagonal highlight band crosses glossy cards, chips and logos as they land, and keeps running until the card is
  covered or leaves. A card standing on glass gets a faint mirrored copy (opacity ~0.35 over ~80 px).
- **Lines:** three stacked strokes (wide halo, tight halo, bright core) with a leading spark while drawing; both ends are computed from
  their objects every frame, and the line retracts before either leaves.
- **Reveals:** blur-in (12-14 px -> 0, 16-40 px travel, ~0.4 s, `cubic-bezier(.16,1,.3,1)`), a card flip (~0.36 s, with a back face); a
  scene change inside a composition is a ~0.2 s blur-out or a camera move, never a hard cut.
- **UI planes tilting in depth** use CSS 3D (perspective 2000-2500 px, text stays DOM text; `opacity` or `filter` on the container
  flattens it). Three.js is for objects.

## Designed time-skips
A wait he skips (an app loading, an agent working, an image generating) is neither a hard jump nor a silent fast-forward: ~1 s in
which the app's own progress completes over the real footage (steps ticking, the percentage climbing), a small glass pill running to
the TRUE elapsed time or speed, then a soft push and blur onto the real after-frame.

## Cited pages: excerpts, not crops
A quoted page is an excerpt card: its own title strip plus the whole cited paragraph, stacked from the same capture, the sentence
banded, every line complete at 30 px or more, the source's logo and domain in the header. If it won't fit, show less of the page.

## Timing on the output grid (measured)
`render_full.sh` captures at 240 fps and the tmix blends the captures at **n/60 - 4.2 ms, n/60, n/60 + 4.2 ms** into
output frame n; the capture at n/60 + 8.3 ms is dropped (measured with switch boxes at 0.7 ms steps). Anything that changes
INSTANTLY shows as a 1/3 + 2/3 double image unless it switches in (n/60 + 4.2, n/60 + 12.5] ms:
- **Counters, typing, toggles, canvas screens:** step on `tq = Math.floor(t * 60 + 0.5) / 60` (k3d `qt(t)`; switches at
  n/60 + 8.3 ms), with tabular figures in a fixed-width right-aligned box so the unit never moves. The engine's `typings`
  already do. A hand-keyed switch goes at n/60 + 0.008.
- **`<video>` clips:** a 60 fps clip as cut shows the previous source frame in one of the three captures: 119 of 120
  frames ghosted in the test. `page()` converts every clip it gets (`grid_clip`: 60 -> 240 fps, advanced 1/240 s; cached
  as `<name>.g240.mp4`): 0 ghosted, every output frame = its source frame. `GFX_CLIP_GRID=0` turns it off.
- **Check:** `$PY scripts/ghost_audit.py gfx/out60/<id>.mp4` on every composition with counters, typing or footage
  (`ghost_sheet.py` crops each hit; a ghost frame sits exactly 1/3 or 2/3 between its neighbours).

## Split rules
- **Frame 0 of run 0** (the hook) is also the cover frame: keep all content below y 620. For example, put the product logo at y ≈ 700–820, then step to the hero card with the card landing so its bottom edge sits at y 880–900.
- **Content** stays in y 40–900.
- **Captions** sit at y 941–1114, and the camera card with the head pop-out starts at 1200. `compose.py` draws both; the graphic stays clear of them.

## SFX events
Put `sfx` on each CFG, run-relative. `audio.py` reads `gfx/sfx_events.json`, which `build_gfx.py` writes, and places each one:
- **Whooshes:** only on whips.
- **UI sounds:** only for visible real presses, typing and landings.
- **Camera moves:** nothing on steps, pushes, glides or layout cuts.

## Thumbnail moments
The short's thumbnail is picked from moments the compositions mark while they're built (editing-spec.md 8c), so nothing has to scan the finished short. Put `thumb` on the CFG, run-relative: a window `[a, b]` where the composition's most eye-catching state is on screen (the official logo large, the real UI doing the thing, the number or result the short is built on), or a single time. `build_gfx.py` writes them to `gfx/thumbs.json` and clips each window to where nothing moves: camera moves (glides excepted), focus hand-offs (0.5 s), inner-camera moves, landings, exits and reveals, plus the CFG's `busy3d` windows (3D camera moves the engine can't see). A window that is all movement is dropped with a message. On a split, `thumbnail.py` takes the frame from the longest word gap inside the window, so the mouth is at rest. Mark one or two per composition that has something worth a thumbnail, none on the rest.

## Graphics agents: briefs and conventions
The brief (`examples/GFX_BRIEF_template.md`) and every agent follow these:
- **Own files only:** each agent has a tag with its own `prep_assets_<tag>.py`, `gfx/asset_dims_<tag>.json` (merged by
  build_gfx_common) and `gfx_<tag>.py`, plus `gfx/assets/<tag>_*` and its own 3D scene module; `build_gfx.py <tag>` locks
  the shared events files. A shared brief plus a short per-agent prompt ran 31 compositions on 3 agents with no collisions.
- **Size:** draw big; first drafts drew too small on an empty stage. Nothing under 30 px.
- **One world across agents:** shared UI looks copied from ONE approved module; one fictional world (a repo
  `acme/taskflow` with fixed issue numbers); a recurring device (a roadmap) is one module owned by one agent, imported by
  the others, and its first appearance shows every station legible.
- **Facts** are relayed by message as they land; check a "made-up" heading against the capture's text before asking for a
  fix. When the user retires a view or an asset, grep EVERY gfx module for it.
- **Lean pages:** bundle only the CSS a page uses, with local fonts (a 745 KB stylesheet stalled the lint for minutes).
- **3D:** with many 3D compositions, split agents by subject (one owns the place, one the hardware, one the people); each
  writes its own kit modules and asks the owner before touching theirs.
- **Never composite while a graphic re-renders:** a segment decoded while its `out60` file is rewritten picks up the old
  or a partial render; compose only after every `render_full.sh` has printed `done` (`compose.py --segments` counts frames).

## Checking
Before any full render, check each composition:
- a 10 fps draft
- a contact sheet (`scripts/draftsheet.py <rid> 8`; `sheet3d.py` draws the safe area, captions and camera card on stills)
- one full-resolution frame of anything with text (`ffmpeg -ss <t-0.5> -i gfx/out60/<id>.mp4 -ss 0.5 -frames:v 1 x.png`:
  output seeking; an input-only seek can land a frame early)
- the layout audit over EVERY composition (`node scripts/audit_gfx.cjs audit s1_r0 s1_r2 ... --step 0.25`; `shot <id> <t>`
  for a still of each finding): text past its box or glass underlay, chips out of their card, text on text, type under 30
  px, text in the caption band / camera card, text above y 620 on a cover frame. Sheets alone missed two overflows the
  user then found in a finished video.
- 3D pages: `check3d.cjs` at 0 problems and a still at the middle of every move (references/3d-kit.md)
- after the full render: `ghost_audit.py` on anything with counters, typing or footage, and the right edge (columns
  1072-1079 against 1064-1071: HyperFrames' MP4 path once left a black strip there; the PNG path is clean)

Look for:
- the frame-0 landing state (the hero already on screen)
- any text the viewer must read at 30 px or more (captured UI included)
- content inside its bounds
- nothing important blurred at rest
- the bottom edge in 880–900 (split) or 1200–1240 (full visual)
- each cue landing on its word
