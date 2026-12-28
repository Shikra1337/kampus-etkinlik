"use server";

// Buradaki her işlem dışarıdan doğrudan çağrılabilir, bu yüzden ilk satırı yoneticiGerekli()'dir.
import { refresh } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { etkinlikKaldir as kaldir } from "../../etkinlik/islemler.ts";
import { epostaDuzelt } from "../../giris/eposta.ts";
import { yoneticiGerekli } from "../../giris/oturum.ts";
import * as islemler from "../../kulup/islemler.ts";
import { kulupKontrol, type KayitliKulup } from "../../kulup/kurallar.ts";

const AYNI_AD = "Bu adla bir kulüp zaten var.";
const DEGISTI = "Bu kulüp başka yerde değiştirilmiş. Güncel halini görmek için sayfayı yenile, sonra yeniden düzelt.";

/** `temel`: formun dayandığı hal, yani açılıştaki ya da en son kaydedilen bilgiler. */
export type KulupDurumu = { temel: KayitliKulup; hata?: string; kaydedildi?: boolean };
/** `yetkili`: `sonuc` yazısının anlattığı kişinin e-postası. */
export type YetkiliDurumu = { hata?: string; sonuc?: string; yetkili?: string; eposta?: string };

export async function kulupEkle({ temel }: KulupDurumu, form: FormData): Promise<KulupDurumu> {
  await yoneticiGerekli();
  const kontrol = kulupKontrol(form);
  if ("hata" in kontrol) return { temel, ...kontrol };
  const id = await islemler.kulupEkle(kontrol.bilgi);
  if (!id) return { temel, hata: AYNI_AD };
  refresh();
  redirect(`/yonetici/kulup/${id}`);
}

export async function kulupDuzelt(id: string, { temel }: KulupDurumu, form: FormData): Promise<KulupDurumu> {
  await yoneticiGerekli();
  const kontrol = kulupKontrol(form);
  if ("hata" in kontrol) return { temel, ...kontrol };
  const { ad, sekil = temel.sekil, renk = temel.renk } = kontrol.bilgi;
  const yeni = { ad, sekil, renk };
  const sonuc = await islemler.kulupDuzelt(id, temel, yeni);
  if (sonuc === "yok") notFound();
  if (sonuc === "ayni-ad") return { temel, hata: AYNI_AD };
  if (sonuc === "degisti") return { temel, hata: DEGISTI };
  refresh();
  return { temel: yeni, kaydedildi: true };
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
  return { yetkili: eposta, sonuc: kisi.yeni ? `${kisi.ad} artık yetkili.` : `${kisi.ad} zaten bu kulübün yetkilisi.` };
}

export async function yetkiKaldir(kulupId: string, kisiId: string): Promise<void> {
  await yoneticiGerekli();
  await islemler.yetkiKaldir(kulupId, kisiId);
  refresh();
}

/** Kilitten sonra yöneticilik bir kez daha kontrol edilir (etkinlik/islemler.ts). */
export async function etkinlikKaldir(id: string): Promise<void> {
  const { id: yoneticiId } = await yoneticiGerekli();
  if ((await kaldir(id, yoneticiId)) === "yok") notFound();
  refresh();
  // Etkinliğin sayfası artık açılmaz, geri tuşu da oraya dönmesin.
  redirect("/yonetici", "replace");
}
