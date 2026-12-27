import { notFound } from "next/navigation";
import { yoneticiGerekli } from "../../../../giris/oturum.ts";
import { kulupGetir, yetkilileriGetir } from "../../../../kulup/islemler.ts";
import { OnayliDugme } from "../../../../tasarim/onayli-dugme.tsx";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { yoneticiBasligi } from "../../baslik.ts";
import { kulupDuzelt, yetkiKaldir, yetkiliAta } from "../../eylemler.ts";
import { KulupFormu } from "../kulup-formu.tsx";
import { YetkiliFormu } from "./yetkili-formu.tsx";

export const generateMetadata = () => yoneticiBasligi("Kulübü düzenle");

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function KulupSayfasi({ params }: PageProps<"/yonetici/kulup/[id]">) {
  await yoneticiGerekli();
  const { id } = await params;
  const kulup = await kulupGetir(id);
  if (!kulup) notFound();
  const yetkililer = await yetkilileriGetir(id);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-10 py-8 md:px-8">
      <div className="flex flex-col gap-6">
        <div className="px-5 md:px-0">
          <SayfaBasligi geri={{ yol: "/yonetici", ad: "Kulüpler" }}>{kulup.ad}</SayfaBasligi>
        </div>
        <KulupFormu eylem={kulupDuzelt.bind(null, id)} ilk={kulup} dugme="Kaydet" />
      </div>

      <section className="flex max-w-md flex-col gap-5 px-5 md:px-0">
        <h2 className="font-baslik text-xl font-bold">Yetkililer</h2>
        {yetkililer.length === 0 ? (
          <p>Bu kulübün henüz yetkilisi yok.</p>
        ) : (
          <ul className="flex flex-col gap-5">
            {yetkililer.map((kisi) => (
              <li key={kisi.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
                  <p className="font-medium">{kisi.ad}</p>
                  <p className="text-sm">{kisi.eposta}</p>
                </div>
                <OnayliDugme
                  eylem={yetkiKaldir.bind(null, id, kisi.id)}
                  dugme="Yetkiyi kaldır"
                  neyi={kisi.ad}
                  soru="Yetki kaldırılsın mı?"
                >
                  {kisi.ad} artık {kulup.ad} için işlem yapamaz. İstersen sonra yeniden yetkili yapabilirsin.
                </OnayliDugme>
              </li>
            ))}
          </ul>
        )}
        <YetkiliFormu eylem={yetkiliAta.bind(null, id)} yetkililer={yetkililer.map((kisi) => kisi.eposta)} />
      </section>
    </main>
  );
}
