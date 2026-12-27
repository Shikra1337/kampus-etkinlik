import type { Metadata } from "next";
import Link from "next/link";
import { kuluplerimGerekli } from "../../kulup/yetki.ts";
import { AfisListesi } from "../../tasarim/afis.tsx";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../tasarim/ui/button.tsx";

export async function generateMetadata(): Promise<Metadata> {
  await kuluplerimGerekli();
  return { title: "Kulüplerim | Kampüs Etkinlik" };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function KuluplerimSayfasi() {
  const kulupler = await kuluplerimGerekli();

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri>Kulüplerim</SayfaBasligi>
      </div>
      <AfisListesi
        ilkBuyuk={false}
        afisler={kulupler.map(({ id, ad, sekil, renk }) => ({
          anahtar: id,
          sekil,
          renk,
          baslik: ad,
          dugme: (
            <Button asChild variant="outline" className="border-white">
              <Link href={`/kulup/${id}`} aria-label={`Etkinlikler: ${ad}`}>
                Etkinlikler
              </Link>
            </Button>
          ),
        }))}
      />
    </main>
  );
}
