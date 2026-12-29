import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { duzenlenebilir } from "../../../../etkinlik/kurallar.ts";
import { turkiyeSaati } from "../../../../etkinlik/zaman.ts";
import { etkinlikYetkilisiGerekli } from "../../../../kulup/yetki.ts";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { EtkinlikFormu } from "../../etkinlik-formu.tsx";
import { etkinlikDuzelt } from "../../eylemler.ts";

const baslikYaz = (asama: string) => (asama === "taslak" ? "Taslağı düzenle" : "Etkinliği düzenle");

export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]/duzenle">): Promise<Metadata> {
  const { etkinlik } = await etkinlikYetkilisiGerekli((await params).id);
  return { title: `${baslikYaz(etkinlik.asama)} | Kampüs Etkinlik` };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function EtkinlikDuzenleSayfasi({ params }: PageProps<"/etkinlik/[id]/duzenle">) {
  const { etkinlik } = await etkinlikYetkilisiGerekli((await params).id);
  // Neden düzenlenemediği etkinliğin sayfasında yazar.
  if (!duzenlenebilir(etkinlik.asama)) redirect(`/etkinlik/${etkinlik.id}`);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="flex flex-col gap-4 px-5 md:px-0">
        <SayfaBasligi geri={{ yol: `/kulup/${etkinlik.kulup.id}`, ad: etkinlik.kulup.ad }}>
          {baslikYaz(etkinlik.asama)}
        </SayfaBasligi>
        {etkinlik.asama === "yayinda" && (
          <p>Etkinlik yayında. Kaydedince {etkinlik.gorunurluk === "linkle" ? "linki bilenler" : "herkes"} yeni halini görür.</p>
        )}
      </div>
      {/* Next formu saklar. Sürüm değişince form da yenilenir, eski yazılar yeni sürümün üzerine gitmez. */}
      <EtkinlikFormu
        key={etkinlik.surum}
        eylem={etkinlikDuzelt.bind(null, etkinlik.id, etkinlik.surum)}
        ilk={{
          baslik: etkinlik.baslik,
          aciklama: etkinlik.aciklama,
          yer: etkinlik.yer,
          baslangic: turkiyeSaati(etkinlik.baslangic),
          bitis: turkiyeSaati(etkinlik.bitis),
          kontenjan: String(etkinlik.kontenjan),
          sekil: etkinlik.sekil,
          renk: etkinlik.renk,
          gorunurluk: etkinlik.gorunurluk,
        }}
        saatKilitli={etkinlik.girdi > 0}
        dugme="Kaydet"
      />
    </main>
  );
}
