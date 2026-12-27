import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { guvenliHata, veritabaniAdi } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";
import { user } from "../db/schema.ts";
import { adDuzelt } from "./ad.ts";
import { epostaDuzelt } from "./eposta.ts";

/** Komutun soruları ve yazıları. Terminal kısmı scripts/yonetici.ts dosyasındadır. */
export type Terminal = {
  sor: (soru: string) => Promise<string>;
  /** Yazılanı ekranda göstermeden sorar. */
  gizliSor: (soru: string) => Promise<string>;
  yaz: (metin: string) => void;
};

/** Veritabanının ne olduğunu adının sonundan anlar. Tanımadığı veritabanında çalışmaz. */
export function veritabaniTuru(adres: string): string {
  const ad = veritabaniAdi(adres);
  if (ad.endsWith("_prod")) return "YAYIN";
  if (ad.endsWith("_dev")) return "GELİŞTİRME";
  if (ad.endsWith("_test")) return "TEST";
  throw new Error("Durdu: veritabanının adı _dev, _prod ya da _test ile bitmiyor.");
}

/** Kişiyi yönetici yapar, zaten yöneticiyse yöneticiliğini geri alır. Değişiklik yaptıysa true döner. */
export async function yoneticiKomutu({ sor, gizliSor, yaz }: Terminal): Promise<boolean> {
  // .env.local'den kopyalanan değerin çevresinde tırnak olabilir.
  const adres = (await gizliSor("Veritabanı bağlantısını yapıştır (ekranda görünmez): "))
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2");
  const tur = veritabaniTuru(adres);
  yaz(`Veritabanı: ${tur}`);

  const eposta = epostaDuzelt(await sor("Kişinin e-postası: "));
  if (!eposta) throw new Error("Bu bir e-posta adresi değil.");

  const havuz = havuzAc(adres, { max: 1 });
  try {
    const db = drizzle({ client: havuz });
    const [kisi] = await db.select().from(user).where(eq(user.email, eposta));
    if (!kisi) {
      yaz(`${eposta} bu veritabanında yok. Önce o siteye bir kez Google ile giriş yapmalı.`);
      return false;
    }

    const yeni = !kisi.isAdmin;
    yaz(`Kişi: ${adDuzelt(kisi.confirmedName ?? kisi.name)} (${eposta}), şu an ${kisi.isAdmin ? "yönetici" : "yönetici değil"}.`);
    const onay = await sor(
      `${tur} veritabanında ${yeni ? "YÖNETİCİ YAPILACAK" : "YÖNETİCİLİĞİ GERİ ALINACAK"}. Onaylıyorsan evet yaz: `,
    );
    if (onay.trim().toLocaleLowerCase("tr") !== "evet") {
      yaz("Vazgeçildi, hiçbir şey değişmedi.");
      return false;
    }

    // Onay beklerken durum değiştiyse, onaylanan şey artık geçerli değildir.
    const degisen = await db
      .update(user)
      .set({ isAdmin: yeni })
      .where(and(eq(user.id, kisi.id), eq(user.isAdmin, kisi.isAdmin)))
      .returning({ id: user.id });
    if (degisen.length === 0) throw new Error("Bu sırada kişinin durumu değişti, komutu yeniden çalıştır.");
    yaz(yeni ? "Tamam: artık yönetici." : "Tamam: artık yönetici değil.");
    return true;
  } catch (hata) {
    // 42703: is_admin alanı yok.
    if (hata instanceof Error && (hata.cause as { code?: string } | undefined)?.code === "42703") {
      throw new Error("Bu veritabanında yöneticilik alanı henüz yok. Önce migration çalışmalı.");
    }
    throw new Error(guvenliHata(hata, adres));
  } finally {
    await havuz.end();
  }
}
