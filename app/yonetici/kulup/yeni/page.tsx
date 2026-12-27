import { yoneticiGerekli } from "../../../../giris/oturum.ts";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { yoneticiBasligi } from "../../baslik.ts";
import { kulupEkle } from "../../eylemler.ts";
import { KulupFormu } from "../kulup-formu.tsx";

export const generateMetadata = () => yoneticiBasligi("Kulüp ekle");

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function KulupEkleSayfasi() {
  await yoneticiGerekli();

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 py-8 md:px-8">
      <div className="px-5 md:px-0">
        <SayfaBasligi geri={{ yol: "/yonetici", ad: "Kulüpler" }}>Kulüp ekle</SayfaBasligi>
      </div>
      <KulupFormu eylem={kulupEkle} ilk={{ ad: "", sekil: "duz", renk: "mavi" }} dugme="Kulübü ekle" />
    </main>
  );
}
