import type { Metadata } from "next";
import { Suspense } from "react";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";
import { Iletisim } from "./iletisim.tsx";

export const metadata: Metadata = { title: "Gizlilik | Kampüs Etkinlik" };

export default function GizlilikSayfasi() {
  return (
    <main className="mx-auto flex max-w-prose flex-col gap-4 px-5 py-8 [&_h2]:mt-4 [&_h2]:font-baslik [&_h2]:text-lg [&_h2]:leading-tight [&_h2]:font-bold [&_ul]:list-disc [&_ul]:pl-5">
      <SayfaBasligi geri>Gizlilik</SayfaBasligi>
      <p>
        Kampüs Etkinlik bir öğrenci projesidir. Hangi bilgini neden tuttuğumuz ve nasıl
        sildirebileceğin burada yazar.
      </p>

      <h2>Hangi bilgiler tutulur?</h2>
      <ul>
        <li>
          <strong>Google hesabından:</strong> adın, e-postan, profil fotoğrafının adresi ve Google
          hesap numaran. Seni tanımak ve hesabını göstermek için kullanılır.
        </li>
        <li>
          <strong>Onayladığın ad:</strong> ilk girişte onayladığın, profilinden değiştirebildiğin
          ad soyad. Kapıda kimliğinle karşılaştırılabilir.
        </li>
        <li>
          <strong>Etkinlik kayıtların:</strong> kaydolduğun etkinlikler, biletteki adın ve biletinin
          rastgele kodu. Yerini ayırmak ve seni kapıda tanımak için kullanılır. QR kodunda adın yazmaz.
        </li>
        <li>
          <strong>Kapıdaki girişin:</strong> biletinin okutulduğu saat ve okutan kulüp yetkilisi. Aynı
          biletin iki kez kullanılmasını önlemek için tutulur.
        </li>
        <li>
          <strong>Kapıdaki kamera:</strong> kulüp yetkilisi biletini telefonunun kamerasıyla okutabilir. Görüntü
          yalnızca o telefonda, QR kodunu okumak için işlenir. Kaydedilmez ve hiçbir yere gönderilmez.
        </li>
        <li>
          <strong>Oturum:</strong> giriş zamanın, IP adresin ve tarayıcı bilgin. Oturumunu açık
          tutmak ve kötüye kullanımı fark etmek için kullanılır.
        </li>
        <li>
          <strong>Çerez:</strong> yalnızca giriş için gerekli çerezler. Reklam ya da izleme çerezi
          yoktur.
        </li>
      </ul>
      <p>
        Google şifreni görmeyiz. Google hesabındaki e-postalara, dosyalara ya da kişilere erişmeyiz.
        Öğrenci numarası, telefon ve bölüm istemeyiz. Bilgilerini satmayız.
      </p>

      <h2>Kimler görür?</h2>
      <p>
        Kaydolduğun etkinliğin kulüp yetkilileri biletteki adını, girip girmediğini ve giriş saatini görür.
        E-postanı ve biletinin kodunu görmezler. Başka öğrenciler kaydolduğunu göremez.
      </p>

      <h2>Nerede tutulur?</h2>
      <p>
        Site Vercel&apos;de, veritabanı Neon&apos;da çalışır. İkisi de yurt dışı şirketidir ve
        bilgilerin Almanya&apos;daki (Frankfurt) sunucularda tutulur.
      </p>

      <h2>Ne kadar süre tutulur?</h2>
      <ul>
        <li>Hesabın, sen silinmesini isteyene kadar ya da 1 yıl giriş yapmayana kadar tutulur.</li>
        <li>Etkinlik kayıtların, sen silinmesini isteyene kadar tutulur.</li>
        <li>Oturum kaydı çıkış yapınca silinir. Çıkış yapmazsan oturum 30 gün sonra geçersiz olur.</li>
      </ul>

      <h2>Silme isteği ve iletişim</h2>
      <Suspense fallback={<p>…</p>}>
        <Iletisim />
      </Suspense>
    </main>
  );
}
