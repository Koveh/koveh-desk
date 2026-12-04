import { useState } from "react";
import { Button } from "./ui/button";
import { Group, GroupLabel, GroupRow } from "./ui/group";

const FALLBACK = [
  { id: "microphone", title: "Microphone", hint: "Your voice in recordings", granted: false },
  { id: "screen", title: "Screen recording", hint: "Screenshots and the Mac's audio", granted: false },
  { id: "camera", title: "Camera", hint: "Gaze", granted: false },
  { id: "accessibility", title: "Accessibility", hint: "Clicks, and sounds that start a recording", granted: false },
  { id: "calendar", title: "Calendar", hint: "This Mac's calendars", granted: false },
  { id: "speech", title: "Spoken content", hint: "Voices for read aloud", granted: false },
];

export function Onboard({ onDone, onName, onShare }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [perms, setPerms] = useState(FALLBACK);
  const [notes, setNotes] = useState({});
  const [mail, setMail] = useState("");
  const [pass, setPass] = useState("");
  const [note, setNote] = useState("");

  async function showPerms() {
    const api = window.desk;
    if (api && api.permsStatus) setPerms(await api.permsStatus());
    setStep(3);
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h2 className="text-[22px] font-semibold tracking-tight">
        {step === 1 && name.trim() ? `${name.trim()} Desk` : "Koveh Desk"}
      </h2>
      {step === 0 && (
        <>
          <p className="text-sm text-muted-foreground">
            Recordings, files, and transcripts stay on this Mac. Nothing is uploaded unless you later choose a koveh.com account.
          </p>
          <Button onClick={() => setStep(1)}>Continue</Button>
        </>
      )}
      {step === 1 && (
        <>
          <p className="text-sm text-muted-foreground">What should we call you? The app takes that name.</p>
          <input
            className="h-10 w-full rounded-[var(--radius-control)] bg-card px-3 text-sm hairline"
            placeholder="Alex"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            disabled={!name.trim()}
            onClick={() => {
              onName(name.trim());
              setStep(2);
            }}
          >
            Continue
          </Button>
        </>
      )}
      {step === 2 && (
        <>
          <p className="text-sm text-muted-foreground">
            Add an AI key if you have one. You can skip this and later top up a koveh.com account for tokens.
          </p>
          <input
            type="password"
            className="h-10 w-full rounded-[var(--radius-control)] bg-card px-3 text-sm hairline"
            placeholder="API key, optional"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="outline" onClick={showPerms}>Skip</Button>
            <Button
              disabled={!key.trim()}
              onClick={async () => {
                if (window.desk && window.desk.keysSet) await window.desk.keysSet("anthropic", key.trim());
                showPerms();
              }}
            >
              Save key
            </Button>
          </div>
        </>
      )}
      {step === 3 && (
        <>
          <p className="text-sm text-muted-foreground">Allow only what you want. Each one is a macOS permission.</p>
          <Group>
            {perms.map((item) => (
              <GroupRow key={item.id}>
                <GroupLabel title={item.title} hint={item.hint} />
                <Button
                  size="sm"
                  variant={item.granted ? "default" : "outline"}
                  onClick={async () => {
                    if (window.desk && window.desk.permsAsk) setPerms(await window.desk.permsAsk(item.id));
                  }}
                >
                  {item.granted ? "Allowed" : "Allow"}
                </Button>
              </GroupRow>
            ))}
          </Group>
          <Button onClick={() => setStep(4)}>Continue</Button>
        </>
      )}
      {step === 4 && (
        <>
          <p className="text-sm text-muted-foreground">Download speech models onto this Mac. They run here, not in the cloud.</p>
          <Group>
            {[
              ["parakeet", "Parakeet", "Fast, many languages"],
              ["whisper", "Whisper", "Slower, more languages"],
              ["gigaam", "GigaAM", "Russian, on this Mac"],
            ].map(([id, title, hint]) => (
              <GroupRow key={id}>
                <GroupLabel title={title} hint={notes[id] || hint} />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={notes[id] === "Downloading…"}
                  onClick={async () => {
                    setNotes((n) => ({ ...n, [id]: "Downloading…" }));
                    const res = window.desk && window.desk.modelsPull ? await window.desk.modelsPull(id) : { ok: false, error: "Open the app." };
                    setNotes((n) => ({ ...n, [id]: res.ok ? "On this Mac" : res.error || "Could not download" }));
                  }}
                >
                  {notes[id] === "Downloading…" ? "Downloading…" : "Download"}
                </Button>
              </GroupRow>
            ))}
          </Group>
          <Button onClick={() => setStep(5)}>Continue</Button>
        </>
      )}
      {step === 5 && (
        <>
          <p className="text-sm text-muted-foreground">
            The eye model can learn from where you look. Better to keep that on this Mac. Only if you agree are those training samples sent to koveh.com.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => { onShare(false); setStep(6); }}>Keep on this Mac</Button>
            <Button variant="outline" onClick={() => { onShare(true); setStep(6); }}>Send training data</Button>
          </div>
        </>
      )}
      {step === 6 && (
        <>
          <p className="text-sm text-muted-foreground">
            {note || "Still local if you stop here. Sign in for 5 GB of free space for saved files and recordings, and top up that account when you want AI tokens."}
          </p>
          <input className="h-10 w-full rounded-[var(--radius-control)] bg-card px-3 text-sm hairline" placeholder="Email" value={mail} onChange={(e) => setMail(e.target.value)} />
          <input type="password" className="h-10 w-full rounded-[var(--radius-control)] bg-card px-3 text-sm hairline" placeholder="Password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => window.desk && window.desk.openUrl("https://koveh.com")}>
              Open koveh.com
            </Button>
            <Button
              variant="outline"
              disabled={!mail.trim() || !pass}
              onClick={async () => {
                setNote("Signing in…");
                const res = window.desk && window.desk.accountLogin ? await window.desk.accountLogin(mail.trim(), pass) : { ok: false, error: "Open the app." };
                setPass("");
                setNote(res.ok ? `Signed in as ${res.email}` : res.error || "Could not sign in.");
              }}
            >
              Sign in
            </Button>
            <Button onClick={onDone}>Finish</Button>
          </div>
        </>
      )}
    </div>
  );
}
