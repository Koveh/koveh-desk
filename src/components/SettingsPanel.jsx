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

export function SettingsPanel({ settings, onChange }) {
  const tools = settings.tools || {};

  function toggleTool(id, value) {
    const next = { ...tools, [id]: value };
    if (id === "gigaam" && value) next.parakeet = false;
    if (id === "parakeet" && value) next.gigaam = false;
    onChange({ tools: next });
  }

  return (
    <div className="space-y-8">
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
