# Set-up, sources and tools

Read this before starting a character, and again whenever a stage needs a method you have not tried yet.

**Contents:** [workspace](#workspace) · [sources](#who-and-what-may-be-a-source) · [research](#turn-a-wish-into-a-question) · [tools](#tools-that-worked) · [licences](#licences) · [unattended runs](#run-blender-and-unreal-unattended)

## Workspace

```
project/
  STATUS.md          current best build, open faults, next step
  references/        originals, never edited, with a list of hashes
  fit/               cameras, traced curves, masks, measurements
  blender/           master files
  exports/           what the engine imports, with a manifest
  Unreal/            the engine project
  tools/             your scripts, one environment per tool
```

- Put it under git from the first day. Keep large generated files out of it and note how to rebuild them. Save versions as small commits, never as copies of the folder.
- List each reference with side, rough yaw and pitch, expression, what is hidden and its hash. Label your own pictures **generated**, **Blender** or **engine**, so that nobody ever fits to a render by mistake.
- Generated pictures become a fitting target only when the user has approved them. Say which views the user supplied and which were generated.
- Each tool gets its own environment, so that one install cannot break another. Keep build steps out of module import; an import once ran a script and overwrote an older result.
- Budget for disk space. Models, environments, caches and test pictures grew by many gigabytes in one evening.

## Who and what may be a source

- Use supplied references, licensed captures and scans, an adult who agreed to be filmed, or your own invention.
- Do not reconstruct a real person without their consent, and leave out anyone whom you cannot establish to be an adult.
- A video, a skeleton extracted from it, tracked motion and a written frame-by-frame description are all the same performance. Converting it does not change whose it is. If it may not be used, say so once, say what would settle it, and offer an original alternative in the same reply.
- Design a voice from a description instead of copying a person's voice.
- Check the licence of the data and the weights as well as the code.

## Turn a wish into a question

1. **Name what is visibly wrong before searching.** "Make the smile better" finds nothing. "The mouth corners move while cheeks and lower lids stay still" names the evidence and the test.
2. **Look at what is already there:** references, earlier experiments, data files of installed models. A lip-sync model turned out to contain 52 facial shapes that repaired a smile no tuning had fixed.
3. **Take numbers from primary studies and timing from real footage** with the same action, load, build and camera. Note what is measured, what is inferred and what would make you drop the idea.
4. **Read the current documentation** before relying on a parameter. A wrong default looks like a modeling fault.
5. **Stop when you have a target value and a test that could fail.** Build the smallest version that shows the effect.

## Tools that worked

All run locally, without an account and free of charge. Try candidates on the smallest real piece of the job, with the same input and the same measure, and note why the loser lost.

| Need | Tool | Note |
| --- | --- | --- |
| Head base with full topology, identity and expression | [GNM Head](https://github.com/google/GNM) | Set its prior to the person or to neutral |
| Dense face landmarks | [MediaPipe Face Landmarker](https://github.com/google-ai-edge/mediapipe) | Poor in profile; take the median of jittered copies |
| Second landmark opinion | [face-alignment (FAN)](https://github.com/1adrianb/face-alignment) | 68 points, slower, steadier on turns; finds no face on clay profiles |
| Person outline | [rembg](https://github.com/danielgatis/rembg) | Good against plain backgrounds |
| Regions: skin, hair, lips, ears | A face parser, or masks painted by hand | The common parsers are trained on research-only data; check before public or commercial use |
| Cameras and solving | OpenCV `solvePnP`, SciPy least squares and sparse solvers | Runs on the CPU in minutes |
| Fast drawing for the fit | A small z-buffer in Python with [Numba](https://github.com/numba/numba) | Much quicker than starting Blender in every round |
| Body base | [MPFB / MakeHuman](https://github.com/makehumancommunity/mpfb2) | Assets are CC0, program code is not |
| Scan-based shoulder and knee shapes | [MHR](https://github.com/facebookresearch/MHR) | Not for elbow or hip |
| Bones and muscles for reference | [BodyParts3D](https://lifesciencedb.jp/bp3d/) | Credit required |
| Cloth simulation | [NVIDIA Warp](https://github.com/NVIDIA/warp) | Your own small solver on the GPU |
| Fabric and surface scans | [Poly Haven](https://polyhaven.com) | CC0, known size |
| Lip sync and facial shapes | [Audio2Face-3D](https://github.com/NVIDIA/Audio2Face-3D-SDK) | The best of everything tried; weights have their own licence |
| Walking styles | [100STYLE](https://www.ianxmason.com/100style/) | Credit required; use differences, not raw captures |
| Talking gestures | [ZeroEGGS](https://github.com/ubisoft/ubisoft-laforge-ZeroEGGS) | Non-commercial, no derivatives. Do not ship it |
| Local voice with emotion | [Maya1](https://huggingface.co/maya-research/maya1) through [llama.cpp](https://github.com/ggml-org/llama.cpp) | Laughs, sighs and whispers from tags |
| Hearing the user, word times | [Whisper](https://github.com/openai/whisper) or [faster-whisper](https://github.com/SYSTRAN/faster-whisper) | |

Tried and dropped: heads from one photo, depth or surface directions predicted from one photo as proof of a profile, free-form body fitting, procedural weave, rule-based lip sync from spelling, purely procedural gestures.

## Licences

| Kind | Examples | What it means |
| --- | --- | --- |
| Permissive | GNM, MediaPipe, Warp, MHR, Maya1 (Apache 2.0); rembg, llama.cpp, Whisper (MIT); face-alignment (BSD) | Keep the notice |
| Public domain | MakeHuman assets, Poly Haven (CC0) | Free to use |
| Credit required | 100STYLE, BodyParts3D (CC BY 4.0) | Name them wherever the result is published, films included |
| Own terms | Audio2Face-3D weights | Read them before release |
| Restricted | ZeroEGGS data, most face parsers, most face-recognition weights | Private study only, or replace |

Licences change; check them again at the source on the day you decide. Keep a `NOTICES` file from the start, with link, version, licence and where each source is used. Finding out after publishing that a gesture in the film came from non-commercial data is avoidable.

## Run Blender and Unreal unattended

Script everything that will be repeated, and let failures stop the run.

```
blender --factory-startup -b scene.blend --python-exit-code 1 --python tool.py -- arguments
UnrealEditor.exe Project.uproject -ExecutePythonScript="tool.py" -unattended -nosplash -NoSound -RenderOffscreen -abslog="run.log"
```

Print a unique word in front of your own lines, search the log for it, and count what the run did: a check that ends cleanly without having looked at anything has to fail.
