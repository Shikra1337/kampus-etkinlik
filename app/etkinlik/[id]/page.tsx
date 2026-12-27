import type { Metadata } from "next";
import Link from "next/link";
import { ayinGunu, kisaTarih, turkiyeSaati, uzunTarih } from "../../../etkinlik/zaman.ts";
import { taslakYetkilisiGerekli } from "../../../kulup/yetki.ts";
import { Afis } from "../../../tasarim/afis.tsx";
import { SayfaBasligi } from "../../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../../tasarim/ui/button.tsx";

export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]">): Promise<Metadata> {
  const { taslak } = await taslakYetkilisiGerekli((await params).id);
  return { title: `${taslak.baslik} | Kampüs Etkinlik` };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function EtkinlikSayfasi({ params }: PageProps<"/etkinlik/[id]">) {
  const { taslak } = await taslakYetkilisiGerekli((await params).id);
  const baslangic = turkiyeSaati(taslak.baslangic);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri={{ yol: `/kulup/${taslak.kulup.id}`, ad: taslak.kulup.ad }}>Taslak</SayfaBasligi>
      </div>
      <Afis
        buyuk
        sekil={taslak.sekil}
        renk={taslak.renk}
        gun={ayinGunu(baslangic)}
        ust={kisaTarih(baslangic)}
        baslik={taslak.baslik}
        alt={taslak.kulup.ad}
      />
      <div className="flex max-w-2xl flex-col items-start gap-6 px-5 md:px-0">
        <p>Bu sayfayı yalnızca kulübün yetkilileri görür.</p>
        <dl className="flex flex-col gap-4">
          {[
            ["Başlangıç", uzunTarih(baslangic)],
            ["Bitiş", uzunTarih(turkiyeSaati(taslak.bitis))],
            ["Yer", taslak.yer],
            ["Kontenjan", `${taslak.kontenjan} kişi`],
          ].map(([ad, deger]) => (
            <div key={ad}>
              <dt className="text-sm text-muted-foreground">{ad}</dt>
              <dd className="font-medium wrap-anywhere">{deger}</dd>
            </div>
          ))}
        </dl>
        {/* Düz yazı: React, HTML'i kod olarak değil yazı olarak basar. */}
        {taslak.aciklama && <p className="whitespace-pre-line wrap-anywhere">{taslak.aciklama}</p>}
        <Button asChild>
          <Link href={`/etkinlik/${taslak.id}/duzenle`}>Düzenle</Link>
        </Button>
      </div>
    </main>
  );
}
