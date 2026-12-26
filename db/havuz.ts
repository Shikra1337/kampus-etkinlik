import { Pool } from "@neondatabase/serverless";
import { parcala } from "./adres.ts";

/**
 * Bütün bağlantılar buradan açılır. Sürücü, yakalanmayan bir hatada bağlantı ayarlarını
 * olduğu gibi yazdırır. Bu yüzden adres tek parça verilmez, şifre yazdırılamaz yapılır
 * ve boştaki bağlantının hatası dinlenir (dinlenmezse program da kapanır).
 */
export function havuzAc(adres: string, ayar: { max?: number } = {}): Pool {
  const ayarlar = { ...parcala(adres), ...ayar, connectionTimeoutMillis: 15_000 };
  Object.defineProperty(ayarlar, "password", { enumerable: false });
  const havuz = new Pool(ayarlar);
  havuz.on("error", () => console.error("Boştaki veritabanı bağlantısı kapandı."));
  return havuz;
}
