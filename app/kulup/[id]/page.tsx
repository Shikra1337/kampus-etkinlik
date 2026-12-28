import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { kulubunEtkinlikleri } from "../../../etkinlik/islemler.ts";
import { duzenlenebilir } from "../../../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../../../etkinlik/zaman.ts";
import { kulupYetkilisiGerekli } from "../../../kulup/yetki.ts";
import { AfisListesi } from "../../../tasarim/afis.tsx";
import { IPTAL_ETIKETI, LINKLI_ETIKETI } from "../../../tasarim/bicimler.ts";
import { OnayliDugme } from "../../../tasarim/onayli-dugme.tsx";
import { SayfaBasligi } from "../../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../../tasarim/ui/button.tsx";
import { taslakSil } from "../../etkinlik/eylemler.ts";

type Etkinlik = Awaited<ReturnType<typeof kulubunEtkinlikleri>>["taslaklar"][number];

export async function generateMetadata({ params }: PageProps<"/kulup/[id]">): Promise<Metadata> {
  const { kulup } = await kulupYetkilisiGerekli((await params).id);
  return { title: `${kulup.ad} | Kampüs Etkinlik` };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function KulupSayfasi({ params }: PageProps<"/kulup/[id]">) {
  const { kisiId, kulup } = await kulupYetkilisiGerekli((await params).id);
  const { taslaklar, yayindakiler, gecmis } = await kulubunEtkinlikleri(kulup.id, kisiId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-10 py-8 md:px-8">
      <div className="flex flex-col items-start gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-0">
        <SayfaBasligi geri={{ yol: "/kulup", ad: "Kulüplerim" }}>{kulup.ad}</SayfaBasligi>
        <Button asChild className="shrink-0">
          <Link href={`/kulup/${kulup.id}/yeni`}>Etkinlik ekle</Link>
        </Button>
      </div>
      <Bolum ad="Taslaklar" etkinlikler={taslaklar}>
        {taslaklar.length === 0
          ? "Henüz taslak yok. Eklediğin etkinlik önce burada taslak olarak durur."
          : "Taslakları yalnızca kulübün yetkilileri görür. Yayınlamak için taslağı aç."}
      </Bolum>
      <Bolum ad="Yayındakiler" etkinlikler={yayindakiler}>
        {yayindakiler.length === 0 ? "Şu an yayında etkinlik yok." : "Herkese açık olanlar ana sayfada da görünür. İptal etmek için etkinliği aç."}
      </Bolum>
      {gecmis.length > 0 && <Bolum ad="Geçmiş ve iptal edilenler" etkinlikler={gecmis} />}
    </main>
  );
}

function Bolum({ ad, etkinlikler, children }: { ad: string; etkinlikler: Etkinlik[]; children?: ReactNode }) {
  return (
    <section aria-label={ad} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 px-5 md:px-0">
        <h2 className="font-baslik text-xl font-bold">{ad}</h2>
        {children && <p>{children}</p>}
      </div>
      <AfisListesi
        ilkBuyuk={false}
        afisler={etkinlikler.map(({ id, baslik, baslangic, kontenjan, sekil, renk, asama, gorunurluk }) => ({
          anahtar: id,
          sekil,
          renk,
          gun: ayinGunu(turkiyeSaati(baslangic)),
          ust: kisaTarih(turkiyeSaati(baslangic)),
          baslik,
          alt: (
            <span className="flex flex-col items-start">
              {asama === "iptal" ? (
                <span className={IPTAL_ETIKETI}>İptal edildi</span>
              ) : (
                ({ bitti: "Sona erdi", basladi: "Başladı" }[asama as string] ?? `${kontenjan} yer`)
              )}
              {gorunurluk === "linkle" && <span className={LINKLI_ETIKETI}>Yalnızca linkle</span>}
            </span>
          ),
          yol: `/etkinlik/${id}`,
          dugme: duzenlenebilir(asama) && (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="border-white px-5">
                <Link href={`/etkinlik/${id}/duzenle`} aria-label={`Düzenle: ${baslik}`}>
                  Düzenle
                </Link>
              </Button>
              {asama === "taslak" && (
                <OnayliDugme
                  eylem={taslakSil.bind(null, id)}
                  dugme="Sil"
                  neyi={baslik}
                  soru="Taslak silinsin mi?"
                  className="border-white px-5"
                >
                  {baslik} silinecek. Bu geri alınamaz.
                </OnayliDugme>
              )}
            </div>
          ),
        }))}
      />
    </section>
  );
}
