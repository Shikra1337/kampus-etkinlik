// Adresleri değerlerini yazmadan kontrol eder.
// Normalde .env.local'e bakar. "prod" ile çağrılınca yayın adresini girdiden okur:
// değer dosyaya ya da komut geçmişine yazılmaz.
import { readFileSync } from "node:fs";
import type { Pool } from "@neondatabase/serverless";
import { ayniVeritabani, guvenliHata, veritabaniAdi } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";

async function kontrol(ad: string, ek: string, adres = process.env[ad]): Promise<boolean> {
  if (!adres) {
    console.log(`YOK    ${ad}: tanımlı değil`);
    return false;
  }
  let havuz: Pool | undefined;
  try {
    if (!veritabaniAdi(adres).endsWith(ek)) throw new Error(`veritabanı adı ${ek} ile bitmiyor`);
    if (!new URL(adres).hostname.includes(".eu-central-1.")) throw new Error("bölge Frankfurt değil");
    havuz = havuzAc(adres, { max: 1 });
    await havuz.query("select 1");
    console.log(`TAMAM  ${ad}: ${ek} veritabanı, Frankfurt, bağlandı`);
    return true;
  } catch (hata) {
    console.log(`HATA   ${ad}: ${guvenliHata(hata, adres)}`);
    return false;
  } finally {
    await havuz?.end();
  }
}

async function dosyayiKontrolEt(): Promise<boolean> {
  const sonuclar = await Promise.all([
    kontrol("DATABASE_URL", "_dev"),
    kontrol("TEST_DATABASE_URL", "_test"),
  ]);
  if (!sonuclar.every(Boolean)) return false;
  if (ayniVeritabani(process.env.DATABASE_URL!, process.env.TEST_DATABASE_URL!)) {
    console.log("HATA   İki adres aynı veritabanını gösteriyor");
    return false;
  }
  return true;
}

const tamam =
  process.argv[2] === "prod"
    ? await kontrol("Yayın adresi", "_prod", readFileSync(0, "utf8").trim())
    : await dosyayiKontrolEt();
process.exitCode = tamam ? 0 : 1;
