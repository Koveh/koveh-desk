import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { ClientSlider } from "./ui/client-slider";
import { Group, GroupLabel, GroupRow } from "./ui/group";
import { Switch } from "./ui/switch";
import { formatDuration } from "../lib/utils";

const TIMEOUTS = [
  { value: 0, label: "Until I stop" },
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 240, label: "4 hours" },
];

function formatTimeout(min) {
  if (!min) return "0 min";
  if (min >= 60) return `${min / 60} h`;
  return `${min} min`;
}

export function AwakePanel({ status, settings, onChangeFlags, onStart, onStop }) {
  const running = Boolean(status?.running);
  const foreign = status?.foreignCaffeinate || [];
  const apps = status?.keepAwakeApps || [];
  const las = status?.las;
  const emptyWatch = apps.length === 0 && foreign.length === 0;

  return (
    <div className="space-y-8">
      <Card className="overflow-hidden">
        <CardContent className="space-y-6 p-6">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <p className="text-[13px] text-muted-foreground">Status</p>
              <p className="mt-1 text-[22px] font-semibold tracking-tight text-balance">
                {running ? "Display stays awake" : "Sleep is allowed"}
              </p>
              <p className="copy-quiet mt-1 text-sm tabular" role="status">
                {running
                  ? `Remaining ${formatDuration(status.remainingMs)}`
                  : "Not running"}
              </p>
            </div>
            <Switch
              gooey
              checked={running}
              label={running ? "Allow sleep" : "Keep awake"}
              onCheckedChange={(on) => (on ? onStart() : onStop())}
            />
          </div>

          <div>
            <Button onClick={running ? onStop : onStart} size="lg">
              {running ? "Allow sleep" : "Keep awake"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">What to keep awake</p>
        <Group>
          <GroupRow>
            <GroupLabel title="Keep display awake" hint="Stops the screen from sleeping" />
            <Switch
              checked={settings.keepDisplay}
              label="Keep display awake"
              onCheckedChange={(v) => onChangeFlags({ keepDisplay: v })}
            />
          </GroupRow>
          <GroupRow>
            <GroupLabel title="Keep idle sleep off" hint="System stays up while idle" />
            <Switch
              checked={settings.keepIdle}
              label="Keep idle sleep off"
              onCheckedChange={(v) => onChangeFlags({ keepIdle: v })}
            />
          </GroupRow>
          <GroupRow>
            <GroupLabel title="Keep disk awake" hint="Prevents idle disk sleep" />
            <Switch
              checked={settings.keepDisk}
              label="Keep disk awake"
              onCheckedChange={(v) => onChangeFlags({ keepDisk: v })}
            />
          </GroupRow>
          <GroupRow>
            <GroupLabel title="Keep system awake on AC" hint="Only while plugged in" />
            <Switch
              checked={settings.keepSystem}
              label="Keep system awake on AC"
              onCheckedChange={(v) => onChangeFlags({ keepSystem: v })}
            />
          </GroupRow>
        </Group>
      </div>

      <Card>
        <CardContent className="p-5">
          <ClientSlider
            label="Stop after"
            value={settings.defaultTimeoutMin || 0}
            min={0}
            max={240}
            step={15}
            detents={TIMEOUTS}
            format={formatTimeout}
            onValueChange={(next) => onChangeFlags({ defaultTimeoutMin: next })}
          />
        </CardContent>
      </Card>

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">What else is holding the Mac</p>
        <Group>
          {emptyWatch ? (
            <GroupRow>
              <p className="text-sm text-muted-foreground">
                Nothing else is keeping the machine awake. You can start from here.
              </p>
            </GroupRow>
          ) : null}
          {apps.map((app) => (
            <GroupRow key={app.pid}>
              <span>
                {app.comm}
                <span className="ml-2 tabular text-muted-foreground">pid {app.pid}</span>
              </span>
            </GroupRow>
          ))}
          {foreign.map((row) => (
            <GroupRow key={row.pid}>
              <span className="font-mono text-xs">
                {row.pid} {row.command}
              </span>
            </GroupRow>
          ))}
          {las?.present ? (
            <GroupRow>
              <p className="text-sm text-muted-foreground">
                LAS leftover from 25.08 is on disk. Those files stay untouched.
              </p>
            </GroupRow>
          ) : null}
        </Group>
      </div>
    </div>
  );
}
