# Lower-third variants (AgentMon Live, 2026-11-23)

Eight lower-third designs in the channel's design system, played over the real opening of the AgentMon Live sponsor
segment so Leon could pick one by letter. He chose **B. Broadcast bar**. It is now the `words` beat in
`scripts/overlay.py` (spec: `references/editing-spec.md`, section 3).

- `lowerthirds.html`: all eight as GSAP timelines (A glass card + logo, B broadcast bar, C icon tile + type, D live
  pill, E card + link, F block reveal, G gradient hairline, H accent tab). The page expects the work dir's `../fonts`,
  `../gfx/gsap.min.js` and `../gfx/assets/agentmon_icon.png`.
- `lt_render.mjs`: seeks each variant frame by frame in headless Chrome at 4K (transparent PNGs) and composites the
  frames over a background clip with ffmpeg: the comparison reel.
- `variants_A-H.jpg`: one frame of each, over the opening.
