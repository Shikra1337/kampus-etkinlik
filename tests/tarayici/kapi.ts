// "Bilet okut" sayfası testlerinin ortak yardımcıları.
import { expect, type Page } from "@playwright/test";
import type { event } from "../../db/schema.ts";
import { biletAc, kulupAc, kutu, link, taslakAc, type Kisi, type T } from "./etkinlik.ts";

/** Formdaki gibi saniyesiz. */
export const dakikaSonra = (dakika: number) => new Date(Math.ceil(Date.now() / 60_000 + dakika) * 60_000);
let sira = 0;
export const ADRES = "**/api/okut";
export const alan = (page: Page) => kutu(page, "Bilet kodu");
export const sonuc = (page: Page) => page.locator("[data-sonuc]").filter({ visible: true });
export const YESIL = ["bg-green-700", "Geçerli"] as const;

/** Okutması açık etkinlik, yetkilisi ve verilen adlarla biletler. Sayfa yetkilinin oturumuyla açılır. */
export async function hazirla(t: T, page: Page, adlar: string[], degisen: Partial<typeof event.$inferInsert> = {}) {
  const yetkili = await t.oturumAc("Kapı Görevlisi");
  const kulup = await kulupAc(t, `Kapı ${++sira}`, [yetkili]);
  const etkinlik = await taslakAc(t, kulup.id, "Bahar konseri", {
    status: "yayinda",
    startsAt: dakikaSonra(60),
    endsAt: dakikaSonra(120),
    ...degisen,
  });
  const [biletler, sahipler] = [[] as Awaited<ReturnType<typeof biletAc>>[], [] as Kisi[]];
  for (const ad of adlar) {
    sahipler.push(await t.oturumAc(ad));
    biletler.push(await biletAc(t, etkinlik, sahipler.at(-1)!));
  }
  await page.context().addCookies(yetkili.cerezler);
  return { yetkili, kulup, etkinlik, biletler, sahipler, yol: `/etkinlik/${etkinlik.id}/okut` };
}
/** Sonucun rengi, simgesi ve yazısı birlikte vardır, kod alanı yoktur. */
export async function sonucBekle(page: Page, tur: string, renk: string, yazi: string) {
  await expect(sonuc(page)).toHaveAttribute("data-sonuc", tur);
  await expect(sonuc(page)).toHaveClass(new RegExp(renk));
  await expect(sonuc(page).locator("svg")).toBeVisible();
  await expect(sonuc(page).getByRole("heading")).toHaveText(yazi);
  await expect(alan(page)).toHaveCount(0);
}
/** Sayfadan çıkıp dönmenin yolları. Etkinliğin sayfasından "Bilet okut"a girilmiş olmalıdır, sonunda yine oradadır. */
export const DONUSLER: Record<string, { cik: (page: Page) => Promise<unknown>; don: (page: Page) => Promise<unknown> }> = {
  "geri düğmesi ve link": { cik: (page) => link(page, "Etkinlik").click(), don: (page) => link(page, "Bilet okut").click() },
  "sayfadaki geri düğmesi, sonra tarayıcının geri tuşu": { cik: (page) => link(page, "Etkinlik").click(), don: (page) => page.goBack() },
  "tarayıcının geri ve ileri tuşları": { cik: (page) => page.goBack(), don: (page) => page.goForward() },
};
