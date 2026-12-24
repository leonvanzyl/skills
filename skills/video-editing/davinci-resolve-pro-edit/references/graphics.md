# Graphics: the HyperFrames world engine (16:9)

Every `gfx` beat is one standalone HyperFrames composition, `gfx/<id>.html`, generated from a compact Python config
by `scripts/build_gfx.py`, which imports `scripts/gfx_<name>.py` modules from the work dir. Each page holds the shared
`gfx/engine.js` (the shorts engine generalised to 16:9: world camera, depth of field, motion blur, captures) and one
`window.CFG`. The worked example is `SKILL/examples/gfx_example.py` (two beats from a real edit). The full reference
edit, 27 graphics in the brand theme that Leon called spot on, is `SKILL/examples/harness-engineering/` (`gfx_a.py`,
`gfx_b.py`; its README indexes the patterns: a continuous world over two beats, concept diagrams built word by word,
real sources). Copy their patterns.

## Theme: the channel's design system (default)
Every page is themed `stage` unless its CFG says `theme='paper'` (the old white world - rejected for Leon's channel).
The theme is his "Leon YouTube" design system (bundled in `references/design-system/`; editing-spec section 5):
- **Painted for you** behind the world: the graphite stage gradient + spotlight, two light beams, the animated horizon
  wave of dots in the accent (`cfg.wave = dict(level='low'|'middle'|'high', k=1.0)` or `False`), the vignette.
- **Card kinds:** `glass` (frosted stage-800, hairline, panel shadow, white text; `highlight=True` = accent hairline +
  bloom, once per scene), `window` (white product window, radius 22, window shadow), `paper` (white card, radius 24),
  `media` (screenshots), `capture` (real pages: white window on a dark washed, blurred clone), `plain`/`logo`.
- **CSS:** `.display .h1 .h2 .sub .body .caption .label(.accent/.white) .mono(.code-k/.code-s/.code-n/.code-c) .ink
  .ink2 .pill(.mint/.ember/.neutral) .hair .accent .secondary .muted`, and the tokens as CSS variables (`--azure`,
  `--ember`, `--mint`, `--iris`, `--accent`, `--text-secondary`, `--text-muted`, `--hairline`, `--ink`, `--ink-2`,
  `--azure-wash`, ...). Fonts: Figtree (variable) and Geist Mono (variable), bundled in `assets/fonts`.
- **Accent:** `cfg.accent = 'azure'` (default) or `'ember'`.
- **Icon tiles:** `tile_html(color, glyph, size=116, tilt=-8)` - the glossy 3D tiles of his slides (azure|iris|ember|
  mint; glyphs code, arrow, check, shield, sparkle, bolt, bars, eyes, or your own white `svg`).
- Highlights: on paper/captures a band in `--azure-wash` under multiply; on glass/dark UI `rgba(47,149,255,.22)` with
  the accent line; boxes in accent with `box-shadow: 0 0 24px rgba(47,149,255,.45)`.

Contents: [Theme](#theme-the-channels-design-system-default) · [Helpers](#build-helpers) · [CFG](#cfg) · [Cards](#cards) · [Camera](#camera-moves) · [Depth of field](#depth-of-field) · [Captures](#real-captures) · [Cited pages](#cited-pages-excerpts-not-crops) · [Layout and story](#layout-and-story-rules-from-leons-reviews) · [Illustrations (3D)](#illustrations-isometric-3d-scriptsisopy) · [Splits](#split-beats) · [SFX](#sfx-events) · [Agents](#graphics-agents-briefs-and-conventions) · [Render and check](#render-and-check)

## Build helpers (`scripts/build_gfx_common.py`)
- **`words(bid)`** returns `(beat, words)`: the beat with its `dur`, and its words with times relative to the beat
  start, from `program.json`.
- **`W(words, 'text', n=1)`**: the start of the n-th occurrence of a word (punctuation stripped). Use it for every
  cue, e.g. a step starts at `W(ws, 'opus') - 0.25`.
- **`page(bid, cfg, extra_html='', extra_css='', videos=(), backdrop=None, extra_js='')`** writes the composition.
  - `videos=[(card_id, 'assets/clip.mp4', fw, fh)]` gives a card live footage (made with `assets.py clip`). Videos
    must be root children in HyperFrames; the engine positions and clips them to the card every frame.
  - `backdrop=('img'|'video', src, fw, fh)` adds the washed, blurred clone behind a capture.
- **`capture_card(id, fw, fh, mode='fv'|'fvp'|'split', inner0=..., inner=[...], img=...)`**: the fixed capture frame
  for the layout (spec section 4) when the camera rests at the anchor.
- **`logo_html(src)`**: an `<img>` for an official logo copied into `gfx/assets/`.
- **`D`**: `gfx/asset_dims.json`, the pixel size of every asset `assets.py` made.

Assets come from two places:
- **The recording** (the real UI and numbers the speaker shows): `python scripts/assets.py still <t> x,y,w,h name.png`
  for a programme-time still, `still src:<file>@<seconds> ...` for any source moment (e.g. the result shown later in
  the video), `clip <bid> x,y,w,h name.mp4` for footage synced to the beat. Crops avoid the PiP window.
- **The research subagent** (pages, logos, pricing tables, docs): 2x PNG captures in `captures/`, copied into
  `gfx/assets/` and added to `asset_dims.json` with `assets.save_dims`.

## CFG
```python
cfg = dict(
  id='g01', dur=b['dur'],                # duration = the beat exactly
  mode='fv' | 'fvp' | 'split',           # anchors: fv (960,540), fvp (784,540), split (620,540); split masks the world right of x 1180
  anchor=[x, y],                         # optional override: where the camera point lands on screen
  cam0=dict(x=784, y=540, s=1),          # frame-0 camera = the landing state (sharp, at rest)
  cards=[...], moves=[...], heroes=[...],
  pushRef=1.0,                           # camera scale that counts as "not pushed"
  reveals=[dict(el='hlA', t=2.1, dur=0.5, type='scaleX'|'fade'|'pop'|'fadeout')],
  typings=[dict(el='cmd', t0=0.3, cps=14, text='claude update', caret=True)],
  sfx=[dict(t=1.35, type='whoosh'|'click'|'pop'|'chime'|'key')],     # beat-relative; audio.py places them
)
```
`extra_js` may define `window.CFG_RENDER = function(t, cam){...}`, called every frame after the engine renders, for
custom time-driven UI (a moving menu highlight, a counter). Keep it a pure function of `t`.

## Cards
```python
dict(id='bench', kind='media'|'doc'|'tile'|'phone'|'capture'|'logo'|'plain',
     x=784, y=540, w=1000, h=420,           # world px, centre-based (world = screen at the rest camera)
     img='assets/x.png' | html='<div>...</div>',
     radius=None,                           # default per kind: media 3% of w, doc 40, tile 72, phone 84, capture 32
     bg='#fff', land=dict(t=0.3, dur=0.55), exit=dict(t=5, dur=0.35),
     fw=..., fh=..., inner0=dict(fx, fy, k), inner=[dict(t, dur, fx, fy, k, ease)],   # camera INSIDE the card
     overlay='<div ...>',                   # html in footage px that moves with the inner camera
     backdrop={'tIn': -1}, noDof=True, forceSharp=True)
```
- Every non-logo card gets the spec's three-layer shadow.
- A landing is power3.out: scale 0.92 -> 1, +70 px -> 0, fade in. Add a `pop` SFX at `land.t`. Nothing lands at
  frame 0 - frame 0 already shows the content, because the clip hard-cuts in over V1.
- **Highlight bands on screenshots:**
  - Light page in a card's `html`: put the band `div` under the `<img>` and give the image `mix-blend-mode:multiply`.
  - Light page in a capture (`img` + `inner` camera): put the band in the card's `overlay` (footage px, it moves
    with the inner camera) and set `overlayBlend='multiply'` on the card - a blend mode on the band itself does
    nothing, because the overlay layer is its own stacking context. Band colour `#F6D3C2`. See `r01` in the example.
  - Dark UI (most apps in dark mode): a translucent clay `div` (`rgba(217,119,87,.30)`, radius 8,
    `transform:scaleX(0)`) ABOVE the image, revealed with `scaleX`. See the `sess` card in the example.

## Camera moves
`moves` is a list of `dict(t, dur, kind, to=dict(x, y, s), ease=None)`; scale interpolates geometrically.

| kind | use | default ease | timing |
|---|---|---|---|
| `glide` | slow drift while holding | sine.inOut | scale change <= 0.04 |
| `step` | to the next item | power3.inOut | 0.5 s, 0.25 s before the word that names it |
| `push` | onto the card being talked about | power2.inOut | 1.2-2 s, up to ~1.6x |
| `pull` | back out to show the bigger picture | power2.inOut | 1-2 s |
| `whip` | `dict(t, kind='whip', to=..., via=...)` | power3.in / power3.out | 0.45 s out, 0.6 s in; one per graphic |

Add a `whoosh` SFX at the whip midpoint (`t + 0.45`). While a product window is the subject, keep the world camera
still and move only its `inner` camera (1.15-1.4x, 0.4-0.7 s, power2.inOut).

## Depth of field
`heroes=[dict(t, id)]` names the card being read from time `t`. As the camera pushes, other cards blur up to 14 px
and dim 30%; the previous hero goes to a 9 px blur at 40%; `id='none'` keeps everything sharp (a pull-back that
shows the whole set). Never blur a word the viewer needs to read.

## Motion blur
Built in: the viewport and each footage layer blur along their screen velocity every frame
(sigma = 0.29 x speed x 0.75/60, capped at 24 px). `render_gfx.sh full` renders at 4x the timeline rate and blends
3 of every 4 frames (tmix). A frame at rest is sharp; if it isn't, something is still moving.

## Real captures
Anything that happened is shown as the real page or the real UI:
- **Pages:** `npx --yes hyperframes capture <url> -o captures/<name> --skip-assets --skip-vision` (the research
  subagent) writes `screenshots/full-page.png` (1920 wide, the whole page) and `extracted/visible-text.txt` (for the
  fact check). Copy the full page into `gfx/assets/` and let the inner camera scroll to the passage; find its y by
  scaling the page down with a y ruler.
- **UI:** stills or synced clips of the recording (`assets.py`).
- **Other footage** (a separate B-roll or phone recording): cut it with ffmpeg to the beat's exact length, on the output
  grid (below), into a `videos=[...]` card; `assets.py clip` only follows V1. Phone screen recordings are VFR (a still
  screen sends no frames for up to 0.5 s): map events by each frame's real timestamp (an `-ss`/`setpts` retime landed taps
  0.18 s early) and paint out the screen-record pill. Show it as one shared phone object (screen ~434x940, 12 px bezel,
  radius 64), with the world camera pushing 1.6-2x onto the bubble being read.
- **Web or terminal B-roll recorded for the edit:** take 4K stills with Puppeteer's `page.screenshot()` at device scale 2.
  A bare CDP `captureScreenshot` or screencast gives CSS px, which is 1080p. Use one `userDataDir` per parallel Chrome.
  Chrome JPEGs are BT.601 full range, so convert them explicitly. A typed "/" lists the user's recent commands, so start
  the shot after the autocomplete narrows.
- **Real terminal B-roll without touching the desktop:**
  - Record: a ConPTY recorder (pywinpty, `~/.venvs/broll`) runs the CLI in a pseudo-terminal, logs every byte with
    timestamps, and types from a control file. Strip the agent's own `CLAUDE*` env vars, so the recorded session is top-level.
  - Render: replay it into xterm.js (DOM renderer, so zoomed text stays sharp) at 1920x1080 x2, with Windows Terminal's
    CascadiaMono and Campbell colours.
  - Claude Code's plugin panes sit beside the chat only with `"tui": "fullscreen"` (`--settings <file>`).
The capture frame never moves; the footage pans and zooms inside it with `inner` keyframes (`fx`, `fy` = footage px
at the frame centre; `k` = layout px per footage px). The engine clamps `inner` so the view never leaves the
footage. Dark UI is fine inside the white frame.

**What to show** (Leon's review notes):
- **The real thing beats a stylised one.** Open on the product's real recording ("open with what CodeDen actually looks
  like"). A static dashboard reads as working when shown as a gentle timelapse (~32x, blended sub-samples, slow push).
  Sped-up footage shows the app wide, in 2-3 calm moments, never "jumping all over the place... very cropped".
- **Theory recorded over a script:** the video's own demo footage (window cards with bands) is the best B-roll. The
  script's own B-roll notes and answer keys, read off the recording, make the best graphics.
- **Leon's own products:** when a line lists what agents can build (sites, SaaS, games), show his products (PulseBooks,
  cognaitiv.ai, CodeDen, Last Call), not mock-ups. Coding tools on screen are Claude Code, Codex, OpenCode and Cursor,
  never Gemini ("not that popular for coding").
- **Brands only when the speaker names them.** A vendor he doesn't mention stays generic. Never show another video's
  sponsor: a swarm labelled with a past sponsor had to be renamed before release.
- **Small print:** read every capture's small print against the brief's do's and don'ts (a pricing row carried a latency
  claim the sponsor forbids). Crop out other sponsors' lines, account cards and emails. Where the speaker criticises a
  site, crop out every readable person's or publisher's name.
- **Logos:** use the product's own mark, never a repo mascot or banner; ask Leon when research finds only those. Logos
  side by side are OPTICALLY equal (OpenAI's file carries wide margins).
- **Faithful rebuilds** where the real moment wasn't recorded, doesn't exist or is mostly censored (a first-run screen, a
  flood of comments, an OAuth dialog):
  - build it inside the real app's chrome: crops of his own frames, or the vendor's own product screenshots for the
    palette and font ("make it look more like the actual Claude Desktop App");
  - measure rows off a real frame; use fictional handles, letter avatars, no faces and masked values;
  - a clean rebuild beats 8 s of blur;
  - where you can, run the real product on the fictional input, so every number on screen is real;
  - real YouTube comments come from `yt-dlp --write-comments`, rendered verbatim in YouTube's dark comment UI.
- **UI cut from dark footage** (node sprites) carries black rectangles. Redraw it in the canvas style instead.

## Cited pages: excerpts, not crops
When the speaker quotes a page, the viewer needs the context. In the Hermes guide's v2, an inner push onto the cited
sentence cut off both ends of every line: "so zoomed in that it's almost hard to understand the context ... Claude is
cut off".
- Build a page-excerpt card instead: the page's own title strip plus the whole cited paragraph, both cropped from the
  same capture and stacked into one image. Band the cited sentence, and keep every line complete.
- Body text stays at least ~20 px in the 1080 layout. If it won't fit, show less of the page, not smaller text.
- The card's header carries the source: the product's logo and the domain (`help.openai.com`) with a globe icon.
  When two quotes are compared, stack them so each logo sits on its own quote.
- How (the Hermes guide's g08): crop the title strip and the paragraph from the same capture and stack them into one
  image with PIL. A logo chip may fly in and narrow into the card's header strip.
  A push to the line is still fine for a page shown while the speaker navigates it; just never crop a line.

## Layout and story rules (from Leon's reviews)
- A product window in a diagram keeps its real landscape shape and fills the frame (a portrait tile left "a huge gap").
- **Different things look different.** Two places (a VPS and this PC) are a rack in a cloud zone and a desk with a
  monitor, never two identical cards. Make ownership explicit: vendors' marks on "their cloud", "Your agent" badges. A
  greyed-out card reveals the real UI in colour when it's named.
- **No empty placeholder slots** in the first frames (dark cards waiting for videos, an empty grid or chart): each card
  lands into open stage on its word. A spinner is a thin ring with one line of text ("chunky, blocky" otherwise).
- **In the hook,** raw tool output becomes a clean, simplified card; real footage is for the body. Follow the story: show
  the user's error before naming its cause.
- **Highlights:** a highlight over moving footage lives in the footage's layer ("the green box is not moving with the
  actual content"). A graphic's own boxes and bands cover the whole thing named, like zoom marks (editing-spec section 2).
- **Nudges:** an element nudged for a gesture returns, or everything aimed at it includes the nudge (a card slid 20 px
  off-centre into its dashed slot). Check a still of every "slots in" moment for equal gaps.
- Text crossfades are staggered (out, then in) and never overlap. No text is cut at the frame edge during a push.
- On a slide talk, rebuild the speaker's own slide icons in CSS, so the B-roll matches his slides. Budgets and sizes
  read best as true-scale bars.

## 3D scenes: Three.js, detailed, lit, animated (the standard; approved by Leon 2026-12-08)
Leon on the Ollama + Qwen 4 guide v2: "The 3D objects look incredible... I actually think the use of 3D, and especially the
way you've done it, is a sort of level up from the skill we had before. Of course the standard sort of animations and B-roll is
still perfectly fine but I do like it when you add those 3D elements." Use it wherever a physical thing or place explains the
point (hardware, a desk setup, a room, an office, a shop, a device, a chip). Abstract flows stay 2D glass diagrams. iso.py's
flat SVG dioramas were rejected ("way too trivial", "the shadows look terrible", people as "simple cylinders and balls").
**Never Blender or any other desktop 3D application** (Leon, 2026-12-07: "Please do not use Blender. Stick with what's
possible in ThreeJS").

**Start from the kit: `assets/gfx/k3d/`** (setup.sh copies it to `W/gfx/assets/k3d/`; the API is in `references/3d-kit.md`,
and a runnable beat is in `examples/3d/`). It holds:
- three.js r187 (MIT) behind an import map, with only the addons the kit uses;
- `stage.js` (the renderer and the look);
- `materials.js` (procedural oak, walnut, steel, aluminium, glass, fabric, leather, ceramic, leaf, PCB, LEDs);
- `screen.js` (real recording frames on 3D screens);
- `props.js` (desk, monitor, keycap keyboard, mouse, mug with steam, chair, plant, lamp, router, rug, shelf, room with a
  window);
- the hardware: `gamingpc.js` (glass side, AIO, RGB RAM and fans), `gpu.js` (an unbranded RTX 4090/5090-style card whose
  cooler lifts to show its VRAM), `ram.js`, `chip.js` (a model chip with a logo lid), `apple.js` (an Apple-silicon package with
  its unified memory);
- `util.js` (the easing curves, springs, camera tracks, the RGB loop).
Extend the kit rather than writing one-offs, so the whole video keeps one look. Add new props or hardware as kit modules,
procedural, with real sub-parts and bevels. Use a CC0 glTF (Poly Haven, Quaternius, Kenney) only for a PROP where modelling would take too
long (never for people: they are always Clay), and record its source and licence in `W/captures/3d_assets.json`.

**The look** (what Leon approved; most of it came from the explainer-broll experiment, carried into real 3D):
- **On the graphite stage:** the WebGL canvas is transparent over the HTML stage, so the gradient, beams, azure wave and vignette
  show around the 3D. Never put a 3D backdrop behind it.
- **Light:**
  - a slowly turning studio environment (PMREM), so highlights glide across metal and glass;
  - a warm key, a cool rim and a soft fill;
  - soft shadow maps on a shadow-catcher floor, plus GTAO contact shadows.
  - Shadows come from the light: never a drawn ellipse, polygon or dark blob.
- **Shine:**
  - bevelled edges everywhere (nothing razor-sharp), so every edge catches a highlight line;
  - clearcoat on plastics and paint, anisotropy-free brushed metal;
  - real glass with reflections.
  - A glossy surface gets a sheen that moves with the camera or the environment rotation. Leon misses it when it isn't there,
    even before he can name it.
- **Glow:**
  - bloom on emissives only (LEDs, RGB, lit screens, light bars), clamped before the bloom pass;
  - a soft azure halo behind the hero object to separate it from the dark stage (mint when something succeeds);
  - emissive light stays local: a lit GPU tints its own shroud and the desk just under it, never the whole scene.
  - Light the accents, never the content: no glow behind text or logos ("too glowy" makes them hard to read).
- **Colour:** keep the design system exact (azure #2F95FF for state, ember for warnings, mint for passes). The stage does not
  tone-map design colours or footage. Screens show REAL recording frames, changed only on the 50 fps output grid (otherwise
  the 4x blend doubles the text).
- **Something always moves:** fans spin, RGB cycles smoothly, LEDs blink, screens stream, steam rises, people move, and
  the camera glides even at rest. A still render with a label is not a scene.
- **Motion:**
  - landings use `bezier(0.16, 1, 0.3, 1)` (fast start, long settle); camera moves use `bezier(0.65, 0, 0.35, 1)`;
  - pops use springs (damping 12-16, stiffness 200-220; settling layout damping 18-22, stiffness 120-160);
  - a slight overshoot sells things snapping together;
  - camera moves start 0.25 s before the word that names their target. Move decisively (an orbit of about 10-20° in about
    0.8-1.2 s), then hold.
  - Frame 0 is the landing state, sharp and at rest, unless the beat continues the previous one's world (g10 -> g11 shared
    one room).
- **Draw big:** the subject fills the frame and the camera window square stays clear (check by measuring pixels). Nothing
  appears as a sliver at the frame edge before its entrance.
- **Text stays 2D:** labels, cards, logos and UI are HyperFrames cards on top of the canvas, held near-frontal so they read.
  Never put 3D text on a mesh. Mirror every 3D camera move as a no-op 2D `move` in the page config, so audio.py still
  adds its whooshes.
- **People: the house style is Clay** (`k3d/people2.js`, `style: 'clay'`; Leon picked it from a four-way style lab on
  2026-12-08, against mannequin, chibi toy and low-poly CC0). Clay figures:
  - rounded matte forms, a head of about 1:5.5, mitten hands with a thumb, a sculpted hair cap;
  - two soft oval eyes and a hint of brows; colour-block clothes in calm real colours (azure stays for state);
  - diverse skin tones and hair across a cast.
  They are procedural: a rigid jointed hierarchy, no skinning and no downloaded models. Never near-realistic faces
  (the CC0 Quaternius humans "look really weird"). Actions are pure functions of `t`: walk, type, sit, idle, wave,
  talk, carry a mug / tray / laptop, look-at. A character the speaker introduces acts on his words: waves when he is
  introduced, walks to the thing and uses it, idles in between. A static pawn was "way too simple".
- **Physically right, checked on every frame** (review 2: papers "clipping through the table" at 13:09, people "walking
  through some of the objects" and arms "stretched out" at 13:15). Every scene registers its obstacles and resting
  surfaces (`contact.watch`, `nav.registerPeopleChecks`; references/3d-kit.md "Contact rule" and "People and places"), and
  `node scripts/check3d.cjs <id>` samples every output frame. It must report 0; `render_gfx.sh full` runs it on every 3D page
  and refuses to render one that fails or doesn't build. It covers:
  - **No penetration:** landing and resting objects (paper, cards, a plug, a mug, plates) come down onto their surface
    with a tween that can't undershoot (`restOn`; overshoot only upward or sideways). Stacks rest on each other.
  - **No walking through:** walkers follow `nav.js` routes (a walkable grid with A* and smoothing) around furniture,
    walls and each other, with footprints taken from the posed, scaled model. Turns are eased. Seated people sit on the
    seat, with knees under the table.
  - **Natural arms:** two-hand IK targets come from the character's own frame, never the desk's (mirrored targets crossed
    the typists' arms in an X). Reach is clamped to 0.9 of the arm chain, so elbows always bend; bone lengths never change.
    Hands go where a person puts them: home row about 0.28 m apart, a tray at chest height near the body, plates near
    the hip.
  - Nothing slides into frame as a sliver: an object leaving the frame keeps moving until it is fully out.

**3D as a still inside a 2D beat:** render a transparent PNG of a kit scene (`scripts/still3d.cjs`, 2x, the visible bbox
reported) and use it as an image in a 2D card. Add a variant (e.g. the GPU lit) and cross-fade it on the cue. g34's "Your
PC" desk did this, with the beams re-anchored to the object's bbox.

**Render:**
- One 3D render on the machine at a time: `render_gfx.sh full` does it by itself (a page importing `assets/k3d/` takes every
  machine-wide slot, with HF_WORKERS_3D=8 browsers, after `check3d` passes). Two at once took 1.2-2.6 s per output frame,
  against 0.3-0.67 s alone. The GPU draws a 4K frame in 11-21 ms; Chrome's 4K PNG capture is the real cost.
- Check that the render log shows hardware WebGL.
- Iterate on stills, then a draft sheet, then one full-resolution frame per beat. Only then do the full render.
- Bugs found once and fixed in the kit; never reintroduce them:
  - bloom darkening 2D cards behind a 3D object;
  - white bloom blobs from stray bright pixels;
  - animation-track helpers mutating shared tracks;
  - a foreground prop wiping across a camera move.
- **Agents:** with many 3D beats, split by subject, not by time: one agent owns the kit and the room world, one the
  hardware, one the characters and places. Each writes its own modules in `k3d/` and asks the others by SendMessage before
  touching theirs.

## Shine, glow and motion on 2D cards (from the explainer-broll experiment, in our palette)
- **Cards pop:** a lit gradient face (lighter top-left), a crisp 1-2 px border, a layered drop shadow (big soft + small tight,
  plus a 1 px inner top highlight) and a halo strong enough to separate it from the stage (azure, mint when done). A plain
  dark card disappears.
- **Sheen:** a diagonal highlight band sweeps across glossy cards, chips and logos as they land. A sheen keeps running
  until the card is covered or leaves; it never stops while still on screen (Ollama v1 review: "the card shimmery effect
  ends too soon. It should continue playing until it's fully covered by my webcam").
- **Glass reflections:** a card standing on a glass surface gets a faint mirrored copy under it (opacity ~0.35, faded over
  ~80 px) and a sheen band that moves with the camera.
- **Neon lines:** three stacked strokes (a wide soft halo, a tight halo, a bright core) with a leading spark while drawing.
  SVG glow filters use `filterUnits="userSpaceOnUse"` (percentage regions collapse on straight lines). One eased sweep
  drives a whole diagram, so every branch's leading dot stays level. A travelling pulse is hidden at >= 0.995, or it
  lingers at its destination.
- **Connectors live with their objects:** both ends are computed from the objects every frame, and the line retracts
  before either end leaves (Ollama v1: a blue line "connected to nothing").
- **Reveals:**
  - blur-in: opacity 0 -> 1, blur 12-14 px -> 0, 16-40 px travel, ~0.4 s, `bezier(0.16,1,0.3,1)`;
  - card flip: `rotateY` 0 -> 180 over ~0.36 s, `bezier(0.45,0,0.25,1)`, with a back face;
  - scene change inside a graphic: blur out ~12 px + fade over ~0.2 s, or a camera move, never a hard cut.
- **CSS 3D for UI planes** (a card tilting into depth, shelves the camera swings round): text stays crisp DOM text. Keep
  perspective flat (~2000-2500 px). `opacity < 1` or `filter` on a 3D container flattens it, so fade individual faces and blur
  only leaves. Use Three.js for objects; use CSS 3D only for UI that must stay readable.

## Timing on the output grid: no doubled digits, no ghosted clips (measured, Ollama v4)
`render_gfx.sh full` captures at 4x and blends the captures at **0.02n-0.005, 0.02n, 0.02n+0.005** into output frame n (50 fps;
the capture at +0.010 is dropped). So anything that changes INSTANTLY (a counter digit, a typed character, a toggle, a class
switch, a recording frame, a hard cut inside a graphic) shows as a 1/3 + 2/3 double image unless it changes in the gap, at
**0.02n + 0.010**. The v3 review found it in 14 graphics: counters showing "78.0/78.1", "ttokens//s", typed prompts, and
scrubber titles strobing.
- **Counters, typing, toggles:** quantise time before computing the value: `tq = floor((t - 0.010) / 0.02) * 0.02 + 0.010`
  (3D: `qt(t)` in k3d/util.js, the same switch points). Use tabular figures in a fixed-width, right-aligned box, so the unit
  never moves.
- **Recording clips (50 fps):** convert with `fps=200`, then ADVANCE 10 ms (`trim=start=0.010,setpts=PTS-STARTPTS`) and start
  at page time 0 or a multiple of 0.02. Output frame n then equals source frame n exactly. A 10 ms delay is ghost-free but one
  frame LATE; a 15 ms advance ghosts.
- **Hand-keyed switches and cuts inside a graphic:** key them at 0.02n + 0.010.
- **Fast-moving text strobes** into a double image across the 3 captures: step its position once per output frame with
  the same `tq`.
- **Check:** `scripts/ghost_audit.py <files>` (a ghost frame sits exactly 1/3 or 2/3 between its neighbours);
  `ghost_sheet.py` crops the hits. Run it on every graphic with counters, typing or clips before delivery.

## Designed time-skips (Leon, Ollama v4: approved)
Where the edit skips a wait (an agent run, a download, a model reading files), a hard jump cut reads as a glitch and a
fast-forward montage leaves the viewer "sitting there and staring at something in silence". A designed time-skip is ~1.0-1.2 s
ON the existing cut, with the voice running over it. It adds no time.
- It shows the work completing, using the app's own UI over the REAL footage: the plan's steps tick done and "plan 0/4" counts
  to 4/4 (g41), or the attached photos are read one by one with a scan line and a check (g42).
- A small glass pill runs a stopwatch to the real elapsed time ("0:00 -> 1:23 later").
- The footage pushes in a touch and blurs onto the real after-frame. The first frames match V1 before the cut and the last 3-4
  frames ARE the after footage, so both edges are frame-exact (checked by frame difference against V1).
- Soft ticks on the completed steps.
- Use it where the speaker says "I'll skip ahead", and where the QC review lists an ABRUPT hidden wait (the source jumps more
  than 20 s while something runs). Don't put one on every wait: a verbal bridge ("in the background...") often does the job.

## Brightness rule (Leon, Ollama v4)
A dark-themed video that hard-cuts to a large pure-white surface strains the eye.
- **Our own graphics:** a large white page or card (a PDF, a tags table, a document fill-frame) is a soft off-white, ~92%
  brightness and a touch warm (multiply by about (0.93, 0.92, 0.90)), and eases in over ~0.5 s instead of hard-cutting.
  Paper chips and small cards stay house style.
- **Screen recordings:** white web pages are FLAGGED to the user with their times and durations (the QC luma scan lists them),
  not dimmed silently.

## Handoffs between graphics, and overlays on the page
- **The same element across a beat cut** (a tile, a bar, a badge) never jumps in size or place in one frame. Match-move it:
  the outgoing beat clears everything else and the element ends where the incoming beat starts it, then the incoming beat
  moves it. If the content differs too much, give the incoming beat a deliberate entrance.
- **A lower third or CTA card over a live page** (or a box inside a graphic: a payload box once hid half the JSON): check
  the frame under it at full resolution. If it covers the page's headline, stats or the user's prompt, move it with the beat's `xy` (words) / `box` (cta) into empty space. Exit it before a
  webcam move starts, so it never sits half on the face.
- **A connector line or stream** ends exactly on its objects in every frame (recompute both ends from the objects).

## Illustrations: isometric 3D (`scripts/iso.py`) - LEGACY, flat look rejected; use Three.js (above)
Any place or physical setup in an explainer (a restaurant, office, shop, server room, desk setup, home) is a small
isometric diorama, never a flat plan of circles and rectangles (editing-spec section 5, the user's rule). `iso.py`
draws it as one SVG that goes straight into a card's `html`:
```python
import iso                                       # scripts/iso.py (setup.sh copies it into W/scripts)
sc = iso.Scene(U=35, W=14, D=10, H=2.7)          # floor W x D units (~0.5 m each), H = the tallest thing, U = px per unit
wl, wr = sc.room(floor='oak')                    # slab + planks ('tile' for offices, server rooms) + two cut-away back walls
sc.window_r(wr, 2.6, 4.5)                        # a warm-lit window on the right wall (+ its light pool on the floor)
sc.add(iso.table_rect(sc.I, 5.25, 4.2, 6.7, 5.65, gid='tb3'), iso.seats_rect(sc.I, 5.25, 4.2, 6.7, 5.65))
sc.decal(iso.floor_ellipse(sc.I, 6, 4.9, 1.7, 1.7, 'url(#azGlow)'), gid='tg3')   # floor decals sit under everything
svg = sc.render()                                # painter-sorted; sc.w x sc.h px
x, y = sc.at(6, 4.9, 0.78)                       # where to pin an HTML badge (a guest count, a status pill)
```
- **Props:** `box`, `chair`, `table_rect` (clothed or plain), `table_round`, `seats_rect` / `seats_round`, `stool`,
  `plant`, `desk`, `monitor`, `laptop`, `pc_tower`, `server_rack`, `person`, plus the primitives `box_svg`,
  `cyl_svg`, `face_y` / `face_x` (screens, signs and doors on a front face), `floor_ellipse` and `floor_poly` (rugs,
  zones, paths) for anything new.
- **Materials:** warm, real materials on the graphite stage (oak, walnut, stone, linen, terracotta, leaves). The accent
  is kept for state: booked, active, online or selected.
- **Animate with ids.** A prop's `gid=` (or `iso.g(id, svg)`) adds a hidden copy, for example the azure top of a
  booked table, a server's lit LEDs or a glowing screen. Fade its opacity on the cue word with the graphic's keyframes.
  Badges are HTML over the SVG, placed with `sc.at()`. Move the whole SVG layer (land, push, glide), never one group
  inside it, so the depth order holds.
- **Depth order:** `order()` sorts the objects topologically by their footprint boxes, adding an edge only for pairs
  whose screen boxes overlap. Edges between every pair made cycles that drew chairs over the table in front of them.
  Keep each object a box-like footprint: split an L-shape, and stack a thing on top of another as its own object.
  A printed "painter cycle" means two footprints interpenetrate.
- **Look before it goes in:** `python scripts/iso.py demo out.png` shows every prop. `iso.preview(svg, 'x.png',
  extra_html=pins)` renders your scene with headless Chrome or Edge. Check that nothing overlaps (a chair inside a
  table, a stool against a seat), that every part is readable at the size it lands, and that the camera window's
  corner stays clear.
- **Reference:** `examples/iso_restaurant.py` (the Oak and Barrel: bar with bottles, windows, tables lighting up
  azure with guest pins) and the frame as delivered, `examples/iso_restaurant.png`.
- **Characters.** `iso.person` is a pawn for a crowd (guests, staff in the distance). A character the speaker
  introduces or talks about doing something is drawn as a rigged cartoon sprite (front-on, as iso games draw people)
  and acts on the words: waves when he is introduced, breathes and blinks the whole time, walks to the thing and uses
  it. Leon on a pawn chef: "way too simple ... the chef should wave at the screen ... I would want the agent to actually
  move and do something, like interact with the kitchen" (crash course, review 3). Start from
  `examples/iso_kitchen_chef.py`: the sprite in groups (two-segment arms, front and back views), a per-frame rig on beat
  time (named poses blended recursively, a walk on a world-unit path with legs tied to distance, IK onto a prop), and the
  diorama split into layers on one projection so he can walk behind a counter (kitchen, character, counter, props).
- **Text on an iso sign or board:** measure it (PIL, the real font and weight) and leave >= 10% of the board clear each
  side. 30 px Figtree on a 248 px sign ran edge to edge ("kind of touching the sides of its box").
- **Name the thing when he names it.** A frame or outline that stands for a concept ("the agent harness") gets its name
  on screen as he says it: a tab joined to the frame, the same glass-pill style as the other tags.

## Split beats
- Mode `split`: content in x 64-1176, y 90-990. The camera card and the head pop-out are added by `compose.py`
  from the same frames as V1 (the full-frame camera, or the PiP when the scene is a screen recording).
- Run `compose.py <id> --matte` once (background removal on a frame-exact camera clip), then `compose.py <id>`.
- Check one full-resolution frame: the whole face (hair to chin) inside the card, hair ~96 px above its edge,
  the head never torn from the body on fast moves. A portrait PiP can leave a blurred fill band at the card's bottom:
  raise `scale` in `split/<id>_geom.json` (the cached geometry) and compose again.
- **`fvc` on a single OBS recording** (B-roll over full-frame camera items, "my camera in the corner"): the plan's layout
  is `fvc` and the CFG's `mode='fvp'`. compose.py crops the camera to the PiP's face size and caches the crop in
  `split/<id>_cc.json`. Delete that file after changing the PiP window.

## The camera window (separate webcam + desktop recordings)
With separate recordings the camera is the dynamic camera's window, composited later (`dynamic-camera.md`), so a
graphic only keeps its square clear: `fvc` = a 384 px square, 40 px from the edges, in the beat's `"dyncam_corner"`
(top-right when unset); `fv` = no camera (it hides). Put the corner in the brief and on the beat before the agents
start; the camera plan then holds that corner for the beat. No PiP is pasted (`compose.py` is skipped for these).
A beat shown inside the camera's CARD panel (`layout: card`, scaled to 0.52) needs about twice the type (>= 44 layout px).

## SFX events
Put `sfx` on each CFG, beat-relative. `build_gfx.py` writes `gfx/sfx_events.json` and `audio.py` places them, with:
- UI sounds only for visible presses, typing and landings;
- a whoosh on each whip;
- derived sounds: a soft whoosh into each graphic (not between two beats of one world) and a swish on `scaleX` reveals.
- **Camera moves are heard.** With the plan's `"sfx_moves": true` (Leon: "I would expect a subtle woosh with that
  animation"), every push, step, pull and whip gets a soft low whoosh mid-move. Glides stay silent.
- **In a revision:** keep every cue time, so `gfx/sfx_events.json` comes out identical and the SFX and the master are
  reused. A new push or pull adds a whoosh and can push a pop out of its gap, which shifts the sounds after it, so use a
  glide unless the move should be heard. Diff `audio_clips.json` against the last version after `audio.py`.

## Graphics agents: briefs and conventions
SKILL.md step 5 sets the agents up (one or two long-lived ones; for 3D, split them by subject). Every brief also says:
- **Size:** fill x 64-1504 (fvp), UI text 26-40 px, code >= 24 px. First drafts drew too small on an empty stage.
- **One world across agents:**
  - shared UI looks are copied from ONE approved module;
  - one fictional world is shared (a repo `acme/taskflow` with fixed issue and PR numbers);
  - the camera keep-out is given in layout px.
- **A recurring device** (a roadmap) is ONE module owned by one agent. The others import its scenes, so a cut between
  their beats is invisible. Its first appearance shows every station fully legible.
- **Facts:** relay research and fact-check findings by message as they land; the graphic carries the correction.
- **Retired views:** when the user retires a view or an asset, grep EVERY gfx module for it (a callback beat still had
  the old view).
- **Lean pages:** bundle only the CSS a page uses, with local fonts. The full 745 KB primer.css stalled the lint for
  minutes, and remote fonts were fetched one by one.
- **Before asking for a fix,** check a "made-up" heading against the capture's `visible-text.txt`.

## Render and check
```bash
$PY scripts/build_gfx.py <name>                      # gfx/<id>.html for every beat in scripts/gfx_<name>.py
bash scripts/render_gfx.sh draft g01 g02             # 10 fps drafts, all at once
$PY scripts/draftsheet.py g01 8                      # chk/g01_sheet.png - LOOK
bash scripts/render_gfx.sh full g01 g02              # 4x rate + motion blur, lossless PNG capture -> gfx/out/<id>.mp4 (UHD: device scale 2)
$PY scripts/compose.py g02 --matte                   # split beats: camera clip + GPU matte
$PY scripts/compose.py g01 g02 --jobs 3              # -> media/<id>.mp4 (PiP pasted for fvp, camera card for split), one process per beat
$PY scripts/compose.py g02 --preview 0.5             # one full-resolution frame, in seconds
$PY scripts/draftsheet.py g01 8 --full               # the finished clip
```
`render_gfx.sh full` renders each composition with its own Chrome per worker and throttles itself machine-wide
(`RENDER_SLOTS` x `HF_WORKERS`), so call it from as many subagents as you like, always through the script.
Look for: the frame-0 landing state; content inside its bounds and clear of the PiP corner; nothing important
blurred at rest; each cue on its word; text crisp in one full-resolution frame.
Also audit every fixed-width card at full size. Run the layout audit over EVERY gfx beat before the full renders, not only
the ones you changed (`node scripts/audit_gfx.cjs audit g01 g02 ... --step 0.25`, six processes in parallel, ~2 min for 44
beats), then look at a still of each finding (`node scripts/audit_gfx.cjs shot g22 6.5`): crossfades, scrolling terminals and
cards in motion trip it legitimately. Looking at sheets alone missed two overflows the user then found in the finished video
(Claude Code crash course: a stat label 31 px past its glass tile, two chips 11 px out of their card):
- Every pill, badge and long word stays inside its card.
- A quote shows whole lines.
- A logo sits on the thing it labels.
- An illustration is 3D, not flat shapes.
The user caught each of these on the Hermes guide.
