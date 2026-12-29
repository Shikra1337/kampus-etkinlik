// Kapıda bilet okutma kuralları (SPEC.md, "Kapı").
import type { Asama } from "../etkinlik/kurallar.ts";

/** Okutma başlangıçtan 2 saat önce açılır, bitişte kapanır. */
export const okutmaAcilisi = (baslangic: Date) => new Date(baslangic.valueOf() - 2 * 60 * 60_000);

export type OkutmaEngeli = "erken" | "taslak" | "bitti" | "iptal";

/** Okutma kapalıysa nedeni, açıksa null. */
export function okutmaEngeli({ asama, baslangic }: { asama: Asama; baslangic: Date }, simdi = new Date()): OkutmaEngeli | null {
  if (asama === "taslak" || asama === "bitti" || asama === "iptal") return asama;
  return simdi < okutmaAcilisi(baslangic) ? "erken" : null;
}

/** `kayitli` kontenjan değil, iptal edilmemiş biletlerin sayısıdır. */
export type Sayac = { girdi: number; kayitli: number };

/** Kapıdaki telefona giden cevap. Başka etkinliğin biletinde de adın yeri yoktur. */
export type OkutmaCevabi =
  | { sonuc: "gecerli"; ad: string | null; sayac: Sayac }
  | { sonuc: "kullanilmis"; ad: string | null; ilkGiris?: string; gecen?: string; sayac: Sayac }
  | { sonuc: "gecersiz" | "iptal" | "baska"; sayac: Sayac }
  | { sonuc: "kapali"; neden: string }
  /** Oturum bitmiş. */
  | { sonuc: "giris" }
  /** Etkinlik yok, kaldırılmış ya da kişi yetkilisi değil. Hangisi olduğu anlaşılmaz. */
  | { sonuc: "yok" };
