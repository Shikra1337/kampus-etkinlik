// Geliştirme veritabanında migration çalıştırır. Yayın migration'ı burada çalışmaz.
import { veritabaniAdi } from "../db/adres.ts";
import { migrationCalistir } from "../db/migration.ts";

try {
  const adres = process.env.DATABASE_URL;
  if (!adres) throw new Error(".env.local içinde DATABASE_URL yok.");
  if (!veritabaniAdi(adres).endsWith("_dev")) {
    throw new Error("Durdu: DATABASE_URL veritabanının adı _dev ile bitmiyor.");
  }
  await migrationCalistir(adres);
  console.log("Geliştirme veritabanında migration çalıştı.");
} catch (hata) {
  console.error((hata as Error).message);
  process.exit(1);
}
