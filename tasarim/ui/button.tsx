import { cn } from "cn";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { ANA_DUGME, IKINCI_DUGME } from "../bicimler.ts";

const GORUNUM = { default: ANA_DUGME, outline: IKINCI_DUGME };

/** `asChild`: düğme görünümünü içindeki öğeye verir, örneğin bir linke. */
export function Button({
  className,
  variant = "default",
  asChild = false,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof GORUNUM; asChild?: boolean }) {
  const Oge = asChild ? Slot.Root : "button";
  return <Oge data-slot="button" className={cn(GORUNUM[variant], className)} {...props} />;
}
