import * as React from "react";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "press-scale inline-flex items-center justify-center whitespace-nowrap rounded-[var(--radius-control)] text-sm font-medium transition-[background-color,color,opacity,box-shadow] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "bg-accent text-accent-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        outline: "hairline bg-transparent",
        secondary: "bg-secondary text-secondary-foreground",
        ghost: "bg-transparent",
      },
      size: {
        default: "h-10 min-w-10 px-4 py-2",
        sm: "h-8 min-h-8 rounded-[calc(var(--radius-control)-2px)] px-3 text-xs",
        lg: "h-11 min-h-11 px-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

const Button = React.forwardRef(({ className, variant, size, ...props }, ref) => (
  <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
));
Button.displayName = "Button";

export { Button, buttonVariants };
