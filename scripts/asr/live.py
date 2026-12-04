"""Live transcription for a running Koveh Desk recording. Runs in ~/.koveh-drop/asr (venv).

  asr/bin/python live.py <parakeet|whisper|gigaam> <first_seconds>

stdin (JSON lines from Desk):
  {"lane": "system"|"mic", "pcm": path, "start": host_seconds}   a track appeared (16 kHz mono s16le)
  {"done": [k, ...]}                                              segments Desk already has (panel reopened)
  {"final": true}                                                 recording stopped: finish the tail, exit
  {"stop": true}                                                  panel closed: exit now
stdout (JSON lines):
  {"type": "ready"}
  {"type": "segment", "k": n, "start": sec, "text": "...", "final": true|false}   final=false is a draft
  {"type": "progress", "done": n, "total": n}                                      backfill status
  {"type": "complete"}

The timeline is cut into segments of MIN_SEG..MAX_SEG seconds, each cut at the quietest moment
(a pause between phrases), so sentences are rarely split. Cuts depend only on the audio, so they
come out the same when the panel is reopened. Parakeet streams the phrase being spoken: a new
chunk is decoded about three times a second, and those words show up as a draft. The text
that gets copied is still one full pass of each phrase. Other engines draft the whole open
phrase. Order of work: whatever is being said now, then the last <first_seconds>, then the
start of the meeting.
"""
import json, os, sys, tempfile, threading, time, wave

import numpy as np

SR = 16000
MIN_SEG, MAX_SEG = 10.0, 18.0
DRAFT_EVERY = 4.0  # non-streaming engines only; a draft re-reads the whole open phrase
PARAKEET = "mlx-community/parakeet-tdt-0.6b-v3"
WHISPER = "mlx-community/whisper-medium-mlx"

lanes = {}  # name -> (pcm path, start host seconds)
state = {"final": False, "stop": False}
done = set()  # final segments
lock = threading.Lock()


def emit(**obj):
    print(json.dumps(obj, ensure_ascii=False), flush=True)


def read_commands():
    for line in sys.stdin:
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        with lock:
            if "lane" in msg:
                lanes[msg["lane"]] = (msg["pcm"], float(msg["start"]))
            if "done" in msg:
                done.update(int(k) for k in msg["done"])
            if msg.get("final"):
                state["final"] = True
            if msg.get("stop"):
                state["stop"] = True
    state["stop"] = True  # Desk went away


def load_engine(name):
    """(fn(audio)->text, parakeet model or None). One model, shared with the stream."""
    from engines import parakeet, parakeet_array, segment_engine
    if name in ("whisper", "gigaam"):
        return segment_engine(name), None
    model = parakeet()
    return (lambda audio, m=model: parakeet_array(m, audio)), model


class OpenPhrase:
    """The segment being spoken, decoded as audio arrives."""

    def __init__(self, model):
        from engines import ParakeetStream
        self.model = model
        self.Stream = ParakeetStream
        self.stream = None
        self.k = None
        self.t0 = 0.0

    def begin(self, k, t0):
        self.close()
        self.k = k
        self.t0 = t0
        self.stream = self.Stream(self.model)

    def close(self):
        if self.stream is not None:
            self.stream.close()
        self.stream = None
        self.k = None

    def text_before(self, cut):
        return self.stream.text_before(max(0.0, cut - self.t0))

    def finish(self, audio):
        return self.stream.finish(audio)

    def offer(self, audio):
        return self.stream.offer(audio)


def snapshot():
    with lock:
        return dict(lanes)


def timeline(ls):
    """(origin host seconds, seconds of audio available) across tracks."""
    origin = min(start for _, start in ls.values())
    end = max(start + os.path.getsize(p) / 2 / SR for p, start in ls.values() if os.path.exists(p))
    return origin, max(0.0, end - origin)


def read_range(ls, origin, t0, t1):
    """Sum of the tracks between t0 and t1 (seconds from origin) as float32."""
    n = int((t1 - t0) * SR)
    out = np.zeros(n, dtype=np.float32)
    for path, start in ls.values():
        first = int(round((origin + t0 - start) * SR))
        lo = max(0, first)
        if not os.path.exists(path) or n <= 0:
            continue
        data = np.fromfile(path, dtype="<i2", count=max(0, n - (lo - first)), offset=lo * 2)
        at = lo - first
        out[at:at + len(data)] += data.astype(np.float32) / 32768.0
    return out


def extend_bounds(bounds, ls, origin, end):
    """Append cut points while a full MAX_SEG window is recorded past the last one."""
    while end - bounds[-1] >= MAX_SEG:
        base = bounds[-1] + MIN_SEG
        audio = read_range(ls, origin, base, bounds[-1] + MAX_SEG)
        frame = int(0.05 * SR)  # 50 ms frames
        n = len(audio) // frame
        energy = (audio[: n * frame].reshape(n, frame) ** 2).mean(axis=1)
        smooth = np.convolve(energy, np.ones(6) / 6, mode="valid")  # quietest 300 ms
        bounds.append(round(base + (int(smooth.argmin()) + 3) * 0.05, 2))


def clean(text):
    return " ".join((text or "").split())


def settle_phrase(phrase, bounds, complete, done_set):
    """A cut landed inside the phrase we were streaming. Show it, then start the next one.

    The streamed line is a draft. It is not marked done: the full pass replaces it, and that
    pass is the text that gets copied.
    """
    while phrase.k is not None and phrase.k < complete and phrase.k not in done_set:
        k = phrase.k
        text = phrase.text_before(bounds[k + 1])
        if text:
            emit(type="segment", k=k, start=round(bounds[k], 2), text=text, final=False)
        nxt = k + 1
        if nxt < complete:
            phrase.close()  # fully recorded already; the batch path below will do it
            break
        phrase.begin(nxt, bounds[nxt])


def stream_open(phrase, ls, origin, bounds, complete, end, finishing, done_set):
    """Decode the words being said. Returns True when the GPU ran, so backfill waits."""
    from engines import is_silence
    if phrase.k is not None and phrase.k < complete:
        settle_phrase(phrase, bounds, complete, done_set)
    if complete in done_set:
        return False
    t0 = bounds[complete]
    audio = read_range(ls, origin, t0, end)
    if phrase.k != complete:
        phrase.begin(complete, t0)
    if finishing:
        if end - t0 <= 0.3:
            return False
        text = "" if is_silence(audio) else phrase.finish(audio)
        emit(type="segment", k=complete, start=round(t0, 2), text=text, final=True)
        done_set.add(complete)
        phrase.close()
        return True
    text, ran = phrase.offer(audio)
    if text:
        emit(type="segment", k=complete, start=round(t0, 2), text=text, final=False)
    return ran


def main():
    from engines import is_silence

    # The panel discards this process's stderr. Keep the traceback, or the next failure
    # looks like a blank transcript again.
    sys.stderr = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "live.err"), "a", buffering=1)
    engine, first_seconds = sys.argv[1], float(sys.argv[2])
    threading.Thread(target=read_commands, daemon=True).start()
    run, model = load_engine(engine)
    phrase = OpenPhrase(model) if model is not None else None
    emit(type="ready")
    while not snapshot() and not state["stop"]:
        time.sleep(0.05)
    priority = None  # segments covering the last <first_seconds> when the panel opened
    first_new = 0  # segments from here on are "new"; earlier ones are backfill
    last_draft = 0.0
    draft_len = 0.0
    draft_end = None  # how far into the open phrase a draft has already looked
    last_complete = -1
    bounds = [0.0]
    while not state["stop"]:
        ls = snapshot()
        origin, end = timeline(ls)
        extend_bounds(bounds, ls, origin, end)
        complete = len(bounds) - 1  # segments [0, complete) are fully recorded; `complete` is being spoken
        if complete != last_complete:
            last_complete, draft_len, draft_end = complete, 0.0, None
        if priority is None:
            first_new = complete
            lo = max(k for k, b in enumerate(bounds) if b <= max(0.0, end - first_seconds))
            priority = list(range(complete, lo - 1, -1))  # newest first, partial one included
        finishing = state["final"]
        # Recording stopped: drop the stream and let the full pass write the copied text.
        if finishing and phrase is not None:
            phrase.close()
            phrase = None
        # The open phrase goes first. A streaming step is small, so new words are not stuck
        # behind the start of the meeting.
        if phrase is not None and stream_open(phrase, ls, origin, bounds, complete, end, finishing, done):
            if finishing and complete in done and not [p for p in range(complete) if p not in done]:
                break
            continue
        k, final = None, True
        todo = [p for p in priority if p not in done and p < complete]
        if todo:
            k = todo[0]
        else:
            fresh = [p for p in range(first_new, complete) if p not in done]
            tail = end - bounds[-1]
            if fresh:
                k = fresh[0]
            elif phrase is None and finishing and complete not in done and tail > 0.3:
                k = complete  # last, partial segment once nothing more will be recorded
            elif phrase is None and not finishing and tail >= 1.0 and time.time() - last_draft >= DRAFT_EVERY and tail - draft_len >= 0.5:
                k, final = complete, False
            elif not finishing:
                old = [p for p in range(0, first_new) if p not in done]
                if old:
                    k = old[0]
        if k is None:
            if finishing and (phrase is None or complete in done):
                break
            time.sleep(0.05)
            continue
        t0 = bounds[k]
        t1 = bounds[k + 1] if k + 1 < len(bounds) else end
        if final:
            # The stream leaves the model on local attention. A full pass in that state
            # writes the wrong words, so put the normal attention back first.
            if phrase is not None:
                phrase.close()
            # One full pass for the text that gets copied. Quiet phrases stay empty.
            audio = read_range(ls, origin, t0, t1)
            text = "" if is_silence(audio) else clean(run(audio))
        else:
            # Pauses are free: the model runs only when the audio since the last draft
            # actually contains speech, and then once, on the whole phrase.
            audio = read_range(ls, origin, t0, t1)
            new_from = t0 if draft_end is None else draft_end
            new_n = int(max(0.0, t1 - new_from) * SR)
            new_part = audio[-new_n:] if 0 < new_n < len(audio) else audio
            if is_silence(new_part):
                last_draft = time.time()
                draft_len = t1 - t0
                draft_end = t1
                continue
            text = clean(run(audio))
            draft_end = t1
        emit(type="segment", k=k, start=round(t0, 2), text=text, final=final)
        if final:
            done.add(k)
            if k < first_new:
                emit(type="progress", done=len([p for p in done if p < first_new]), total=first_new)
        else:
            last_draft = time.time()
            draft_len = t1 - t0
    if phrase is not None:
        phrase.close()
    emit(type="complete")


if __name__ == "__main__":
    main()
