import type { Metadata } from "next";
import Link from "next/link";
import { duzenlenebilir, iptalEdilebilir, type Asama } from "../../../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati, uzunTarih } from "../../../etkinlik/zaman.ts";
import { gorunenEtkinlik } from "../../../kulup/yetki.ts";
import { Afis } from "../../../tasarim/afis.tsx";
import { IPTAL_KUTUSU } from "../../../tasarim/bicimler.ts";
import { OnayliDugme } from "../../../tasarim/onayli-dugme.tsx";
import { SayfaBasligi } from "../../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../../tasarim/ui/button.tsx";
import { etkinlikIptal, taslakYayinla } from "../eylemler.ts";

const BASLIK: Record<Asama, string> = {
  taslak: "Taslak",
  yayinda: "Etkinlik",
  basladi: "Etkinlik",
  bitti: "Sona erdi",
  iptal: "İptal edildi",
};
const HERKESE: Partial<Record<Asama, string>> = {
  bitti: "Bu etkinlik sona erdi.",
  iptal: "Bu etkinlik iptal edildi.",
};
const YETKILIYE: Record<Asama, string> = {
  taslak: "Bu sayfayı yalnızca kulübün yetkilileri görür. Yayınlayınca herkes görür.",
  yayinda: "Etkinlik yayında, bu sayfayı herkes görür.",
  basladi: "Etkinlik başladı, bilgileri artık değiştirilemez. Bitene kadar iptal edilebilir.",
  bitti: "Bu etkinlik sona erdi. Değiştirilemez ve iptal edilemez.",
  iptal: "Bu etkinlik iptal edildi. Listede görünmez, bu adresten açılır.",
};

/** Yetkisiz kişiye başkasının taslağında sekme başlığı ve link önizlemesi de "Bulunamadı" olur. */
export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]">): Promise<Metadata> {
  const { baslik, asama, baslangic, yer, kulup } = await gorunenEtkinlik((await params).id);
  const title = `${asama === "iptal" ? "İptal edildi: " : ""}${baslik} | Kampüs Etkinlik`;
  const description = `${kisaTarih(turkiyeSaati(baslangic))}, ${yer}. ${kulup.ad}.`;
  return { title, description, openGraph: { title, description, locale: "tr_TR", siteName: "Kampüs Etkinlik" } };
}

// Sayfanın tamamı veritabanına bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function EtkinlikSayfasi({ params }: PageProps<"/etkinlik/[id]">) {
  const etkinlik = await gorunenEtkinlik((await params).id);
  const { id, baslik, asama, kulup, surum, yetkili } = etkinlik;
  const baslangic = turkiyeSaati(etkinlik.baslangic);
  const not = yetkili ? YETKILIYE[asama] : HERKESE[asama];

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri={!yetkili || { yol: `/kulup/${kulup.id}`, ad: kulup.ad }}>
          {asama === "iptal" ? <span className="text-red-700">{BASLIK.iptal}</span> : BASLIK[asama]}
        </SayfaBasligi>
      </div>
      <Afis
        buyuk
        sekil={etkinlik.sekil}
        renk={etkinlik.renk}
        gun={ayinGunu(baslangic)}
        ust={kisaTarih(baslangic)}
        baslik={baslik}
        alt={kulup.ad}
      />
      <div className="flex max-w-2xl flex-col items-start gap-6 px-5 md:px-0">
        {not && <p className={asama === "iptal" ? IPTAL_KUTUSU : undefined}>{not}</p>}
        <dl className="flex flex-col gap-4">
          {[
            ["Başlangıç", uzunTarih(baslangic)],
            ["Bitiş", uzunTarih(turkiyeSaati(etkinlik.bitis))],
            ["Yer", etkinlik.yer],
            ["Kontenjan", `${etkinlik.kontenjan} kişi`],
          ].map(([ad, deger]) => (
            <div key={ad}>
              <dt className="text-sm text-muted-foreground">{ad}</dt>
              <dd className="font-medium wrap-anywhere">{deger}</dd>
            </div>
          ))}
        </dl>
        {/* Düz yazı: React, HTML'i kod olarak değil yazı olarak basar. */}
        {etkinlik.aciklama && <p className="whitespace-pre-line wrap-anywhere">{etkinlik.aciklama}</p>}
        {yetkili && (
          <div className="flex flex-wrap gap-3 empty:hidden">
            {asama === "taslak" && (
              <OnayliDugme
                ana
                eylem={taslakYayinla.bind(null, id, surum)}
                dugme="Yayınla"
                neyi={baslik}
                soru="Etkinlik yayınlansın mı?"
              >
                {baslik} ana sayfada görünecek ve herkese açılacak. Yayınlanan etkinlik silinemez ve taslağa dönmez,
                yalnızca iptal edilebilir.
              </OnayliDugme>
            )}
            {duzenlenebilir(asama) && (
              <Button asChild variant="outline">
                <Link href={`/etkinlik/${id}/duzenle`}>Düzenle</Link>
              </Button>
            )}
            {iptalEdilebilir(asama) && (
              <OnayliDugme
                eylem={etkinlikIptal.bind(null, id, surum)}
                dugme="İptal et"
                neyi={baslik}
                soru="Etkinlik iptal edilsin mi?"
              >
                {baslik} iptal edilecek ve listeden çıkacak. Bu geri alınamaz, etkinlik yeniden yayınlanamaz.
              </OnayliDugme>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
