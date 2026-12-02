"""On-device speech-to-text for Koveh Desk recordings. Runs in ~/.koveh-drop/asr (venv).

  asr/bin/python transcribe.py <parakeet|whisper|gigaam> <audio> <out.txt>

Prints progress lines "progress <0..1>" and finally one JSON line {"ok": true, "chars": n, "seconds": s}.
Quiet parts of the recording are not decoded. The wav is read in pieces, not loaded whole.
"""
import json, os, subprocess, sys, tempfile, time

FFMPEG = "/opt/homebrew/bin/ffmpeg"


def progress(x):
    print("progress %.3f" % x, flush=True)


def to_wav(src, dst):
    subprocess.run(
        [FFMPEG, "-nostdin", "-loglevel", "error", "-y", "-i", src, "-ac", "1", "-ar", "16000", dst],
        check=True,
    )


def main():
    from engines import gigaam_file, parakeet, parakeet_file, release, whisper_file

    engine, src, out = sys.argv[1:4]
    started = time.time()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, "audio.wav")
            to_wav(src, wav)
            if engine == "whisper":
                text = whisper_file(wav, progress)
            elif engine == "gigaam":
                text = gigaam_file(wav, progress)
            else:
                text = parakeet_file(parakeet(), wav, progress)
        text = " ".join(text.split())
        with open(out, "w") as fh:
            fh.write(text + "\n")
        print(json.dumps({"ok": True, "chars": len(text), "seconds": round(time.time() - started, 1)}), flush=True)
    finally:
        release()


if __name__ == "__main__":
    main()
