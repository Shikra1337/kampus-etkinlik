import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getGiris } from "./index.ts";

/** Giriş yapmış kişi ya da null. Oturum her istekte veritabanından okunur. */
export const oturumdakiKisi = cache(async () => {
  const basliklar = await headers();
  const oturum = await getGiris()?.api.getSession({ headers: basliklar });
  if (!oturum) return null;
  const { id, name, email, image } = oturum.user;
  return { id, ad: name, eposta: email, foto: image ?? null };
});

/** Korumalı sayfaların ilk satırı. Girişsiz kişiyi girişe gönderir, girişten sonra `yol`a döndürür. */
export async function girisGerekli(yol: string) {
  const kisi = await oturumdakiKisi();
  if (!kisi) redirect(`/giris?donus=${encodeURIComponent(yol)}`);
  return kisi;
}
