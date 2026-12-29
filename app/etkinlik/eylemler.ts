"use server";

// Buradaki her işlem dışarıdan doğrudan çağrılabilir, bu yüzden ilk satırı yetki kontrolüdür.
// Etkinliği değiştiren işlemler yetkiyi ve kuralları, etkinliği kilitledikten sonra bir kez daha kontrol eder.
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import * as islemler from "../../etkinlik/islemler.ts";
import {
  etkinlikKontrol,
  etkinlikYolu,
  type Asama,
  type EtkinlikAdresi,
  type EtkinlikHatalari,
} from "../../etkinlik/kurallar.ts";
import { turkiyeSaati } from "../../etkinlik/zaman.ts";
import { girisGerekli } from "../../giris/oturum.ts";
import type { Sayac } from "../../kapi/kurallar.ts";
import { etkinlikYetkilisiGerekli, kulupYetkilisiGerekli } from "../../kulup/yetki.ts";

/** Formdaki saatler, Türkiye saatiyle. */
export type Saatler = { baslangic: string; bitis: string };

/** `hatalar` kutuların altında, `hata` düğmenin üstünde görünür. `kilitliSaatler` gelirse form saatleri kapatır. */
export type EtkinlikDurumu = { hatalar?: EtkinlikHatalari; hata?: string; kilitliSaatler?: Saatler };

export async function taslakEkle(kulupId: string, _onceki: EtkinlikDurumu, form: FormData): Promise<EtkinlikDurumu> {
  const { kisiId } = await kulupYetkilisiGerekli(kulupId);
  const kontrol = etkinlikKontrol(form);
  if ("hatalar" in kontrol) return kontrol;
  const id = await islemler.taslakEkle(kulupId, kisiId, kontrol.bilgi);
  if (!id) notFound();
  refresh();
  redirect(`/etkinlik/${id}`);
}

const BASLADI = "Etkinlik başladı, bilgileri artık değiştirilemez.";
const KILITLI: Partial<Record<Asama, string>> = {
  basladi: BASLADI,
  bitti: BASLADI,
  iptal: "Bu etkinlik iptal edildi, artık değiştirilemez.",
};

const saatleriKilitle = ({ baslangic, bitis }: { baslangic: Date; bitis: Date }): EtkinlikDurumu => ({
  kilitliSaatler: { baslangic: turkiyeSaati(baslangic), bitis: turkiyeSaati(bitis) },
  hata: "Bu sırada ilk bilet okutuldu, saat artık değiştirilemez. Saatler eski haline döndü, diğer yazdıkların duruyor. Kaydetmek için düğmeye yeniden bas.",
});

/** `surum`: formun dayandığı sürüm. */
export async function etkinlikDuzelt(
  id: string,
  surum: number,
  _onceki: EtkinlikDurumu,
  form: FormData,
): Promise<EtkinlikDurumu> {
  const { kisiId, etkinlik } = await etkinlikYetkilisiGerekli(id);
  // Başlamış etkinlikte "başlangıç geçmişte olamaz" yerine asıl neden yazılsın.
  const kilitli = KILITLI[etkinlik.asama];
  if (kilitli) return { hata: kilitli };
  // Saat kilitliyken "bitiş başlangıçtan sonra olmalı" gibi düzeltilemeyecek bir hata yazmasın.
  const saatler = saatleriKilitle(etkinlik);
  if (etkinlik.girdi > 0 && etkinlik.surum === surum) {
    const { baslangic, bitis } = saatler.kilitliSaatler!;
    if (form.get("baslangic") !== baslangic || form.get("bitis") !== bitis) return saatler;
  }
  const kontrol = etkinlikKontrol(form);
  if ("hatalar" in kontrol) return kontrol;
  const sonuc = await islemler.etkinlikDuzelt(id, kisiId, surum, kontrol.bilgi);
  if (sonuc === "yok") notFound();
  if (sonuc === "gecmis") return { hatalar: { baslangic: "Başlangıç geçmişte olamaz." } };
  if (sonuc === "degisti") {
    return {
      hata: "Bu etkinlik başka yerde değiştirilmiş, o yüzden kaydedilmedi. Yazdıkların burada duruyor. Saklamak istediğini kopyala, sonra sayfayı yenileyip güncel halini düzenle.",
    };
  }
  if (typeof sonuc === "object") {
    if (sonuc.saatler) return saatleriKilitle(sonuc.saatler);
    return { hatalar: { kontenjan: `Şu an ${sonuc.kayitli} kişi kayıtlı, kontenjan bundan az olamaz.` } };
  }
  if (sonuc !== "tamam") return { hata: KILITLI[sonuc] };
  refresh();
  redirect(`/etkinlik/${id}`);
}

/**
 * Kişiyi etkinliğe kaydeder. Oturumu biten ya da adını onaylamamış kişi, bunları yapınca aynı etkinliğe döner.
 * Kaydolduğunu da, neden kaydolamadığını da (doldu, başladı, iptal edildi) sayfanın yeni hali gösterir.
 * `gorulenAd`: düğmenin yanında yazan ad. Onaylı ad o arada değiştiyse bilet kesilmez, kişi yeni adı görüp yeniden basar.
 */
export async function kaydol(adres: EtkinlikAdresi, gorulenAd: string): Promise<string | undefined> {
  const { id } = await girisGerekli(etkinlikYolu(adres));
  const sonuc = await islemler.kaydol(adres, { id, ad: gorulenAd });
  if (sonuc === "yok") notFound();
  refresh();
  // Sayfa yenilenene kadar yeniden yer açılmış olabilir, o zaman düğme durur ve üstünde bu yazar.
  if (sonuc === "dolu") return "Kontenjan doldu.";
  if (sonuc === "ad") return "Adın değişmiş, kontrol edip yeniden Kaydol'a bas.";
}

// Aşağıdakiler onay penceresinden çağrılır. İşlem yapılmadıysa nedenini döner, pencere onu gösterir.
// refresh() o durumda da çağrılır: pencere kapanınca arkadaki sayfa günceldir.

const DEGISTI = "Bu etkinlik başka yerde değiştirilmiş. Pencereyi kapat, güncel haline bak, sonra yeniden dene.";

export async function taslakYayinla(id: string, surum: number): Promise<string | undefined> {
  const { kisiId } = await etkinlikYetkilisiGerekli(id);
  const sonuc = await islemler.taslakYayinla(id, kisiId, surum);
  if (sonuc === "yok") notFound();
  refresh();
  if (sonuc === "gecmis") return "Başlangıcı geçmişte olan etkinlik yayınlanamaz. Önce tarihini düzelt.";
  if (sonuc === "degisti") return DEGISTI;
}

export async function etkinlikIptal(id: string, surum: number): Promise<string | undefined> {
  const { kisiId } = await etkinlikYetkilisiGerekli(id);
  const sonuc = await islemler.etkinlikIptal(id, kisiId, surum);
  if (sonuc === "yok") notFound();
  refresh();
  if (sonuc === "bitti") return "Etkinlik bitti, artık iptal edilemez.";
  if (sonuc === "iptal") return "Bu etkinlik zaten iptal edilmiş.";
  if (sonuc === "degisti") return DEGISTI;
}

export async function linkYenile(id: string, surum: number): Promise<string | undefined> {
  const { kisiId } = await etkinlikYetkilisiGerekli(id);
  const sonuc = await islemler.linkYenile(id, kisiId, surum);
  if (sonuc === "yok") notFound();
  refresh();
  if (sonuc === "bitti") return "Etkinlik bitti, linki artık yenilenemez.";
  if (sonuc === "iptal") return "Bu etkinlik iptal edildi, linki artık yenilenemez.";
  if (sonuc === "degisti") return DEGISTI;
}

export async function taslakSil(id: string): Promise<string | undefined> {
  const { kisiId } = await etkinlikYetkilisiGerekli(id);
  const sonuc = await islemler.taslakSil(id, kisiId);
  if (sonuc === "yok") notFound();
  refresh();
  if (sonuc === "yayinlanmis") return "Bu etkinlik yayınlanmış, silinemez.";
}

/** "Bilet okut" sayfasının sayacı. Bilet okutmaz, onu /api/okut yapar. */
export async function okutmaSayaci(id: string): Promise<Sayac> {
  const { girdi, kayitli } = (await etkinlikYetkilisiGerekli(id)).etkinlik;
  return { girdi, kayitli };
}

/** Okutması kapalı açılan sayfayı yeniler, okutma bu arada açılmış olabilir. */
export async function kapaliOkutmayiTazele(id: string): Promise<void> {
  await etkinlikYetkilisiGerekli(id);
  refresh();
}
