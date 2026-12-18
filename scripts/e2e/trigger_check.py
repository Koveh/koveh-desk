"""Sound trigger check for scripts/e2e.js: trains on a made-up whistle, then listens to a recording
with two whistles, key clicks and speech in it. Prints the triggers, one per line."""
import os, subprocess, sys, tempfile

import numpy as np
from scipy.io import wavfile

R = 16000
rng = np.random.default_rng(1)
script, work = sys.argv[1], tempfile.mkdtemp()


def whistle(v):
    t = np.arange(int(R * 0.45 * (1 + 0.1 * v))) / R
    f = 1400 + 900 * t / t[-1] + 30 * v
    return 0.5 * np.sin(2 * np.pi * np.cumsum(f) / R) * np.hanning(len(t))


def clicks():
    x = np.zeros(int(R * 1.2))
    for i in range(6):
        p = int(R * 0.18 * i) + 200
        x[p:p + 160] += rng.normal(0, 0.4, 160) * np.exp(-np.arange(160) / 30)
    return x


def write(path, x):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wavfile.write(path, R, (np.clip(x, -1, 1) * 32767).astype(np.int16))


def noise(n):
    return rng.normal(0, 0.003, n)


for k in range(5):
    x = noise(int(R * 2.5))
    s = whistle(rng.uniform(-1, 1))
    x[4000:4000 + len(s)] += s
    write(f"{work}/s1/take{k + 1}.wav", x)
os.makedirs(f"{work}/ignore", exist_ok=True)
aiff = f"{work}/speech.aiff"
subprocess.run(["/usr/bin/say", "-o", aiff, "open the file please"], check=True)
subprocess.run(["/opt/homebrew/bin/ffmpeg", "-loglevel", "error", "-y", "-i", aiff, "-ac", "1", "-ar", str(R), f"{work}/speech.wav"], check=True)
speech = wavfile.read(f"{work}/speech.wav")[1].astype(np.float32) / 32768 * 0.6
x = noise(R * 16)
for at, s in [(2, whistle(0.3)), (5, clicks()), (8, speech), (12, whistle(-0.5))]:
    x[int(R * at):int(R * at) + len(s)] += s
write(f"{work}/stream.wav", x)
subprocess.run([sys.executable, script, "train", f"{work}/s1"], check=True, capture_output=True)
out = subprocess.run([sys.executable, script, "listen", work, "1", "1"], env={**os.environ, "TRIGGER_INPUT": f"{work}/stream.wav"}, capture_output=True, text=True).stdout
print("\n".join(line for line in out.splitlines() if line.startswith("trigger")))
