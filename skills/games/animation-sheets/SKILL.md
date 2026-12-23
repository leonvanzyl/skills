---
name: animation-sheets
description: Prepare animation sheets, frame-by-frame motion breakdowns, pose studies and an interactive frame viewer for animators or other AI models. Use when asked to reproduce movement, retarget a performance or document action timing from a supplied file, link or frame sequence.
---

# Animation sheets

Produce a standalone animator package. Use the bundled renderer for consistent diagrams, notation and controls. A short prompt with a file or link is enough. Default to the complete action unless a time range is specified.

## Output contract

Write as an animator giving directions for this action. Title by movement. The sole subject is motion. Restrict all public text, drawings and metadata to timing, poses, rig controls, contacts, deformation and practical animator notes. Omit provenance entirely, including negative disclaimers about what is absent. Omit all demographics, likeness, names, handles, watermarks, distinctive designs, dialogue, paths and acquisition or analysis commentary. Do not label the output as a transcription or reconstruction. Apply the same rule to JSON, CSV, instructions for another model, archive names, the viewer, captions and delivery message. A clean example is “F018 to F022 | Keep the heel planted. Let the wrist settle two frames after the shoulder.”

Use a featureless mechanical rig, generic proportions and separate schematic eyes and mouth. Render every diagram from control data. Keep all private materials in a separate work area. Pass only the approved numerical score and original acting directions to the builder. Never feed filenames or arbitrary input metadata into public fields.

## Work sequence

1. Obtain the requested performance privately. Accept a local path, attachment or accessible link. For a link, prefer available media tools and ordinary download or page-asset controls. If no usable frames are accessible, request a file. Use the exact requested interval. Check for cuts, display orientation, camera travel and time changes. Split abrupt changes into separate studies when one rig cannot span them.
2. Read [the workflow](references/workflow.md). Run scripts/analyze.py in a private work area for timing and optional guided point tracking. Inspect the whole action, then inspect fast contacts, eyelids, lips, tongue, trailing material and reversals at single-frame precision. Use a pose detector if available. Correct its output by inspection. Do not substitute a generic movement or infer an unseen expression.
3. Build a fresh score in the format in [the control specification](references/controls.md). Adapt the rig to what moves. Use sparse authoring curves or populate every frame. Place weight transfer, root and limb movement first. Then key fingers, expression, contact changes, secondary tissue and cloth. Distinguish projected motion from suggested rig response. Keep the active side labels consistent.
4. Write a contiguous cue timeline and tailored notes beside individual poses. For a fully visible performance provide all seven topics. Use the closest meaningful detail if a layer is obscured. Omit irrelevant layers for a simpler action. Preserve holds, slight phase differences, and the ending. Avoid inventing a loop.
5. Run scripts/build.py with the score and a new output directory. Check the rendered sheets, offline viewer, timing, data, notes and archive as described in the workflow. Fix problems and rebuild in a fresh directory. Never use an old study as a template for action content.
6. Return the complete ZIP and convenient separate links to the PDF, viewer and annotated preview. Keep machine data, clean pose pass, cue markers and model instructions inside the ZIP. Briefly identify genuine limitations as rig estimates. Keep delivery language focused on what the animator can use.

The helpers require Python 3.10+, NumPy, SciPy, OpenCV, PyMuPDF, FFmpeg and ffprobe. Resolve scripts and assets relative to this directory. Keep job files and dependencies outside the skill. Use a working interpreter with these dependencies or a job-local environment.
