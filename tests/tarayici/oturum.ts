import { test as temel } from "@playwright/test";
import { testAyari, testGirisi } from "../test-girisi.ts";

/** Test oturumu açabilen `test`. Açılan hesaplar sonunda silinir. */
export const test = temel.extend<object, { t: Awaited<ReturnType<typeof testGirisi>> }>({
  t: [
    async ({}, kullan) => {
      const t = await testGirisi(testAyari(process.env.TEST_GIRIS_ANAHTARI));
      await kullan(t);
      await t.kapat();
    },
    { scope: "worker" },
  ],
});
