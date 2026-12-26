import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { girisGerekli } from "../../giris/oturum.ts";
import { adDegistir } from "../ad-eylemleri.ts";
import { AdFormu } from "../ad-formu.tsx";
import { cikisYap } from "../giris/eylemler.ts";

export const metadata: Metadata = { title: "Profil | Kampüs Etkinlik" };

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function ProfilSayfasi() {
  const kisi = await girisGerekli("/profil");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">Profil</h1>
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
      <p className="text-gray-600">{kisi.eposta}</p>
      <AdFormu eylem={adDegistir} ilkAd={kisi.ad} dugme="Kaydet">
        Bilet, kaydolduğun andaki adını saklar. Adını değiştirmen mevcut biletlerini etkilemez.
      </AdFormu>
      <form action={cikisYap}>
        <button className="cursor-pointer rounded-md border border-gray-400 px-4 py-2 hover:bg-gray-50">
          Çıkış yap
        </button>
      </form>
      <Link href="/" className="underline">
        Ana sayfa
      </Link>
    </main>
  );
}
