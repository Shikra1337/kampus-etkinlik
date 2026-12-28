// Biletin QR token'ı ve kısa kodu. Yalnızca sunucuda, güvenli rastgele üretilir (SPEC.md, "Kayıt ve bilet").
import { randomBytes, randomInt } from "node:crypto";

/** Birbirine karışan 0/O ve 1/I/L yoktur. Aynı liste drizzle/0008_qr_bilet.sql içinde de vardır. */
export const KISA_KOD_HARFLERI = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const KISA_KOD_UZUNLUGU = 8;

/** 160 bit. QR'ın içinde yalnızca bu yazar. */
export const yeniToken = () => randomBytes(20).toString("hex");

export const yeniKisaKod = () =>
  Array.from({ length: KISA_KOD_UZUNLUGU }, () => KISA_KOD_HARFLERI[randomInt(KISA_KOD_HARFLERI.length)]).join("");

/** Ekrandaki hali: "K7PM 4XRT". */
export const kisaKodYazisi = (kod: string) => `${kod.slice(0, 4)} ${kod.slice(4)}`;
