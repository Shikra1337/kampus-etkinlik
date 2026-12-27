import { test as temel } from "@playwright/test";
import { testAyari, testGirisi } from "../test-girisi.ts";

type T = Awaited<ReturnType<typeof testGirisi>>;
let sira = 0;

/** Test oturumu açabilen `test`. Açılan hesaplar sonunda silinir. */
export const test = temel.extend<{ t: T }, { isciGirisi: T }>({
  // Veritabanı bağlantısı pahalıdır, aynı işçideki testler paylaşır.
  isciGirisi: [
    async ({}, kullan) => {
      const t = await testGirisi(testAyari(process.env.TEST_GIRIS_ANAHTARI));
      await kullan(t);
      await t.kapat();
    },
    { scope: "worker" },
  ],
  // Kulüpler işçi kapanınca silinir. Numara olmazsa aynı adı kullanan iki test birbirine takılır.
  t: async ({ isciGirisi }, kullan) => {
    const no = ++sira;
    await kullan({ ...isciGirisi, kulupAdi: (ad) => isciGirisi.kulupAdi(`${ad} ${no}`) });
  },
});
