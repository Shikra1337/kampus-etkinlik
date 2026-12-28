import type { Metadata } from "next";
import Link from "next/link";
import { kulubunEtkinlikleri } from "../../../etkinlik/islemler.ts";
import { duzenlenebilir } from "../../../etkinlik/kurallar.ts";
import { kulupYetkilisiGerekli } from "../../../kulup/yetki.ts";
import { AfisBolumu } from "../../../tasarim/afis.tsx";
import { IPTAL_ETIKETI } from "../../../tasarim/bicimler.ts";
import { OnayliDugme } from "../../../tasarim/onayli-dugme.tsx";
import { SayfaBasligi } from "../../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../../tasarim/ui/button.tsx";
import { etkinlikAfisi } from "../../etkinlik/etkinlik-afisi.tsx";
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
  const { taslaklar, yayindakiler, gecmis, kaldirilanlar } = await kulubunEtkinlikleri(kulup.id, kisiId);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-10 py-8 md:px-8">
      <div className="flex flex-col items-start gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-0">
        <SayfaBasligi geri={{ yol: "/kulup", ad: "Kulüplerim" }}>{kulup.ad}</SayfaBasligi>
        <Button asChild className="shrink-0">
          <Link href={`/kulup/${kulup.id}/yeni`}>Etkinlik ekle</Link>
        </Button>
      </div>
      <AfisBolumu ad="Taslaklar" afisler={taslaklar.map(afis)}>
        {taslaklar.length === 0
          ? "Henüz taslak yok. Eklediğin etkinlik önce burada taslak olarak durur."
          : "Taslakları yalnızca kulübün yetkilileri görür. Yayınlamak için taslağı aç."}
      </AfisBolumu>
      <AfisBolumu ad="Yayındakiler" afisler={yayindakiler.map(afis)}>
        {yayindakiler.length === 0 ? "Şu an yayında etkinlik yok." : "Herkese açık olanlar ana sayfada da görünür. İptal etmek için etkinliği aç."}
      </AfisBolumu>
      {gecmis.length > 0 && <AfisBolumu ad="Geçmiş ve iptal edilenler" afisler={gecmis.map(afis)} />}
      {kaldirilanlar.length > 0 && (
        <AfisBolumu ad="Kaldırılanlar" afisler={kaldirilanlar.map(kaldirilanAfis)}>
          Bu etkinlikler artık kimseye açılmaz ve değiştirilemez.
        </AfisBolumu>
      )}
    </main>
  );
}

function afis(etkinlik: Etkinlik) {
  const { id, baslik, asama } = etkinlik;
  return {
    ...etkinlikAfisi(etkinlik),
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
  };
}

/** Yalnızca adı ve nedeni yazar. Adresi ve düğmesi yoktur, kaldırılan etkinlik yetkiliye de açılmaz. */
const kaldirilanAfis = ({ id, baslik, sekil, renk }: Etkinlik) => ({
  anahtar: id,
  sekil,
  renk,
  baslik,
  alt: <span className={IPTAL_ETIKETI}>Yönetici tarafından kaldırıldı</span>,
});
