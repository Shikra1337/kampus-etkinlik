import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { dogrudanAdres, guvenliHata, veritabaniAdi } from "./adres.ts";
import { havuzAc } from "./havuz.ts";

type Ortam = Record<string, string | undefined>;

export const migrationKlasoru = fileURLToPath(new URL("../drizzle", import.meta.url));

export async function migrationCalistir(adres: string): Promise<void> {
  const havuz = havuzAc(dogrudanAdres(adres), { max: 1 });
  try {
    await migrate(drizzle({ client: havuz }), { migrationsFolder: migrationKlasoru });
  } catch (hata) {
    throw new Error(`Migration başarısız: ${guvenliHata(hata, adres)}`);
  } finally {
    await havuz.end();
  }
}

/**
 * Vercel derlemesinden önce çalışır. Migration yalnızca Production'da çalışır.
 * Yanlış ortama girilen adres derlemeyi durdurur, eski site yayında kalır.
 */
export async function derlemeOncesi(ortam: Ortam, calistir = migrationCalistir): Promise<string> {
  const yayin = ortam.VERCEL_ENV === "production";
  const ek = yayin ? "_prod" : "_dev";
  if (!ortam.DATABASE_URL) {
    throw new Error("Bu Vercel ortamında DATABASE_URL tanımlı değil.");
  }
  if (!veritabaniAdi(ortam.DATABASE_URL).endsWith(ek)) {
    throw new Error(`Bu Vercel ortamındaki DATABASE_URL veritabanının adı ${ek} ile bitmeli.`);
  }
  if (!yayin) return "Önizleme derlemesi: migration çalıştırılmadı.";
  await calistir(ortam.DATABASE_URL);
  return "Production derlemesi: migration çalıştı.";
}
