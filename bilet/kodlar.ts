// Biletin QR token'ı ve kısa kodu. Yalnızca sunucuda, güvenli rastgele üretilir (SPEC.md, "Kayıt ve bilet").
import { randomBytes, randomInt } from "node:crypto";
import { TOKEN } from "./token.ts";

/** Birbirine karışan 0/O ve 1/I/L yoktur. Aynı liste drizzle/0008_qr_bilet.sql içinde de vardır. */
export const KISA_KOD_HARFLERI = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const KISA_KOD_UZUNLUGU = 8;

/** 160 bit. QR'ın içinde yalnızca bu yazar. */
export const yeniToken = () => randomBytes(20).toString("hex");

export const yeniKisaKod = () =>
  Array.from({ length: KISA_KOD_UZUNLUGU }, () => KISA_KOD_HARFLERI[randomInt(KISA_KOD_HARFLERI.length)]).join("");

const KISA_KOD = new RegExp(`^[${KISA_KOD_HARFLERI}]{${KISA_KOD_UZUNLUGU}}$`, "i");

/**
 * Kapıda okutulan yazı: QR'dan token ya da elle yazılan kısa kod. Boşluk, tire ve küçük harf fark etmez.
 * İkisi de olamayacak bir yazıysa null döner.
 */
export function koduOku(yazi: string): { token: string } | { kisaKod: string } | null {
  const kod = yazi.replace(/[\s\p{Dash}]/gu, "");
  if (TOKEN.test(kod)) return { token: kod.toLowerCase() };
  return KISA_KOD.test(kod) ? { kisaKod: kod.toUpperCase() } : null;
}

/**
 * Drizzle, hatanın metnine sorgudaki değerleri de yazar. Hata loga düşünce bilet kodu da düşerdi, bu yüzden kodu
 * taşıyan her sorgu buradan geçer. Hatadan geriye PostgreSQL'in hata numarası ve bozulan kuralın adı kalır.
 */
export async function kodsuzHata<T>(sorgu: PromiseLike<T>): Promise<T> {
  try {
    return await sorgu;
  } catch (hata) {
    const { code, constraint } = (hata as { cause?: { code?: string; constraint?: string } }).cause ?? {};
    throw new Error("Bilet kodu taşıyan sorgu hata verdi.", { cause: { code, constraint } });
  }
}

/** Ekrandaki hali: "K7PM 4XRT". */
export const kisaKodYazisi = (kod: string) => `${kod.slice(0, 4)} ${kod.slice(4)}`;
