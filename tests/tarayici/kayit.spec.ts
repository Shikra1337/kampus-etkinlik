// Etkinliğe kayıt (SPEC.md, 3.1). Aynı anda gelen istekler tests/kayit.test.ts'te denenir.
import { randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { event, session, ticket, verification } from "../../db/schema.ts";
import { bulunamadi, dugme, kulupAc, kutu, link, taslakAc, taslakBul, type Kisi, type T } from "./etkinlik.ts";
import { cerez, istegiYakala, sayfaIste, yenidenGonder } from "./istek.ts";
import { test } from "./oturum.ts";

const yeniKod = () => randomBytes(20).toString("hex");
const kayitKutusu = (page: Page) => page.getByRole("region", { name: "Kayıt", exact: true }).filter({ visible: true });
const biletler = (t: T, eventId: string) => t.db.select().from(ticket).where(eq(ticket.eventId, eventId));
const yayinla = (t: T, clubId: string, title: string, degisen: Partial<typeof event.$inferInsert> = {}) =>
  taslakAc(t, clubId, title, { status: "yayinda", ...degisen });
/** Uygulamadan geçmeden bilet yazar. */
const biletYaz = (t: T, { id: eventId, place, startsAt, endsAt }: typeof event.$inferSelect, kisi: Kisi) =>
  t.db.insert(ticket).values({ eventId, userId: kisi.id, holderName: kisi.ad, place, startsAt, endsAt });

for (const tur of ["acik", "linkle"] as const) {
  test(`girişsiz kişi "Kaydol"dan giriş ve ad onayına gider, aynı etkinliğe dönüp kaydolur: ${tur}`, async ({ page, context, t }) => {
    const kod = yeniKod();
    const kulup = await kulupAc(t, "Dönüş", []);
    const etkinlik = await yayinla(t, kulup.id, "Dönülen", tur === "linkle" ? { visibility: "linkle", linkCode: kod } : {});
    const yol = tur === "linkle" ? `/link/${kod}` : `/etkinlik/${etkinlik.id}`;
    // Google'a gerçekten gidilmez. Bizim sitemiz dışına çıkan her istek kaydedilir.
    await page.route("https://accounts.google.com/**", (y) => y.fulfill({ body: "Google" }));
    const disariya: string[] = [];
    page.on("request", async (istek) => {
      if (!/^(http:\/\/localhost:3100\/|data:|blob:)/.test(istek.url())) {
        disariya.push(istek.url() + (istek.postData() ?? "") + JSON.stringify(await istek.allHeaders()));
      }
    });

    await page.goto(yol);
    await expect(kayitKutusu(page)).toContainText("Önce Google ile giriş yaparsın");
    await link(page, "Kaydol").click();
    await expect(page).toHaveURL(`/giris?donus=${encodeURIComponent(yol)}`);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "same-origin");
    await dugme(page, "Google ile giriş yap").click();
    await page.waitForURL("https://accounts.google.com/**");
    const state = new URL(page.url()).searchParams.get("state");
    const kosul = like(verification.identifier, `%${state}%`);
    const [{ value }] = await t.db.select().from(verification).where(kosul);
    await t.db.delete(verification).where(kosul);
    const donus: string = JSON.parse(value).callbackURL;
    expect(donus).toBe(`/ad-onayi?donus=${encodeURIComponent(yol)}`);

    // Google'ın geri göndermesi: oturum açılır, kişi dönüş adresine gelir.
    const kisi = await t.oturumAc("Zeynep Google", { onayli: false });
    await context.addCookies(kisi.cerezler);
    await page.goto(yol);
    await expect(kayitKutusu(page)).toContainText("Önce adını onaylarsın");
    await expect(link(page, "Kaydol")).toHaveAttribute("href", donus);
    await page.goto(donus);
    await page.getByRole("textbox", { name: "Ad soyad" }).fill("Zeynep Kaya");
    await dugme(page, "Onayla").click();
    await expect(page).toHaveURL(yol);

    // Dönünce kendiliğinden kaydolmaz, önce biletin hangi adla kesileceğini görür.
    await expect(kayitKutusu(page)).toContainText("Bilet şu adla kesilecek: Zeynep Kaya");
    expect(await biletler(t, etkinlik.id)).toEqual([]);
    await dugme(page, "Kaydol").click();
    await expect(kayitKutusu(page)).toContainText("Bu etkinliğe kaydoldun.");
    await expect(kayitKutusu(page)).toContainText("Biletteki adın: Zeynep Kaya");
    await expect(page).toHaveURL(yol);
    await expect(page.getByText("49 yer kaldı", { exact: true }).filter({ visible: true })).toBeVisible();
    const [{ id: biletId }] = await biletler(t, etkinlik.id);
    await expect(kayitKutusu(page).locator("a, button")).toHaveCount(1);
    await expect(link(page, "Bileti aç")).toHaveAttribute("href", `/bilet/${biletId}`);
    await page.reload();
    await expect(kayitKutusu(page)).toContainText("Biletteki adın: Zeynep Kaya");
    expect(await biletler(t, etkinlik.id)).toMatchObject([{ userId: kisi.id, holderName: "Zeynep Kaya", status: "gecerli" }]);

    expect(disariya).toHaveLength(1);
    for (const istek of disariya) {
      expect(istek).not.toContain(kod);
      expect(istek).not.toContain(etkinlik.id);
      expect(istek).not.toContain("referer");
    }
  });
}

test("dönüş adresini taşıyan sayfalar başka siteye iletilmez, arama motoruna girmez", async ({ request }) => {
  for (const yol of ["/giris", "/ad-onayi"]) {
    const { headers } = await request.get(`${yol}?donus=${encodeURIComponent(`/link/${yeniKod()}`)}`, { maxRedirects: 0 }).then((y) => ({ headers: y.headers() }));
    expect(headers, yol).toMatchObject({ "referrer-policy": "same-origin", "x-robots-tag": "noindex" });
  }
});

test("son yeri biri alınca açık sayfadan basan diğeri dolduğunu görür", async ({ page, context, browser, t }) => {
  const [ayse, mehmet] = [await t.oturumAc("Ayşe Yılmaz"), await t.oturumAc("Mehmet Demir")];
  const kulup = await kulupAc(t, "Son Yer", []);
  const ad = t.kulupAdi("Tek Yer");
  const { id } = await yayinla(t, kulup.id, ad, { capacity: 1 });
  await context.addCookies(ayse.cerezler);
  const baskaTarayici = await browser.newContext();
  await baskaTarayici.addCookies(mehmet.cerezler);
  const mehmetSayfasi = await baskaTarayici.newPage();

  await Promise.all([page, mehmetSayfasi].map((sayfa) => sayfa.goto(`/etkinlik/${id}`)));
  await expect(page.getByText("1 yer kaldı", { exact: true })).toBeVisible();
  await dugme(page, "Kaydol").click();
  await expect(kayitKutusu(page)).toContainText("Biletteki adın: Ayşe Yılmaz");
  await expect(page.getByText("Doldu", { exact: true })).toBeVisible();

  await dugme(mehmetSayfasi, "Kaydol").click();
  await expect(kayitKutusu(mehmetSayfasi)).toHaveText("Kontenjan doldu, şu an kaydolunamaz.");
  await expect(mehmetSayfasi.getByText("Doldu", { exact: true })).toBeVisible();
  await expect(dugme(mehmetSayfasi, "Kaydol")).toHaveCount(0);
  expect(await biletler(t, id)).toMatchObject([{ userId: ayse.id }]);

  await mehmetSayfasi.goto("/");
  const afis = mehmetSayfasi.locator("[data-afis]").filter({ has: mehmetSayfasi.getByRole("heading", { name: ad, exact: true }) });
  await expect(afis).toContainText("Doldu");
  await expect(afis.getByRole("link", { name: `Kaydol: ${ad}` })).toHaveCount(0);
  await baskaTarayici.close();
});

test("linkli etkinliğe istekle de yalnızca geçerli kodla kaydolunur, girişsiz istek kaydetmez", async ({ page, context, request, t }) => {
  const [kisi, baskasi] = [await t.oturumAc("Kaydolan"), await t.oturumAc("Kodu Olmayan")];
  const kulup = await kulupAc(t, "Gizli Kayıt", []);
  const [kod, yeni] = [yeniKod(), yeniKod()];
  const { id } = await yayinla(t, kulup.id, "Gizli Toplantı", { visibility: "linkle", linkCode: kod });
  await context.addCookies(kisi.cerezler);
  await page.goto(`/link/${kod}`);
  const istek = await istegiYakala(page, () => dugme(page, "Kaydol").click());
  expect(istek.postData()).toContain(`{"kod":"${kod}"}`);

  const yalnizKimlik = (govde: string) => govde.replace(`{"kod":"${kod}"}`, `{"id":"${id}"}`);
  const yanlisKod = (govde: string) => govde.replace(kod, yeniKod());
  const yanitlar = await Promise.all([yalnizKimlik, yanlisKod].map((degistir) => yenidenGonder(request, istek, baskasi.cerezler, degistir)));
  expect(yanitlar.map((y) => y.status())).toEqual([404, 404]);
  const girissiz = await yenidenGonder(request, istek, []);
  expect(girissiz.headers()["x-action-redirect"]).toContain(`/giris?donus=${encodeURIComponent(`/link/${kod}`)}`);

  // Link yenilenince eski sayfadan gelen istek de geçersizdir.
  await t.db.update(event).set({ linkCode: yeni }).where(eq(event.id, id));
  expect((await yenidenGonder(request, istek, kisi.cerezler)).status()).toBe(404);
  await page.goto(`/link/${yeni}`);
  await expect(dugme(page, "Kaydol")).toBeVisible();
  expect(await biletler(t, id)).toEqual([]);

  // Aynı istek geçerli kodla kaydeder, yani yukarıdaki ret bozuk bir istekten değildir. Ad istekten değil hesaptan gelir.
  expect((await yenidenGonder(request, istek, kisi.cerezler, (govde) => govde.replace(kod, yeni))).status()).toBe(200);
  expect(await biletler(t, id)).toMatchObject([{ userId: kisi.id, holderName: "Kaydolan" }]);
});

test("ad başka sekmede değişince eski sekmeden bilet kesilmez, ikinci basışta yeni adla kesilir", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Eski Ad");
  const kulup = await kulupAc(t, "Ad Değişen", []);
  const { id } = await yayinla(t, kulup.id, "Adla Kayıt");
  await context.addCookies(kisi.cerezler);
  await page.goto(`/etkinlik/${id}`);
  await expect(kayitKutusu(page)).toContainText("Bilet şu adla kesilecek: Eski Ad");

  const profil = await context.newPage();
  await profil.goto("/profil");
  await profil.getByRole("textbox", { name: "Ad soyad" }).fill("Yeni Ad");
  await dugme(profil, "Kaydet").click();
  await expect(profil.getByText("Adın kaydedildi.")).toBeVisible();
  await profil.close();

  await dugme(page, "Kaydol").click();
  await expect(kayitKutusu(page)).toContainText("Adın değişmiş, kontrol edip yeniden Kaydol'a bas");
  await expect(kayitKutusu(page)).toContainText("Bilet şu adla kesilecek: Yeni Ad");
  expect(await biletler(t, id)).toEqual([]);

  await dugme(page, "Kaydol").click();
  await expect(kayitKutusu(page)).toContainText("Biletteki adın: Yeni Ad");
  await expect(kayitKutusu(page)).not.toContainText("Adın değişmiş");
  expect(await biletler(t, id)).toMatchObject([{ userId: kisi.id, holderName: "Yeni Ad" }]);
});

test("istekle uydurma ad gönderilince ya da ad hiç gelmeyince bilet kesilmez", async ({ page, context, request, t }) => {
  const kisi = await t.oturumAc("Gerçek Ad");
  const kulup = await kulupAc(t, "Uydurma", []);
  const { id } = await yayinla(t, kulup.id, "Uydurma Adla Kayıt");
  await context.addCookies(kisi.cerezler);
  await page.goto(`/etkinlik/${id}`);
  const istek = await istegiYakala(page, () => dugme(page, "Kaydol").click());
  const gonder = (...ad: unknown[]) => yenidenGonder(request, istek, kisi.cerezler, () => JSON.stringify([{ id }, ...ad]));

  for (const ad of [["Uydurma Ad"], [""], [null], []]) {
    expect((await gonder(...ad)).status()).toBe(200);
    expect(await biletler(t, id), JSON.stringify(ad)).toEqual([]);
  }
  // Aynı istek kişinin kendi adıyla kaydeder, yani yukarıdaki ret bozuk bir istekten değildir.
  expect((await gonder("Gerçek Ad")).status()).toBe(200);
  expect(await biletler(t, id)).toMatchObject([{ userId: kisi.id, holderName: "Gerçek Ad" }]);
});

test("sayfa açıkken oturum biterse giriş istenir; bağlantı koparsa nedeni yazar; etkinlik kaldırılırsa bulunamaz", async ({
  page,
  context,
  t,
}) => {
  const kisi = await t.oturumAc("Bekleyen");
  const kulup = await kulupAc(t, "Bekleyen", []);
  const { id } = await yayinla(t, kulup.id, "Bekleyen Etkinlik");
  await context.addCookies(kisi.cerezler);
  await page.goto(`/etkinlik/${id}`);
  await context.setOffline(true);
  await dugme(page, "Kaydol").click();
  await expect(kayitKutusu(page)).toContainText("Bağlantı kurulamadı.");
  await context.setOffline(false);
  await expect(dugme(page, "Kaydol")).toBeEnabled();

  await t.db.delete(session).where(eq(session.userId, kisi.id));
  await dugme(page, "Kaydol").click();
  await expect(page).toHaveURL(`/giris?donus=${encodeURIComponent(`/etkinlik/${id}`)}`);

  await context.addCookies((await t.oturumAc("Bekleyen")).cerezler);
  await page.goto(`/etkinlik/${id}`);
  await expect(dugme(page, "Kaydol")).toBeVisible();
  await t.db.update(event).set({ removedAt: new Date() }).where(eq(event.id, id));
  await dugme(page, "Kaydol").click();
  await expect(bulunamadi(page)).toBeVisible();
  expect(await biletler(t, id)).toEqual([]);
});

test("başlayan etkinliğe kaydolunamaz, kaydolmuş kişi kaydını görmeye devam eder", async ({ page, context, t }) => {
  const [kayitli, gecKalan] = [await t.oturumAc("Erken Gelen"), await t.oturumAc("Geç Kalan")];
  const kulup = await kulupAc(t, "Başlayan", []);
  const etkinlik = await yayinla(t, kulup.id, "Başlayan Etkinlik");
  await biletYaz(t, etkinlik, kayitli);
  await context.addCookies(gecKalan.cerezler);
  await page.goto(`/etkinlik/${etkinlik.id}`);
  await expect(dugme(page, "Kaydol")).toBeVisible();
  // Kişi sayfaya bakarken etkinlik başlar.
  await t.db.update(event).set({ startsAt: new Date(Date.now() - 60_000) }).where(eq(event.id, etkinlik.id));
  await dugme(page, "Kaydol").click();
  await expect(page.getByText("Bu etkinlik başladı, artık kaydolunamaz.")).toBeVisible();
  await expect(dugme(page, "Kaydol")).toHaveCount(0);
  await expect(page.getByText("Başladı", { exact: true })).toBeVisible();
  await expect(page.getByText(/yer kaldı|Doldu/)).toHaveCount(0);
  await context.addCookies(kayitli.cerezler);
  await page.goto(`/etkinlik/${etkinlik.id}`);
  await expect(kayitKutusu(page)).toContainText("Biletteki adın: Erken Gelen");
  expect(await biletler(t, etkinlik.id)).toHaveLength(1);
});

test("yetkili yalnızca kayıt sayısını görür; kayıt, açık düzenleme formunu bozmaz; kontenjan kayıtlıdan aza inmez", async ({
  page,
  context,
  browser,
  request,
  t,
}) => {
  const yetkili = await t.oturumAc("Yetkili", { yonetici: true });
  const kayitlilar = [await t.oturumAc("Gizli Ad Bir"), await t.oturumAc("Gizli Ad İki")];
  const kulup = await kulupAc(t, "Sayım", [yetkili]);
  const etkinlik = await yayinla(t, kulup.id, "Sayılan Etkinlik");
  await biletYaz(t, etkinlik, kayitlilar[0]);
  await context.addCookies(yetkili.cerezler);

  await page.goto(`/etkinlik/${etkinlik.id}/duzenle`);
  await kutu(page, "Kontenjan").fill("1");
  await kutu(page, "Yer").fill("Yeni salon");
  // Form açıkken biri siteden kaydolur.
  const baskaTarayici = await browser.newContext();
  await baskaTarayici.addCookies(kayitlilar[1].cerezler);
  const ogrenci = await baskaTarayici.newPage();
  await ogrenci.goto(`/etkinlik/${etkinlik.id}`);
  await dugme(ogrenci, "Kaydol").click();
  await expect(kayitKutusu(ogrenci)).toContainText("Bu etkinliğe kaydoldun.");
  await baskaTarayici.close();

  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Şu an 2 kişi kayıtlı, kontenjan bundan az olamaz.")).toBeVisible();
  await expect(kutu(page, "Yer")).toHaveValue("Yeni salon");
  await kutu(page, "Kontenjan").fill("2");
  await dugme(page, "Kaydet").click();
  await expect(page).toHaveURL(`/etkinlik/${etkinlik.id}`);
  expect(await taslakBul(t, etkinlik.id)).toMatchObject({ capacity: 2, place: "Yeni salon", version: 2 });

  await page.goto(`/kulup/${kulup.id}`);
  await expect(page.locator("[data-afis]").filter({ visible: true })).toContainText("2 / 2 kişi kayıtlı");
  for (const yol of [`/kulup/${kulup.id}`, `/etkinlik/${etkinlik.id}`, "/yonetici", `/yonetici/etkinlik/${etkinlik.id}`, "/"]) {
    for (const basliklar of [{}, { rsc: "1" }] as Record<string, string>[]) {
      const govde = await (await sayfaIste(request, yol, basliklar, cerez(yetkili))).text();
      expect(govde, yol).toContain("Sayılan Etkinlik");
      for (const { ad, eposta, id } of kayitlilar) {
        for (const gizli of [ad, eposta, id]) expect(govde, yol).not.toContain(gizli);
      }
    }
  }
});
