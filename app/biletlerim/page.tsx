import type { Metadata } from "next";
import Link from "next/link";
import { biletleriGetir, type BiletDurumu } from "../../bilet/islemler.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../../etkinlik/zaman.ts";
import { girisGerekli } from "../../giris/oturum.ts";
import { AfisBolumu } from "../../tasarim/afis.tsx";
import { DEGISTI_ETIKETI, IPTAL_ETIKETI } from "../../tasarim/bicimler.ts";
import { Button } from "../../tasarim/ui/button.tsx";
import { KALDIRILDI } from "../bilet/durum.ts";
import { HesapDurumu } from "../hesap-durumu.tsx";
import { UstBolum } from "../ust-bolum.tsx";

export const metadata: Metadata = { title: "Biletlerim | Kampüs Etkinlik" };

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

type Biletler = Awaited<ReturnType<typeof biletleriGetir>>["yaklasanlar"];

const DURUM: Partial<Record<BiletDurumu, string>> = { kullanildi: "Kullanıldı", bitti: "Sona erdi" };

const afisler = (biletler: Biletler) =>
  biletler.map(({ id, durum, baslangic, etkinlik, degisiklikler }) => {
    const yerel = turkiyeSaati(baslangic);
    return {
      anahtar: id,
      yol: `/bilet/${id}`,
      sekil: etkinlik?.sekil ?? ("duz" as const),
      renk: etkinlik?.renk ?? ("mavi" as const),
      gun: ayinGunu(yerel),
      ust: kisaTarih(yerel),
      baslik: etkinlik?.baslik ?? KALDIRILDI,
      alt: etkinlik && (
        <span className="flex flex-col items-start">
          <span>{etkinlik.yer}</span>
          {DURUM[durum] && <span>{DURUM[durum]}</span>}
          {durum === "etkinlikIptal" && <span className={IPTAL_ETIKETI}>İptal edildi</span>}
          {degisiklikler.length > 0 && <span className={DEGISTI_ETIKETI}>Değişti</span>}
        </span>
      ),
    };
  });

export default async function BiletlerimSayfasi() {
  const kisi = await girisGerekli("/biletlerim");
  const { yaklasanlar, gecmis } = await biletleriGetir(kisi.id);

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 pt-6 pb-24 md:px-8 md:pb-6">
      <UstBolum secili="/biletlerim">
        <HesapDurumu />
      </UstBolum>
      <h1 className="px-5 font-baslik text-3xl leading-tight font-bold md:px-0 md:text-4xl">Biletlerim</h1>
      {yaklasanlar.length > 0 ? (
        <AfisBolumu ad="Yaklaşan" afisler={afisler(yaklasanlar)} />
      ) : (
        <div className="flex flex-col items-start gap-4 px-5 md:px-0">
          <p className="text-lg">Yaklaşan biletin yok. Bir etkinliğe kaydolunca biletin burada görünür.</p>
          <Button asChild>
            <Link href="/">Etkinliklere bak</Link>
          </Button>
        </div>
      )}
      {gecmis.length > 0 && <AfisBolumu ad="Geçmiş" afisler={afisler(gecmis)} />}
    </main>
  );
}
