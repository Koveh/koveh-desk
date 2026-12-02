import { cn } from "../../lib/utils";

export function Switch({ checked, onCheckedChange, label, disabled, gooey = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        onCheckedChange(!checked);
      }}
      className={cn("switch", checked && "switch-on", gooey && checked && "switch-gooey")}
    >
      <span className="switch-thumb pointer-events-none" />
    </button>
  );
}
