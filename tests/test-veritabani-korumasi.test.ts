import { spawnSync } from "node:child_process";
import { inspect } from "node:util";
import { describe, expect, test } from "vitest";
import { ayniVeritabani, guvenliHata, testAdresi } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";

const GELISTIRME = "postgresql://u:gizli@ep-a.eu-central-1.aws.neon.tech/kampus_dev";
const TEST = "postgresql://u:gizli@ep-b.eu-central-1.aws.neon.tech/kampus_test";

const KOMUTLAR = {
  vitest: ["node_modules/vitest/vitest.mjs", "run", "tests/ana-sayfa.test.tsx"],
  playwright: ["node_modules/@playwright/test/cli.js", "test"],
};

describe.each(Object.entries(KOMUTLAR))("%s", (_komut, komut) => {
  test.each([
    ["adres yoksa", { TEST_DATABASE_URL: "" }, "tanımlı değil"],
    ["ad _test ile bitmiyorsa", { TEST_DATABASE_URL: GELISTIRME }, "_test ile bitmiyor"],
    ["geliştirme ile aynıysa", { TEST_DATABASE_URL: TEST, DATABASE_URL: TEST }, "aynı"],
  ])("%s hiçbir test başlamaz", (_ad, ortam, mesaj) => {
    const sonuc = spawnSync(process.execPath, komut, {
      env: { ...process.env, ...ortam },
      encoding: "utf8",
    });
    const cikti = sonuc.stdout + sonuc.stderr;

    expect(sonuc.status).not.toBe(0);
    expect(cikti).toContain(mesaj);
    expect(cikti).not.toContain("gizli");
    expect(cikti).not.toMatch(/\d+ passed|Running \d+ test/);
  });
});

test("doğru test adresi kabul edilir", () => {
  expect(testAdresi({ TEST_DATABASE_URL: TEST, DATABASE_URL: GELISTIRME })).toBe(TEST);
});

test("havuzlu ve doğrudan adres aynı veritabanı sayılır", () => {
  expect(ayniVeritabani(TEST, TEST.replace("ep-b.", "ep-b-pooler."))).toBe(true);
});

test("hata mesajı adresin parçalarını göstermez", () => {
  const hata = new Error("sorgu", { cause: new Error(`${TEST} ep-b.eu-central-1.aws.neon.tech`) });
  const metin = guvenliHata(hata, TEST);

  expect(metin).not.toContain("gizli");
  expect(metin).not.toContain("ep-b");
});

test("bağlantı havuzu yazdırılınca şifre görünmez", () => {
  expect(inspect(havuzAc(TEST), { depth: null })).not.toContain("gizli");
});
