"""The one speech recogniser of this skill: CrisperWhisper 2.0 (Leon, 2026-12-22: "Never use plain whisper"). It lives in its own env
(~/.venvs/crisperwhisper or VEDIT_VENV, shared with the DaVinci skills), so scripts of the project's .venv reach it through a small
server process:   from asr import Ear;  ear = Ear();  text, words = ear.hear(x16, t0, t1)      x16: float32 mono 16 kHz, or a wav path
words = [{w, s, e}] in seconds from t0 = 0 of the array. Tags stay in: [UM] [UH] [lipsmack] [breath] [laughter], cut-off words "bi-"."""
import atexit, json, os, subprocess, tempfile, wave
import numpy as np


def python():
    v = os.environ.get('VEDIT_VENV', os.path.expanduser('~/.venvs/crisperwhisper'))
    for p in ('Scripts/python.exe', 'bin/python'):
        if os.path.exists(os.path.join(v, p)): return os.path.join(v, p)
    raise SystemExit('CrisperWhisper env not found (~/.venvs/crisperwhisper or VEDIT_VENV). It is required: never fall back to plain Whisper. '
                     'Install it as davinci-resolve-video-edit/references/setup-and-troubleshooting.md says (~7 GB: ask first).')


class Ear:
    def __init__(self, hotwords=None):
        self.p = subprocess.Popen([python(), os.path.join(os.path.dirname(os.path.abspath(__file__)), 'listen.py'), 'serve'], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL, text=True, encoding='utf-8'); self.hot = hotwords; self.tmp = {}; atexit.register(self.close)

    def _path(self, x):
        if isinstance(x, str): return os.path.abspath(x)
        if id(x) not in self.tmp:
            f = tempfile.NamedTemporaryFile(suffix='.wav', delete=False); f.close()
            with wave.open(f.name, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
            self.tmp[id(x)] = (f.name, x)
        return self.tmp[id(x)][0]

    def hear(self, x, t0=0.0, t1=None):
        self.p.stdin.write(json.dumps(dict(wav=self._path(x), t0=t0, t1=t1, hot=self.hot)) + '\n'); self.p.stdin.flush()
        while True:
            l = self.p.stdout.readline()
            if not l: raise SystemExit('the CrisperWhisper process died (run scripts/listen.py probe 0 5 to see why)')
            if l.startswith('@@'): r = json.loads(l[2:]); return r['text'], r['words']

    def close(self):
        try: self.p.stdin.close(); self.p.wait(5)
        except Exception: self.p.kill()
        for f, _ in self.tmp.values():
            if os.path.exists(f): os.remove(f)
        self.tmp = {}
