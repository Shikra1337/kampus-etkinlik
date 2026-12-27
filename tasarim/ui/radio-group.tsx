"use client";

import { cn } from "cn";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import type { ComponentProps } from "react";

export const RadioGroup = RadioGroupPrimitive.Root;

/**
 * Yuvarlak nokta yerine seçilecek şeyin kendisi (renk ya da şekil) görünür.
 * Seçilenin çevresinde beyaz boşluklu siyah çerçeve olur, klavye odağı onun dışında kalır.
 */
export function RadioGroupItem({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        "relative cursor-pointer rounded-xl ring-primary ring-offset-3 ring-offset-background focus-visible:outline-offset-7 data-[state=checked]:ring-3",
        className,
      )}
      {...props}
    />
  );
}
