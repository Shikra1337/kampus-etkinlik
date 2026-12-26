"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "../db/index.ts";
import { user } from "../db/schema.ts";
import { adKontrol } from "../giris/ad.ts";
import { girisYolu, guvenliDonus } from "../giris/donus.ts";
import { girisGerekli, oturumdakiKisi } from "../giris/oturum.ts";

export type AdDurumu = { ad?: string; hata?: string; kaydedildi?: boolean };

async function kaydet(kisiId: string, form: FormData): Promise<AdDurumu> {
  const yazilan = form.get("ad");
  const sonuc = adKontrol(yazilan);
  // Hatada yazılan geri verilir, yoksa form temizlenir ve kişi baştan yazar.
  if ("hata" in sonuc) return { ...sonuc, ad: typeof yazilan === "string" ? yazilan : "" };
  await getDb()
    .update(user)
    .set({ confirmedName: sonuc.ad, updatedAt: new Date() })
    .where(eq(user.id, kisiId));
  refresh(); // Tarayıcının geri tuşu için sakladığı sayfalarda eski ad kalmasın.
  return { ad: sonuc.ad, kaydedildi: true };
}

/** İlk girişteki onay. Kaydedince kişi gitmek istediği adrese döner. */
export async function adOnayla(_onceki: AdDurumu, form: FormData): Promise<AdDurumu> {
  const donus = guvenliDonus(form.get("donus"));
  const kisi = await oturumdakiKisi();
  if (!kisi) redirect(girisYolu(donus));
  const durum = await kaydet(kisi.id, form);
  if (durum.hata) return durum;
  redirect(donus);
}

/** Profildeki ad değişikliği. Adını hiç onaylamamış kişi önce onaya gider. */
export async function adDegistir(_onceki: AdDurumu, form: FormData): Promise<AdDurumu> {
  const kisi = await girisGerekli("/profil");
  return kaydet(kisi.id, form);
}
