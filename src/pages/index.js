import { useCallback, useEffect, useState } from "react";
import { AppShell } from "../components/AppShell";
import { AwakePanel } from "../components/AwakePanel";
import { FilesPanel } from "../components/FilesPanel";
import { SettingsPanel } from "../components/SettingsPanel";
import { GazePanel } from "../components/GazePanel";
import { SpeechPanel } from "../components/SpeechPanel";
import { Onboard } from "../components/Onboard";

const EMPTY_SETTINGS = {
  keepDisplay: true,
  keepIdle: true,
  keepDisk: true,
  keepSystem: true,
  defaultTimeoutMin: 0,
  imageQuality: 70,
  imageMaxWidth: 0,
  pdfPreset: "ebook",
  speechEngine: "none",
  ttsModel: "neural",
  ttsVoice: "",
  ttsRate: 0.5,
  gazeEngine: "tfmesh",
  ownerName: "",
  onboarded: false,
  tools: {},
};

export default function Home() {
  const [tab, setTab] = useState("awake");
  const [settings, setSettings] = useState(EMPTY_SETTINGS);
  const [status, setStatus] = useState(null);
  const [tools, setTools] = useState(null);
  const [speech, setSpeech] = useState(null);
  const [gaze, setGaze] = useState(null);
  const [inApp, setInApp] = useState(false);

  const refresh = useCallback(async () => {
    if (!window.desk) return;
    const [nextStatus, nextSettings, nextTools, nextSpeech] = await Promise.all([
      window.desk.awakeStatus(),
      window.desk.getSettings(),
      window.desk.toolsStatus(),
      window.desk.speechStatus(),
    ]);
    setStatus(nextStatus);
    setSettings(nextSettings);
    setTools(nextTools);
    setSpeech(nextSpeech);
  }, []);

  useEffect(() => {
    setInApp(Boolean(window.desk));
  }, []);

  useEffect(() => {
    const id = settings.theme || "system";
    if (id === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.dataset.theme = id;
  }, [settings.theme]);

  useEffect(() => {
    if (!inApp) return;
    refresh();
    const id = setInterval(() => {
      window.desk.awakeStatus().then(setStatus);
      if (window.desk.gazeStatus) window.desk.gazeStatus().then(setGaze);
    }, 400);
    return () => clearInterval(id);
  }, [inApp, refresh]);

  async function patchSettings(patch) {
    if (!window.desk) {
      const next = {
        ...settings,
        ...patch,
        tools: { ...settings.tools, ...(patch.tools || {}) },
      };
      setSettings(next);
      return next;
    }
    const next = await window.desk.setSettings(patch);
    setSettings(next);
    return next;
  }

  async function startAwake() {
    if (!window.desk) {
      setStatus({ running: true, remainingMs: null, pid: 0 });
      return;
    }
    const prefs = await window.desk.getSettings();
    await window.desk.awakeStart({
      display: prefs.keepDisplay,
      idle: prefs.keepIdle,
      disk: prefs.keepDisk,
      system: prefs.keepSystem,
      timeoutSec: (prefs.defaultTimeoutMin || 0) * 60,
    });
    setStatus(await window.desk.awakeStatus());
  }

  async function stopAwake() {
    if (!window.desk) {
      setStatus({ running: false, remainingMs: null, pid: null });
      return;
    }
    await window.desk.awakeStop();
    setStatus(await window.desk.awakeStatus());
  }

  const deskName = String(settings.ownerName || "").trim();
  return (
    <AppShell tab={tab} onTab={setTab} awakeOn={Boolean(status?.running)} title={deskName ? `${deskName} Desk` : "koveh"}>
      {!settings.onboarded && (
        <Onboard
          onName={(ownerName) => patchSettings({ ownerName })}
          onShare={(gazeShare) => patchSettings({ gazeShare })}
          onDone={() => patchSettings({ onboarded: true })}
        />
      )}
      {settings.onboarded && (
      <>
      {!inApp && (
        <p className="mb-6 text-sm text-muted-foreground">
          Browser preview. Open the Koveh Desk app for keep-awake and compress.
        </p>
      )}
      {tab === "awake" && (
        <AwakePanel
          status={status}
          settings={settings}
          onChangeFlags={patchSettings}
          onStart={startAwake}
          onStop={stopAwake}
        />
      )}
      {tab === "files" && (
        <FilesPanel
          settings={settings}
          tools={tools}
          onChangePrefs={patchSettings}
          onPick={() => (window.desk ? window.desk.pickFiles() : [])}
          onCompress={(paths) =>
            window.desk?.compressFiles?.({
              paths,
              quality: settings.imageQuality,
              maxWidth: settings.imageMaxWidth,
              preset: settings.pdfPreset,
            })
          }
          onReveal={(p) => window.desk.revealFile(p)}
        />
      )}
      {tab === "gaze" && (
        <GazePanel
          status={gaze}
          engine={settings.gazeEngine || "tfmesh"}
          onEngine={(gazeEngine) => {
            patchSettings({ gazeEngine });
            window.desk?.gazeStart?.(gazeEngine).then(setGaze);
          }}
          onStart={(id) => window.desk?.gazeStart?.(id || settings.gazeEngine).then(setGaze)}
          onStop={() => window.desk?.gazeStop?.().then(setGaze)}
          onCalibrate={() => window.desk?.gazeCalibrate?.()}
        />
      )}
      {tab === "settings" && <SettingsPanel settings={settings} onChange={patchSettings} />}
      {tab === "speech" && (
        <SpeechPanel
          settings={settings}
          speech={speech}
          onChange={patchSettings}
          onChangeEngine={(speechEngine) =>
            patchSettings({
              speechEngine,
              tools: {
                ...settings.tools,
                gigaam: speechEngine === "gigaam",
                parakeet: speechEngine === "parakeet",
              },
            })
          }
        />
      )}
      </>
      )}
    </AppShell>
  );
}
