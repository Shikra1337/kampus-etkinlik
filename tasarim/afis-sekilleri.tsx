// Etkinlik afişlerinin şekilleri ve renkleri.
// Veritabanında yalnızca anahtarlar saklanır (örneğin "satranc" ve "mavi").
// Çizimler 240x200'lük alandadır ve sağa yaslı durur.
import type { ReactNode } from "react";

export const RENKLER = {
  mavi: {
    ad: "Mavi",
    zemin: "#2449D8",
    yazi: "#FFFFFF",
    ton: "#4C6CF0",
    acik: "#DCE4FF",
    vurgu: "#FFC928",
    ikinci: "#FF5B3A",
    koyu: "#0B1A5C",
  },
  turuncu: {
    ad: "Turuncu",
    zemin: "#FF5B3A",
    yazi: "#220A03",
    ton: "#FF8468",
    acik: "#FFD9CF",
    vurgu: "#FFC928",
    ikinci: "#2449D8",
    koyu: "#220A03",
  },
  sari: {
    ad: "Sarı",
    zemin: "#FFC928",
    yazi: "#211900",
    ton: "#FFDC73",
    acik: "#FFFFFF",
    vurgu: "#FF5B3A",
    ikinci: "#2449D8",
    koyu: "#211900",
  },
  yesil: {
    ad: "Yeşil",
    zemin: "#0B6B52",
    yazi: "#FFFFFF",
    ton: "#1D8A6C",
    acik: "#7FE0B8",
    vurgu: "#FFFFFF",
    ikinci: "#FFC928",
    koyu: "#043326",
  },
  pembe: {
    ad: "Pembe",
    zemin: "#FF9CC8",
    yazi: "#33061D",
    ton: "#FFBCDA",
    acik: "#FFE9F2",
    vurgu: "#E0284F",
    ikinci: "#2449D8",
    koyu: "#33061D",
  },
  mor: {
    ad: "Mor",
    zemin: "#6A3DD1",
    yazi: "#FFFFFF",
    ton: "#8960E8",
    acik: "#DCCBFF",
    vurgu: "#FF9CC8",
    ikinci: "#FFC928",
    koyu: "#22094F",
  },
} as const;

export type RenkAnahtari = keyof typeof RENKLER;
type Renk = Record<"zemin" | "yazi" | "ton" | "acik" | "vurgu" | "ikinci" | "koyu", string>;

const CIZIMLER = {
  konser: {
    ad: "Konser",
    ciz: (r) => (
      <>
        <circle cx="188" cy="86" r="97" fill={r.ton} />
        <circle cx="188" cy="86" r="69" fill={r.vurgu} />
        <circle cx="188" cy="86" r="41" fill={r.ikinci} />
        <circle cx="188" cy="86" r="13" fill={r.zemin} />
      </>
    ),
  },
  satranc: {
    ad: "Satranç",
    ciz: (r) => (
      <>
        <path
          d="M90 0h50v50h-50zM190 0h50v50h-50zM140 50h50v50h-50zM90 100h50v50h-50zM190 100h50v50h-50zM140 150h50v50h-50z"
          fill={r.koyu}
        />
        <path d="M140 0h50v50h-50zM190 50h50v50h-50zM140 100h50v50h-50zM190 150h50v50h-50z" fill={r.acik} />
      </>
    ),
  },
  film: {
    ad: "Film",
    ciz: (r) => (
      <>
        <path d="M240 8 54 100l186 92z" fill={r.koyu} />
        <circle cx="54" cy="100" r="31" fill={r.acik} />
      </>
    ),
  },
  fotograf: {
    ad: "Fotoğraf",
    ciz: (r) => (
      <>
        <path d="M133 28h107v107z" fill={r.acik} />
        <path d="M54 200 161 86l79 114z" fill={r.vurgu} />
      </>
    ),
  },
  tiyatro: {
    ad: "Tiyatro",
    ciz: (r) => (
      <>
        <g transform="rotate(12 190 92)">
          <path d="M144 24h92v66a46 46 0 0 1-92 0z" fill={r.ikinci} />
          <path
            d="M158 66a13 13 0 0 1 26 0zM196 66a13 13 0 0 1 26 0zM170 108a20 20 0 0 1 40 0z"
            fill={r.koyu}
          />
        </g>
        <g transform="rotate(-8 126 122)">
          <path d="M78 62h96v70a48 48 0 0 1-96 0z" fill={r.vurgu} />
          <path
            d="M92 106a14 14 0 0 1 28 0zM132 106a14 14 0 0 1 28 0zM100 128h52a26 26 0 0 1-52 0z"
            fill={r.koyu}
          />
        </g>
      </>
    ),
  },
  dans: {
    ad: "Dans",
    ciz: (r) => (
      <>
        <circle cx="150" cy="34" r="22" fill={r.koyu} />
        <path d="M150 60a46 46 0 0 1 0 92z" fill={r.vurgu} />
        <path d="M150 60a46 46 0 0 0-46 46h46z" fill={r.ikinci} />
        <path d="M150 106v92a46 46 0 0 1-46-46 46 46 0 0 1 46-46z" fill={r.koyu} />
        <path d="M196 106h44v44a44 44 0 0 1-44-44z" fill={r.acik} />
        <path d="M104 60H60v0a44 44 0 0 0 44 44z" fill={r.acik} />
      </>
    ),
  },
  sergi: {
    ad: "Sergi",
    ciz: (r) => (
      <>
        <path d="M40 0h100v100A100 100 0 0 1 40 0z" fill={r.ikinci} />
        <path d="M140 0h100v100h-100z" fill={r.vurgu} />
        <circle cx="190" cy="50" r="32" fill={r.acik} />
        <path d="M40 200V100h100z" fill={r.koyu} />
        <path d="M140 200a50 50 0 0 1 100 0z" fill={r.ikinci} />
        <path d="M140 150a50 50 0 0 1 100 0z" fill={r.acik} />
      </>
    ),
  },
  kitap: {
    ad: "Kitap",
    ciz: (r) => (
      <>
        <path d="M58 46h34v154H58z" fill={r.ikinci} />
        <path d="M92 20h26v180H92z" fill={r.vurgu} />
        <path d="M118 62h40v138h-40z" fill={r.acik} />
        <path d="M58 74h34v12H58zM58 164h34v12H58zM118 86h40v30h-40z" fill={r.koyu} />
        <g transform="rotate(-15 176 200)">
          <path d="M176 40h34v160h-34z" fill={r.ikinci} />
          <path d="M176 62h34v10h-34zM176 78h34v10h-34z" fill={r.koyu} />
        </g>
      </>
    ),
  },
  soylesi: {
    ad: "Söyleşi",
    ciz: (r) => (
      <>
        <path d="M58 22h132v88H98l-40 34z" fill={r.koyu} />
        <path d="M116 78h124v96l-34-0-0 26-32-26h-58z" fill={r.vurgu} />
        <circle cx="148" cy="126" r="9" fill={r.koyu} />
        <circle cx="178" cy="126" r="9" fill={r.koyu} />
        <circle cx="208" cy="126" r="9" fill={r.koyu} />
      </>
    ),
  },
  yazilim: {
    ad: "Yazılım",
    ciz: (r) => (
      <>
        <path d="M98 46 50 100l48 54" fill="none" stroke={r.vurgu} strokeWidth={26} />
        <path d="M158 26 126 174" fill="none" stroke={r.acik} strokeWidth={22} />
        <path d="M182 46l48 54-48 54" fill="none" stroke={r.ikinci} strokeWidth={26} />
      </>
    ),
  },
  robotik: {
    ad: "Robotik",
    ciz: (r) => (
      <>
        <path d="M146 16h14v40h-14z" fill={r.koyu} />
        <circle cx="153" cy="18" r="16" fill={r.vurgu} />
        <path d="M82 52h142v106H82z" fill={r.ikinci} />
        <path d="M62 84h20v42H62zM224 84h16v42h-16z" fill={r.koyu} />
        <circle cx="122" cy="96" r="22" fill={r.acik} />
        <circle cx="184" cy="96" r="22" fill={r.acik} />
        <circle cx="122" cy="96" r="9" fill={r.koyu} />
        <circle cx="184" cy="96" r="9" fill={r.koyu} />
        <path d="M106 130h94v14h-94z" fill={r.koyu} />
        <path d="M120 158h66v42h-66z" fill={r.koyu} />
      </>
    ),
  },
  oyun: {
    ad: "Oyun",
    ciz: (r) => (
      <>
        <path d="M86 48h40v36h36v40h-36v36H86v-36H50V84h36z" fill={r.acik} />
        <circle cx="204" cy="66" r="25" fill={r.ikinci} />
        <circle cx="182" cy="136" r="25" fill={r.vurgu} />
      </>
    ),
  },
  spor: {
    ad: "Spor",
    ciz: (r) => (
      <>
        <circle cx="166" cy="104" r="88" fill={r.vurgu} />
        <path d="M78 104h176M166 16v176" fill="none" stroke={r.koyu} strokeWidth={8} />
        <path
          d="M108 38a92 92 0 0 1 0 132M224 38a92 92 0 0 0 0 132"
          fill="none"
          stroke={r.koyu}
          strokeWidth={8}
        />
      </>
    ),
  },
  kosu: {
    ad: "Koşu",
    ciz: (r) => (
      <>
        <circle cx="240" cy="200" r="190" fill={r.vurgu} />
        <circle cx="240" cy="200" r="184" fill={r.ikinci} />
        <circle cx="240" cy="200" r="148" fill={r.vurgu} />
        <circle cx="240" cy="200" r="142" fill={r.ikinci} />
        <circle cx="240" cy="200" r="106" fill={r.vurgu} />
        <circle cx="240" cy="200" r="100" fill={r.ikinci} />
        <circle cx="240" cy="200" r="64" fill={r.vurgu} />
        <circle cx="240" cy="200" r="58" fill={r.acik} />
      </>
    ),
  },
  yarisma: {
    ad: "Yarışma",
    ciz: (r) => (
      <>
        <path
          d="M108 48H76v18a36 36 0 0 0 36 36M196 48h32v18a36 36 0 0 1-36 36"
          fill="none"
          stroke={r.ikinci}
          strokeWidth={14}
        />
        <path d="M100 24h104v52a52 52 0 0 1-104 0z" fill={r.vurgu} />
        <path d="M142 124h20v38h-20z" fill={r.vurgu} />
        <path d="M112 160h80v40h-80z" fill={r.acik} />
        <path d="M152 42l9 19 21 3-15 14 4 21-19-10-19 10 4-21-15-14 21-3z" fill={r.koyu} />
      </>
    ),
  },
  uzay: {
    ad: "Uzay",
    ciz: (r) => (
      <>
        <path
          d="M52 104a96 24 0 0 1 192 0"
          fill="none"
          stroke={r.acik}
          strokeWidth={10}
          transform="rotate(-20 148 104)"
        />
        <circle cx="148" cy="104" r="60" fill={r.vurgu} />
        <path d="M88 104a60 60 0 0 0 120 0z" fill={r.ikinci} />
        <path
          d="M52 104a96 24 0 0 0 192 0"
          fill="none"
          stroke={r.acik}
          strokeWidth={10}
          transform="rotate(-20 148 104)"
        />
        <path d="M78 18Q78 36 96 36Q78 36 78 54Q78 36 60 36Q78 36 78 18z" fill={r.acik} />
        <path d="M214 156Q214 172 230 172Q214 172 214 188Q214 172 198 172Q214 172 214 156z" fill={r.acik} />
        <circle cx="84" cy="180" r="7" fill={r.acik} />
      </>
    ),
  },
  bilim: {
    ad: "Bilim",
    ciz: (r) => (
      <>
        <path
          d="M130 18h52v12h-52zM136 30h40v44l54 104a15 15 0 0 1-13 22H95a15 15 0 0 1-13-22l54-104z"
          fill={r.acik}
        />
        <path d="M112 124h88l30 54a15 15 0 0 1-13 22H95a15 15 0 0 1-13-22z" fill={r.ikinci} />
        <circle cx="140" cy="156" r="13" fill={r.acik} />
        <circle cx="178" cy="172" r="8" fill={r.acik} />
        <circle cx="170" cy="104" r="9" fill={r.vurgu} />
        <circle cx="150" cy="82" r="6" fill={r.vurgu} />
        <circle cx="92" cy="52" r="15" fill={r.vurgu} />
        <circle cx="222" cy="66" r="10" fill={r.koyu} />
      </>
    ),
  },
  cevre: {
    ad: "Çevre",
    ciz: (r) => (
      <>
        <path d="M150 60h10v140h-10z" fill={r.koyu} />
        <path d="M160 164v-38a38 38 0 0 1 38 -38h38v38a38 38 0 0 1 -38 38z" fill={r.ikinci} />
        <path d="M150 136v-38a38 38 0 0 0 -38 -38h-38v38a38 38 0 0 0 38 38z" fill={r.koyu} />
        <path d="M160 92v-29a29 29 0 0 1 29 -29h29v29a29 29 0 0 1 -29 29z" fill={r.vurgu} />
        <path d="M80 200a75 40 0 0 1 150 0z" fill={r.koyu} />
      </>
    ),
  },
  gezi: {
    ad: "Gezi",
    ciz: (r) => (
      <>
        <path d="M80 112a78 78 0 0 1 156 0z" fill={r.vurgu} />
        <path
          d="M62 128q14-16 28 0t28 0 28 0 28 0 28 0 28 0 28 0"
          fill="none"
          stroke={r.koyu}
          strokeWidth={12}
        />
        <path
          d="M90 156q14-16 28 0t28 0 28 0 28 0 28 0 28 0"
          fill="none"
          stroke={r.ikinci}
          strokeWidth={12}
        />
        <path d="M118 184q14-16 28 0t28 0 28 0 28 0 28 0" fill="none" stroke={r.koyu} strokeWidth={12} />
      </>
    ),
  },
  kamp: {
    ad: "Kamp",
    ciz: (r) => (
      <>
        <circle cx="208" cy="46" r="28" fill={r.ikinci} />
        <path d="M134 28l16 28M154 28l-16 28" fill="none" stroke={r.koyu} strokeWidth={8} />
        <path d="M144 44 54 200h180z" fill={r.vurgu} />
        <path d="M144 44l90 156h-46z" fill={r.acik} />
        <path d="M144 100 108 200h72z" fill={r.koyu} />
      </>
    ),
  },
  kahve: {
    ad: "Tanışma",
    ciz: (r) => (
      <>
        <path
          d="M116 26q-14 14 0 28t0 28M150 26q-14 14 0 28t0 28M184 26q-14 14 0 28t0 28"
          fill="none"
          stroke={r.koyu}
          strokeWidth={9}
        />
        <path d="M206 112h8a22 22 0 0 1 0 44h-14" fill="none" stroke={r.vurgu} strokeWidth={14} />
        <path d="M82 98h130v20a65 62 0 0 1-130 0z" fill={r.vurgu} />
        <path d="M82 98h130v18H82z" fill={r.acik} />
        <path d="M66 178h162v13H66z" fill={r.ikinci} />
      </>
    ),
  },
  gonullu: {
    ad: "Gönüllü",
    ciz: (r) => (
      <>
        <path d="M150 64a44 44 0 0 0-75 31c0 22 14 37 30 52l45 41z" fill={r.vurgu} />
        <path d="M150 64a44 44 0 0 1 75 31c0 22-14 37-30 52l-45 41z" fill={r.ikinci} />
        <path d="M222 12Q222 30 240 30Q222 30 222 48Q222 30 204 30Q222 30 222 12z" fill={r.acik} />
        <path d="M80 21Q80 34 93 34Q80 34 80 47Q80 34 67 34Q80 34 80 21z" fill={r.acik} />
      </>
    ),
  },
  kariyer: {
    ad: "Kariyer",
    ciz: (r) => (
      <>
        <path d="M60 156h45v44H60z" fill={r.acik} />
        <path d="M105 116h45v84h-45z" fill={r.ikinci} />
        <path d="M150 76h45v124h-45z" fill={r.acik} />
        <path d="M195 36h45v164h-45z" fill={r.ikinci} />
        <circle cx="127" cy="82" r="20" fill={r.vurgu} />
        <circle cx="82" cy="128" r="14" fill={r.vurgu} />
        <circle cx="172" cy="36" r="26" fill={r.vurgu} />
      </>
    ),
  },
  kutlama: {
    ad: "Kutlama",
    ciz: (r) => (
      <>
        <path
          d="M108 122q-10 40 4 78M204 104q12 50-4 96M158 152q-6 26 0 48"
          fill="none"
          stroke={r.koyu}
          strokeWidth={4}
        />
        <ellipse cx="108" cy="72" rx="38" ry="46" fill={r.ikinci} />
        <ellipse cx="204" cy="54" rx="38" ry="46" fill={r.vurgu} />
        <path d="M108 114l8 12h-16z" fill={r.ikinci} />
        <path d="M204 96l8 12h-16z" fill={r.vurgu} />
        <ellipse cx="158" cy="106" rx="36" ry="43" fill={r.acik} />
        <path d="M158 146l8 12h-16z" fill={r.acik} />
        <path d="M62 18h10v10H62zM150 22h10v10h-10zM66 140h10v10H66zM226 130h10v10h-10z" fill={r.koyu} />
      </>
    ),
  },
  atolye: {
    ad: "Atölye",
    ciz: (r) => (
      <>
        <g transform="rotate(38 150 100)">
          <path d="M124 -30h52v26h-52z" fill={r.ikinci} />
          <path d="M124 -4h52v14h-52z" fill={r.acik} />
          <path d="M124 10h17v114h-17z" fill={r.vurgu} />
          <path d="M141 10h18v114h-18z" fill={r.acik} />
          <path d="M159 10h17v114h-17z" fill={r.vurgu} />
          <path d="M124 124h52l-26 56z" fill={r.acik} />
          <path d="M139 156h22l-11 24z" fill={r.koyu} />
        </g>
        <path d="M70 184q16-20 32 0t32 0 32 0 32 0 32 0" fill="none" stroke={r.ikinci} strokeWidth={10} />
      </>
    ),
  },
} satisfies Record<string, { ad: string; ciz: (r: Renk) => ReactNode }>;

export type CizimAnahtari = keyof typeof CIZIMLER;
/** "duz": şekil yok. Onun yerine etkinliğin gün sayısı büyük ve `ton` renginde yazılır. */
export type SekilAnahtari = "duz" | CizimAnahtari;

export const SEKILLER: { anahtar: SekilAnahtari; ad: string }[] = [
  { anahtar: "duz", ad: "Düz renk" },
  ...(Object.keys(CIZIMLER) as CizimAnahtari[]).map((anahtar) => ({ anahtar, ad: CIZIMLER[anahtar].ad })),
];

/** Sunucuda gelen değeri kontrol etmek için: listede olmayan hiçbir şey kabul edilmez. */
export function sekilMi(deger: unknown): deger is SekilAnahtari {
  return typeof deger === "string" && SEKILLER.some((s) => s.anahtar === deger);
}

export function renkMi(deger: unknown): deger is RenkAnahtari {
  return typeof deger === "string" && Object.hasOwn(RENKLER, deger);
}

/** Yalnızca süstür, ekran okuyucu okumaz. "duz" için bir şey çizmez. */
export function AfisCizimi({
  sekil,
  renk,
  className,
}: {
  sekil: SekilAnahtari;
  renk: RenkAnahtari;
  className?: string;
}) {
  if (sekil === "duz") return null;
  return (
    <svg aria-hidden="true" viewBox="0 0 240 200" overflow="visible" className={className}>
      {CIZIMLER[sekil].ciz(RENKLER[renk])}
    </svg>
  );
}
