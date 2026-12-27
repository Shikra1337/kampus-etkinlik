"use client";

import { useActionState, useState } from "react";
import { adDuzelt } from "../../../giris/ad.ts";
import type { KayitliKulup } from "../../../kulup/kurallar.ts";
import { Afis, AfisSekli } from "../../../tasarim/afis.tsx";
import {
  RENKLER,
  SEKILLER,
  type RenkAnahtari,
  type SekilAnahtari,
} from "../../../tasarim/afis-sekilleri.tsx";
import { BASARI_KUTUSU, HATA_KUTUSU } from "../../../tasarim/bicimler.ts";
import { Button } from "../../../tasarim/ui/button.tsx";
import { Input } from "../../../tasarim/ui/input.tsx";
import { RadioGroup, RadioGroupItem } from "../../../tasarim/ui/radio-group.tsx";
import type { KulupDurumu } from "../eylemler.ts";

const RENK_ANAHTARLARI = Object.keys(RENKLER) as RenkAnahtari[];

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

        <input type="hidden" name="renk" value={renk} />
        <input type="hidden" name="sekil" value={sekil} />

        <div className="flex flex-col gap-3">
          <p id="renk-basligi" className="font-medium">
            Renk
          </p>
          <RadioGroup
            aria-labelledby="renk-basligi"
            value={renk}
            onValueChange={(deger) => setRenk(deger as RenkAnahtari)}
            className="flex flex-wrap gap-3.5"
          >
            {RENK_ANAHTARLARI.map((anahtar) => (
              <RadioGroupItem
                key={anahtar}
                value={anahtar}
                aria-label={RENKLER[anahtar].ad}
                className="h-11 w-11.5"
                style={{ backgroundColor: RENKLER[anahtar].zemin }}
              />
            ))}
          </RadioGroup>
        </div>

        <div className="flex flex-col gap-3">
          <p id="sekil-basligi" className="font-medium">
            Şekil
          </p>
          <RadioGroup
            aria-labelledby="sekil-basligi"
            value={sekil}
            onValueChange={(deger) => setSekil(deger as SekilAnahtari)}
            className="grid grid-cols-4 gap-x-3.5 gap-y-4 md:grid-cols-6"
          >
            {SEKILLER.map(({ anahtar, ad: sekilAdi }) => (
              <label key={anahtar} className="flex min-w-0 cursor-pointer flex-col items-center gap-2 text-center text-xs font-medium">
                <RadioGroupItem
                  value={anahtar}
                  className="flex aspect-5/4 w-full scroll-mt-52 items-end justify-end"
                  style={{ backgroundColor: RENKLER[renk].zemin }}
                >
                  <span className="flex size-full items-end justify-end overflow-hidden rounded-[inherit]">
                    <AfisSekli sekil={anahtar} renk={renk} className="w-[90%]" />
                  </span>
                </RadioGroupItem>
                {sekilAdi}
              </label>
            ))}
          </RadioGroup>
        </div>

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
