"use server";

// Buradaki her işlem dışarıdan doğrudan çağrılabilir, bu yüzden ilk satırı yetki kontrolüdür.
// Kaydeden ve silen işlemler yetkiyi, etkinliği kilitledikten sonra bir kez daha kontrol eder.
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import * as islemler from "../../etkinlik/islemler.ts";
import { etkinlikKontrol, type EtkinlikHatalari } from "../../etkinlik/kurallar.ts";
import { kulupYetkilisiGerekli, taslakYetkilisiGerekli } from "../../kulup/yetki.ts";

/** `hatalar` kutuların altında, `hata` düğmenin üstünde görünür. */
export type EtkinlikDurumu = { hatalar?: EtkinlikHatalari; hata?: string };

export async function taslakEkle(kulupId: string, _onceki: EtkinlikDurumu, form: FormData): Promise<EtkinlikDurumu> {
  const { kisiId } = await kulupYetkilisiGerekli(kulupId);
  const kontrol = etkinlikKontrol(form);
  if ("hatalar" in kontrol) return kontrol;
  const id = await islemler.taslakEkle(kulupId, kisiId, kontrol.bilgi);
  if (!id) notFound();
  refresh();
  redirect(`/etkinlik/${id}`);
}

/** `surum`: formun dayandığı sürüm. */
export async function taslakDuzelt(
  id: string,
  surum: number,
  _onceki: EtkinlikDurumu,
  form: FormData,
): Promise<EtkinlikDurumu> {
  const { kisiId } = await taslakYetkilisiGerekli(id);
  const kontrol = etkinlikKontrol(form);
  if ("hatalar" in kontrol) return kontrol;
  const sonuc = await islemler.taslakDuzelt(id, kisiId, surum, kontrol.bilgi);
  if (sonuc === "yok") notFound();
  if (sonuc === "degisti") {
    return {
      hata: "Bu taslak başka yerde değiştirilmiş, o yüzden kaydedilmedi. Yazdıkların burada duruyor. Saklamak istediğini kopyala, sonra sayfayı yenileyip güncel halini düzenle.",
    };
  }
  refresh();
  redirect(`/etkinlik/${id}`);
}

export async function taslakSil(id: string): Promise<void> {
  const { kisiId } = await taslakYetkilisiGerekli(id);
  if (!(await islemler.taslakSil(id, kisiId))) notFound();
  refresh();
}
