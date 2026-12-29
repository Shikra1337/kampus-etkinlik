import { expect, test, vi } from "vitest";
import { girisAyari, girisDerlemeDenetimi, girisSorunlari } from "../giris/ayar.ts";

const TAM = {
  BETTER_AUTH_URL: "https://ornek.vercel.app",
  BETTER_AUTH_SECRET: "cokgizlideger".repeat(4),
  GOOGLE_CLIENT_ID: "123-abc.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "GOCSPX-cokgizlideger",
};
const YAYIN = { ...TAM, CONTACT_EMAIL: "iletisim@test.invalid", VERCEL_ENV: "production" };

test("ayarlar tamsa giriş açıktır, biri eksikse kapalıdır", () => {
  expect(girisAyari(TAM)).not.toBeNull();
  for (const ad of Object.keys(TAM)) expect(girisAyari({ ...TAM, [ad]: "" })).toBeNull();
});

test("hata mesajı ayarın adını yazar, değerini yazmaz", () => {
  const sorunlar = girisSorunlari({
    BETTER_AUTH_URL: "cokgizlideger",
    BETTER_AUTH_SECRET: "cokgizlideger",
    GOOGLE_CLIENT_ID: "cokgizlideger",
    GOOGLE_CLIENT_SECRET: "cokgizlideger",
  });
  expect(sorunlar).toHaveLength(4);
  expect(sorunlar.join()).toContain("GOOGLE_CLIENT_SECRET");
  expect(sorunlar.join()).not.toContain("cokgizlideger");
});

test("yayın derlemesi doğru ayarlarla devam eder", async () => {
  const dogruMu = vi.fn().mockResolvedValue(true);
  await expect(girisDerlemeDenetimi(YAYIN, dogruMu)).resolves.toContain("doğru");
  expect(dogruMu).toHaveBeenCalledOnce();
});

test.each([
  ["eksik ayar", { GOOGLE_CLIENT_SECRET: undefined }, true],
  ["http adresi", { BETTER_AUTH_URL: "http://localhost:3000" }, true],
  ["eksik iletişim adresi", { CONTACT_EMAIL: undefined }, true],
  ["Google'ın reddettiği çift", {}, false],
])("yayın derlemesi durur: %s", async (_ad, fark, google) => {
  await expect(girisDerlemeDenetimi({ ...YAYIN, ...fark }, async () => google)).rejects.toThrow();
});

test("bozuk iletişim adresi kabul edilmez, hata mesajı onu yazmaz", async () => {
  for (const CONTACT_EMAIL of ["cokgizlideger", "a@b", "a b@test.invalid", "a@test.invalid?bcc=b"]) {
    const hata = await girisDerlemeDenetimi({ ...YAYIN, CONTACT_EMAIL }, async () => true).catch(String);
    expect(hata).toContain("CONTACT_EMAIL");
    expect(hata).not.toContain(CONTACT_EMAIL);
  }
});

test("önizlemede giriş ayarı bulunursa derleme durur, yoksa giriş kapalıdır", async () => {
  await expect(girisDerlemeDenetimi({ ...TAM, VERCEL_ENV: "preview" })).rejects.toThrow("Production");
  await expect(girisDerlemeDenetimi({ VERCEL_ENV: "preview" })).resolves.toContain("kapalı");
});

const TEST_ADRESI = {
  ...TAM,
  BETTER_AUTH_URL: "https://ornek-git-test.vercel.app",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "test",
  VERCEL_BRANCH_URL: "ornek-git-test.vercel.app",
};

test("önizlemelerden yalnızca test branch'inde giriş açıktır", async () => {
  const dogruMu = vi.fn().mockResolvedValue(true);
  await expect(girisDerlemeDenetimi(TEST_ADRESI, dogruMu)).resolves.toContain("test adresinin");
  expect(dogruMu).toHaveBeenCalledOnce();
  for (const VERCEL_GIT_COMMIT_REF of ["adim-4.2", "test-2", "Test", "", undefined]) {
    await expect(girisDerlemeDenetimi({ ...TEST_ADRESI, VERCEL_GIT_COMMIT_REF }, dogruMu)).rejects.toThrow("Fazla olan");
  }
});

test.each([
  ["eksik ayar", { BETTER_AUTH_SECRET: undefined }, true],
  ["yayının adresi", { BETTER_AUTH_URL: "https://ornek.vercel.app" }, true],
  ["Vercel'in branch adresini vermemesi", { VERCEL_BRANCH_URL: undefined }, true],
  ["Google'ın reddettiği çift", {}, false],
])("test adresinin derlemesi durur: %s", async (_ad, fark, google) => {
  const hata = await girisDerlemeDenetimi({ ...TEST_ADRESI, ...fark }, async () => google).catch(String);
  expect(hata).toContain("Error");
  expect(hata).not.toContain("cokgizlideger");
});

test("önizlemelerin hiçbir sayfası arama motoruna girmez, yayının sayfaları girebilir", async () => {
  for (const [ortam, beklenen] of [["preview", true], ["production", false]] as const) {
    vi.stubEnv("VERCEL_ENV", ortam);
    vi.resetModules();
    const { default: ayar } = await import("../next.config.ts");
    const hepsi = (await ayar.headers!()).filter(({ source }) => source === "/:yol*").flatMap(({ headers }) => headers);
    expect(hepsi.some(({ key, value }) => key === "X-Robots-Tag" && value === "noindex"), ortam).toBe(beklenen);
  }
  vi.unstubAllEnvs();
});
