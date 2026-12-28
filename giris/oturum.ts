import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { adOnayiYolu, girisYolu } from "./donus.ts";
import { getGiris } from "./index.ts";

/**
 * Giriş yapmış kişi ya da null. Oturum her istekte veritabanından okunur.
 * `ad` kişinin onayladığı addır, onaylayana kadar null'dır.
 */
export const oturumdakiKisi = cache(async () => {
  const basliklar = await headers();
  const oturum = await getGiris()?.api.getSession({ headers: basliklar });
  if (!oturum) return null;
  const { id, name, confirmedName, email, image, isAdmin } = oturum.user;
  return {
    id,
    ad: confirmedName ?? null,
    googleAdi: name,
    eposta: email,
    foto: image ?? null,
    yonetici: isAdmin === true,
  };
});

/**
 * Korumalı sayfaların ve işlemlerin ilk satırı. Girişsiz kişiyi girişe, adını onaylamamış kişiyi
 * ad onayına gönderir. İkisinden sonra da `yol`a dönülür.
 */
export async function girisGerekli(yol: string) {
  const kisi = await oturumdakiKisi();
  if (!kisi) redirect(girisYolu(yol));
  const { ad } = kisi;
  if (ad === null) redirect(adOnayiYolu(yol));
  return { ...kisi, ad };
}

/**
 * Yönetici sayfalarının ve yönetici işlemlerinin ilk satırı. Yönetici olmayan herkes, girişsiz kişi de,
 * "bulunamadı" görür. İşlemler sayfa açılmadan da çağrılabildiği için kontrol her birinde ayrıca yapılır.
 */
export async function yoneticiGerekli() {
  const kisi = await oturumdakiKisi();
  if (!kisi?.yonetici) notFound();
  if (kisi.ad === null) redirect(adOnayiYolu("/yonetici"));
  return kisi;
}
