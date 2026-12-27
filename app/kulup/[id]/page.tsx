import type { Metadata } from "next";
import Link from "next/link";
import { taslaklariGetir } from "../../../etkinlik/islemler.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../../../etkinlik/zaman.ts";
import { kulupYetkilisiGerekli } from "../../../kulup/yetki.ts";
import { AfisListesi } from "../../../tasarim/afis.tsx";
import { OnayliDugme } from "../../../tasarim/onayli-dugme.tsx";
import { SayfaBasligi } from "../../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../../tasarim/ui/button.tsx";
import { taslakSil } from "../../etkinlik/eylemler.ts";

export async function generateMetadata({ params }: PageProps<"/kulup/[id]">): Promise<Metadata> {
  const { kulup } = await kulupYetkilisiGerekli((await params).id);
  return { title: `${kulup.ad} | Kampüs Etkinlik` };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function KulupSayfasi({ params }: PageProps<"/kulup/[id]">) {
  const { kisiId, kulup } = await kulupYetkilisiGerekli((await params).id);
  const taslaklar = await taslaklariGetir(kulup.id, kisiId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="flex flex-col items-start gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-0">
        <SayfaBasligi geri={{ yol: "/kulup", ad: "Kulüplerim" }}>{kulup.ad}</SayfaBasligi>
        <Button asChild className="shrink-0">
          <Link href={`/kulup/${kulup.id}/yeni`}>Etkinlik ekle</Link>
        </Button>
      </div>
      <div className="flex flex-col gap-2 px-5 md:px-0">
        <h2 className="font-baslik text-xl font-bold">Taslaklar</h2>
        <p>
          {taslaklar.length === 0
            ? "Henüz taslak yok. Eklediğin etkinlik önce burada taslak olarak durur."
            : "Taslakları yalnızca kulübün yetkilileri görür."}
        </p>
      </div>
      <AfisListesi
        afisler={taslaklar.map(({ id, baslik, baslangic, kontenjan, sekil, renk }) => ({
          anahtar: id,
          sekil,
          renk,
          gun: ayinGunu(turkiyeSaati(baslangic)),
          ust: kisaTarih(turkiyeSaati(baslangic)),
          baslik,
          alt: `${kontenjan} yer`,
          yol: `/etkinlik/${id}`,
          dugme: (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="border-white px-5">
                <Link href={`/etkinlik/${id}/duzenle`} aria-label={`Düzenle: ${baslik}`}>
                  Düzenle
                </Link>
              </Button>
              <OnayliDugme
                eylem={taslakSil.bind(null, id)}
                dugme="Sil"
                neyi={baslik}
                soru="Taslak silinsin mi?"
                className="border-white px-5"
              >
                {baslik} silinecek. Bu geri alınamaz.
              </OnayliDugme>
            </div>
          ),
        }))}
      />
    </main>
  );
}
