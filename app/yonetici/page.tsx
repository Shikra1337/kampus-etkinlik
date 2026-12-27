import Link from "next/link";
import { yoneticiGerekli } from "../../giris/oturum.ts";
import { kulupleriGetir } from "../../kulup/islemler.ts";
import { AfisListesi } from "../../tasarim/afis.tsx";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../tasarim/ui/button.tsx";
import { yoneticiBasligi } from "./baslik.ts";

export const generateMetadata = () => yoneticiBasligi("Kulüpler");

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function YoneticiSayfasi() {
  await yoneticiGerekli();
  const kulupler = await kulupleriGetir();

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="flex flex-col items-start gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-0">
        <SayfaBasligi geri>Kulüpler</SayfaBasligi>
        <Button asChild>
          <Link href="/yonetici/kulup/yeni">Kulüp ekle</Link>
        </Button>
      </div>
      {kulupler.length === 0 ? (
        <p className="px-5 md:px-0">Henüz kulüp yok.</p>
      ) : (
        <AfisListesi
          ilkBuyuk={false}
          afisler={kulupler.map(({ id, ad, sekil, renk, yetkiliSayisi }) => ({
            anahtar: id,
            sekil,
            renk,
            baslik: ad,
            alt: yetkiliSayisi === 0 ? "Yetkili yok" : `${yetkiliSayisi} yetkili`,
            dugme: (
              <Button asChild variant="outline" className="border-white">
                <Link href={`/yonetici/kulup/${id}`} aria-label={`Düzenle: ${ad}`}>
                  Düzenle
                </Link>
              </Button>
            ),
          }))}
        />
      )}
    </main>
  );
}
