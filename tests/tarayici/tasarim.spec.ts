import { randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { club, clubMember, event, ticket } from "../../db/schema.ts";
import { kulupAdiAnahtari } from "../../kulup/kurallar.ts";
import { test } from "./oturum.ts";

const BOYLAR = [
  { ad: "küçük telefon", width: 320, height: 640 },
  { ad: "telefon", width: 390, height: 844 },
  { ad: "tablet", width: 768, height: 1024 },
  { ad: "bilgisayar", width: 1280, height: 800 },
];

/** Yazısı şekline ya da afişin dışına taşan afişler. Şeklin kutusuna değil, çizilen parçalara bakılır. */
const tasanlar = (page: Page) =>
  page.locator("[data-afis]").evaluateAll((afisler) =>
    afisler.flatMap((afis) => {
      const aralik = document.createRange();
      aralik.selectNodeContents(afis.querySelector("[data-yazi]")!);
      const yazilar = [...aralik.getClientRects()];
      // Biletin afişindeki geri oku yazıyla aynı alandadır, şeklin parçası değildir.
      const parcalar = [...afis.querySelectorAll("svg :is(path, circle, ellipse, text)")]
        .filter((p) => !p.closest("[data-yazi]"))
        .map((p) => p.getBoundingClientRect());
      const kutu = afis.getBoundingClientRect();
      const biniyor = yazilar.some((y) =>
        parcalar.some(
          (p) => y.left < p.right - 1 && y.right > p.left + 1 && y.top < p.bottom - 1 && y.bottom > p.top + 1,
        ),
      );
      const disarida = yazilar.some((y) => y.right > kutu.right + 1 || y.bottom > kutu.bottom + 1);
      return biniyor || disarida ? [afis.querySelector("h2")!.textContent] : [];
    }),
  );

for (const { ad, width, height } of BOYLAR) {
  test(`afişte yazı şeklin üstüne binmez: ${ad}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/tasarim");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("[data-afis]")).toHaveCount(26);
    expect(await tasanlar(page)).toEqual([]);

    // Bütün şekiller, afişi uzatacak kadar uzun başlıkla da denenir.
    await page.locator("[data-afis] h2").evaluateAll((basliklar) => {
      for (const b of basliklar) b.textContent = "Uluslararası öğrenci toplulukları buluşması ".repeat(4);
    });
    expect(await tasanlar(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("telefonda yalnızca aynı renkteki komşu afişlerin arasında 4px boşluk vardır", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tasarim");
  const afisler = await page.locator("[data-afis]").evaluateAll((liste) =>
    liste.map((a) => {
      const { top, bottom, left, width } = a.getBoundingClientRect();
      return { top, bottom, left, width, renk: getComputedStyle(a).backgroundColor };
    }),
  );
  let ayni = 0;
  afisler.forEach((a, i) => {
    expect([a.left, a.width]).toEqual([0, 390]);
    if (i === 0) return;
    const once = afisler[i - 1];
    if (a.renk === once.renk) ayni++;
    expect(a.top - once.bottom).toBeCloseTo(a.renk === once.renk ? 4 : 0, 1);
  });
  expect(ayni).toBeGreaterThan(0);
});

test("başlıklar Unbounded 700, diğer yazılar Onest ile yazılır", async ({ page }) => {
  await page.goto("/gizlilik");
  const yazi = (secici: string) =>
    page.locator(secici).first().evaluate((e) => {
      const { fontFamily, fontWeight, color } = getComputedStyle(e);
      return { fontFamily, fontWeight, color };
    });
  expect(await yazi("h1")).toMatchObject({ fontFamily: expect.stringMatching(/^"?Unbounded/), fontWeight: "700" });
  expect(await yazi("p")).toMatchObject({ fontFamily: expect.stringMatching(/^"?Onest/), color: "rgb(17, 17, 17)" });
  // Türkçe harflerin bulunduğu dosyalar da gerçekten yüklenir.
  const yuklenen = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((f) => f.status === "loaded" && /U\+0?100-/i.test(f.unicodeRange))
      .map((f) => f.family.replaceAll('"', ""));
  });
  expect(yuklenen).toEqual(expect.arrayContaining([expect.stringMatching(/^Unbounded/), expect.stringMatching(/^Onest/)]));
});

test("dokunulan her şey en az 44px, /tasarim linki hiçbir sayfada yok", async ({ page, context, t }) => {
  async function kontrol(yol: string) {
    await page.goto(yol);
    await expect(page).toHaveURL(yol);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByText("…", { exact: true })).toHaveCount(0);
    const kucukler = await page.locator("a, button, textarea, input:not([type=hidden])").evaluateAll((liste) =>
      liste
        // Afişteki başlık linki afişin tamamını kaplar.
        .map((e) => ({ e, k: (e.closest("[data-afis] h2")?.closest("[data-afis]") ?? e).getBoundingClientRect() }))
        .filter(({ k }) => k.width < 44 || k.height < 44)
        .map(({ e, k }) => `${e.outerHTML} ${k.width}x${k.height}`),
    );
    expect(kucukler, yol).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), yol).toBeLessThanOrEqual(320);
    await expect(page.locator('a[href*="tasarim"]')).toHaveCount(0);
  }
  await page.setViewportSize({ width: 320, height: 640 });
  for (const yol of ["/", "/giris", "/gizlilik", "/tasarim"]) await kontrol(yol);

  await context.addCookies((await t.oturumAc("Ayşe Yılmaz", { onayli: false })).cerezler);
  await kontrol("/ad-onayi");
  await context.addCookies((await t.oturumAc("Ayşe Yılmaz")).cerezler);
  for (const yol of ["/", "/profil"]) await kontrol(yol);

  const yonetici = await t.oturumAc("Ayşe Yılmaz", { yonetici: true });
  await context.addCookies(yonetici.cerezler);
  const name = t.kulupAdi("Uluslararası Öğrenci Toplulukları Buluşması");
  const [{ id }] = await t.db.insert(club).values({ name, nameKey: kulupAdiAnahtari(name) }).returning();
  for (const yol of ["/", "/yonetici", "/yonetici/kulup/yeni", `/yonetici/kulup/${id}`]) await kontrol(yol);

  await t.db.insert(clubMember).values({ clubId: id, userId: yonetici.id });
  const [taslak] = await t.db
    .insert(event)
    .values({
      clubId: id,
      title: "Çekoslovakyalılaştıramadıklarımızdan ".repeat(2).trim(),
      description: "uzunkelime".repeat(50),
      place: "Mühendislik".repeat(9),
      startsAt: new Date("2100-03-14T16:00Z"),
      endsAt: new Date("2100-03-14T18:00Z"),
      capacity: 1000,
      posterShape: "duz",
      posterColor: "sari",
    })
    .returning();
  const kulupYollari = ["/", "/kulup", `/kulup/${id}`, `/kulup/${id}/yeni`];
  for (const yol of [...kulupYollari, `/etkinlik/${taslak.id}`, `/etkinlik/${taslak.id}/duzenle`]) {
    await kontrol(yol);
    expect(await tasanlar(page), yol).toEqual([]);
  }
  await t.db.update(event).set({ status: "yayinda" }).where(eq(event.id, taslak.id));
  for (const yol of ["/", `/kulup/${id}`, `/etkinlik/${taslak.id}`]) {
    await kontrol(yol);
    await expect(page.getByRole("heading", { name: taslak.title })).toBeVisible();
    expect(await tasanlar(page), yol).toEqual([]);
  }
  // Kaydolmuş kişinin gördüğü sayfalar. Buraya kadar düğme vardı.
  await expect(page.getByRole("button", { name: "Kaydol", exact: true })).toBeVisible();
  const { place, startsAt, endsAt } = taslak;
  const [bilet] = await t.db
    .insert(ticket)
    .values({ eventId: taslak.id, userId: yonetici.id, holderName: "Uzunad".repeat(13), place, startsAt, endsAt })
    .returning();
  const linkCode = randomBytes(20).toString("hex");
  await t.db.update(event).set({ visibility: "linkle", linkCode }).where(eq(event.id, taslak.id));
  for (const yol of [`/kulup/${id}`, `/etkinlik/${taslak.id}`, `/link/${linkCode}`, "/biletlerim", `/bilet/${bilet.id}`]) {
    await kontrol(yol);
    await expect(page.getByRole("heading", { name: taslak.title })).toBeVisible();
    if (/^\/(etkinlik|link)/.test(yol)) await expect(page.getByText("Bu etkinliğe kaydoldun.")).toBeVisible();
    expect(await tasanlar(page), yol).toEqual([]);
  }
  // Değişiklik uyarısı uzun yer adıyla da dar ekrana sığar.
  await t.db.update(event).set({ place: "Uzunyer".repeat(14), startsAt: new Date("2100-03-14T15:00Z") }).where(eq(event.id, taslak.id));
  for (const yol of ["/biletlerim", `/bilet/${bilet.id}`]) {
    await kontrol(yol);
    await expect(page.getByText("Değişti", { exact: true })).toBeVisible();
    expect(await tasanlar(page), yol).toEqual([]);
  }
  await expect(page.getByRole("region", { name: "Değişiklik" })).toBeVisible();
  await expect(page.getByRole("button")).toHaveText(["Kodu yenile", "Kaydı iptal et"]);

  // Kapı: okutma kapalıyken, açıkken ve uzun adlı sonuçta. Kod dar telefonda da kutuya sığar.
  await kontrol(`/etkinlik/${taslak.id}/okut`);
  await expect(page.getByRole("heading", { name: "Okutma kapalı" })).toBeVisible();
  const saat = 60 * 60_000;
  await t.db.update(event).set({ startsAt: new Date(Date.now() + saat), endsAt: new Date(Date.now() + 2 * saat) }).where(eq(event.id, taslak.id));
  await kontrol(`/etkinlik/${taslak.id}/okut`);
  const alan = page.getByLabel("Bilet kodu");
  await alan.fill("WWWW WWWW");
  expect(await alan.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await alan.fill(bilet.shortCode);
  await page.getByRole("button", { name: "Kontrol et" }).click();
  await expect(page.getByRole("heading", { name: "Geçerli" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sıradaki" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  for (const sayfa of ["katilimcilar", "duzenle"]) await kontrol(`/etkinlik/${taslak.id}/${sayfa}`);
});

test("/tasarim arama motorlarına kapalıdır, diğer sayfalar değildir", async ({ page }) => {
  await page.goto("/tasarim");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await page.goto("/");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
