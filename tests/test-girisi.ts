import { randomBytes, randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { testUtils, type TestHelpers } from "better-auth/plugins";
import { eq, inArray, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { testAdresi } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";
import * as schema from "../db/schema.ts";
import type { GirisAyari } from "../giris/ayar.ts";
import { girisSecenekleri } from "../giris/kur.ts";

type Ortam = Record<string, string | undefined>;

export const TEST_SITESI = "http://localhost:3100";
export const TEST_ILETISIM = "iletisim@test.invalid";

/** Google'a ait olmayan, yalnızca biçimi doğru değerler. Anahtar her test çalışmasında rastgeledir. */
export function testAyari(anahtar = randomBytes(32).toString("hex"), adres = TEST_SITESI): GirisAyari {
  return {
    adres,
    anahtar,
    googleId: "test.apps.googleusercontent.com",
    googleGizli: "GOCSPX-test",
  };
}

/**
 * Google'a girmeden oturum açar: test veritabanına kullanıcı ve oturum yazar, çerezi imzalar.
 * Veritabanının adı _test ile bitmiyorsa hiçbir şey yapmadan hata verir.
 */
export async function testGirisi(ayar: GirisAyari, ortam: Ortam = process.env) {
  const adres = testAdresi({ TEST_DATABASE_URL: ortam.TEST_DATABASE_URL });
  const havuz = havuzAc(adres, { max: 5 });
  const db = drizzle({ client: havuz, schema });
  const giris = betterAuth({ ...girisSecenekleri(ayar, db), plugins: [testUtils()] });
  const { test } = (await giris.$context) as unknown as { test: TestHelpers };
  const kisiler: string[] = [];
  const kulupEki = randomBytes(6).toString("hex");

  return {
    db,
    giris,
    /** Bu çalışmaya özel kulüp adı. Bu adlarla açılan kulüpler sonunda silinir. */
    kulupAdi: (ad: string) => `${ad} ${kulupEki}`,
    /** `onayli: false` ilk kez giren ya da ad onayı gelmeden önce girmiş hesaptır. */
    async oturumAc(ad = "Test Kişisi", { onayli = true, yonetici = false } = {}) {
      const eposta = `${randomUUID()}@test.invalid`;
      const kisi = await test.saveUser(test.createUser({ name: ad, email: eposta }));
      kisiler.push(kisi.id);
      if (onayli) {
        await db.update(schema.user).set({ confirmedName: ad }).where(eq(schema.user.id, kisi.id));
      }
      if (yonetici) await this.yoneticiYap(kisi.id);
      const { cookies, headers } = await test.login({ userId: kisi.id });
      return { id: kisi.id, ad, eposta, cerezler: cookies, basliklar: headers };
    },
    /** Oturumu olmayan, adı onaylı hesaplar. Tek sorguda açılır, kalabalık gereken testler içindir. */
    async kisilerAc(sayi: number) {
      const yeniler = Array.from({ length: sayi }, (_, i) => {
        const id = randomUUID();
        return { id, name: `Kişi ${i + 1}`, confirmedName: `Kişi ${i + 1}`, email: `${id}@test.invalid` };
      });
      await db.insert(schema.user).values(yeniler);
      kisiler.push(...yeniler.map(({ id }) => id));
      return yeniler.map(({ id, confirmedName }) => ({ id, ad: confirmedName }));
    },
    async yoneticiYap(id: string, isAdmin = true) {
      await db.update(schema.user).set({ isAdmin }).where(eq(schema.user.id, id));
    },
    async kapat() {
      const kulupler = like(schema.club.nameKey, `%${kulupEki}%`);
      const kimlikler = db.select({ id: schema.club.id }).from(schema.club).where(kulupler);
      const etkinlikler = db.select({ id: schema.event.id }).from(schema.event).where(inArray(schema.event.clubId, kimlikler));
      await db.delete(schema.ticket).where(inArray(schema.ticket.eventId, etkinlikler));
      await db.delete(schema.event).where(inArray(schema.event.clubId, kimlikler));
      await db.delete(schema.club).where(kulupler);
      if (kisiler.length > 0) await db.delete(schema.user).where(inArray(schema.user.id, kisiler));
      await havuz.end();
    },
  };
}

/** Testlerin açtığı sitenin göreceği ayarlar. Veritabanı her zaman verilen test adresidir. */
export function siteOrtami(ayar: GirisAyari, veritabani: string) {
  return {
    DATABASE_URL: veritabani,
    TEST_DATABASE_URL: veritabani,
    BETTER_AUTH_URL: ayar.adres,
    BETTER_AUTH_SECRET: ayar.anahtar,
    GOOGLE_CLIENT_ID: ayar.googleId,
    GOOGLE_CLIENT_SECRET: ayar.googleGizli,
    CONTACT_EMAIL: TEST_ILETISIM,
  };
}
