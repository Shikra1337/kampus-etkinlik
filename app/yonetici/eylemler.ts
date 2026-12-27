"use server";

// Buradaki her işlem dışarıdan doğrudan çağrılabilir, bu yüzden ilk satırı yoneticiGerekli()'dir.
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { epostaDuzelt } from "../../giris/eposta.ts";
import { yoneticiGerekli } from "../../giris/oturum.ts";
import * as islemler from "../../kulup/islemler.ts";
import { kulupKontrol } from "../../kulup/kurallar.ts";

const AYNI_AD = "Bu adla bir kulüp zaten var.";

export type KulupDurumu = { hata?: string; kaydedildi?: boolean };
export type YetkiliDurumu = { hata?: string; sonuc?: string; eposta?: string };

export async function kulupEkle(_onceki: KulupDurumu, form: FormData): Promise<KulupDurumu> {
  await yoneticiGerekli();
  const kontrol = kulupKontrol(form);
  if ("hata" in kontrol) return kontrol;
  const id = await islemler.kulupEkle(kontrol.bilgi);
  if (!id) return { hata: AYNI_AD };
  refresh();
  redirect(`/yonetici/kulup/${id}`);
}

export async function kulupDuzelt(id: string, _onceki: KulupDurumu, form: FormData): Promise<KulupDurumu> {
  await yoneticiGerekli();
  const kontrol = kulupKontrol(form);
  if ("hata" in kontrol) return kontrol;
  const sonuc = await islemler.kulupDuzelt(id, kontrol.bilgi);
  if (sonuc === "yok") notFound();
  if (sonuc === "ayni-ad") return { hata: AYNI_AD };
  refresh();
  return { kaydedildi: true };
}

export async function yetkiliAta(kulupId: string, _onceki: YetkiliDurumu, form: FormData): Promise<YetkiliDurumu> {
  await yoneticiGerekli();
  const yazilan = form.get("eposta");
  const geri = { eposta: typeof yazilan === "string" ? yazilan : "" };
  const eposta = epostaDuzelt(yazilan);
  if (!eposta) return { ...geri, hata: "Geçerli bir e-posta yaz." };
  if (!(await islemler.kulupGetir(kulupId))) notFound();

  const kisi = await islemler.yetkiliAta(kulupId, eposta);
  if (!kisi) {
    return {
      ...geri,
      hata: `${eposta} siteye hiç giriş yapmamış. Önce bir kez Google ile giriş yapmalı, sonra yeniden dene.`,
    };
  }
  refresh();
  return { sonuc: kisi.yeni ? `${kisi.ad} artık yetkili.` : `${kisi.ad} zaten bu kulübün yetkilisi.` };
}

export async function yetkiKaldir(kulupId: string, kisiId: string): Promise<void> {
  await yoneticiGerekli();
  await islemler.yetkiKaldir(kulupId, kisiId);
  refresh();
}
