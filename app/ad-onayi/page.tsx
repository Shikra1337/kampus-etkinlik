import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adDuzelt } from "../../giris/ad.ts";
import { girisYolu, guvenliDonus } from "../../giris/donus.ts";
import { oturumdakiKisi } from "../../giris/oturum.ts";
import { DAR_SAYFA, LINK } from "../../tasarim/bicimler.ts";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";
import { adOnayla } from "../ad-eylemleri.ts";
import { AdFormu } from "../ad-formu.tsx";
import { cikisYap } from "../giris/eylemler.ts";

// Dönüş adresinde linkli etkinliğin kodu olabilir. Aynı kural next.config.ts'te başlık olarak da vardır, buradaki
// site içinden geçilince de geçerlidir.
export const metadata: Metadata = { title: "Adını onayla | Kampüs Etkinlik", referrer: "same-origin" };

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function AdOnayiSayfasi({ searchParams }: PageProps<"/ad-onayi">) {
  const donus = guvenliDonus((await searchParams).donus);
  const kisi = await oturumdakiKisi();
  if (!kisi) redirect(girisYolu(donus));
  if (kisi.ad !== null) redirect(donus);

  return (
    <main className={DAR_SAYFA}>
      <SayfaBasligi>Adını onayla</SayfaBasligi>
      <p>Biletlerin bu adla kesilecek. Yanlışsa düzelt.</p>
      <AdFormu eylem={adOnayla} ilkAd={adDuzelt(kisi.googleAdi)} dugme="Onayla" donus={donus}>
        Kapıda kimliğinle karşılaştırılabilir.
      </AdFormu>
      <p className="wrap-anywhere">{kisi.eposta} ile giriş yaptın.</p>
      <form action={cikisYap}>
        <button className={`${LINK} cursor-pointer`}>Çıkış yap</button>
      </form>
    </main>
  );
}
