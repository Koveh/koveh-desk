import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Group, GroupLabel, GroupRow } from "./ui/group";

const ENGINES = [
  { id: "none", title: "None", hint: "Stay unloaded" },
  { id: "gigaam", title: "GigaAM", hint: "Russian. Weights later; Chromium draft now" },
  { id: "parakeet", title: "Parakeet", hint: "Other languages, later" },
];

function isFiller(text) {
  const t = String(text || "")
    .toLowerCase()
    .replace(/[.,!?…]/g, "")
    .trim();
  if (t.length < 3) return true;
  return /^(так\s*)+$|^(э+м*|эм+|ну+|блин|бля+|hmm+|uh+|um+)\s*$/.test(t);
}

const MODELS = [
  { id: "neural", title: "Neural", hint: "Premium. Yelena for Russian, Nora for English." },
  { id: "compact", title: "Compact", hint: "Milena, Samantha. Smaller, still clear." },
  { id: "system", title: "System", hint: "One installed voice per language." },
  { id: "eloquence", title: "Eloquence", hint: "Character voices." },
  { id: "classic", title: "Classic", hint: "Alex and the old Mac effects." },
  { id: "local", title: "On this browser", hint: "Voices stored on the machine." },
  { id: "remote", title: "Network", hint: "Browser voices that fetch on first use." },
];

const RATES = [
  { id: 0.45, title: "Slow" },
  { id: 0.5, title: "Normal" },
  { id: 0.58, title: "Fast" },
];

function browserVoices() {
  const list = window.speechSynthesis?.getVoices?.() || [];
  return list.map((voice) => ({
    id: voice.voiceURI,
    name: voice.name,
    lang: voice.lang,
    model: voice.localService ? "local" : "remote",
  }));
}

function preferVoice(pool) {
  const hit =
    pool.find((voice) => voice.lang.toLowerCase().startsWith("ru") && /yelena/i.test(voice.name)) ||
    pool.find((voice) => voice.lang.toLowerCase().startsWith("ru")) ||
    pool.find((voice) => voice.lang.toLowerCase().startsWith("en")) ||
    pool[0];
  return hit ? hit.id : "";
}

function speakInBrowser(text, voiceId, rate) {
  const synth = window.speechSynthesis;
  if (!synth) return Promise.resolve({ error: "No speech synthesis in this browser." });
  synth.cancel();
  return new Promise((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    const voice = synth.getVoices().find((item) => item.voiceURI === voiceId);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    }
    utter.rate = Math.min(1.4, Math.max(0.7, Number(rate) / 0.5));
    utter.onend = () => resolve({ running: false });
    utter.onerror = (event) => resolve({ error: event.error || "speech error" });
    synth.speak(utter);
  });
}

function SpeakBox({ lines, settings, onChange }) {
  const [voices, setVoices] = useState([]);
  const [text, setText] = useState("Привет. Это Koveh Desk.");
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const gen = useRef(0);
  const model = settings.ttsModel || "neural";
  const rate = Number(settings.ttsRate) || 0.5;
  const [inApp, setInApp] = useState(false);

  useEffect(() => {
    setInApp(Boolean(window.desk?.ttsVoices));
    let alive = true;
    async function load() {
      if (window.desk?.ttsVoices) {
        const next = await window.desk.ttsVoices();
        if (alive) setVoices(next);
        return;
      }
      if (alive) setVoices(browserVoices());
    }
    load().catch((err) => setError(err.message || "Could not list voices."));
    const synth = window.speechSynthesis;
    if (synth) synth.addEventListener("voiceschanged", load);
    return () => {
      alive = false;
      if (synth) synth.removeEventListener("voiceschanged", load);
    };
  }, []);

  const visible = voices.filter((voice) => voice.model === model);
  const models = MODELS.filter((item) => voices.some((voice) => voice.model === item.id));
  const groups = visible.reduce((map, voice) => {
    if (!map.has(voice.lang)) map.set(voice.lang, []);
    map.get(voice.lang).push(voice);
    return map;
  }, new Map());

  useEffect(() => {
    if (!voices.length) return;
    const nextModel = voices.some((voice) => voice.model === model) ? model : voices[0].model;
    const pool = voices.filter((voice) => voice.model === nextModel);
    const patch = {};
    if (nextModel !== model) patch.ttsModel = nextModel;
    if (!pool.some((voice) => voice.id === settings.ttsVoice)) patch.ttsVoice = preferVoice(pool);
    if (Object.keys(patch).length) onChange(patch);
  }, [voices, model, settings.ttsVoice, onChange]);

  async function speak() {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) {
      setError("Nothing to read.");
      return;
    }
    const mine = gen.current + 1;
    gen.current = mine;
    setSpeaking(true);
    setError("");
    const result = inApp
      ? await window.desk.ttsSpeak({ text: clean, voice: settings.ttsVoice, rate })
      : await speakInBrowser(clean, settings.ttsVoice, rate);
    if (gen.current !== mine) return;
    setSpeaking(false);
    if (result?.error) setError(result.error);
  }

  function stop() {
    gen.current += 1;
    if (inApp) window.desk.ttsStop();
    else window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  return (
    <div>
      <p className="mb-2 px-1 text-[12px] text-muted-foreground">Read aloud</p>
      <Group>
        {models.map((item) => (
          <GroupRow key={item.id}>
            <GroupLabel title={item.title} hint={item.hint} />
            <Button
              size="sm"
              variant={model === item.id ? "default" : "outline"}
              onClick={() => onChange({ ttsModel: item.id })}
            >
              {model === item.id ? "Selected" : "Choose"}
            </Button>
          </GroupRow>
        ))}
        <GroupRow>
          <GroupLabel title="Voice" hint={visible.length ? `${visible.length} in this model` : "None installed"} />
          <select
            aria-label="Voice"
            className="h-8 max-w-[220px] rounded-[var(--radius-control)] bg-transparent px-2 text-xs hairline"
            value={settings.ttsVoice || ""}
            onChange={(event) => onChange({ ttsVoice: event.target.value })}
          >
            {[...groups.entries()]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([lang, items]) => (
                <optgroup key={lang} label={lang}>
                  {items.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.name}
                    </option>
                  ))}
                </optgroup>
              ))}
          </select>
        </GroupRow>
        <GroupRow>
          <GroupLabel title="Speed" hint="Same text, different pace." />
          <span className="flex gap-1">
            {RATES.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={rate === item.id ? "default" : "outline"}
                onClick={() => onChange({ ttsRate: item.id })}
              >
                {item.title}
              </Button>
            ))}
          </span>
        </GroupRow>
      </Group>
      <textarea
        aria-label="Text to read"
        className="mt-3 w-full resize-y rounded-[var(--radius-group)] bg-card px-3.5 py-3 text-sm hairline"
        rows={4}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={speaking ? stop : speak} variant={speaking ? "secondary" : "default"}>
          {speaking ? "Stop" : "Read aloud"}
        </Button>
        {lines[0] ? (
          <Button size="sm" variant="outline" onClick={() => setText(lines[0].text)}>
            Use last line
          </Button>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {inApp
          ? "Голоса с этого Mac. Neural — Елена и Нора. Остальные модели легче."
          : "Превью в браузере. В приложении Desk те же кнопки читают системными моделями."}
      </p>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

export function SpeechPanel({ settings, speech, onChange, onChangeEngine }) {
  const engine = settings.speechEngine || "none";
  const local = speech?.local || {};
  const recRef = useRef(null);
  const [error, setError] = useState("");
  const [interim, setInterim] = useState("");
  const [lines, setLines] = useState([]);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    return () => {
      if (recRef.current) recRef.current.stop();
    };
  }, []);

  function appendFinal(text) {
    const clean = text.replace(/\s+/g, " ").trim();
    if (isFiller(clean)) return;
    setLines((prev) => [{ at: new Date().toLocaleTimeString(), text: clean }, ...prev].slice(0, 40));
  }

  function startListen() {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      setError("No speech engine in this Chromium. GigaAM weights are still not loaded.");
      return;
    }
    if (recRef.current) recRef.current.stop();
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = engine === "parakeet" ? "en-US" : "ru-RU";
    rec.onresult = (event) => {
      let draft = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) appendFinal(chunk);
        else draft += chunk;
      }
      setInterim(draft);
    };
    rec.onerror = (event) => setError(event.error || "speech error");
    rec.onend = () => {
      if (recRef.current === rec) {
        recRef.current = null;
        setListening(false);
      }
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
    setError("");
  }

  function stopListen() {
    if (recRef.current) recRef.current.stop();
    recRef.current = null;
    setListening(false);
    setInterim("");
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">Engine</p>
        <Group>
          {ENGINES.map((item) => (
            <GroupRow key={item.id}>
              <GroupLabel title={item.title} hint={item.hint} />
              <Button
                size="sm"
                variant={engine === item.id ? "default" : "outline"}
                onClick={() => onChangeEngine(item.id)}
              >
                {engine === item.id ? "Selected" : "Choose"}
              </Button>
            </GroupRow>
          ))}
        </Group>
        <p className="mt-3 px-1 text-sm text-muted-foreground text-pretty">
          GigaAM не грузим, пока нет весов. Сейчас черновик через Chromium speech: говоришь — в
          чат. «так-так», «ээ» отбрасываем.
        </p>
      </div>

      <div>
        <Button onClick={listening ? stopListen : startListen} variant={listening ? "secondary" : "default"}>
          {listening ? "Stop listening" : "Listen / draft chat"}
        </Button>
        <p className="mt-2 text-sm text-muted-foreground">
          {listening ? "Слушаю. Фразы падают в чат." : "Нажми, когда начнёшь болтать."}
        </p>
        {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
      </div>

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">Chat draft</p>
        <Group>
          {interim ? (
            <GroupRow className="items-start py-3">
              <p className="text-sm text-muted-foreground text-pretty">… {interim}</p>
            </GroupRow>
          ) : null}
          {lines.length === 0 && !interim ? (
            <GroupRow className="items-start py-3">
              <p className="text-sm text-muted-foreground">Пока пусто.</p>
            </GroupRow>
          ) : null}
          {lines.map((line, i) => (
            <GroupRow key={`${line.at}-${i}`} className="items-start py-3">
              <p className="text-sm text-pretty">
                <span className="mr-2 tabular text-muted-foreground">{line.at}</span>
                {line.text}
              </p>
            </GroupRow>
          ))}
        </Group>
      </div>

      <SpeakBox lines={lines} settings={settings} onChange={onChange} />

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">Already on disk</p>
        <Group>
          <GroupRow className="items-start py-3">
            <p className="text-sm text-muted-foreground text-pretty">
              {local.typeApp
                ? `Type.app / GigaType is at ${local.typeApp.path}. We do not open it yet.`
                : "GigaType.app is not here as a model source."}
            </p>
          </GroupRow>
        </Group>
      </div>
    </div>
  );
}
