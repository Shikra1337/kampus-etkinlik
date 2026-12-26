import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adDuzelt } from "../../giris/ad.ts";
import { girisYolu, guvenliDonus } from "../../giris/donus.ts";
import { oturumdakiKisi } from "../../giris/oturum.ts";
import { adOnayla } from "../ad-eylemleri.ts";
import { AdFormu } from "../ad-formu.tsx";
import { cikisYap } from "../giris/eylemler.ts";

export const metadata: Metadata = { title: "Adını onayla | Kampüs Etkinlik" };

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function AdOnayiSayfasi({ searchParams }: PageProps<"/ad-onayi">) {
  const donus = guvenliDonus((await searchParams).donus);
  const kisi = await oturumdakiKisi();
  if (!kisi) redirect(girisYolu(donus));
  if (kisi.ad !== null) redirect(donus);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">Adını onayla</h1>
      <p>Biletlerin bu adla kesilecek. Yanlışsa düzelt.</p>
      <AdFormu eylem={adOnayla} ilkAd={adDuzelt(kisi.googleAdi)} dugme="Onayla" donus={donus}>
        Kapıda kimliğinle karşılaştırılabilir.
      </AdFormu>
      <p className="text-sm text-gray-600">{kisi.eposta} ile giriş yaptın.</p>
      <form action={cikisYap}>
        <button className="cursor-pointer text-sm underline">Çıkış yap</button>
      </form>
    </main>
  );
}
