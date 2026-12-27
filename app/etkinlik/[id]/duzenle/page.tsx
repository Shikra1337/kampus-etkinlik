import type { Metadata } from "next";
import { turkiyeSaati } from "../../../../etkinlik/zaman.ts";
import { taslakYetkilisiGerekli } from "../../../../kulup/yetki.ts";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { EtkinlikFormu } from "../../etkinlik-formu.tsx";
import { taslakDuzelt } from "../../eylemler.ts";

export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]/duzenle">): Promise<Metadata> {
  await taslakYetkilisiGerekli((await params).id);
  return { title: "Taslağı düzenle | Kampüs Etkinlik" };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function EtkinlikDuzenleSayfasi({ params }: PageProps<"/etkinlik/[id]/duzenle">) {
  const { taslak } = await taslakYetkilisiGerekli((await params).id);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri={{ yol: `/kulup/${taslak.kulup.id}`, ad: taslak.kulup.ad }}>Taslağı düzenle</SayfaBasligi>
      </div>
      {/* Next formu saklar. Sürüm değişince form da yenilenir, eski yazılar yeni sürümün üzerine gitmez. */}
      <EtkinlikFormu
        key={taslak.surum}
        eylem={taslakDuzelt.bind(null, taslak.id, taslak.surum)}
        ilk={{
          baslik: taslak.baslik,
          aciklama: taslak.aciklama,
          yer: taslak.yer,
          baslangic: turkiyeSaati(taslak.baslangic),
          bitis: turkiyeSaati(taslak.bitis),
          kontenjan: String(taslak.kontenjan),
          sekil: taslak.sekil,
          renk: taslak.renk,
        }}
        dugme="Kaydet"
      />
    </main>
  );
}
