import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { gorunenEtkinlik } from "../../kulup/yetki.ts";
import { yerYazisi, type Asama } from "../../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati, uzunTarih } from "../../etkinlik/zaman.ts";
import { Afis } from "../../tasarim/afis.tsx";
import { IPTAL_KUTUSU } from "../../tasarim/bicimler.ts";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";

type Etkinlik = Omit<Awaited<ReturnType<typeof gorunenEtkinlik>>, "yetkili" | "linkKodu" | "biletId" | "biletAdi" | "girdi">;

const BASLIK: Record<Asama, string> = {
  taslak: "Taslak",
  yayinda: "Etkinlik",
  basladi: "Etkinlik",
  bitti: "Sona erdi",
  iptal: "İptal edildi",
};

/** Sekme başlığı ve link önizlemesi. */
export function etkinlikBasligi({ baslik, asama, baslangic, yer, kulup }: Etkinlik): Metadata {
  const title = `${asama === "iptal" ? "İptal edildi: " : ""}${baslik} | Kampüs Etkinlik`;
  const description = `${kisaTarih(turkiyeSaati(baslangic))}, ${yer}. ${kulup.ad}.`;
  return { title, description, openGraph: { title, description, locale: "tr_TR", siteName: "Kampüs Etkinlik" } };
}

/** Etkinliğin bilgileri. Normal, linkli ve yönetici adresinin ortak görünümüdür, düğmeler `children` olarak gelir. */
export function EtkinlikGorunumu({
  etkinlik,
  geri,
  not,
  kayit,
  children,
}: {
  etkinlik: Etkinlik;
  geri: true | { yol: string; ad: string };
  not?: string;
  /** Kaydol düğmesi ya da kişinin kaydı. Uzun açıklamanın altında kalmasın diye bilgilerden önce durur. */
  kayit?: ReactNode;
  children?: ReactNode;
}) {
  const { asama } = etkinlik;
  const baslangic = turkiyeSaati(etkinlik.baslangic);
  const yer = yerYazisi(etkinlik);
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri={geri}>
          {asama === "iptal" ? <span className="text-red-700">{BASLIK.iptal}</span> : BASLIK[asama]}
        </SayfaBasligi>
      </div>
      <Afis
        buyuk
        sekil={etkinlik.sekil}
        renk={etkinlik.renk}
        gun={ayinGunu(baslangic)}
        ust={kisaTarih(baslangic)}
        baslik={etkinlik.baslik}
        alt={
          <span className="flex flex-col">
            <span>{etkinlik.kulup.ad}</span>
            {yer && <span>{yer}</span>}
          </span>
        }
      />
      <div className="flex max-w-2xl flex-col items-start gap-6 px-5 md:px-0">
        {not && <p className={asama === "iptal" ? IPTAL_KUTUSU : undefined}>{not}</p>}
        {kayit}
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
        {children}
      </div>
    </main>
  );
}

export const HERKESE: Partial<Record<Asama, string>> = {
  basladi: "Bu etkinlik başladı, artık kaydolunamaz.",
  bitti: "Bu etkinlik sona erdi.",
  iptal: "Bu etkinlik iptal edildi.",
};
