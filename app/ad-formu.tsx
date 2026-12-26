"use client";

import { useActionState, type ReactNode } from "react";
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
    <form action={gonder} className="flex w-full flex-col gap-2 text-left">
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
        className="rounded-md border border-gray-400 px-3 py-2"
      />
      <p id="ad-aciklama" className="text-sm text-gray-600">
        {children}
      </p>
      <div id="ad-sonuc" aria-live="polite">
        {durum.hata && <p className="rounded-md bg-red-50 p-3 text-red-800">{durum.hata}</p>}
        {durum.kaydedildi && (
          <p className="rounded-md bg-green-50 p-3 text-green-800">Adın kaydedildi.</p>
        )}
      </div>
      <button
        disabled={bekliyor}
        className="cursor-pointer rounded-md bg-gray-900 px-4 py-3 font-medium text-white hover:bg-gray-700 disabled:opacity-60"
      >
        {dugme}
      </button>
    </form>
  );
}
