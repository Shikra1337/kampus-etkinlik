import { cn } from "cn";
import type { ComponentProps } from "react";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn("min-h-12 w-full min-w-0 rounded-2xl border-2 border-input bg-background px-4 py-2", className)}
      {...props}
    />
  );
}
