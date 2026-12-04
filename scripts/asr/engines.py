"""Speech models for Koveh Desk, loaded lean: one place for live.py and transcribe.py.

Parakeet runs at 8-bit with the MLX buffer cache capped at 64 MB. That cap is what keeps
RAM down, so callers do not wipe the cache after every phrase: wiping forces the next
phrase to allocate the same buffers again.

Silence never reaches a model. A long file is read in small pieces, and only the loud
parts are decoded, so a quiet meeting does not occupy RAM or the GPU.

On a 15 s slice of a real meeting the direct path matched the old decoder exactly, and
the process stayed near 535 MB. The same slice followed by 45 s of silence took 0.88 s
instead of 3.3 s, and the text stayed with the speech instead of collapsing. A silent
buffer returns in well under a millisecond.
"""
import os, wave

import numpy as np

SR = 16000
PARAKEET = "mlx-community/parakeet-tdt-0.6b-v3"  # multilingual v3, Russian included
WHISPER = "mlx-community/whisper-medium-mlx"
CACHE_LIMIT = 64 * 1024 * 1024  # MLX keeps freed GPU buffers for reuse; cap it at 64 MB
GATE_RMS = 0.006  # loudest sustained level below this is room tone, not speech
CHUNK_S = 48.0  # peak activation stays on one short piece, not a whole meeting
OVERLAP_S = 8.0  # long enough for the token merge to agree with a single pass

_gigaam = {"model": None}


def _lean_mlx():
    import mlx.core as mx
    mx.set_cache_limit(CACHE_LIMIT)
    return mx


def parakeet():
    """Parakeet with its Linear layers quantized to 8 bits."""
    mx = _lean_mlx()
    import mlx.nn as nn
    from parakeet_mlx import from_pretrained
    model = from_pretrained(PARAKEET)
    nn.quantize(model, bits=8, group_size=64,
                class_predicate=lambda _p, m: isinstance(m, nn.Linear) and m.weight.shape[-1] % 64 == 0)
    mx.eval(model.parameters())
    return model


def speech_slice(audio, sr=SR):
    """The loud part of `audio`, or None when there is no sustained speech.

    A single click is not enough: a few 50 ms frames have to stay above the gate, so
    room tone and a tap do not wake the model.
    """
    audio = np.asarray(audio, dtype=np.float32)
    if audio.size == 0:
        return None
    frame = max(1, int(0.05 * sr))
    n = audio.size // frame
    gate = GATE_RMS ** 2
    if n < 6:
        power = float(np.dot(audio, audio) / audio.size)
        return None if power < gate else audio
    energy = (audio[: n * frame].reshape(n, frame) ** 2).mean(axis=1)
    smooth = np.convolve(energy, np.ones(6) / 6.0, mode="valid")
    loud = np.flatnonzero(smooth >= gate)
    if loud.size < 4:
        return None
    first = int(loud[0])
    last = int(loud[-1]) + 6  # smooth[i] covers frames i .. i+5
    pad = 3  # 150 ms, so the first and last phoneme are not cut off
    a = max(0, first - pad) * frame
    b = min(n, last + pad) * frame
    return audio[a:b]


def is_silence(audio, sr=SR):
    return speech_slice(audio, sr) is None


def _parakeet_result(model, audio):
    import mlx.core as mx
    from parakeet_mlx.audio import get_logmel
    pre = model.preprocessor_config
    if audio is None or len(audio) < pre.hop_length:
        return None
    # float32, same as parakeet's own loader. The mel code reinterprets that dtype;
    # bfloat16 audio comes out the wrong shape.
    samples = mx.array(np.ascontiguousarray(audio, dtype=np.float32))
    mel = get_logmel(samples, pre)
    result = model.generate(mel)[0]
    del samples, mel
    return result


def parakeet_array(model, audio):
    """Transcribe a float32 mono buffer. Silence returns "" and does not touch the GPU."""
    heard = speech_slice(audio)
    if heard is None:
        return ""
    return _parakeet_heard(model, heard)


def _parakeet_heard(model, audio: np.ndarray) -> str:
    result = _parakeet_result(model, audio)
    text = "" if result is None else (result.text or "")
    # A few lengths make this Parakeet emit no tokens. The same audio in two halves does.
    if text or len(audio) < 4 * SR:
        return text
    mid = len(audio) // 2
    left = _parakeet_heard(model, audio[:mid])
    right = _parakeet_heard(model, audio[mid:])
    return " ".join(part for part in (left, right) if part)


def read_wav(path, t0, t1):
    """float32 mono between t0 and t1 seconds, without reading the rest of the file."""
    with wave.open(path, "rb") as w:
        rate = w.getframerate()
        n = w.getnframes()
        a = max(0, int(round(t0 * rate)))
        b = min(n, int(round(t1 * rate)))
        if b <= a:
            return np.zeros(0, dtype=np.float32)
        w.setpos(a)
        raw = w.readframes(b - a)
    if not raw:
        return np.zeros(0, dtype=np.float32)
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) * (1.0 / 32768.0)


def wav_duration(path):
    with wave.open(path, "rb") as w:
        rate = w.getframerate() or SR
        return w.getnframes() / rate


def speech_spans(path):
    """(start, end) seconds of sustained speech. Quiet gaps are left out."""
    frame_s = 0.05
    smooth_n, gap_n, pad_n = 6, 12, 3  # 300 ms window, 0.6 s hangover, 150 ms pad
    gate = GATE_RMS ** 2
    with wave.open(path, "rb") as w:
        rate = w.getframerate()
        if w.getsampwidth() != 2 or w.getnchannels() != 1:
            raise ValueError("expected 16-bit mono wav")
        frame = max(1, int(frame_s * rate))
        powers = []
        block = frame * 200  # 10 s per read
        while True:
            raw = w.readframes(block)
            if not raw:
                break
            samples = np.frombuffer(raw, dtype="<i2").astype(np.float32) * (1.0 / 32768.0)
            n = len(samples) // frame
            if n:
                chunk = samples[: n * frame].reshape(n, frame)
                powers.append((chunk * chunk).mean(axis=1))
            if len(raw) < block * 2:
                break
    if not powers:
        return []
    energy = np.concatenate(powers)
    if len(energy) < smooth_n:
        loud = energy >= gate
        firsts = np.flatnonzero(loud)
        if firsts.size == 0:
            return []
        return [(0.0, len(energy) * frame_s)]
    smooth = np.convolve(energy, np.ones(smooth_n) / smooth_n, mode="valid")
    loud = np.zeros(len(energy), dtype=bool)
    loud[smooth_n - 1 :] = smooth >= gate
    spans = []
    in_span, start, quiet = False, 0, 0
    for i, on in enumerate(loud):
        if on:
            if not in_span:
                in_span, start = True, max(0, i - (smooth_n - 1))
            quiet = 0
        elif in_span:
            quiet += 1
            if quiet >= gap_n:
                end = min(len(energy), i - quiet + 1 + pad_n)
                spans.append((start * frame_s, end * frame_s))
                in_span = False
    if in_span:
        spans.append((start * frame_s, len(energy) * frame_s))
    merged = []
    for a, b in spans:
        if b - a < 0.3:
            continue  # a click, not a word
        if merged and a <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    return merged


def group_spans(spans, max_len, max_gap):
    """Join phrases separated by a short pause. A long phrase stays in one piece."""
    groups, cur = [], None
    for a, b in spans:
        if cur is None:
            cur = [a, b]
            continue
        if a - cur[1] <= max_gap and (b - cur[0]) <= max_len:
            cur[1] = b
        else:
            groups.append((cur[0], cur[1]))
            cur = [a, b]
    if cur:
        groups.append((cur[0], cur[1]))
    return groups


def _tokens_text(tokens):
    from parakeet_mlx.alignment import sentences_to_result, tokens_to_sentences
    from parakeet_mlx.parakeet import DecodingConfig
    if not tokens:
        return ""
    return sentences_to_result(tokens_to_sentences(tokens, DecodingConfig().sentence)).text


def _parakeet_span(model, path, a, b):
    from dataclasses import replace
    from parakeet_mlx.alignment import merge_longest_common_subsequence, merge_longest_contiguous
    if b - a <= CHUNK_S:
        result = _parakeet_result(model, read_wav(path, a, b))
        return "" if result is None else result.text
    tokens, pos = [], a
    while pos < b - 0.05:
        end = min(pos + CHUNK_S, b)
        result = _parakeet_result(model, read_wav(path, pos, end))
        if result is not None and result.tokens:
            chunk = [replace(t, start=t.start + pos) for t in result.tokens]
            if not tokens:
                tokens = chunk
            else:
                try:
                    tokens = merge_longest_contiguous(tokens, chunk, overlap_duration=OVERLAP_S)
                except RuntimeError:
                    tokens = merge_longest_common_subsequence(tokens, chunk, overlap_duration=OVERLAP_S)
        if end >= b - 0.01:
            break
        pos = end - OVERLAP_S
    return _tokens_text(tokens)


def parakeet_file(model, path, progress=None):
    """Decode a wav without holding it in memory, and skip everything quiet."""
    spans = group_spans(speech_spans(path), CHUNK_S, 1.0)
    dur = wav_duration(path) or 1.0
    if not spans:
        if progress:
            progress(1.0)
        return ""
    parts = []
    for a, b in spans:
        parts.append(_parakeet_span(model, path, a, b))
        if progress:
            progress(min(1.0, b / dur))
    if progress:
        progress(1.0)
    return " ".join(p for p in parts if p)


def _whisper_kwargs(lang):
    kwargs = {"path_or_hf_repo": WHISPER, "temperature": 0.0, "verbose": None}
    if lang:
        kwargs["language"] = lang
    return kwargs


def whisper_array(audio, lang_box):
    """One greedy pass. Language is detected once per process, then reused."""
    heard = speech_slice(audio)
    if heard is None:
        return ""
    _lean_mlx()
    import mlx_whisper
    result = mlx_whisper.transcribe(heard, **_whisper_kwargs(lang_box["id"]))
    lang_box["id"] = result.get("language") or lang_box["id"]
    return result["text"]


def whisper_file(path, progress=None):
    _lean_mlx()
    import mlx_whisper
    spans = group_spans(speech_spans(path), 120.0, 1.0)
    dur = wav_duration(path) or 1.0
    if not spans:
        if progress:
            progress(1.0)
        return ""
    lang, parts = None, []
    for a, b in spans:
        result = mlx_whisper.transcribe(read_wav(path, a, b), **_whisper_kwargs(lang))
        lang = result.get("language") or lang
        parts.append(result["text"])
        if progress:
            progress(min(1.0, b / dur))
    if progress:
        progress(1.0)
    return " ".join(p for p in parts if p and p.strip())


def load_gigaam():
    """CPU. Metal was no faster on this Mac, and fp16 weights are not supported here."""
    if _gigaam["model"] is not None:
        return _gigaam["model"]
    import gc
    import gigaam
    model = gigaam.load_model("v2_rnnt", fp16_encoder=False, device="cpu")
    gc.collect()  # drop the checkpoint copy now that the weights are in the module
    _gigaam["model"] = model
    return model


def _gigaam_forward(model, audio):
    import torch
    wav = torch.from_numpy(np.ascontiguousarray(audio, dtype=np.float32))
    wav = wav.to(model._device).to(model._dtype).unsqueeze(0)
    length = torch.tensor([wav.shape[-1]], device=model._device)
    with torch.inference_mode():
        encoded, encoded_len = model.forward(wav, length)
        return model.decoding.decode(model.head, encoded, encoded_len)[0]


def gigaam_array(model, audio):
    heard = speech_slice(audio)
    if heard is None:
        return ""
    limit = 20 * SR  # the model rejects anything past ~25 s
    parts = []
    for i in range(0, len(heard), limit):
        text = _gigaam_forward(model, heard[i : i + limit])
        if text:
            parts.append(text)
    return " ".join(parts)


def gigaam_file(path, progress=None):
    model = load_gigaam()
    spans = group_spans(speech_spans(path), 20.0, 0.8)
    dur = wav_duration(path) or 1.0
    if not spans:
        if progress:
            progress(1.0)
        return ""
    parts = []
    for a, b in spans:
        t = a
        while t < b - 0.05:
            end = min(b, t + 20.0)
            text = gigaam_array(model, read_wav(path, t, end))
            if text:
                parts.append(text)
            t = end
        if progress:
            progress(min(1.0, b / dur))
    if progress:
        progress(1.0)
    return " ".join(parts)


def aligned_take(n_fresh, hop, need, cap):
    """How many new samples to decode now. 0 while the chunk is still short."""
    if hop <= 0 or n_fresh < need:
        return 0
    take = (n_fresh // hop) * hop
    cap -= cap % hop
    if cap < hop:
        cap = hop
    return min(take, max(need - (need % hop) or hop, cap))


def install_quantized_attention(model) -> None:
    """Streaming builds a new attention module and copies weights into it.

    Those weights are 8-bit (scales and biases). A fresh module is still float,
    so the copy fails and the live transcript dies before the first word.
    Quantize the new module first, the same way the model was quantized.
    """
    import mlx.nn as nn
    from mlx.utils import tree_flatten
    from parakeet_mlx.attention import (
        MultiHeadAttention,
        RelPositionMultiHeadAttention,
        RelPositionMultiHeadLocalAttention,
    )

    def quantize_linears(module) -> None:
        nn.quantize(
            module,
            bits=8,
            group_size=64,
            class_predicate=lambda _path, layer: isinstance(layer, nn.Linear)
            and getattr(layer, "weight", None) is not None
            and layer.weight.shape[-1] % 64 == 0,
        )

    def swap(layer, name, context_size=(256, 256)):
        args = layer.args
        if name == "rel_pos":
            new = RelPositionMultiHeadAttention(
                args.n_heads,
                args.d_model,
                bias=args.use_bias,
                pos_bias_u=args.pos_bias_u,
                pos_bias_v=args.pos_bias_v,
            )
        elif name == "rel_pos_local_attn":
            size = context_size if context_size is not None else (-1, -1)
            new = RelPositionMultiHeadLocalAttention(
                args.n_heads,
                args.d_model,
                bias=args.use_bias,
                pos_bias_u=args.pos_bias_u,
                pos_bias_v=args.pos_bias_v,
                context_size=size,
            )
        else:
            new = MultiHeadAttention(args.n_heads, args.d_model, bias=True)
        quantize_linears(new)
        new.load_weights(tree_flatten(layer.self_attn.parameters()))
        layer.self_attn = new

    for layer in model.encoder.layers:
        layer.set_attention_model = lambda name, context_size=(256, 256), layer=layer: swap(
            layer, name, context_size
        )


class ParakeetStream:
    """Incremental Parakeet. Each step decodes a short new chunk plus a small left context,
    instead of the whole phrase from scratch. The MLX cache stays: closing does not wipe it.
    """

    # Encoder frames, not samples. ~4 s of lookback, a short draft horizon.
    CONTEXT = (48, 6)
    DEPTH = 2
    STEP_S = 0.32
    CAP_S = 1.6

    def __init__(self, model):
        import mlx.core as mx
        self.mx = mx
        self.model = model
        self.hop = int(model.preprocessor_config.hop_length)
        self.step = int(self.STEP_S * SR)
        self.cap = int(self.CAP_S * SR)
        install_quantized_attention(model)
        self.streamer = model.transcribe_stream(context_size=self.CONTEXT, depth=self.DEPTH)
        self.streamer.__enter__()
        self.samples_fed = 0
        self.text = ""

    def offer(self, audio):
        """Feed the unseen tail of `audio` (the whole phrase so far). (text or None, ran)."""
        audio = np.ascontiguousarray(np.asarray(audio, dtype=np.float32).reshape(-1))
        fresh = audio[self.samples_fed :]
        take = aligned_take(fresh.size, self.hop, self.step, self.cap)
        if take <= 0:
            return None, False
        self.streamer.add_audio(self.mx.array(np.ascontiguousarray(fresh[:take])))
        self.samples_fed += take
        text = " ".join(_tokens_text(self.streamer.finalized_tokens + self.streamer.draft_tokens).split())
        changed = text != self.text
        self.text = text
        return (text if changed else None), True

    def text_before(self, seconds):
        tokens = [t for t in self.streamer.finalized_tokens + self.streamer.draft_tokens if t.start < seconds]
        return " ".join(_tokens_text(tokens).split())

    def finish(self, audio):
        audio = np.ascontiguousarray(np.asarray(audio, dtype=np.float32).reshape(-1))
        fresh = audio[self.samples_fed :]
        if fresh.size:
            take = ((fresh.size + self.hop - 1) // self.hop) * self.hop
            chunk = np.zeros(take, dtype=np.float32)
            chunk[: fresh.size] = fresh
            self.streamer.add_audio(self.mx.array(chunk))
            self.samples_fed = audio.size
            self.text = " ".join(
                _tokens_text(self.streamer.finalized_tokens + self.streamer.draft_tokens).split()
            )
        return self.text

    def close(self):
        if self.streamer is None:
            return
        try:
            self.model.encoder.set_attention_model("rel_pos")
        except Exception:
            pass
        self.streamer = None


def segment_engine(name):
    """fn(float32 audio) -> text, for short segments (live transcript)."""
    if name == "whisper":
        lang_box = {"id": None}

        def run(audio, _box=lang_box):
            return whisper_array(audio, _box)

        return run
    if name == "gigaam":
        load_gigaam()
        return lambda audio: gigaam_array(_gigaam["model"], audio)
    model = parakeet()
    return lambda audio: parakeet_array(model, audio)


def release():
    """Hand the GPU buffers back once a finished recording has been decoded."""
    import gc, sys
    mx = sys.modules.get("mlx.core")
    if mx is not None:
        mx.clear_cache()
    torch = sys.modules.get("torch")
    if torch is not None and getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        torch.mps.empty_cache()
    gc.collect()


def _self_check():
    import tempfile
    silence = np.zeros(SR, dtype=np.float32)
    if not is_silence(silence):
        raise SystemExit("silence")
    tone = np.zeros(SR * 3, dtype=np.float32)
    n = np.arange(SR)
    tone[SR : 2 * SR] = 0.05 * np.sin(2 * np.pi * 220 * n / SR).astype(np.float32)
    heard = speech_slice(tone)
    if heard is None or len(heard) >= len(tone) - SR // 2:
        raise SystemExit("slice")
    path = os.path.join(tempfile.mkdtemp(), "t.wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((tone * 32767).astype("<i2").tobytes())
    spans = speech_spans(path)
    if len(spans) != 1 or spans[0][0] < 0.4 or spans[0][1] > 2.6:
        raise SystemExit("spans %s" % (spans,))
    hop, step, cap = 160, 5120, 32000
    if aligned_take(4000, hop, step, cap) != 0:
        raise SystemExit("early chunk")
    if aligned_take(step, hop, step, cap) != step:
        raise SystemExit("one chunk")
    if aligned_take(100000, hop, step, cap) != cap:
        raise SystemExit("capped chunk")
    print("engines ok")


if __name__ == "__main__":
    _self_check()
