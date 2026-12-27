import { cn } from "cn";
import type { ComponentProps } from "react";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content min-h-36 w-full min-w-0 rounded-2xl border-2 border-input bg-background px-4 py-3",
        className,
      )}
      {...props}
    />
  );
}
