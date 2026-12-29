// Kamera izninin gerçekten reddedilmesi (SPEC.md, 4.2). Bu ayar bütün tarayıcıya verilir, bu yüzden ayrı dosyadadır.
import { expect } from "@playwright/test";
import { dugme } from "./etkinlik.ts";
import { alan, hazirla, sonucBekle, YESIL } from "./kapi.ts";
import { test } from "./oturum.ts";

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream=deny"] } });

test("tarayıcı kamera iznini vermeyince kod alanı ve nedeni gelir", async ({ page, t }) => {
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  await page.goto(yol);
  await expect(page.getByText(/^Kamera izni verilmedi\. Kodu elle yaz/)).toBeVisible();
  await expect(alan(page)).toBeFocused();
  await alan(page).fill(biletler[0].shortCode);
  await dugme(page, "Kontrol et").click();
  await sonucBekle(page, "gecerli", ...YESIL);
});
