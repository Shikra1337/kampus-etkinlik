import { expect, test as temel } from "@playwright/test";
import { like } from "drizzle-orm";
import { verification } from "../../db/schema.ts";
import { TEST_ILETISIM, testAyari, testGirisi } from "../test-girisi.ts";

const test = temel.extend<object, { t: Awaited<ReturnType<typeof testGirisi>> }>({
  t: [
    async ({}, kullan) => {
      const t = await testGirisi(testAyari(process.env.TEST_GIRIS_ANAHTARI));
      await kullan(t);
      await t.kapat();
    },
    { scope: "worker" },
  ],
});

test("girişsiz kişi korumalı sayfadan girişe yönlendirilir", async ({ page }) => {
  await page.goto("/profil");
  await expect(page).toHaveURL("/giris?donus=%2Fprofil");
  await expect(page.getByText("yalnızca adın, e-postan ve profil fotoğrafın")).toBeVisible();
});

test("giriş yapan kişi profilini görür, çıkınca oturumu biter", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  await context.addCookies(kisi.cerezler);

  await page.goto("/");
  await page.getByRole("link", { name: "Ayşe Yılmaz" }).click();
  await expect(page).toHaveURL("/profil");
  await expect(page.getByText(kisi.eposta)).toBeVisible();

  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page.getByRole("link", { name: "Giriş yap" })).toBeVisible();

  // Çerez geri konsa bile oturum veritabanından silinmiştir.
  await context.addCookies(kisi.cerezler);
  await page.goto("/profil");
  await expect(page).toHaveURL(/\/giris/);
});

test("girişten sonra site içi adrese dönülür, dış adres ana sayfaya döner", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc()).cerezler);

  await page.goto("/giris?donus=/profil");
  await expect(page).toHaveURL("/profil");

  for (const dis of ["https://evil.example", "//evil.example", "/\\evil.example"]) {
    await page.goto(`/giris?donus=${encodeURIComponent(dis)}`);
    await expect(page).toHaveURL("/");
  }
});

for (const [istenen, saklanan] of [
  ["/profil", "/profil"],
  ["https://evil.example", "/"],
]) {
  test(`Google düğmesi yalnızca izin verilen bilgileri ister, dönüş: ${istenen}`, async ({ page, t }) => {
    // Google'a gerçekten gidilmez.
    await page.route("https://accounts.google.com/**", (yol) => yol.fulfill({ body: "Google" }));
    await page.goto("/giris");
    // Gizli alan elle değiştirilse de sunucu yeniden kontrol eder.
    await page.locator("input[name=donus]").evaluate((alan, deger) => {
      (alan as HTMLInputElement).value = deger;
    }, istenen);
    await page.getByRole("button", { name: "Google ile giriş yap" }).click();
    await page.waitForURL("https://accounts.google.com/**");

    const google = new URL(page.url()).searchParams;
    expect(google.get("scope")!.split(" ").sort()).toEqual(["email", "openid", "profile"]);
    expect(google.get("redirect_uri")).toBe("http://localhost:3100/api/auth/callback/google");

    const kosul = like(verification.identifier, `%${google.get("state")}%`);
    const [kayit] = await t.db.select().from(verification).where(kosul);
    expect(JSON.parse(kayit.value).callbackURL).toBe(saklanan);
    await t.db.delete(verification).where(kosul);
  });
}

test("Google dışında giriş yolu yoktur", async ({ page, request }) => {
  await page.goto("/giris");
  await expect(page.getByRole("button")).toHaveCount(1);
  await expect(page.locator("input:not([type=hidden])")).toHaveCount(0);

  const data = { email: "a@test.invalid", password: "uzun-bir-sifre", name: "A" };
  for (const yol of ["sign-in/email", "sign-up/email", "update-user", "get-session"]) {
    expect((await request.post(`/api/auth/${yol}`, { data })).status(), yol).toBe(404);
  }
});

test("gizlilik sayfası iletişim adresini CONTACT_EMAIL ayarından gösterir", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Gizlilik" }).click();
  await expect(page.getByRole("link", { name: TEST_ILETISIM })).toHaveAttribute(
    "href",
    `mailto:${TEST_ILETISIM}`,
  );
});

test("Google'dan hatayla dönünce sayfa bunu söyler", async ({ page }) => {
  const yanit = await page.goto("/api/auth/callback/google?error=access_denied&state=uydurma");
  const ozet = `${yanit!.status()} ${(await yanit!.text()).slice(0, 500)}`;
  expect(new URL(page.url()).pathname, ozet).toBe("/giris");
  await expect(page.getByText("Giriş tamamlanamadı")).toBeVisible();
});
