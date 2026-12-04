import { cn } from "../lib/utils";

const NAV = [
  { id: "awake", label: "Awake" },
  { id: "files", label: "Files" },
  { id: "settings", label: "Settings" },
  { id: "gaze", label: "Gaze" },
  { id: "speech", label: "Speech" },
];

const COPY = {
  awake: {
    title: "Awake",
    subtitle: "Keep this Mac from sleeping while you work.",
  },
  files: {
    title: "Files",
    subtitle: "Compress photos and PDFs on this Mac. Nothing leaves the machine.",
  },
  settings: {
    title: "Settings",
    subtitle: "Prefs stay in Application Support. Room for later tools.",
  },
  gaze: {
    title: "Gaze",
    subtitle: "Webcam gaze (boosted) + fingertips. Pinch to click where you look.",
  },
  speech: {
    title: "Speech",
    subtitle: "Draft while you talk. Read it back with a voice already on this Mac.",
  },
};

export function AppShell({ tab, onTab, awakeOn, title, children }) {
  const page = COPY[tab] || COPY.awake;

  return (
    <div className="flex h-full bg-background">
      <aside className="flex w-[212px] flex-col bg-[hsl(var(--color-bg-sidebar))] px-3 pb-3 pt-4">
        <div className="mb-7 px-2">
          <p className="wordmark text-[17px] text-foreground">{title || "koveh"}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Desk</p>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => onTab(item.id)}
              className={cn(
                "press-scale flex min-h-10 items-center justify-between rounded-[var(--radius-control)] px-3 text-left text-[13px]",
                tab === item.id
                  ? "bg-accent text-accent-foreground"
                  : "hover-fill text-foreground"
              )}
            >
              <span className="whitespace-nowrap">{item.label}</span>
              {item.soon ? (
                <span className="text-[10px] text-muted-foreground">Soon</span>
              ) : null}
            </button>
          ))}
        </nav>
        <p className="px-2 text-[11px] text-muted-foreground" role="status">
          {awakeOn ? "Awake is on" : "Awake is off"}
        </p>
      </aside>
      <div className="h-full w-px bg-[hsl(var(--color-hairline))]" aria-hidden />
      <main className="flex-1 overflow-auto">
        <header className="px-8 pb-2 pt-8">
          <h1 className="title-large">{page.title}</h1>
          <p className="copy-quiet mt-1 max-w-[40rem] text-[15px]">{page.subtitle}</p>
        </header>
        <div className="px-8 pb-10 pt-5">{children}</div>
      </main>
    </div>
  );
}
