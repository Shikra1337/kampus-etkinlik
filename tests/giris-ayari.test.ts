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
