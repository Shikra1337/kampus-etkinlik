import type { Metadata } from "next";
import { kulupYetkilisiGerekli } from "../../../../kulup/yetki.ts";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { EtkinlikFormu } from "../../../etkinlik/etkinlik-formu.tsx";
import { taslakEkle } from "../../../etkinlik/eylemler.ts";

export async function generateMetadata({ params }: PageProps<"/kulup/[id]/yeni">): Promise<Metadata> {
  await kulupYetkilisiGerekli((await params).id);
  return { title: "Etkinlik ekle | Kampüs Etkinlik" };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function EtkinlikEkleSayfasi({ params }: PageProps<"/kulup/[id]/yeni">) {
  const { kulup } = await kulupYetkilisiGerekli((await params).id);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri={{ yol: `/kulup/${kulup.id}`, ad: kulup.ad }}>Etkinlik ekle</SayfaBasligi>
      </div>
      <EtkinlikFormu
        eylem={taslakEkle.bind(null, kulup.id)}
        ilk={{
          baslik: "",
          aciklama: "",
          yer: "",
          baslangic: "",
          bitis: "",
          kontenjan: "",
          sekil: kulup.sekil,
          renk: kulup.renk,
          gorunurluk: "acik",
        }}
        dugme="Taslağı kaydet"
      />
    </main>
  );
}
