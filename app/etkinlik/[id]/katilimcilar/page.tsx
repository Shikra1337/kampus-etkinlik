import type { Metadata } from "next";
import { kisaTarih, turkiyeSaati } from "../../../../etkinlik/zaman.ts";
import { katilimcilariGetir } from "../../../../kapi/islemler.ts";
import { etkinlikYetkilisiGerekli } from "../../../../kulup/yetki.ts";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { SayacYazisi } from "../okut/okutma.tsx";

export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]/katilimcilar">): Promise<Metadata> {
  await etkinlikYetkilisiGerekli((await params).id);
  return { title: "Katılımcılar | Kampüs Etkinlik" };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function KatilimcilarSayfasi({ params }: PageProps<"/etkinlik/[id]/katilimcilar">) {
  const { kisiId, etkinlik } = await etkinlikYetkilisiGerekli((await params).id);
  const kisiler = await katilimcilariGetir(etkinlik.id, kisiId);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-4 px-5 py-8">
      <SayfaBasligi geri={{ yol: `/etkinlik/${etkinlik.id}`, ad: "Etkinlik" }}>Katılımcılar</SayfaBasligi>
      <p className="font-medium wrap-anywhere text-muted-foreground">{etkinlik.baslik}</p>
      {kisiler.length === 0 ? (
        <p>Kayıtlı kimse yok.</p>
      ) : (
        <>
          <SayacYazisi girdi={kisiler.filter((kisi) => kisi.girdi).length} kayitli={kisiler.length} />
          <ul className="border-t-2 border-yazi">
            {kisiler.map(({ ad, girdi, giris }, sira) => (
              <li key={sira} className="flex items-baseline justify-between gap-4 border-b border-neutral-300 py-3">
                <span className="min-w-0 font-medium wrap-anywhere">{ad ?? "Adı silinmiş"}</span>
                <span className={`shrink-0 text-right ${girdi ? "font-medium" : "text-muted-foreground"}`}>
                  {girdi ? "Girdi" : "Girmedi"}
                  {giris && <span className="block text-sm">{kisaTarih(turkiyeSaati(giris))}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
