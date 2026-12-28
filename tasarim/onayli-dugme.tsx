"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useState, type ReactNode } from "react";
import { HATA_KUTUSU } from "./bicimler.ts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog.tsx";
import { Button } from "./ui/button.tsx";

type Eylem = () => Promise<string | void>;

/**
 * Onay soran düğme. İş bitince pencere kapanır.
 * İş yapılamadıysa `eylem` nedenini döner, neden pencerede yazar.
 */
export function OnayliDugme({
  eylem,
  dugme,
  neyi,
  soru,
  children,
  className,
  ana = false,
  gizli = false,
}: {
  eylem: Eylem;
  dugme: string;
  /** Yan yana aynı düğmeler ekran okuyucuda ayırt edilsin diye, örneğin kişinin adı. */
  neyi?: string;
  soru: string;
  /** Pencerede sorunun altındaki açıklama. */
  children: ReactNode;
  className?: string;
  /** Sayfanın ana düğmesi siyahtır. */
  ana?: boolean;
  /** İşlem artık yapılamıyorsa düğme görünmez. Pencere açıksa kapanmaz: kişi basınca nedeni orada yazar. */
  gizli?: boolean;
}) {
  const [acik, setAcik] = useState(false);
  return (
    <AlertDialog open={acik} onOpenChange={setAcik}>
      {!gizli && (
        <AlertDialogTrigger asChild>
          <Button variant={ana ? "default" : "outline"} aria-label={neyi && `${dugme}: ${neyi}`} className={className}>
            {dugme}
          </Button>
        </AlertDialogTrigger>
      )}
      <AlertDialogContent>
        <AlertDialogTitle>{soru}</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere">{children}</AlertDialogDescription>
        <Onay eylem={eylem} dugme={dugme} kapat={() => setAcik(false)} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Ayrı parçadır: pencere kapanınca silinir, yeniden açılınca eski hata görünmez. */
function Onay({ eylem, dugme, kapat }: { eylem: Eylem; dugme: string; kapat: () => void }) {
  const [hata, gonder, bekliyor] = useActionState(async (): Promise<string | undefined> => {
    try {
      const neden = await eylem();
      if (neden) return neden;
      // Geçişin içinde: pencere, sayfanın yeni haliyle birlikte kapanır. Önce kapansa eski düğme görünürdü.
      startTransition(kapat);
    } catch (hata) {
      // "Bulunamadı" ve yönlendirme Next'in işidir. Kalanı bağlantı ya da sunucu hatasıdır.
      unstable_rethrow(hata);
      return "Bağlantı kurulamadı. Sayfayı yenile, işlem yapılmadıysa yeniden dene.";
    }
  }, undefined);

  return (
    <form action={gonder} className="flex flex-wrap gap-3">
      <div aria-live="polite" className="w-full empty:hidden">
        {hata && <p className={HATA_KUTUSU}>{hata}</p>}
      </div>
      {!hata && <Button disabled={bekliyor}>{dugme}</Button>}
      <AlertDialogCancel type="button">{hata ? "Kapat" : "Vazgeç"}</AlertDialogCancel>
    </form>
  );
}
