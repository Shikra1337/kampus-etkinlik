// Kulüp ve etkinlik sayfalarının ve işlemlerinin ilk satırı. Yetkisi olmayan herkes, girişsiz kişi ve
// kulübün yetkilisi olmayan yönetici de, "bulunamadı" görür. Olmayan adres de aynı yanıtı verir.
// Yazan işlemler yetkiyi kaydederken bir kez daha kontrol eder (etkinlik/islemler.ts).
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { etkinligiGetir, linktekiEtkinlik } from "../etkinlik/islemler.ts";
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

const etkinlikYolu = (etkinlikId: string) => `/etkinlik/${encodeURIComponent(etkinlikId)}`;

/** Etkinliği düzenleyen, yayınlayan, iptal eden ve silen her şey için. */
export const etkinlikYetkilisiGerekli = cache(async (etkinlikId: string) => {
  const { kisiId, bulunan } = await yetkiGerekli(etkinlikYolu(etkinlikId), async (id) => {
    const etkinlik = await etkinligiGetir(etkinlikId, id);
    return etkinlik?.yetkili ? etkinlik : null;
  });
  return { kisiId, etkinlik: bulunan };
});

/** Etkinliğin normal sayfası için. Yetkisiz kişi taslakta ve linkli etkinlikte olmayan adresin yanıtını alır. */
export const gorunenEtkinlik = cache(async (etkinlikId: string) => {
  // Ziyaretçide de veritabanına gidilir. Next bu sayfayı önceden hazırlamaya çalışmasın.
  await io();
  const kisi = await oturumdakiKisi();
  const etkinlik = await etkinligiGetir(etkinlikId, kisi?.id ?? null);
  if (!etkinlik) notFound();
  const adsiz = kisi?.ad === null;
  // Bunları yalnızca yetkili görebildi, demek ki kişi yetkilidir.
  if (adsiz && (etkinlik.asama === "taslak" || etkinlik.gorunurluk === "linkle")) redirect(adOnayiYolu(etkinlikYolu(etkinlikId)));
  // Adını onaylamamış yetkili, yayındaki etkinliği herkes gibi görür.
  return { ...etkinlik, yetkili: etkinlik.yetkili && !adsiz };
});

/** Linkli etkinliğin kodlu sayfası için. Bilinmeyen kodla başkasının taslağının kodu aynı yanıtı verir. */
export const linktenGorunen = cache(async (kod: string) => {
  await io();
  const kisi = await oturumdakiKisi();
  const etkinlik = await linktekiEtkinlik(kod, kisi?.id ?? null);
  if (!etkinlik) notFound();
  // redirect geçicidir (307), permanentRedirect olamaz: etkinlik yeniden linkli yapılırsa aynı link burada açılmalıdır.
  if (etkinlik.gorunurluk === "acik") redirect(etkinlikYolu(etkinlik.id));
  const adsiz = kisi?.ad === null;
  // Dönüş adresi bilerek normal adrestir, kod başka bir adrese yazılmaz.
  if (adsiz && etkinlik.asama === "taslak") redirect(adOnayiYolu(etkinlikYolu(etkinlik.id)));
  return { ...etkinlik, yetkili: etkinlik.yetkili && !adsiz };
});
