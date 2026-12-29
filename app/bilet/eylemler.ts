"use server";

// Buradaki her işlem dışarıdan doğrudan çağrılabilir, bu yüzden ilk satırı giriş kontrolüdür.
// Biletin kişiye ait olduğunu işlemler kendi içinde, veritabanından kontrol eder.
import { refresh } from "next/cache";
import { notFound } from "next/navigation";
import * as islemler from "../../bilet/islemler.ts";
import { girisGerekli } from "../../giris/oturum.ts";
import { ENGEL } from "./durum.ts";

const sahibi = (biletId: string) => girisGerekli(`/bilet/${encodeURIComponent(biletId)}`);

/** İşlem yapılmadıysa nedenini verir. refresh() o durumda da çağrılır: pencerenin arkasındaki sayfa güncellenir. */
function sonucYaz(sonuc: Awaited<ReturnType<typeof islemler.kaydiIptalEt>>): string | undefined {
  if (sonuc === "yok") notFound();
  refresh();
  if (sonuc !== "tamam") return ENGEL[sonuc];
}

export async function kaydiIptalEt(biletId: string): Promise<string | undefined> {
  const { id } = await sahibi(biletId);
  return sonucYaz(await islemler.kaydiIptalEt(biletId, id));
}

export async function koduYenile(biletId: string): Promise<string | undefined> {
  const { id } = await sahibi(biletId);
  return sonucYaz(await islemler.koduYenile(biletId, id));
}

/** Bilet, ekrandaki halinden (`iz`) farklıysa sayfayı yeniler. Aynıysa ekrana hiç dokunulmaz. */
export async function biletiTazele(biletId: string, iz: string): Promise<void> {
  const { id } = await sahibi(biletId);
  if (islemler.biletIzi(await islemler.biletiGetir(biletId, id)) !== iz) refresh();
}
