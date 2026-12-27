// Kulüp ve taslak sayfalarının ve işlemlerinin ilk satırı. Yetkisi olmayan herkes, girişsiz kişi ve
// kulübün yetkilisi olmayan yönetici de, "bulunamadı" görür. Olmayan adres de aynı yanıtı verir.
// Yazan işlemler yetkiyi kaydederken bir kez daha kontrol eder (etkinlik/islemler.ts).
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { yetkiliTaslagi } from "../etkinlik/islemler.ts";
import { adOnayiYolu } from "../giris/donus.ts";
import { oturumdakiKisi } from "../giris/oturum.ts";
import { kisininKulupleri, yetkiliKulubu } from "./islemler.ts";

async function yetkiGerekli<T>(yol: string, bul: (kisiId: string) => Promise<T | null>) {
  const kisi = await oturumdakiKisi();
  const bulunan = kisi && (await bul(kisi.id));
  if (!bulunan) notFound();
  if (kisi.ad === null) redirect(adOnayiYolu(yol));
  return { kisiId: kisi.id, bulunan };
}

// cache: sayfa ve sekme başlığı aynı istekte bir kez sorar.

export const kuluplerimGerekli = cache(async () => {
  const { bulunan } = await yetkiGerekli("/kulup", async (kisiId) => {
    const kulupler = await kisininKulupleri(kisiId);
    return kulupler.length > 0 ? kulupler : null;
  });
  return bulunan;
});

export const kulupYetkilisiGerekli = cache(async (kulupId: string) => {
  const { kisiId, bulunan } = await yetkiGerekli(`/kulup/${encodeURIComponent(kulupId)}`, (id) =>
    yetkiliKulubu(kulupId, id),
  );
  return { kisiId, kulup: bulunan };
});

export const taslakYetkilisiGerekli = cache(async (etkinlikId: string) => {
  const { kisiId, bulunan } = await yetkiGerekli(`/etkinlik/${encodeURIComponent(etkinlikId)}`, (id) =>
    yetkiliTaslagi(etkinlikId, id),
  );
  return { kisiId, taslak: bulunan };
});
