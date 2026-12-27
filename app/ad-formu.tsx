"use client";

import { useActionState, type ReactNode } from "react";
import { ANA_DUGME, BASARI_KUTUSU, HATA_KUTUSU } from "../tasarim/bicimler.ts";
import type { AdDurumu } from "./ad-eylemleri.ts";

type Ozellikler = {
  eylem: (onceki: AdDurumu, form: FormData) => Promise<AdDurumu>;
  ilkAd: string;
  dugme: string;
  donus?: string;
  /** Kutunun altındaki açıklama. */
  children: ReactNode;
};

/** Ad kutusu. Kurallar sunucudadır (giris/ad.ts), burada yalnızca sonuç gösterilir. */
export function AdFormu({ eylem, ilkAd, dugme, donus, children }: Ozellikler) {
  const [durum, gonder, bekliyor] = useActionState(eylem, {});

  return (
    <form action={gonder} className="flex w-full flex-col gap-3">
      {donus && <input type="hidden" name="donus" value={donus} />}
      <label htmlFor="ad" className="font-medium">
        Ad soyad
      </label>
      <input
        id="ad"
        name="ad"
        autoComplete="name"
        defaultValue={durum.ad ?? ilkAd}
        readOnly={bekliyor} // Yanıt gelince form yenilenir, o arada yazılan silinirdi.
        aria-invalid={Boolean(durum.hata)}
        aria-describedby="ad-aciklama ad-sonuc"
        className="min-h-12 rounded-2xl border-2 border-yazi bg-white px-4 py-2"
      />
      <p id="ad-aciklama">
        {children}
      </p>
      <div id="ad-sonuc" aria-live="polite">
        {durum.hata && <p className={HATA_KUTUSU}>{durum.hata}</p>}
        {durum.kaydedildi && <p className={BASARI_KUTUSU}>Adın kaydedildi.</p>}
      </div>
      <button disabled={bekliyor} className={ANA_DUGME}>
        {dugme}
      </button>
    </form>
  );
}
