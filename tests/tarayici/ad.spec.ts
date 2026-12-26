import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { session, user } from "../../db/schema.ts";
import { AD_SINIRI } from "../../giris/ad.ts";
import type { testGirisi } from "../test-girisi.ts";
import { test } from "./oturum.ts";

const kutu = (page: Page) => page.getByRole("textbox", { name: "Ad soyad" });
const dugme = (page: Page, name: string) => page.getByRole("button", { name });

async function onayliAd(t: Awaited<ReturnType<typeof testGirisi>>, id: string) {
  const [kisi] = await t.db.select({ ad: user.confirmedName }).from(user).where(eq(user.id, id));
  return kisi.ad;
}

test("ad onaylanmadan devam edilemez, boş ve çok uzun ad reddedilir", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz", { onayli: false });
  await context.addCookies(kisi.cerezler);

  await page.goto("/profil");
  await expect(page).toHaveURL("/ad-onayi?donus=%2Fprofil");
  await expect(page.getByText("Kapıda kimliğinle karşılaştırılabilir")).toBeVisible();

  for (const [yazilan, hata] of [
    ["", "Adını ve soyadını yaz."],
    ["   ", "Adını ve soyadını yaz."],
    ["ş".repeat(AD_SINIRI + 1), `Ad en fazla ${AD_SINIRI} karakter olabilir.`],
  ]) {
    await page.goto("/ad-onayi?donus=/profil"); // Önceki denemenin hatası ekranda kalmasın.
    await kutu(page).fill(yazilan);
    await dugme(page, "Onayla").click();
    await expect(page.getByText(hata)).toBeVisible();
    await expect(kutu(page)).toHaveValue(yazilan);
  }
  expect(await onayliAd(t, kisi.id)).toBeNull();

  await page.goto("/profil");
  await expect(page).toHaveURL("/ad-onayi?donus=%2Fprofil");
});

test("kutu Google'daki adla dolu gelir, onaydan sonra dönüş adresine gidilir", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("  Şükrü Çağrı Iğdırlı ", { onayli: false });
  await context.addCookies(kisi.cerezler);

  // Giriş sayfasının istediği adres, araya ad onayı girse de kaybolmaz.
  const donus = "/gizlilik?etkinlik=12&sekme=bilet";
  await page.goto(`/giris?donus=${encodeURIComponent(donus)}`);
  await expect(page).toHaveURL(`/ad-onayi?donus=${encodeURIComponent(donus)}`);
  await expect(kutu(page)).toHaveValue("Şükrü Çağrı Iğdırlı");

  // Hatalı denemeden sonra da korunur.
  await kutu(page).fill(" ");
  await dugme(page, "Onayla").click();
  await expect(page.getByText("Adını ve soyadını yaz.")).toBeVisible();

  await kutu(page).fill("  Şükrü Çağrı İnönü  ");
  await dugme(page, "Onayla").click();
  await expect(page).toHaveURL(donus);
  expect(await onayliAd(t, kisi.id)).toBe("Şükrü Çağrı İnönü");

  // Onay bir kez istenir.
  await page.goto("/ad-onayi?donus=/profil");
  await expect(page).toHaveURL("/profil");
});

test("bu adımdan önce giriş yapmış hesap da adını onaylar", async ({ page, context, t }) => {
  // Eski hesap: oturumu açık, onaylanan adı boş. Migration eski satırları böyle bırakır.
  const kisi = await t.oturumAc("Eski Hesap", { onayli: false });
  await context.addCookies(kisi.cerezler);

  await page.goto("/");
  await page.getByRole("link", { name: "Adını onayla" }).click();
  await expect(kutu(page)).toHaveValue("Eski Hesap");
  await dugme(page, "Onayla").click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Eski Hesap" })).toBeVisible();
});

test("ad onayı dış adrese göndermez", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz", { onayli: false });
  await context.addCookies(kisi.cerezler);

  await page.goto(`/ad-onayi?donus=${encodeURIComponent("https://evil.example")}`);
  // Gizli alan elle değiştirilse de sunucu yeniden kontrol eder.
  await page.locator("input[name=donus]").evaluate((alan) => {
    (alan as HTMLInputElement).value = "//evil.example";
  });
  await dugme(page, "Onayla").click();
  await expect(page).toHaveURL("/");
});

test("ad profilden değişir, hatalı ad eskisini bozmaz", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  await context.addCookies(kisi.cerezler);

  await page.goto("/");
  await page.getByRole("link", { name: "Ayşe Yılmaz" }).click();
  await expect(page.getByText("mevcut biletlerini etkilemez")).toBeVisible();

  await kutu(page).fill(" ");
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Adını ve soyadını yaz.")).toBeVisible();
  expect(await onayliAd(t, kisi.id)).toBe("Ayşe Yılmaz");

  // Bazı cihazların gönderdiği gibi, "ş" ve "ü" iki parça halinde.
  await kutu(page).fill(" Ayşe Gül Yıldız ".normalize("NFD"));
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Adın kaydedildi.")).toBeVisible();
  await expect(kutu(page)).toHaveValue("Ayşe Gül Yıldız");
  expect(await onayliAd(t, kisi.id)).toBe("Ayşe Gül Yıldız");

  await page.getByRole("link", { name: "Ana sayfa" }).click();
  await expect(page.getByRole("link", { name: "Ayşe Gül Yıldız" })).toBeVisible();
});

test("açık kalmış sayfadan gönderilen ad da sunucuda kontrol edilir", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  await context.addCookies(kisi.cerezler);
  await page.goto("/profil");

  // Adı onaysız kişi profil işlemini çağırınca ad değişmez, onaya gider.
  await t.db.update(user).set({ confirmedName: null }).where(eq(user.id, kisi.id));
  await kutu(page).fill("Başka Ad");
  await dugme(page, "Kaydet").click();
  await expect(page).toHaveURL("/ad-onayi?donus=%2Fprofil");
  expect(await onayliAd(t, kisi.id)).toBeNull();

  // Oturumu biten kişi girişe gider, dönüş adresi yine korunur.
  await t.db.delete(session).where(eq(session.userId, kisi.id));
  await dugme(page, "Onayla").click();
  await expect(page).toHaveURL("/giris?donus=%2Fprofil");
  expect(await onayliAd(t, kisi.id)).toBeNull();
});
