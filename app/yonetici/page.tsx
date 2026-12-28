import Link from "next/link";
import { yayinlanmislariGetir } from "../../etkinlik/islemler.ts";
import { yoneticiGerekli } from "../../giris/oturum.ts";
import { kulupleriGetir } from "../../kulup/islemler.ts";
import { AfisBolumu } from "../../tasarim/afis.tsx";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";
import { Button } from "../../tasarim/ui/button.tsx";
import { etkinlikAfisi } from "../etkinlik/etkinlik-afisi.tsx";
import { yoneticiBasligi } from "./baslik.ts";

type Etkinlik = Awaited<ReturnType<typeof yayinlanmislariGetir>>["gecmis"][number];

const afis = (etkinlik: Etkinlik) => ({
  ...etkinlikAfisi(etkinlik, etkinlik.kulup.ad),
  yol: `/yonetici/etkinlik/${etkinlik.id}`,
});

export const generateMetadata = () => yoneticiBasligi("Yönetici");

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function YoneticiSayfasi() {
  const { id } = await yoneticiGerekli();
  const [kulupler, { yayindakiler, gecmis }] = await Promise.all([kulupleriGetir(), yayinlanmislariGetir(id)]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-10 py-8 md:px-8">
      <div className="flex flex-col items-start gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-0">
        <SayfaBasligi geri>Yönetici</SayfaBasligi>
        <Button asChild>
          <Link href="/yonetici/kulup/yeni">Kulüp ekle</Link>
        </Button>
      </div>
      <AfisBolumu
        ad="Kulüpler"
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
      >
        {kulupler.length === 0 && "Henüz kulüp yok."}
      </AfisBolumu>
      <AfisBolumu ad="Yayındaki etkinlikler" afisler={yayindakiler.map(afis)}>
        {yayindakiler.length === 0
          ? "Şu an yayında etkinlik yok."
          : "Bütün kulüplerin etkinlikleri, yalnızca linkle açılanlar da burada. Kaldırmak için etkinliği aç."}
      </AfisBolumu>
      {gecmis.length > 0 && <AfisBolumu ad="Geçmiş ve iptal edilen etkinlikler" afisler={gecmis.map(afis)} />}
    </main>
  );
}
