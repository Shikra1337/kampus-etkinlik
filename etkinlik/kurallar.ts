import { adDuzelt } from "../giris/ad.ts";
import { renkMi, sekilMi, type RenkAnahtari, type SekilAnahtari } from "../tasarim/afis-sekilleri.tsx";
import { turkiyeSaatinden } from "./zaman.ts";

export const BASLIK_SINIRI = 80;
export const YER_SINIRI = 100;
export const ACIKLAMA_SINIRI = 2000;
export const EN_COK_KONTENJAN = 1000;

/** `linkle`: listede yoktur, yalnızca kodlu adresinden açılır (SPEC.md, "Linkli etkinlik"). */
export type Gorunurluk = "acik" | "linkle";

/** Etkinliğe nereden gelindiği: normal adresinden kimliğiyle ya da linkinden koduyla. */
export type EtkinlikAdresi = { id: string } | { kod: string };

export const etkinlikYolu = (adres: EtkinlikAdresi) =>
  "kod" in adres ? `/link/${encodeURIComponent(adres.kod)}` : `/etkinlik/${encodeURIComponent(adres.id)}`;

/** Formdaki hali: hepsi yazıdır, saatler Türkiye saatidir. */
export type EtkinlikFormu = {
  baslik: string;
  aciklama: string;
  yer: string;
  baslangic: string;
  bitis: string;
  kontenjan: string;
  sekil: SekilAnahtari;
  renk: RenkAnahtari;
  gorunurluk: Gorunurluk;
};

/**
 * Şekil, renk ya da görünürlük seçilmediyse o alan yoktur. Var olan etkinlikte değişmez.
 * Yeni etkinlik kulübün afişini alır ve herkese açık olur.
 */
export type EtkinlikBilgisi = {
  baslik: string;
  aciklama: string;
  yer: string;
  baslangic: Date;
  bitis: Date;
  kontenjan: number;
  sekil?: SekilAnahtari;
  renk?: RenkAnahtari;
  gorunurluk?: Gorunurluk;
};

/** Etkinliğin şu anki hali. "Başladı" ve "bitti" saklanmaz, saatten hesaplanır. */
export type Asama = "taslak" | "yayinda" | "basladi" | "bitti" | "iptal";

export function asamaBul(
  { durum, baslangic, bitis }: { durum: "taslak" | "yayinda" | "iptal"; baslangic: Date; bitis: Date },
  simdi: Date,
): Asama {
  if (durum !== "yayinda") return durum;
  if (simdi >= bitis) return "bitti";
  return simdi >= baslangic ? "basladi" : "yayinda";
}

export const duzenlenebilir = (asama: Asama) => asama === "taslak" || asama === "yayinda";
/** Bitişe kadar iptal edilebilir, başlamış olması engel değildir. */
export const iptalEdilebilir = (asama: Asama) => asama === "yayinda" || asama === "basladi";

/** İptal edilen etkinliğin linki yenilenmez: linki bilenler iptali görebilsin. */
export const linkYenilenebilir = (asama: Asama) => duzenlenebilir(asama) || iptalEdilebilir(asama);

type YerBilgisi = { asama: Asama; kontenjan: number; kayitli: number };

/** Kayıt etkinlik başlayana kadar ve yer varken açıktır. */
export const kaydaAcik = ({ asama, kontenjan, kayitli }: YerBilgisi) => asama === "yayinda" && kayitli < kontenjan;

/** Herkesin gördüğü yer bilgisi. Başlayan etkinliğe kaydolunamaz, bu yüzden kalan yer yazılmaz. */
export function yerYazisi(etkinlik: YerBilgisi): string | undefined {
  if (etkinlik.asama === "basladi") return "Başladı";
  if (etkinlik.asama !== "yayinda") return undefined;
  return kaydaAcik(etkinlik) ? `${etkinlik.kontenjan - etkinlik.kayitli} yer kaldı` : "Doldu";
}

export type EtkinlikHatalari = Partial<Record<keyof EtkinlikFormu, string>>;

/** Satırları korur, satır içindeki fazla boşlukları ve art arda boş satırları siler. */
function aciklamaDuzelt(aciklama: string): string {
  return aciklama
    .split(/\r\n?|\n/)
    .map(adDuzelt)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Formdan gelen etkinlik bilgilerini kontrol eder. Bütün hatalar birlikte döner. */
export function etkinlikKontrol(
  form: FormData,
  simdi = new Date(),
): { bilgi: EtkinlikBilgisi } | { hatalar: EtkinlikHatalari } {
  const oku = (ad: string) => {
    const deger = form.get(ad);
    return typeof deger === "string" ? deger : "";
  };
  const hatalar: EtkinlikHatalari = {};
  const uzunluk = (alan: "baslik" | "yer" | "aciklama", deger: string, sinir: number) => {
    const fazla = [...deger].length - sinir;
    if (fazla > 0) hatalar[alan] = `En fazla ${sinir} karakter olabilir, ${fazla} karakter fazla.`;
  };

  const baslik = adDuzelt(oku("baslik"));
  if (!/[\p{L}\p{N}]/u.test(baslik)) hatalar.baslik = "Etkinliğin adını yaz.";
  uzunluk("baslik", baslik, BASLIK_SINIRI);

  const yer = adDuzelt(oku("yer"));
  if (!/[\p{L}\p{N}]/u.test(yer)) hatalar.yer = "Etkinliğin yerini yaz.";
  uzunluk("yer", yer, YER_SINIRI);

  const aciklama = aciklamaDuzelt(oku("aciklama"));
  uzunluk("aciklama", aciklama, ACIKLAMA_SINIRI);

  const baslangic = turkiyeSaatinden(oku("baslangic"));
  const bitis = turkiyeSaatinden(oku("bitis"));
  if (!baslangic) hatalar.baslangic = "Başlangıç gününü ve saatini seç.";
  else if (baslangic <= simdi) hatalar.baslangic = "Başlangıç geçmişte olamaz.";
  if (!bitis) hatalar.bitis = "Bitiş gününü ve saatini seç.";
  else if (baslangic && bitis <= baslangic) hatalar.bitis = "Bitiş, başlangıçtan sonra olmalı.";

  const kontenjanYazisi = oku("kontenjan").trim();
  const kontenjan = /^\d+$/.test(kontenjanYazisi) ? Number(kontenjanYazisi) : 0;
  if (kontenjan < 1 || kontenjan > EN_COK_KONTENJAN) {
    hatalar.kontenjan = `Kontenjan 1 ile ${EN_COK_KONTENJAN} arasında bir tam sayı olmalı.`;
  }

  const sekil = form.get("sekil") || undefined;
  const renk = form.get("renk") || undefined;
  if (sekil !== undefined && !sekilMi(sekil)) return { hatalar: { ...hatalar, sekil: "Bu şekil listede yok." } };
  if (renk !== undefined && !renkMi(renk)) return { hatalar: { ...hatalar, renk: "Bu renk listede yok." } };

  const gorunurluk = form.get("gorunurluk") || undefined;
  if (gorunurluk !== undefined && gorunurluk !== "acik" && gorunurluk !== "linkle") {
    return { hatalar: { ...hatalar, gorunurluk: "Kimlerin göreceğini seç." } };
  }

  if (!baslangic || !bitis || Object.keys(hatalar).length > 0) return { hatalar };
  return { bilgi: { baslik, aciklama, yer, baslangic, bitis, kontenjan, sekil, renk, gorunurluk } };
}
