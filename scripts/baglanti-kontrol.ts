// .env.local içindeki adresleri değerlerini yazmadan kontrol eder.
import type { Pool } from "@neondatabase/serverless";
import { ayniVeritabani, guvenliHata, veritabaniAdi } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";

async function kontrol(ad: string, ek: string): Promise<boolean> {
  const adres = process.env[ad];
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

const sonuclar = await Promise.all([
  kontrol("DATABASE_URL", "_dev"),
  kontrol("TEST_DATABASE_URL", "_test"),
]);
const { DATABASE_URL: gelistirme, TEST_DATABASE_URL: test } = process.env;
if (sonuclar.every(Boolean) && ayniVeritabani(gelistirme!, test!)) {
  console.log("HATA   İki adres aynı veritabanını gösteriyor");
  sonuclar.push(false);
}
process.exitCode = sonuclar.every(Boolean) ? 0 : 1;
