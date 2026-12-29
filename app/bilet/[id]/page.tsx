import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { biletiGetir, biletIzi } from "../../../bilet/islemler.ts";
import { kisaKodYazisi } from "../../../bilet/kodlar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../../../etkinlik/zaman.ts";
import { girisGerekli } from "../../../giris/oturum.ts";
import { Afis } from "../../../tasarim/afis.tsx";
import { DEGISTI_ETIKETI, IPTAL_KUTUSU } from "../../../tasarim/bicimler.ts";
import { OnayliDugme } from "../../../tasarim/onayli-dugme.tsx";
import { GeriDugmesi, SayfaBasligi } from "../../../tasarim/sayfa-basligi.tsx";
import { DegisiklikUyarisi } from "../degisiklik.tsx";
import { QR_YERINE } from "../durum.ts";
import { kaydiIptalEt, koduYenile } from "../eylemler.ts";
import { GeriDonunceTazele } from "../geri-donunce-tazele.tsx";
import { QrKod } from "../qr-kod.tsx";

const BILETLERIM = { yol: "/biletlerim", ad: "Biletlerim" };

/** Girişsiz kişi, bilet var olsa da olmasa da girişe gider. Sahibi olmayan herkes olmayan biletin yanıtını alır. */
const biletim = cache(async (id: string) => {
  const kisi = await girisGerekli(`/bilet/${encodeURIComponent(id)}`);
  const bilet = await biletiGetir(id, kisi.id);
  if (!bilet) notFound();
  return bilet;
});

/** Aynı kurallar next.config.ts'te başlık olarak da vardır. Buradakiler site içinden geçilince de geçerlidir. */
export async function generateMetadata({ params }: PageProps<"/bilet/[id]">): Promise<Metadata> {
  await biletim((await params).id);
  return { title: "Bilet | Kampüs Etkinlik", robots: { index: false }, referrer: "same-origin" };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function BiletSayfasi({ params }: PageProps<"/bilet/[id]">) {
  const bilet = await biletim((await params).id);
  const { id, ad, durum, etkinlik, baslangic, kodlar, degisiklikler } = bilet;
  const yerel = turkiyeSaati(baslangic);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col pb-8 md:pt-8">
      <GeriDonunceTazele biletId={id} iz={biletIzi(bilet)} />
      {etkinlik ? (
        <>
          <h1 className="sr-only">Bilet</h1>
          <Afis
            buyuk
            altinaKart
            sekil={etkinlik.sekil}
            renk={etkinlik.renk}
            gun={ayinGunu(yerel)}
            geri={<GeriDugmesi {...BILETLERIM} />}
            baslik={etkinlik.baslik}
            alt={
              <span className="flex flex-col items-start">
                <span>{kisaTarih(yerel)}</span>
                <span>{etkinlik.yer}</span>
                {degisiklikler.length > 0 && <span className={DEGISTI_ETIKETI}>Değişti</span>}
              </span>
            }
          />
        </>
      ) : (
        <div className="px-5 pt-8 pb-18 md:pt-0">
          <SayfaBasligi geri={BILETLERIM}>Bilet</SayfaBasligi>
        </div>
      )}
      <div className="relative mx-5 -mt-12 flex flex-col items-center gap-2 rounded-4xl border-2 border-yazi bg-white px-4 pt-2 pb-5 text-center">
        {kodlar ? (
          <>
            <QrKod token={kodlar.token} className="w-full max-w-80" />
            <p className="font-baslik text-2xl font-bold">{kisaKodYazisi(kodlar.kisaKod)}</p>
          </>
        ) : (
          durum !== "acik" && (
            <p className={durum === "bitti" || durum === "kullanildi" ? "py-6 text-lg font-medium" : `${IPTAL_KUTUSU} my-3`}>
              {QR_YERINE[durum]}
            </p>
          )
        )}
        <p className="max-w-full text-lg font-medium wrap-anywhere">{ad}</p>
      </div>
      <div className="px-5 pt-5 empty:hidden">
        <DegisiklikUyarisi degisiklikler={degisiklikler} />
      </div>
      {kodlar && (
        <p className="px-6 pt-5 font-medium text-muted-foreground">
          Bu kodu kimseyle paylaşma. İlk okutan girer, bilet bir daha kullanılamaz.
        </p>
      )}
      <div className="mt-auto flex gap-2.5 px-5 pt-8 empty:hidden">
        <OnayliDugme
          ana
          gizli={!bilet.yenilenebilir}
          eylem={koduYenile.bind(null, id)}
          dugme="Kodu yenile"
          soru="Kod yenilensin mi?"
          className="flex-1 px-3"
        >
          Eski kodun artık çalışmayacak. QR ve kısa kod birlikte değişecek, kapıda yenisini göstereceksin.
        </OnayliDugme>
        <OnayliDugme
          gizli={!bilet.iptalEdilebilir}
          eylem={kaydiIptalEt.bind(null, id)}
          dugme="Kaydı iptal et"
          soru="Kaydın iptal edilsin mi?"
          className="flex-1 px-3"
        >
          Biletin geçersiz olacak ve yerin başkasına açılacak. Etkinlik dolarsa yerini geri alamayabilirsin.
          {bilet.linkli && " Bu etkinliğe yeniden kaydolmak için linki gerekir, bilette yazmaz. Linkin sende olduğundan emin ol."}
        </OnayliDugme>
      </div>
    </main>
  );
}
