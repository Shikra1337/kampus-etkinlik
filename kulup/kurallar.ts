import { adDuzelt } from "../giris/ad.ts";
import { renkMi, sekilMi, type RenkAnahtari, type SekilAnahtari } from "../tasarim/afis-sekilleri.tsx";

export const KULUP_ADI_SINIRI = 60;

/** Şekil ya da renk seçilmediyse o alan yoktur: yeni kulüp düz mavi olur, var olan kulüpte değişmez. */
export type KulupBilgisi = { ad: string; sekil?: SekilAnahtari; renk?: RenkAnahtari };
/** Kulübün veritabanındaki hali. */
export type KayitliKulup = Required<KulupBilgisi>;

/**
 * Aynı adı bulmak için: büyük küçük harf ve I/İ/ı/i farkı silinir. "ı" ile "i" de aynı sayılır,
 * yoksa "IEEE" ile "ieee" Türkçe küçültmede iki ayrı ad olurdu.
 */
export function kulupAdiAnahtari(ad: string): string {
  return adDuzelt(ad.normalize("NFKC").replace(/\p{Cf}/gu, ""))
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i")
    .replaceAll("\u0307", ""); // Bazı programlar "İ"yi "i" ve ayrı bir nokta olarak küçültür.
}

/** Formdan gelen kulüp bilgilerini kontrol eder. Listede olmayan şekil ve renk reddedilir. */
export function kulupKontrol(form: FormData): { bilgi: KulupBilgisi } | { hata: string } {
  const yazilan = form.get("ad");
  const ad = typeof yazilan === "string" ? adDuzelt(yazilan) : "";
  const sekil = form.get("sekil") || undefined;
  const renk = form.get("renk") || undefined;

  if (!/[\p{L}\p{N}]/u.test(ad)) return { hata: "Kulübün adını yaz." };
  if ([...ad].length > KULUP_ADI_SINIRI) {
    return { hata: `Kulüp adı en fazla ${KULUP_ADI_SINIRI} karakter olabilir.` };
  }
  if (sekil !== undefined && !sekilMi(sekil)) return { hata: "Bu şekil listede yok." };
  if (renk !== undefined && !renkMi(renk)) return { hata: "Bu renk listede yok." };
  return { bilgi: { ad, sekil, renk } };
}
