"use client";

import { useActionState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog.tsx";
import { Button } from "./ui/button.tsx";

/** Onay soran düğme. İş bitince anlattığı şey sayfadan kalkar, pencere de onunla kapanır. */
export function OnayliDugme({
  eylem,
  dugme,
  neyi,
  soru,
  children,
  className,
}: {
  eylem: () => Promise<void>;
  dugme: string;
  /** Yan yana aynı düğmeler ekran okuyucuda ayırt edilsin diye, örneğin kişinin adı. */
  neyi: string;
  soru: string;
  /** Pencerede sorunun altındaki açıklama. */
  children: ReactNode;
  className?: string;
}) {
  const [, gonder, bekliyor] = useActionState(eylem, undefined);

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" aria-label={`${dugme}: ${neyi}`} className={className}>
          {dugme}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{soru}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">{children}</AlertDialogDescription>
        <form action={gonder} className="flex flex-wrap gap-3">
          <Button disabled={bekliyor}>{dugme}</Button>
          <AlertDialogCancel type="button">Vazgeç</AlertDialogCancel>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
