import { turkiyeSaati, uzunTarih } from "../../../../etkinlik/zaman.ts";
import { okutmaAcilisi, type OkutmaEngeli } from "../../../../kapi/kurallar.ts";

/** Okutmanın neden kapalı olduğu, henüz açılmadıysa ne zaman açılacağı. */
export function kapaliYazisi(engel: OkutmaEngeli, baslangic: Date): string {
  if (engel === "bitti") return "Etkinlik bitti, artık bilet okutulamaz.";
  if (engel === "iptal") return "Etkinlik iptal edildi, bilet okutulamaz.";
  if (engel === "taslak") return "Etkinlik henüz yayınlanmadı.";
  return `Okutma henüz açılmadı. Başlangıçtan 2 saat önce açılır: ${uzunTarih(turkiyeSaati(okutmaAcilisi(baslangic)))}.`;
}
