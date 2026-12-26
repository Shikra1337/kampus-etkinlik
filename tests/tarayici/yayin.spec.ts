import { expect, test } from "@playwright/test";
import { testAyari, testGirisi } from "../test-girisi.ts";

// Merge'den sonra elle çalıştırılır: YAYIN_ADRESI=https://… npm run test:tarayici -- yayin
const yayin = process.env.YAYIN_ADRESI;

test("test çerezi yayındaki sitede giriş sayfasına yönlendirilir", async ({ page, context }) => {
  test.skip(!yayin, "YAYIN_ADRESI verilmedi");
  // Çerez adı https sitesine göre seçilsin diye oturum yayının adresiyle açılır, ama test veritabanında.
  const t = await testGirisi(testAyari(process.env.TEST_GIRIS_ANAHTARI, yayin));
  try {
    const [cerez] = (await t.oturumAc()).cerezler;
    await context.addCookies([cerez]);
    const yanit = await page.goto(`${yayin}/profil`);
    expect((await yanit!.request().allHeaders()).cookie).toContain(cerez.value);
    await expect(page).toHaveURL(`${yayin}/giris?donus=%2Fprofil`);
  } finally {
    await t.kapat();
  }
});
