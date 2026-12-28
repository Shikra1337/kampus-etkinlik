import Link from "next/link";
import { etkinlikYolu, kaydaAcik, type Asama, type EtkinlikAdresi } from "../../etkinlik/kurallar.ts";
import { adOnayiYolu, girisYolu } from "../../giris/donus.ts";
import { oturumdakiKisi } from "../../giris/oturum.ts";
import { BASARI_KUTUSU } from "../../tasarim/bicimler.ts";
import { Button } from "../../tasarim/ui/button.tsx";
import { kaydol } from "./eylemler.ts";
import { KaydolDugmesi } from "./kaydol-dugmesi.tsx";

type Etkinlik = { asama: Asama; kontenjan: number; kayitli: number; biletId: string | null; biletAdi: string | null };

/**
 * Kişinin bu etkinlikteki kaydı, yoksa "Kaydol" düğmesi. `adres` kişinin bulunduğu sayfadır: girişten sonra oraya
 * dönülür, linkli etkinliğe kayıt da oradaki kodla yapılır.
 */
export async function Kayit({ etkinlik, adres }: { etkinlik: Etkinlik; adres: EtkinlikAdresi }) {
  if (etkinlik.asama !== "yayinda" && etkinlik.asama !== "basladi") return null;
  return (
    // Düğmenin yerine gelen yazıyı ekran okuyucu da duyurur.
    <section aria-label="Kayıt" aria-live="polite" className="w-full empty:hidden">
      <Icerik etkinlik={etkinlik} adres={adres} />
    </section>
  );
}

async function Icerik({ etkinlik, adres }: { etkinlik: Etkinlik; adres: EtkinlikAdresi }) {
  if (etkinlik.biletId !== null) {
    return (
      <div className={`${BASARI_KUTUSU} flex flex-col items-start`}>
        <p className="font-medium">Bu etkinliğe kaydoldun.</p>
        <p className="wrap-anywhere">Biletteki adın: {etkinlik.biletAdi}</p>
        <Button asChild className="mt-3">
          <Link href={`/bilet/${etkinlik.biletId}`}>Bileti aç</Link>
        </Button>
      </div>
    );
  }
  if (etkinlik.asama === "basladi") return null;
  if (!kaydaAcik(etkinlik)) return <p className="font-medium">Kontenjan doldu, şu an kaydolunamaz.</p>;

  const kisi = await oturumdakiKisi();
  if (kisi?.ad) {
    return (
      <KaydolDugmesi eylem={kaydol.bind(null, adres, kisi.ad)}>
        Bilet şu adla kesilecek: <strong>{kisi.ad}</strong>
      </KaydolDugmesi>
    );
  }
  const yol = etkinlikYolu(adres);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Button asChild>
        <Link href={kisi ? adOnayiYolu(yol) : girisYolu(yol)}>Kaydol</Link>
      </Button>
      <p>{kisi ? "Önce adını onaylarsın" : "Önce Google ile giriş yaparsın"}, sonra bu sayfaya dönüp kaydolursun.</p>
    </div>
  );
}
