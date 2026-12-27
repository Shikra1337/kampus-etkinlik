"use client";

import { useActionState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../../../../tasarim/ui/alert-dialog.tsx";
import { Button } from "../../../../tasarim/ui/button.tsx";

/** Onay sorar. Yetki kalkınca kişi listeden çıkar, pencere de onunla kapanır. */
export function YetkiKaldirma({ eylem, kisi, kulup }: { eylem: () => Promise<void>; kisi: string; kulup: string }) {
  const [, gonder, bekliyor] = useActionState(eylem, undefined);

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" aria-label={`Yetkiyi kaldır: ${kisi}`}>
          Yetkiyi kaldır
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Yetki kaldırılsın mı?</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">
          {kisi} artık {kulup} için işlem yapamaz. İstersen sonra yeniden yetkili yapabilirsin.
        </AlertDialogDescription>
        <form action={gonder} className="flex flex-wrap gap-3">
          <Button disabled={bekliyor}>Yetkiyi kaldır</Button>
          <AlertDialogCancel type="button">Vazgeç</AlertDialogCancel>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
