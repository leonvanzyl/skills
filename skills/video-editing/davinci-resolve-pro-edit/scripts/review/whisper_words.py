"""Second, independent transcription of a finished master on the GPU (faster-whisper large-v3, word timestamps).

Usage (whisper venv, not the pro-edit venv):
    ~/.venvs/whisper/Scripts/python.exe whisper_words.py <master.wav> <out.json> [--chunk 120]

Writes {"words": [{"w", "s", "e", "p"}], "segments": [{"s", "e", "text"}], "secs": wall}.
Times are programme seconds (the master starts at programme 0). The audio is cut into chunks
(default 120 s, with 1 s overlap handled by keeping only words whose start falls inside the chunk core)
so one hallucination cannot run away over the whole file; condition_on_previous_text is off for the same reason.
"""
import glob
import json
import os
import sys
import time


def _cuda_dlls():
    import site
    for sp in site.getsitepackages():
        for d in glob.glob(os.path.join(sp, "nvidia", "*", "bin")):
            os.add_dll_directory(d)
            os.environ["PATH"] = d + os.pathsep + os.environ["PATH"]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    chunk = 120.0
    if "--chunk" in sys.argv:
        chunk = float(sys.argv[sys.argv.index("--chunk") + 1])
        args = [a for a in args if a != sys.argv[sys.argv.index("--chunk") + 1]]
    src, out = args[0], args[1]
    _cuda_dlls()
    from faster_whisper import WhisperModel
    from faster_whisper.audio import decode_audio  # PyAV; the whisper venv has no soundfile

    t_start = time.time()
    sr = 16000
    audio = decode_audio(src, sampling_rate=sr)
    model = WhisperModel("large-v3", device="cuda", compute_type="float16")
    dur = len(audio) / sr
    words, segs = [], []
    pad = 1.0
    t0 = 0.0
    while t0 < dur:
        a0 = max(0.0, t0 - pad)
        a1 = min(dur, t0 + chunk + pad)
        piece = audio[int(a0 * sr):int(a1 * sr)]
        res, _ = model.transcribe(piece, language="en", word_timestamps=True, beam_size=5,
                                  condition_on_previous_text=False, vad_filter=False)
        for sg in res:
            seg_words = []
            for w in sg.words or []:
                s = w.start + a0
                e = w.end + a0
                if t0 <= s < t0 + chunk:
                    seg_words.append({"w": w.word.strip(), "s": round(s, 3), "e": round(e, 3),
                                      "p": round(w.probability, 3)})
            if seg_words:
                words.extend(seg_words)
                segs.append({"s": seg_words[0]["s"], "e": seg_words[-1]["e"],
                             "text": " ".join(x["w"] for x in seg_words)})
        print(f"chunk {t0:7.1f}s done, {len(words)} words, {time.time() - t_start:.1f}s", flush=True)
        t0 += chunk
    json.dump({"src": src, "words": words, "segments": segs, "secs": round(time.time() - t_start, 1)},
              open(out, "w", encoding="utf-8"), indent=0)
    print("wrote", out, len(words), "words in", round(time.time() - t_start, 1), "s")


if __name__ == "__main__":
    main()
