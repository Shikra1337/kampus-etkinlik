import type { Metadata } from "next";
import { yoneticiGerekli } from "../../giris/oturum.ts";

/** Yönetici sayfalarının sekme başlığı. Yönetici olmayan kişiye başlık da "Bulunamadı" görünür. */
export async function yoneticiBasligi(ad: string): Promise<Metadata> {
  await yoneticiGerekli();
  return { title: `${ad} | Kampüs Etkinlik` };
}
