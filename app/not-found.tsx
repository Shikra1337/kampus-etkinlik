import type { Metadata } from "next";
import Link from "next/link";
import { ANA_DUGME, DAR_SAYFA } from "../tasarim/bicimler.ts";
import { SayfaBasligi } from "../tasarim/sayfa-basligi.tsx";

export const metadata: Metadata = { title: "Bulunamadı | Kampüs Etkinlik" };

export default function Bulunamadi() {
  return (
    <main className={DAR_SAYFA}>
      <SayfaBasligi>Sayfa bulunamadı</SayfaBasligi>
      <p>Adres yanlış olabilir ya da bu sayfa artık yok.</p>
      <Link href="/" className={ANA_DUGME}>
        Ana sayfaya dön
      </Link>
    </main>
  );
}
