import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { AfisCizimi, RENKLER, type RenkAnahtari, type SekilAnahtari } from "./afis-sekilleri.tsx";

export type AfisBilgisi = {
  sekil: SekilAnahtari;
  renk: RenkAnahtari;
  /** Etkinliğin gün sayısı. Yalnızca düz renkte yazılır. Kulüp afişinde gün yoktur. */
  gun?: number;
  baslik: string;
  /** Başlığın üstündeki satır, örneğin tarih. */
  ust?: ReactNode;
  /** Başlığın altındaki satır, örneğin kalan yer. */
  alt?: ReactNode;
  /** En alttaki düğme ya da düğmeler. */
  dugme?: ReactNode;
  /** Verilirse afişin her yeri bu adrese gider, düğmeler ayrı kalır. */
  yol?: string;
};

/** Afişin şekli. Düz renkte onun yerine gün sayısı aynı alana büyük ve soluk yazılır. */
export function AfisSekli({
  sekil,
  renk,
  gun,
  className,
}: Pick<AfisBilgisi, "sekil" | "renk" | "gun"> & { className?: string }) {
  if (sekil !== "duz") return <AfisCizimi sekil={sekil} renk={renk} className={className} />;
  if (gun === undefined) return null;
  return (
    <svg aria-hidden="true" viewBox="0 0 240 200" className={className}>
      <text
        x="230"
        y="170"
        textAnchor="end"
        fontSize="138"
        fill={RENKLER[renk].ton}
        className="font-baslik font-bold"
      >
        {gun}
      </text>
    </svg>
  );
}

/** Uzun başlık daha küçük yazılır. Sınıflar tam yazılmalıdır, Tailwind parçalı adı bulamaz. */
function enBuyukBoy(baslik: string, buyuk: boolean) {
  const uzunluk = [...baslik].length;
  if (uzunluk > 45) return buyuk ? "[--boy:20px] md:[--boy:28px]" : "[--boy:16px]";
  if (uzunluk > 22) return buyuk ? "[--boy:25px] md:[--boy:36px]" : "[--boy:19px]";
  return buyuk ? "[--boy:31px] md:[--boy:44px]" : "[--boy:23px]";
}

/**
 * Telefonda yazı solda, şekil sağdadır. Bilgisayarda yazı üstte, şekil sağ alttadır
 * (büyük afişte yine yan yana). Yazı ve şekil ayrı alanlardadır, üst üste binemez.
 */
export function Afis({
  sekil,
  renk,
  gun,
  baslik,
  ust,
  alt,
  dugme,
  yol,
  buyuk = false,
  geri,
  altinaKart = false,
}: AfisBilgisi & {
  buyuk?: boolean;
  /** Afişin üstünde duran geri düğmesi. */
  geri?: ReactNode;
  /** Alttaki kart afişin üstüne biner, ona boş yer bırakılır. */
  altinaKart?: boolean;
}) {
  // En uzun kelime satıra sığana kadar başlık küçülür. 13px'te de sığmazsa kelime bölünür.
  const enUzunKelime = Math.max(1, ...baslik.split(/\s+/).map((kelime) => [...kelime].length));

  return (
    <article
      data-afis
      className="@container relative h-full overflow-hidden md:rounded-2xl"
      style={{ backgroundColor: RENKLER[renk].zemin, color: RENKLER[renk].yazi }}
    >
      <div className={`flex h-full ${altinaKart ? "pb-12" : ""} ${buyuk ? "min-h-52" : "min-h-35 md:min-h-60 md:flex-col"}`}>
        <div
          data-yazi
          className={`flex min-w-0 flex-1 flex-col items-start gap-1 py-5 pl-5 md:py-4 md:pl-4 ${
            buyuk ? "pr-2 [--alan:calc(55cqi-28px)]" : "pr-2 [--alan:calc(55cqi-28px)] md:flex-none md:pr-4 md:[--alan:calc(100cqi-32px)]"
          }`}
        >
          {geri && <div className="mb-3">{geri}</div>}
          {ust && <p className="text-sm font-medium wrap-anywhere">{ust}</p>}
          <h2
            className={`w-full font-baslik leading-[1.08] font-bold wrap-anywhere text-[length:max(13px,min(var(--boy),calc(var(--alan)/(var(--harf)*0.82))))] ${enBuyukBoy(baslik, buyuk)}`}
            style={{ "--harf": enUzunKelime } as CSSProperties}
          >
            {yol ? (
              <Link
                href={yol}
                className="after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-8 focus-visible:after:outline-current focus-visible:after:rounded-2xl"
              >
                {baslik}
              </Link>
            ) : (
              baslik
            )}
          </h2>
          {alt && <p className="text-sm font-medium wrap-anywhere">{alt}</p>}
          {dugme && <div className="relative mt-auto pt-3">{dugme}</div>}
        </div>
        <AfisSekli
          sekil={sekil}
          renk={renk}
          gun={gun}
          className={`mt-auto w-[45cqi] shrink-0 ${buyuk ? "max-w-65" : "max-w-60 md:ml-auto md:w-[62cqi]"}`}
        />
      </div>
    </article>
  );
}

/** Afişleri sırayla dizer: etkinliklerde ilki daha büyüktür, aynı renkte arka arkaya gelenlerin arası açılır. */
export function AfisListesi({
  afisler,
  ilkBuyuk = true,
}: {
  afisler: (AfisBilgisi & { anahtar: string })[];
  ilkBuyuk?: boolean;
}) {
  return (
    <ul className="md:grid md:grid-cols-3 md:gap-4">
      {afisler.map(({ anahtar, ...afis }, i) => (
        <li
          key={anahtar}
          className={`${ilkBuyuk && i === 0 ? "md:col-span-3" : ""} ${
            afis.renk === afisler[i - 1]?.renk ? "mt-1 md:mt-0" : ""
          }`}
        >
          <Afis {...afis} buyuk={ilkBuyuk && i === 0} />
        </li>
      ))}
    </ul>
  );
}

/** Başlığı ve isteğe bağlı açıklaması olan afiş grubu. */
export function AfisBolumu({
  ad,
  afisler,
  children,
}: {
  ad: string;
  afisler: (AfisBilgisi & { anahtar: string })[];
  children?: ReactNode;
}) {
  return (
    <section aria-label={ad} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 px-5 md:px-0">
        <h2 className="font-baslik text-xl font-bold">{ad}</h2>
        {children && <p>{children}</p>}
      </div>
      <AfisListesi ilkBuyuk={false} afisler={afisler} />
    </section>
  );
}
