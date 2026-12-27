"use client";

import { useActionState, useState } from "react";
import { adDuzelt } from "../../../giris/ad.ts";
import type { KayitliKulup } from "../../../kulup/kurallar.ts";
import { AfisSecimi } from "../../../tasarim/afis-secimi.tsx";
import { Afis } from "../../../tasarim/afis.tsx";
import { BASARI_KUTUSU, HATA_KUTUSU } from "../../../tasarim/bicimler.ts";
import { Button } from "../../../tasarim/ui/button.tsx";
import { Input } from "../../../tasarim/ui/input.tsx";
import type { KulupDurumu } from "../eylemler.ts";

/** Kulübün adı ve afişi. Afiş, yazdıkça ve seçtikçe değişir. Kurallar sunucudadır (kulup/kurallar.ts). */
export function KulupFormu({
  eylem,
  ilk,
  dugme,
}: {
  eylem: (onceki: KulupDurumu, form: FormData) => Promise<KulupDurumu>;
  ilk: KayitliKulup;
  dugme: string;
}) {
  const [durum, gonder, bekliyor] = useActionState(eylem, { temel: ilk });
  const [ad, setAd] = useState(ilk.ad);
  const [sekil, setSekil] = useState(ilk.sekil);
  const [renk, setRenk] = useState(ilk.renk);
  // Kaydettikten sonra yapılan değişiklik henüz kaydedilmemiştir, yanında "kaydedildi" yazmaz.
  const { temel } = durum;
  const kaydedilmisHali = adDuzelt(ad) === temel.ad && sekil === temel.sekil && renk === temel.renk;

  return (
    <form
      action={gonder}
      // Yanıt gelince React formu sıfırlar. Hata çıkarsa yazılan ve seçilen kaybolmasın.
      onReset={(olay) => olay.preventDefault()}
      className="grid gap-6 md:grid-cols-[20rem_minmax(0,1fr)] md:gap-10"
    >
      {/* Şekiller uzun bir liste, afiş seçerken de ekranda kalsın. */}
      <div className="sticky top-0 z-10 md:top-8 md:self-start">
        <Afis sekil={sekil} renk={renk} baslik={ad.trim() || "Kulübün adı"} />
      </div>

      <div className="flex min-w-0 flex-col gap-6 px-5 md:px-0">
        <div className="flex flex-col gap-3">
          <label htmlFor="kulup-adi" className="font-medium">
            Kulübün adı
          </label>
          <Input
            id="kulup-adi"
            name="ad"
            autoComplete="off"
            value={ad}
            onChange={(olay) => setAd(olay.target.value)}
            readOnly={bekliyor}
            aria-invalid={Boolean(durum.hata)}
            aria-describedby="kulup-sonuc"
          />
        </div>

        <AfisSecimi renk={renk} sekil={sekil} renkSec={setRenk} sekilSec={setSekil} />

        <div className="flex flex-col gap-3">
          <div id="kulup-sonuc" aria-live="polite">
            {durum.hata && <p className={HATA_KUTUSU}>{durum.hata}</p>}
            {durum.kaydedildi && kaydedilmisHali && <p className={BASARI_KUTUSU}>Kulüp kaydedildi.</p>}
          </div>
          <Button disabled={bekliyor}>{dugme}</Button>
        </div>
      </div>
    </form>
  );
}
