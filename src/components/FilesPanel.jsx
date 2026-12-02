import { useState } from "react";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { ClientSlider } from "./ui/client-slider";
import { Group, GroupRow } from "./ui/group";
import { formatBytes } from "../lib/utils";

const QUALITY = [
  { value: 50, label: "Smaller" },
  { value: 70, label: "Balanced" },
  { value: 80, label: "Sharper" },
];

const WIDTHS = [
  { value: 0, label: "As is" },
  { value: 1280, label: "1280" },
  { value: 1920, label: "1920" },
  { value: 2560, label: "2560" },
];

const PDF_PRESETS = [
  { value: 0, key: "screen", label: "Screen" },
  { value: 1, key: "ebook", label: "Ebook" },
  { value: 2, key: "printer", label: "Printer" },
  { value: 3, key: "prepress", label: "Prepress" },
];

function formatQuality(v) {
  return String(v);
}

function formatWidth(v) {
  return v === 0 ? "As is" : `${v} px`;
}

function formatPreset(v) {
  return PDF_PRESETS.find((p) => p.value === v)?.label || String(v);
}

function presetIndex(key) {
  const found = PDF_PRESETS.find((p) => p.key === key);
  return found ? found.value : 1;
}

export function FilesPanel({ settings, tools, onCompress, onPick, onReveal, onChangePrefs }) {
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState([]);
  const [error, setError] = useState("");
  const gs = tools?.compress?.gs;
  const empty = results.length === 0 && !busy;

  async function run(paths) {
    if (!paths || paths.length === 0) return;
    setBusy(true);
    setError("");
    const out = await onCompress(paths);
    setResults(out || []);
    const failed = (out || []).find((row) => row && row.ok === false);
    if (failed) setError(failed.error);
    setBusy(false);
  }

  function onDrop(event) {
    event.preventDefault();
    setDragOver(false);
    const files = Array.from(event.dataTransfer.files || []);
    const paths = files.map((f) => window.desk?.pathForFile?.(f)).filter(Boolean);
    run(paths);
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardContent className="p-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`dropzone flex min-h-[220px] flex-col items-center justify-center px-6 py-12 text-center ${
              dragOver ? "dropzone-hot" : ""
            }`}
          >
            <p className="text-[20px] font-semibold tracking-tight text-balance">
              {busy ? "Compressing…" : empty ? "Drop a photo or PDF" : "Drop another file"}
            </p>
            <p className="copy-quiet mt-2 max-w-sm text-sm">
              Save now, compress locally. JPG, PNG, WebP, HEIC, or PDF.
            </p>
            <div className="mt-6">
              <Button
                onClick={async () => {
                  const paths = await onPick();
                  run(paths);
                }}
                disabled={busy}
              >
                {busy ? "Compressing…" : "Choose files"}
              </Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground" role="status">
              {busy
                ? "Working on this Mac…"
                : `sips ${tools?.compress?.sips ? "ready" : "missing"} · Ghostscript ${
                    gs ? "ready" : "not installed"
                  }`}
            </p>
          </div>
        </CardContent>
      </Card>

      {!gs ? (
        <p className="px-1 text-sm text-muted-foreground">
          PDF compress needs Ghostscript. Install with brew install ghostscript, then reopen Desk.
        </p>
      ) : null}

      <Card>
        <CardContent className="space-y-6 p-5">
          <ClientSlider
            label="JPEG quality"
            value={settings.imageQuality}
            min={40}
            max={90}
            step={5}
            detents={QUALITY}
            format={formatQuality}
            onValueChange={(next) => onChangePrefs({ imageQuality: next })}
          />
          <ClientSlider
            label="Max width"
            value={settings.imageMaxWidth || 0}
            min={0}
            max={2560}
            step={80}
            detents={WIDTHS}
            format={formatWidth}
            onValueChange={(next) => onChangePrefs({ imageMaxWidth: next })}
          />
          <ClientSlider
            label="PDF preset"
            value={presetIndex(settings.pdfPreset)}
            min={0}
            max={3}
            step={1}
            detents={PDF_PRESETS}
            format={formatPreset}
            disabled={!gs}
            onValueChange={(next) => {
              const row = PDF_PRESETS.find((p) => p.value === next);
              if (row) onChangePrefs({ pdfPreset: row.key });
            }}
          />
        </CardContent>
      </Card>

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {results.length > 0 ? (
        <div>
          <div className="mb-2 flex items-baseline justify-between px-1">
            <p className="text-[12px] text-muted-foreground">Result</p>
            <Button size="sm" variant="ghost" onClick={() => setResults([])}>
              Clear results
            </Button>
          </div>
          <Group>
            {results.map((row, idx) => (
              <GroupRow key={idx} className="items-start py-3">
                {row.ok === false ? (
                  <p className="text-sm">{row.error}</p>
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="break-all font-mono text-xs">{row.outputPath}</p>
                    <p className="mt-1 tabular text-muted-foreground">
                      {formatBytes(row.beforeBytes)} – {formatBytes(row.afterBytes)}
                      {row.savedBytes >= 0
                        ? ` (−${formatBytes(row.savedBytes)})`
                        : ` (+${formatBytes(-row.savedBytes)}, file grew)`}
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-1 -ml-3"
                      onClick={() => onReveal(row.outputPath)}
                    >
                      Show in Finder
                    </Button>
                  </div>
                )}
              </GroupRow>
            ))}
          </Group>
        </div>
      ) : null}
    </div>
  );
}
