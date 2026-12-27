import type { Metadata } from "next";
import Image from "next/image";
import { girisGerekli } from "../../giris/oturum.ts";
import { DAR_SAYFA, IKINCI_DUGME } from "../../tasarim/bicimler.ts";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";
import { adDegistir } from "../ad-eylemleri.ts";
import { AdFormu } from "../ad-formu.tsx";
import { cikisYap } from "../giris/eylemler.ts";

export const metadata: Metadata = { title: "Profil | Kampüs Etkinlik" };

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function ProfilSayfasi() {
  const kisi = await girisGerekli("/profil");

  return (
    <main className={DAR_SAYFA}>
      <SayfaBasligi geri>Profil</SayfaBasligi>
      {kisi.foto && (
        <Image
          src={kisi.foto}
          alt=""
          width={80}
          height={80}
          unoptimized
          referrerPolicy="no-referrer"
          className="rounded-full"
        />
      )}
      <p className="wrap-anywhere">{kisi.eposta}</p>
      <AdFormu eylem={adDegistir} ilkAd={kisi.ad} dugme="Kaydet">
        Bilet, kaydolduğun andaki adını saklar. Adını değiştirmen mevcut biletlerini etkilemez.
      </AdFormu>
      <form action={cikisYap}>
        <button className={IKINCI_DUGME}>
          Çıkış yap
        </button>
      </form>
    </main>
  );
}
