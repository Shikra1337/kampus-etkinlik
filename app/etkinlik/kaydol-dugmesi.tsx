"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, type ReactNode } from "react";
import { HATA_KUTUSU } from "../../tasarim/bicimler.ts";
import { Button } from "../../tasarim/ui/button.tsx";

/** `children` düğmenin yanında yazar. Kaydolunca sayfa yenilenir ve düğmenin yerini kayıt bilgisi alır. */
export function KaydolDugmesi({ eylem, children }: { eylem: () => Promise<string | undefined>; children: ReactNode }) {
  const [hata, gonder, bekliyor] = useActionState(async (): Promise<string | undefined> => {
    try {
      return await eylem();
    } catch (hata) {
      // "Bulunamadı" ve yönlendirme Next'in işidir. Kalanı bağlantı ya da sunucu hatasıdır.
      unstable_rethrow(hata);
      return "Bağlantı kurulamadı. Sayfayı yenile, kaydın görünmüyorsa yeniden dene.";
    }
  }, undefined);

  return (
    <form action={gonder} className="flex w-full flex-wrap items-center gap-x-4 gap-y-3">
      {hata && <p className={HATA_KUTUSU}>{hata}</p>}
      <Button disabled={bekliyor}>Kaydol</Button>
      <p className="min-w-0 wrap-anywhere">{children}</p>
    </form>
  );
}
