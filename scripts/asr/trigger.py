"""Sound triggers for Koveh Desk: learn a short sound from a few takes, then listen for it.

  python trigger.py record <out.wav> <seconds>          -> {"ok": true, "quiet": false}
  python trigger.py train <sound dir>                   -> {"ok": true, "threshold": t}
  python trigger.py listen <root> <sensitivity> <typing> -> "ready", then per loud moment one JSON
        line {"event": distance, "threshold": t, "id": "s1" | null, "reason": "..."} and, on a hit,
        "trigger s1". <root> holds s1/, s2/... (take*.wav, model.npz) and ignore/clip*.wav.

A sound is described by its log-mel spectrogram, squeezed to a fixed number of time steps, so a
clap or a whistle is compared by shape and timbre, not loudness. A hit needs 3 of the 5 takes to
agree. Sounds recorded into ignore/ (typing, the room) veto a match when they are closer.
Runs in ~/.koveh-drop/asr (numpy, scipy). The microphone comes through ffmpeg; set
TRIGGER_INPUT=<file.wav> to listen to a file instead (tests).
"""
import glob, json, os, subprocess, sys, time

import numpy as np
from scipy.io import wavfile
from scipy.signal import stft

RATE = 16000
MELS = 32
STEPS = 12
FFMPEG = "/opt/homebrew/bin/ffmpeg"
COOLDOWN = 2.0
AGREE = 3


def say(obj):
    print(json.dumps(obj) if isinstance(obj, dict) else obj, flush=True)


def mel_bank():
    def hz_to_mel(f):
        return 2595 * np.log10(1 + f / 700)
    mels = np.linspace(hz_to_mel(60), hz_to_mel(7600), MELS + 2)
    hz = 700 * (10 ** (mels / 2595) - 1)
    bins = np.floor((512 + 1) * hz / RATE).astype(int)
    bank = np.zeros((MELS, 257))
    for i in range(MELS):
        a, b, c = bins[i], bins[i + 1], bins[i + 2]
        bank[i, a:b] = (np.arange(a, b) - a) / max(b - a, 1)
        bank[i, b:c] = (c - np.arange(b, c)) / max(c - b, 1)
    return bank


BANK = mel_bank()


def read(path):
    rate, x = wavfile.read(path)
    x = x.astype(np.float32)
    if x.ndim > 1:
        x = x.mean(axis=1)
    if np.abs(x).max() > 1.5:
        x /= 32768.0
    if rate != RATE:
        x = np.interp(np.arange(0, len(x), rate / RATE), np.arange(len(x)), x)
    return x


def frames_db(x):
    _, _, z = stft(x, RATE, nperseg=512, noverlap=352)
    power = np.abs(z) ** 2
    return 10 * np.log10(BANK @ power + 1e-10)  # MELS x frames, 10 ms hop


def active(x):
    """The loud part of a clip: frames within 25 dB of its peak, with a little margin."""
    spec = frames_db(x)
    energy = spec.max(axis=0)
    on = np.where(energy > energy.max() - 25)[0]
    if not len(on):
        return spec
    return spec[:, max(0, on[0] - 2): on[-1] + 3]


def describe(spec):
    """Fixed-size, loudness-free description: STEPS time slices x MELS bands, centred."""
    if spec.shape[1] < 2:
        spec = np.repeat(spec, 2, axis=1)
    idx = np.linspace(0, spec.shape[1] - 1, STEPS)
    out = np.stack([np.interp(idx, np.arange(spec.shape[1]), band) for band in spec])
    out = out - out.mean()
    return (out / (np.linalg.norm(out) + 1e-9)).ravel()


def distance(a, b):
    return float(1 - np.dot(a, b))


def record(out, seconds):
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    cmd = [FFMPEG, "-nostdin", "-loglevel", "error", "-y", "-f", "avfoundation", "-i", ":default",
           "-t", str(seconds), "-ac", "1", "-ar", str(RATE), out]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not os.path.exists(out):
        return say({"ok": False, "error": "Could not use the microphone: " + (res.stderr.strip().splitlines() or ["no answer"])[-1]})
    x = read(out)
    say({"ok": True, "quiet": bool(np.abs(x).max() < 0.02), "seconds": round(len(x) / RATE, 2)})


def train(folder):
    takes = sorted(glob.glob(os.path.join(folder, "take*.wav")))
    if len(takes) < AGREE:
        return say({"ok": False, "error": f"Record at least {AGREE} takes."})
    feats = np.stack([describe(active(read(t))) for t in takes])
    lengths = [active(read(t)).shape[1] / 100 for t in takes]
    # How far each take is from the others: the spread the sound naturally has.
    d = np.array([[distance(a, b) for b in feats] for a in feats])
    spread = np.sort(d + np.eye(len(feats)) * 9, axis=1)[:, AGREE - 2]
    threshold = float(np.clip(np.max(spread) * 1.5, 0.08, 0.6))
    np.savez(os.path.join(folder, "model.npz"), feats=feats, threshold=threshold, seconds=float(np.median(lengths)))
    say({"ok": True, "threshold": round(threshold, 3), "takes": len(takes)})


def typing_now():
    """Seconds since the last key or mouse event (HIDIdleTime), so typing does not fire triggers."""
    try:
        out = subprocess.run(["/usr/sbin/ioreg", "-c", "IOHIDSystem", "-d", "4"], capture_output=True, text=True, timeout=2).stdout
        ns = int(out.split('"HIDIdleTime" = ')[1].split()[0])
        return ns / 1e9 < 0.6
    except Exception:
        return False


def stream():
    source = os.environ.get("TRIGGER_INPUT")
    if source:
        x = read(source)
        for i in range(0, len(x), 1600):
            yield x[i:i + 1600]
        return
    cmd = [FFMPEG, "-nostdin", "-loglevel", "error", "-f", "avfoundation", "-i", ":default",
           "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-"]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    while True:
        chunk = proc.stdout.read(3200)  # 0.1 s
        if not chunk:
            raise SystemExit((proc.stderr.read() or b"Microphone stopped").decode(errors="replace").strip().splitlines()[-1])
        yield np.frombuffer(chunk, dtype=np.int16).astype(np.float32) / 32768.0


def listen(root, sensitivity, ignore_typing):
    models = {}
    for path in sorted(glob.glob(os.path.join(root, "s*", "model.npz"))):
        m = np.load(path)
        models[os.path.basename(os.path.dirname(path))] = (m["feats"], float(m["threshold"]) * sensitivity, float(m["seconds"]))
    if not models:
        raise SystemExit("No trained sound.")
    ignore = [describe(active(read(p))[:, i:i + 150]) for p in glob.glob(os.path.join(root, "ignore", "clip*.wav"))
              for i in range(0, max(1, active(read(p)).shape[1] - 50), 50)]
    window = min(2.5, max(s for _, _, s in models.values()) + 0.4)
    buf = np.zeros(0, dtype=np.float32)
    noise = None
    pending = None  # seconds of audio still to collect after a loud start
    last_hit = 0.0
    clock = 0.0
    say("ready")
    for chunk in stream():
        clock += len(chunk) / RATE
        buf = np.concatenate([buf, chunk])[-int(RATE * (window + 0.5)):]
        level = 20 * np.log10(np.sqrt(np.mean(chunk ** 2)) + 1e-9)
        noise = level if noise is None else (0.97 * noise + 0.03 * level if pending is None else noise)
        if pending is None:
            if level > noise + 12 and clock - last_hit > COOLDOWN:
                pending = window
            continue
        pending -= len(chunk) / RATE
        if pending > 0:
            continue
        pending = None
        clip = buf[-int(RATE * (window + 0.2)):]
        feat = describe(active(clip))
        best = None
        for sid, (feats, threshold, _) in models.items():
            dists = np.sort([distance(feat, f) for f in feats])
            score = float(dists[AGREE - 1])
            if best is None or score - threshold < best[1] - best[2]:
                best = (sid, score, threshold)
        sid, score, threshold = best
        reason = ""
        if score > threshold:
            reason, sid = "different sound", None
        elif ignore and min(distance(feat, f) for f in ignore) < score:
            reason, sid = "sounds like an ignored sound", None
        elif ignore_typing and not os.environ.get("TRIGGER_INPUT") and typing_now():
            reason, sid = "typing", None
        say({"event": round(score, 3), "threshold": round(threshold, 3), "id": sid, "reason": reason})
        if sid:
            last_hit = clock
            say(f"trigger {sid}")


def main():
    cmd, args = sys.argv[1], sys.argv[2:]
    try:
        if cmd == "record":
            record(args[0], float(args[1]))
        elif cmd == "train":
            train(args[0])
        elif cmd == "listen":
            listen(args[0], float(args[1]), args[2] != "0")
        else:
            say({"ok": False, "error": f"unknown command {cmd}"})
    except SystemExit:
        raise
    except Exception as error:  # the app shows the last line
        if cmd == "listen":
            raise SystemExit(str(error))
        say({"ok": False, "error": str(error)})


if __name__ == "__main__":
    main()
