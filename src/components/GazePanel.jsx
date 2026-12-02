import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Group, GroupLabel, GroupRow } from "./ui/group";
import { Switch } from "./ui/switch";
import engines from "../lib/gaze-engines.json";

function pct(value) {
  return `${Math.round((Number(value) || 0) * 100)}%`;
}

export function GazePanel({ status, engine, onEngine, onStart, onStop, onCalibrate }) {
  const running = Boolean(status?.running);
  const current = engine || status?.engine || "tfmesh";
  const dist =
    status?.distanceCm != null && Number.isFinite(Number(status.distanceCm))
      ? `${Math.round(Number(status.distanceCm))} cm`
      : "— cm";

  return (
    <div className="space-y-8">
      <Card className="overflow-hidden">
        <CardContent className="space-y-6 p-6">
          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <p className="text-[13px] text-muted-foreground">Status</p>
              <p className="mt-1 text-[22px] font-semibold tracking-tight text-balance">
                {running ? "Overlay is on — look at the screen edges" : "Overlay is off"}
              </p>
              <p className="copy-quiet mt-1 text-sm tabular" role="status">
                {running
                  ? status.face
                    ? `${status.engine || current} · ${dist} · blob ${pct(status.x)} × ${pct(status.y)} · ${status.ms || 0}ms`
                    : `${status.engine || current} · waiting for your face in the corner preview`
                  : "Try starts the overlay. You should see a camera box bottom-right and a colored blob."}
              </p>
            </div>
            <Switch
              gooey
              checked={running}
              label={running ? "Stop gaze" : "Start gaze"}
              onCheckedChange={(on) => (on ? onStart(current) : onStop())}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={running ? onStop : () => onStart(current)} size="lg">
              {running ? "Hide overlay" : "Show overlay"}
            </Button>
            <Button disabled={!running} onClick={() => onCalibrate?.()} size="lg" variant="outline">
              Calibrate 9 points
            </Button>
          </div>
        </CardContent>
      </Card>

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">What you should see</p>
        <Group>
          <GroupRow className="items-start py-3">
            <p className="text-sm text-muted-foreground text-pretty">
              Webcam cannot do true eye-tracking. Head turn is ignored. Iris-in-eye + a 9-point
              click fit maps your eyes to this screen. Sit still, look at each red dot, click it.
              Distance still shows in cm. Models stay in mp-cache.
            </p>
          </GroupRow>
        </Group>
      </div>

      <div>
        <p className="mb-2 px-1 text-[12px] text-muted-foreground">Engines — Try also starts overlay</p>
        <Group>
          {engines.map((item) => (
            <GroupRow key={item.id} className="items-start py-3">
              <GroupLabel title={item.title} hint={`${item.kind}. ${item.hint}`} />
              <Button
                size="sm"
                variant={current === item.id && running ? "default" : "outline"}
                onClick={() => onEngine(item.id)}
              >
                {current === item.id && running ? "Running" : "Try"}
              </Button>
            </GroupRow>
          ))}
        </Group>
      </div>

      {status?.error ? (
        <p className="text-sm text-destructive text-pretty">{status.error}</p>
      ) : null}
    </div>
  );
}
