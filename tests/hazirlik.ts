import { testAdresi } from "../db/adres.ts";
import { migrationCalistir } from "../db/migration.ts";

/** Testlerden önce test veritabanında migration çalıştırır. */
export default async function hazirlik() {
  await migrationCalistir(testAdresi(process.env));
}
