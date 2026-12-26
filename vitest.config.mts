import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { testAdresi } from "./db/adres.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Uygun bir test veritabanı yoksa burada hata çıkar ve hiçbir test başlamaz.
const adres = testAdresi(process.env);

export default defineConfig({
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    globalSetup: "./tests/hazirlik.ts",
    testTimeout: 30_000,
    // Uygulama kodu testte de DATABASE_URL okur, ama yalnızca test veritabanını görür.
    env: { DATABASE_URL: adres, TEST_DATABASE_URL: adres },
  },
});
