import { Button } from "./ui/button";
import { Group, GroupLabel, GroupRow } from "./ui/group";
import { Switch } from "./ui/switch";

const TOOLS = [
  { id: "awake", title: "Keep awake", now: true, hint: "caffeinate on this Mac" },
  { id: "files", title: "Compress files", now: true, hint: "sips and Ghostscript" },
  { id: "gaze", title: "Gaze overlay", now: true, hint: "Iris tracker, ghost cursor" },
  { id: "monitor", title: "Process monitor", now: false, hint: "CPU, RAM, GPU later" },
  { id: "pdfTranslate", title: "Translate PDF", now: false, hint: "No heavy ML in this cut" },
  { id: "gigaam", title: "GigaAM", now: false, hint: "Russian ASR, opt-in, not with Parakeet" },
  { id: "parakeet", title: "Parakeet", now: false, hint: "Other languages, opt-in, not with GigaAM" },
];

const THEMES = [
  ["system", "System", "#ffffff", "#1e1e1e"],
  ["light", "Hell", "#ffffff", "#171717"],
  ["beige", "Beige", "#faf7f2", "#2b2620"],
  ["solarized-light", "Solarized Light", "#fdf6e3", "#268bd2"],
  ["github-light", "GitHub Light", "#ffffff", "#0969da"],
  ["dark", "Dunkel", "#0a0a0a", "#fafafa"],
  ["nord", "Nord", "#2e3440", "#88c0d0"],
  ["dracula", "Dracula", "#282a36", "#bd93f9"],
  ["one-dark", "One Dark", "#282c34", "#61afef"],
  ["monokai", "Monokai", "#272822", "#a6e22e"],
  ["solarized-dark", "Solarized Dark", "#002b36", "#2aa198"],
];

export function SettingsPanel({ settings, onChange }) {
  const tools = settings.tools || {};
  const theme = settings.theme || "system";

  function toggleTool(id, value) {
    const next = { ...tools, [id]: value };
    if (id === "gigaam" && value) next.parakeet = false;
    if (id === "parakeet" && value) next.gigaam = false;
    onChange({ tools: next });
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">Appearance</p>
        <Group>
          <GroupRow className="flex-wrap gap-2 py-3">
            {THEMES.map(([id, label, a, b]) => (
              <button
                key={id}
                type="button"
                className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs hairline ${theme === id ? "bg-accent text-accent-foreground" : "bg-card"}`}
                onClick={() => onChange({ theme: id })}
              >
                <span className="inline-flex h-3.5 w-5 overflow-hidden rounded-[3px]" style={{ background: a }}>
                  <i className="block h-full w-2/5" style={{ background: b }} />
                </span>
                {label}
              </button>
            ))}
          </GroupRow>
        </Group>
      </div>
      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">Tools</p>
        <Group>
          {TOOLS.map((tool) => {
            const locked = !tool.now && (tool.id === "monitor" || tool.id === "pdfTranslate");
            return (
              <GroupRow key={tool.id}>
                <GroupLabel title={tool.title} hint={tool.hint} />
                <span className="flex items-center gap-2">
                  {!tool.now ? (
                    <span className="whitespace-nowrap text-[10px] text-muted-foreground">
                      Opt-in
                    </span>
                  ) : null}
                  <Switch
                    checked={Boolean(tools[tool.id])}
                    disabled={locked}
                    label={tool.title}
                    onCheckedChange={(v) => toggleTool(tool.id, v)}
                  />
                </span>
              </GroupRow>
            );
          })}
        </Group>
      </div>

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">About</p>
        <Group>
          <GroupRow className="items-start py-3">
            <p className="text-sm text-muted-foreground text-pretty">
              Same stack as Uniqa screen translator: Electron, Next.js, React, Tailwind. Prefs live
              in Application Support/koveh-desk/prefs.json.
            </p>
          </GroupRow>
          <GroupRow>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  keepDisplay: true,
                  keepIdle: true,
                  keepDisk: true,
                  keepSystem: true,
                  defaultTimeoutMin: 0,
                  imageQuality: 70,
                  imageMaxWidth: 0,
                  pdfPreset: "ebook",
                  speechEngine: "none",
                })
              }
            >
              Reset awake and compress flags
            </Button>
          </GroupRow>
        </Group>
      </div>
    </div>
  );
}
