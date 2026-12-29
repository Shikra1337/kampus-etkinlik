"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ACIKLAMA_SINIRI,
  BASLIK_SINIRI,
  EN_COK_KONTENJAN,
  YER_SINIRI,
  type EtkinlikFormu as Degerler,
  type Gorunurluk,
} from "../../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih } from "../../etkinlik/zaman.ts";
import { AfisSecimi } from "../../tasarim/afis-secimi.tsx";
import { Afis } from "../../tasarim/afis.tsx";
import { HATA_KUTUSU } from "../../tasarim/bicimler.ts";
import { Button } from "../../tasarim/ui/button.tsx";
import { Input } from "../../tasarim/ui/input.tsx";
import { RadioGroup, RadioGroupItem } from "../../tasarim/ui/radio-group.tsx";
import { Textarea } from "../../tasarim/ui/textarea.tsx";
import type { EtkinlikDurumu, Saatler } from "./eylemler.ts";

type YaziAlani = Exclude<keyof Degerler, "sekil" | "renk" | "gorunurluk">;

const GORUNURLUKLER: { deger: Gorunurluk; ad: string; aciklama: string }[] = [
  { deger: "acik", ad: "Herkese açık", aciklama: "Ana sayfadaki listede görünür, herkes açabilir." },
  { deger: "linkle", ad: "Yalnızca linkle", aciklama: "Listede görünmez, yalnızca linkini bilen açabilir." },
];

/** Etkinlik bilgileri ve afişi. Afiş, yazdıkça ve seçtikçe değişir. Kurallar sunucudadır (etkinlik/kurallar.ts). */
export function EtkinlikFormu({
  eylem,
  ilk,
  dugme,
  saatKilitli = false,
}: {
  eylem: (onceki: EtkinlikDurumu, form: FormData) => Promise<EtkinlikDurumu>;
  ilk: Degerler;
  dugme: string;
  /** İlk bilet okutulduysa saatler görünür ama değiştirilemez. */
  saatKilitli?: boolean;
}) {
  // Form açıkken ilk bilet okutulduysa geçerli saatler sunucudan gelir. Yazılan diğer bilgiler durur.
  const [gelenSaatler, setGelenSaatler] = useState<Saatler>();
  const kilitliSaatler = gelenSaatler ?? (saatKilitli ? { baslangic: ilk.baslangic, bitis: ilk.bitis } : undefined);
  const [durum, gonder, bekliyor] = useActionState(async (onceki: EtkinlikDurumu, gonderilen: FormData) => {
    try {
      const yeni = await eylem(onceki, gonderilen);
      if (yeni.kilitliSaatler) setGelenSaatler(yeni.kilitliSaatler);
      return yeni;
    } catch (hata) {
      // "Bulunamadı" ve yönlendirme Next'in işidir. Kalanı bağlantı ya da sunucu hatasıdır:
      // yakalanmasa hata sayfası açılır, yazılanlar kaybolurdu.
      unstable_rethrow(hata);
      return { hata: "Bağlantı kurulamadı, kaydedilmedi. Yazdıkların burada duruyor, yeniden dene." };
    }
  }, {});
  const [yazilan, setDeger] = useState(ilk);
  const deger = { ...yazilan, ...kilitliSaatler };
  const degistir = (yeni: Partial<Degerler>) => setDeger((eski) => ({ ...eski, ...yeni }));
  // Next önceki sayfaları gizleyip saklar, sabit kimlik oradaki formla çakışırdı.
  const kimlik = useId();
  const form = useRef<HTMLFormElement>(null);

  // Form uzun, hata ekranın dışında kalabilir. İlk hatalı kutuya gidilir.
  useEffect(() => {
    if (durum.hatalar) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [durum]);

  const { hatalar = {} } = durum;
  // Kutusu olmayan alanların hatası düğmenin üstünde yazar.
  const secimHatasi = hatalar.sekil ?? hatalar.renk ?? hatalar.gorunurluk;
  const kutu = (ad: YaziAlani) => ({
    id: `${kimlik}-${ad}`,
    name: ad,
    value: deger[ad],
    onChange: (olay: { target: { value: string } }) => degistir({ [ad]: olay.target.value }),
    readOnly: bekliyor,
    "aria-invalid": Boolean(hatalar[ad]),
    "aria-describedby": `${kimlik}-${ad}-bilgi`,
    // Telefonda afiş üstte sabit durur, kutu onun altında kalmasın.
    className: "scroll-mt-60 md:scroll-mt-8",
  });

  /** Kapalı kutunun değeri formla gitmez, yanındaki gizli kutu gönderir. */
  const saatKutusu = (ad: keyof Saatler) =>
    kilitliSaatler ? (
      <>
        <Input {...kutu(ad)} type="datetime-local" disabled className="bg-muted text-muted-foreground" />
        <input type="hidden" name={ad} value={kilitliSaatler[ad]} />
      </>
    ) : (
      <Input {...kutu(ad)} type="datetime-local" />
    );
  const saatBilgisi = kilitliSaatler ? "İlk bilet okutuldu, saat artık değiştirilemez." : "Türkiye saatiyle.";

  return (
    <form
      ref={form}
      action={gonder}
      noValidate // Tarayıcının kendi dilindeki uyarıları yerine bizimkiler görünür.
      // Yanıt gelince React formu sıfırlar. Hata çıkarsa yazılan ve seçilen kaybolmasın.
      onReset={(olay) => olay.preventDefault()}
      className="grid gap-6 md:grid-cols-[20rem_minmax(0,1fr)] md:gap-10"
    >
      <div className="sticky top-0 z-10 md:top-8 md:self-start">
        <Afis
          sekil={deger.sekil}
          renk={deger.renk}
          gun={ayinGunu(deger.baslangic)}
          ust={kisaTarih(deger.baslangic)}
          baslik={deger.baslik.trim() || "Etkinliğin adı"}
          alt={deger.kontenjan.trim() && `${deger.kontenjan.trim()} yer`}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-6 px-5 md:px-0">
        <Alan id={`${kimlik}-baslik`} etiket="Etkinliğin adı" hata={hatalar.baslik} bilgi={`En fazla ${BASLIK_SINIRI} karakter.`}>
          <Input {...kutu("baslik")} autoComplete="off" />
        </Alan>
        <div className="grid gap-6 lg:grid-cols-2">
          <Alan id={`${kimlik}-baslangic`} etiket="Başlangıç" hata={hatalar.baslangic} bilgi={saatBilgisi}>
            {saatKutusu("baslangic")}
          </Alan>
          <Alan id={`${kimlik}-bitis`} etiket="Bitiş" hata={hatalar.bitis} bilgi={saatBilgisi}>
            {saatKutusu("bitis")}
          </Alan>
        </div>
        <Alan id={`${kimlik}-yer`} etiket="Yer" hata={hatalar.yer} bilgi={`En fazla ${YER_SINIRI} karakter.`}>
          <Input {...kutu("yer")} autoComplete="off" />
        </Alan>
        <Alan id={`${kimlik}-kontenjan`} etiket="Kontenjan" hata={hatalar.kontenjan} bilgi={`En fazla ${EN_COK_KONTENJAN} kişi.`}>
          <Input {...kutu("kontenjan")} inputMode="numeric" autoComplete="off" />
        </Alan>
        <Alan
          id={`${kimlik}-aciklama`}
          etiket="Açıklama (isteğe bağlı)"
          hata={hatalar.aciklama}
          bilgi={`En fazla ${ACIKLAMA_SINIRI} karakter. Düz yazı olarak görünür, linkler tıklanmaz.`}
        >
          <Textarea {...kutu("aciklama")} />
        </Alan>

        <div className="flex flex-col gap-3">
          <p id={`${kimlik}-gorunurluk`} className="font-medium">
            Kimler görebilir?
          </p>
          <input type="hidden" name="gorunurluk" value={deger.gorunurluk} />
          <RadioGroup
            aria-labelledby={`${kimlik}-gorunurluk`}
            value={deger.gorunurluk}
            onValueChange={(yeni) => degistir({ gorunurluk: yeni as Gorunurluk })}
            className="grid gap-3.5 lg:grid-cols-2"
          >
            {GORUNURLUKLER.map(({ deger: secenek, ad, aciklama }) => (
              <RadioGroupItem
                key={secenek}
                value={secenek}
                aria-labelledby={`${kimlik}-${secenek}`}
                aria-describedby={`${kimlik}-${secenek}-bilgi`}
                className="flex flex-col gap-1 border-2 border-yazi px-4 py-3 text-left"
              >
                <span id={`${kimlik}-${secenek}`} className="font-medium">
                  {ad}
                </span>
                <span id={`${kimlik}-${secenek}-bilgi`} className="text-sm text-muted-foreground">
                  {aciklama}
                </span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </div>

        <AfisSecimi
          renk={deger.renk}
          sekil={deger.sekil}
          renkSec={(renk) => degistir({ renk })}
          sekilSec={(sekil) => degistir({ sekil })}
        />

        <div className="flex flex-col gap-3">
          <div aria-live="polite" className="flex flex-col gap-3">
            {secimHatasi && <p className={HATA_KUTUSU}>{secimHatasi}</p>}
            {durum.hata && <p className={HATA_KUTUSU}>{durum.hata}</p>}
            {durum.hatalar && !secimHatasi && (
              <p className={HATA_KUTUSU}>Kaydedilmedi. Yukarıda kırmızı yazan yerleri düzelt.</p>
            )}
          </div>
          <Button disabled={bekliyor}>{dugme}</Button>
        </div>
      </div>
    </form>
  );
}

function Alan({
  id,
  etiket,
  bilgi,
  hata,
  children,
}: {
  id: string;
  etiket: string;
  bilgi: string;
  hata?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        {etiket}
      </label>
      {children}
      <p id={`${id}-bilgi`} className={`text-sm ${hata ? "font-medium text-red-800" : "text-muted-foreground"}`}>
        {hata ?? bilgi}
      </p>
    </div>
  );
}
