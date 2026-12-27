import type { Metadata } from "next";
import { AfisListesi, AfisSekli, type AfisBilgisi } from "../../tasarim/afis.tsx";
import { RENKLER, SEKILLER, type RenkAnahtari } from "../../tasarim/afis-sekilleri.tsx";
import { SayfaBasligi } from "../../tasarim/sayfa-basligi.tsx";

// Bu sayfaya hiçbir yerden link verilmez, arama motorlarına da kapalıdır.
export const metadata: Metadata = {
  title: "Tasarım | Kampüs Etkinlik",
  robots: { index: false, follow: false },
};

const RENK_ANAHTARLARI = Object.keys(RENKLER) as RenkAnahtari[];

// Başlıklar etkinlik değildir, gösterdikleri kuralı anlatır.
const KURALLAR: Omit<AfisBilgisi, "ust" | "alt">[] = [
  { sekil: "konser", renk: "mavi", gun: 1, baslik: "İlk afiş daha büyük" },
  { sekil: "satranc", renk: "turuncu", gun: 2, baslik: "Yazı ve şekil ayrı" },
  { sekil: "film", renk: "turuncu", gun: 3, baslik: "Aynı renkte araya boşluk girer" },
  { sekil: "robotik", renk: "sari", gun: 4, baslik: "Uzun başlık küçülür, satırlara bölünür ve şeklin üstüne binmez" },
  { sekil: "duz", renk: "mor", gun: 24, baslik: "Düz renkte gün sayısı" },
  { sekil: "kahve", renk: "pembe", gun: 5, baslik: "Ş, ğ, ı, İ, ç, ö, ü" },
  { sekil: "fotograf", renk: "yesil", gun: 6, baslik: "Çekoslovakyalılaştıramadıklarımızdan" },
];

const ORNEKLER = [
  ...KURALLAR,
  // Kalan şekiller de gerçek afiş düzeninde görünsün.
  ...SEKILLER.filter(({ anahtar }) => !KURALLAR.some((k) => k.sekil === anahtar)).map(
    ({ anahtar, ad }, i) => ({
      sekil: anahtar,
      renk: RENK_ANAHTARLARI[i % RENK_ANAHTARLARI.length],
      gun: i + 7,
      baslik: ad,
    }),
  ),
].map((ornek) => ({ ...ornek, anahtar: ornek.sekil, ust: RENKLER[ornek.renk].ad, alt: ornek.sekil }));

export default function TasarimSayfasi() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 py-8 md:px-8">
      <div className="flex flex-col gap-4 px-5 md:px-0">
        <SayfaBasligi geri>Tasarım</SayfaBasligi>
        <p>Afişlerde kullanılan bütün şekiller ve renkler. Buradaki başlıklar gerçek etkinlik değildir.</p>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="px-5 font-baslik text-xl font-bold md:px-0">Afişler</h2>
        <AfisListesi afisler={ORNEKLER} />
      </section>

      <section className="flex flex-col gap-4 px-5 md:px-0">
        <h2 className="font-baslik text-xl font-bold">Düz renkler</h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {RENK_ANAHTARLARI.map((renk, i) => (
            <li key={renk} className="text-sm">
              <Kutu sekil="duz" renk={renk} gun={i * 6 + 1} />
              {RENKLER[renk].ad} (<code>{renk}</code>)
            </li>
          ))}
        </ul>
      </section>

      {RENK_ANAHTARLARI.map((renk) => (
        <section key={renk} className="flex flex-col gap-4 px-5 md:px-0">
          <h2 className="font-baslik text-xl font-bold">{RENKLER[renk].ad}</h2>
          <ul className="grid grid-cols-4 gap-3 text-center text-xs md:grid-cols-9">
            {SEKILLER.map(({ anahtar, ad }) => (
              <li key={anahtar}>
                <Kutu sekil={anahtar} renk={renk} />
                {ad}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

function Kutu({ sekil, renk, gun }: Pick<AfisBilgisi, "sekil" | "renk"> & { gun?: number }) {
  return (
    <div
      className="mb-1 flex aspect-5/4 items-end justify-end overflow-hidden rounded-xl"
      style={{ backgroundColor: RENKLER[renk].zemin }}
    >
      <AfisSekli sekil={sekil} renk={renk} gun={gun} className="w-[90%]" />
    </div>
  );
}
