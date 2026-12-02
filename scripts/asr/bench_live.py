"""Time the old full-phrase draft against streaming chunks. Run while live.py is not.

  ~/.koveh-drop/asr/bin/python bench_live.py [seconds]
"""
import sys, time

import numpy as np

SR = 16000


def speech(seconds):
    n = int(seconds * SR)
    t = np.arange(n, dtype=np.float32) / SR
    # A few tones, loud enough to pass the silence gate, not a real utterance.
    wave = 0.08 * np.sin(2 * np.pi * 180 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 3 * t))
    return wave.astype(np.float32)


def main():
    seconds = float(sys.argv[1]) if len(sys.argv) > 1 else 8.0
    audio = speech(seconds)
    from engines import ParakeetStream, parakeet, parakeet_array

    model = parakeet()
    t0 = time.perf_counter()
    parakeet_array(model, audio)
    full = time.perf_counter() - t0

    stream = ParakeetStream(model)
    step = int(0.32 * SR)
    streamed = 0.0
    first = None
    started = time.perf_counter()
    for i in range(step, len(audio) + 1, step):
        tick = time.perf_counter()
        text, _ran = stream.offer(audio[:i])
        streamed += time.perf_counter() - tick
        if first is None and text:
            first = time.perf_counter() - started
    stream.close()
    steps = max(1, len(audio) // step)
    print(
        "full %.2fs audio took %.2fs (%.2fx). stream %d steps, %.2fs total, %.0f ms/step, first text %.2fs"
        % (seconds, full, seconds / full if full else 0, steps, streamed, 1000 * streamed / steps, first or -1)
    )


if __name__ == "__main__":
    main()
