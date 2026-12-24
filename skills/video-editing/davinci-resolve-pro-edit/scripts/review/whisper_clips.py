"""Re-transcribe short windows of a master on their own (faster-whisper large-v3, GPU), twice: plain and with a
verbatim-style prompt that makes Whisper keep repeats and fillers. A tie-breaker for transcript disagreements.

Usage (whisper venv):
    ~/.venvs/whisper/Scripts/python.exe whisper_clips.py <master.wav> <windows.json> <out.json>

windows.json: [[t0, t1], ...] or [{"t0":..,"t1":..,"label":..}, ...] in programme seconds.
out.json: [{"t0","t1","label","plain","verbatim","words_verbatim":[{w,s,e,p}]}]
"""
import glob
import json
import os
import sys

VERBATIM_PROMPT = "Umm, so, so I- I was, like, uh, thinking... the the, you know, hmm. Okay."


def _cuda_dlls():
    import site
    for sp in site.getsitepackages():
        for d in glob.glob(os.path.join(sp, "nvidia", "*", "bin")):
            os.add_dll_directory(d)
            os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]


def main():
    src, win_path, out = sys.argv[1:4]
    _cuda_dlls()
    from faster_whisper import WhisperModel
    from faster_whisper.audio import decode_audio
    sr = 16000
    audio = decode_audio(src, sampling_rate=sr)
    model = WhisperModel("large-v3", device="cuda", compute_type="float16")
    wins = json.load(open(win_path, encoding="utf-8"))
    res = []
    for w in wins:
        if isinstance(w, list):
            w = {"t0": w[0], "t1": w[1], "label": ""}
        piece = audio[int(w["t0"] * sr):int(w["t1"] * sr)]
        segs, _ = model.transcribe(piece, language="en", beam_size=5, condition_on_previous_text=False)
        plain = " ".join(s.text.strip() for s in segs)
        segs, _ = model.transcribe(piece, language="en", beam_size=5, condition_on_previous_text=False,
                                   initial_prompt=VERBATIM_PROMPT, word_timestamps=True)
        segs = list(segs)
        verb = " ".join(s.text.strip() for s in segs)
        words = [{"w": x.word.strip(), "s": round(x.start + w["t0"], 2), "e": round(x.end + w["t0"], 2),
                  "p": round(x.probability, 2)} for s in segs for x in (s.words or [])]
        res.append({**w, "plain": plain, "verbatim": verb, "words_verbatim": words})
        print(f"{w['t0']:8.2f} {w.get('label', '')}\n   plain   : {plain}\n   verbatim: {verb}", flush=True)
    json.dump(res, open(out, "w", encoding="utf-8"), indent=1, ensure_ascii=False)


if __name__ == "__main__":
    main()
