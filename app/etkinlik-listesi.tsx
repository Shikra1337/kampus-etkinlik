import { io } from "next/cache";
import { yayindakileriGetir } from "../etkinlik/islemler.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../etkinlik/zaman.ts";
import { AfisListesi } from "../tasarim/afis.tsx";
import { AfisCizimi, RENKLER, type RenkAnahtari, type SekilAnahtari } from "../tasarim/afis-sekilleri.tsx";

type Gruplar = Awaited<ReturnType<typeof yayindakileriGetir>>;

// Yalnızca süs, etkinlik yokken görünür.
const SUSLER: [SekilAnahtari, RenkAnahtari][] = [
  ["konser", "mavi"],
  ["satranc", "turuncu"],
  ["robotik", "sari"],
  ["uzay", "mor"],
  ["kahve", "pembe"],
  ["fotograf", "yesil"],
];

/** Her istekte veritabanından okunur, böylece yayınlanan, düzenlenen ve iptal edilen hemen görünür. */
export async function EtkinlikListesi() {
  await io();
  return <Etkinlikler {...await yayindakileriGetir()} />;
}

export function Etkinlikler({ buHafta, dahaSonra }: Gruplar) {
  if (buHafta.length + dahaSonra.length === 0) {
    return (
      <>
        <p className="px-5 text-lg md:px-0">
          Şu an yayında etkinlik yok. Kulüpler yeni bir etkinlik yayınlayınca burada görünür.
        </p>
        <Susler />
      </>
    );
  }
  return (
    <>
      {/* Sayfanın başlığı "Bu hafta ne var?" bu grubun da başlığıdır. */}
      {buHafta.length > 0 ? (
        <Grup etkinlikler={buHafta} ilkBuyuk />
      ) : (
        <p className="px-5 text-lg md:px-0">Bu hafta etkinlik yok.</p>
      )}
      {dahaSonra.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="px-5 font-baslik text-xl font-bold md:px-0 md:text-2xl">Daha sonra</h2>
          <Grup etkinlikler={dahaSonra} ilkBuyuk={buHafta.length === 0} />
        </section>
      )}
    </>
  );
}

/** Listenin ilk etkinliği büyüktür. Büyük afişte bilgisayarda kulübün adı da yazar. */
function Grup({ etkinlikler, ilkBuyuk }: { etkinlikler: Gruplar["buHafta"]; ilkBuyuk: boolean }) {
  return (
    <AfisListesi
      ilkBuyuk={ilkBuyuk}
      afisler={etkinlikler.map(({ id, baslik, baslangic, kontenjan, sekil, renk, kulup }, i) => {
        const yerel = turkiyeSaati(baslangic);
        return {
          anahtar: id,
          sekil,
          renk,
          gun: ayinGunu(yerel),
          ust: (
            <>
              {kisaTarih(yerel)}
              {ilkBuyuk && i === 0 && <span className="hidden md:inline">, {kulup.ad}</span>}
            </>
          ),
          baslik,
          alt: `${kontenjan} yer`,
          yol: `/etkinlik/${id}`,
        };
      })}
    />
  );
}

function Susler() {
  return (
    <div aria-hidden="true" className="grid flex-1 grid-cols-2 md:flex-none md:grid-cols-3 md:gap-4">
      {SUSLER.map(([sekil, renk]) => (
        <div
          key={sekil}
          className="flex min-h-36 items-end justify-end overflow-hidden md:min-h-52 md:rounded-2xl"
          style={{ backgroundColor: RENKLER[renk].zemin }}
        >
          <AfisCizimi sekil={sekil} renk={renk} className="w-[86%] max-w-60" />
        </div>
      ))}
    </div>
  );
}
