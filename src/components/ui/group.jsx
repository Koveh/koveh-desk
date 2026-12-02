import { cn } from "../../lib/utils";

export function Group({ children, className }) {
  return (
    <div
      className={cn(
        "group-list overflow-hidden rounded-[var(--radius-group)] bg-card hairline",
        className
      )}
    >
      {children}
    </div>
  );
}

export function GroupRow({ children, className, as: Tag = "div", ...props }) {
  return (
    <Tag
      className={cn(
        "flex min-h-11 items-center justify-between gap-3 px-3.5 py-2.5 text-sm",
        className
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

export function GroupLabel({ title, hint }) {
  return (
    <span className="min-w-0">
      <span className="block font-medium text-foreground">{title}</span>
      {hint ? <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span> : null}
    </span>
  );
}
