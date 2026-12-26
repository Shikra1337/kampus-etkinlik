import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Iletisim } from "./iletisim.tsx";

export const metadata: Metadata = { title: "Gizlilik | Kampüs Etkinlik" };

export default function GizlilikSayfasi() {
  return (
    <main className="mx-auto flex max-w-prose flex-col gap-4 p-6 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="text-3xl font-bold">Gizlilik</h1>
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

      <h2>Nerede tutulur?</h2>
      <p>
        Site Vercel&apos;de, veritabanı Neon&apos;da çalışır. İkisi de yurt dışı şirketidir ve
        bilgilerin Almanya&apos;daki (Frankfurt) sunucularda tutulur.
      </p>

      <h2>Ne kadar süre tutulur?</h2>
      <ul>
        <li>Hesabın, sen silinmesini isteyene kadar ya da 1 yıl giriş yapmayana kadar tutulur.</li>
        <li>Oturum kaydı çıkış yapınca silinir. Çıkış yapmazsan oturum 30 gün sonra geçersiz olur.</li>
      </ul>

      <h2>Silme isteği ve iletişim</h2>
      <Suspense fallback={<p>…</p>}>
        <Iletisim />
      </Suspense>
      <Link href="/" className="underline">
        Ana sayfa
      </Link>
    </main>
  );
}
