import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { testAdresi } from "./db/adres.ts";
import { TEST_SITESI, siteOrtami, testAyari } from "./tests/test-girisi.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Uygun bir test veritabanı yoksa burada hata çıkar: ne site açılır ne de test başlar.
const adres = testAdresi(process.env);

// Yalnızca bu çalışmaya ait anahtar. Testleri çalıştıran alt süreçler aynı değeri buradan alır.
process.env.TEST_GIRIS_ANAHTARI ??= randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "./tests/tarayici",
  globalSetup: "./tests/hazirlik.ts",
  forbidOnly: !!process.env.CI,
  // Testler çoğunlukla veritabanının cevabını bekler, işlemci boş durur. Playwright kendisi 2 işçi seçerdi.
  workers: process.env.CI ? 4 : undefined,
  reporter: "list",
  // Veritabanı Frankfurt'ta. Yavaş internette bir işlem birkaç saniye sürebilir, hızlı ağda beklenmez.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: { baseURL: TEST_SITESI, ...devices["Pixel 7"] },
  webServer: {
    // GitHub Actions siteyi önceki adımda derler.
    command: `${process.env.CI ? "" : "npm run build && "}npm run start -- -p 3100`,
    url: `${TEST_SITESI}/gizlilik`,
    // Açık bir site varsa kullanılmaz: o site geliştirme veritabanına bağlı olabilir.
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: process.env.CI ? "pipe" : "ignore",
    // Next, burada verilen değerleri .env.local'dekilerle değiştirmez.
    // Saat dilimi bilerek yabancıdır: saatler sunucunun kendi saatinden etkilenmemelidir.
    env: { ...siteOrtami(testAyari(process.env.TEST_GIRIS_ANAHTARI), adres), TZ: "Pacific/Auckland" },
  },
});
