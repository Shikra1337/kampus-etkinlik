import type { BiletDurumu, BiletEngeli } from "../../bilet/islemler.ts";

export const KALDIRILDI = "Bu etkinlik yönetici tarafından kaldırıldı";

/** Bilet sayfasında QR'ın yerine yazar. */
export const QR_YERINE: Record<Exclude<BiletDurumu, "acik">, string> = {
  kullanildi: "Bu bilet kullanıldı.",
  bitti: "Bu etkinlik sona erdi.",
  iptal: "Bu bilet iptal edildi.",
  etkinlikIptal: "Bu etkinlik iptal edildi.",
  kaldirildi: KALDIRILDI,
};

/** Eski kalmış sayfadan iptal ya da yenileme denenince pencerede yazar. */
export const ENGEL: Record<BiletEngeli, string> = {
  ...QR_YERINE,
  basladi: "Etkinlik başladı, kayıt artık iptal edilemez.",
};
