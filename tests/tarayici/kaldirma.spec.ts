import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { event } from "../../db/schema.ts";
import { bulunamadi, dugme, kulupAc, kutu, link, taslakAc, taslakBul, type T } from "./etkinlik.ts";
import { cerez, ISTEMCILER, istegiYakala, sayfaIste, yanitinIcerigi, yenidenGonder } from "./istek.ts";
import { test } from "./oturum.ts";

// Yönetici sayfası bütün testlerin etkinliklerini listeler, bu yüzden adlar t.kulupAdi ile bu teste özeldir.
const sayfaBasligi = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true }).filter({ visible: true });
const pencere = (page: Page) => page.getByRole("alertdialog");
const bolum = (page: Page, name: string) => page.getByRole("region", { name, exact: true }).filter({ visible: true });
const afis = (page: Page, baslik: string) =>
  page.locator("[data-afis]").filter({ visible: true, has: page.getByRole("heading", { name: baslik, exact: true }) });
const linkli = () => ({ visibility: "linkle", linkCode: randomBytes(20).toString("hex") }) as const;
const yayinda = (t: T, clubId: string, title: string, degisen: Partial<typeof event.$inferInsert> = {}) =>
  taslakAc(t, clubId, t.kulupAdi(title), { status: "yayinda", ...degisen });
const once = (dakika: number) => new Date(Date.now() - dakika * 60_000);

test("yönetici bütün kulüplerin yayınlanmış etkinliklerini listeler ve salt okunur inceler; taslak ve kod görünmez", async ({
  page,
  context,
  request,
  t,
}) => {
  const yonetici = await t.oturumAc("Deniz", { yonetici: true });
  const [a, b] = [await kulupAc(t, "A", []), await kulupAc(t, "B", [])];
  const acik = await yayinda(t, a.id, "Açık");
  const gizli = await yayinda(t, b.id, "Linkli", linkli());
  const iptalli = await yayinda(t, a.id, "İptalli", { status: "iptal" });
  const biten = await yayinda(t, b.id, "Biten", { startsAt: once(9), endsAt: once(1) });
  const taslak = await yayinda(t, a.id, "Taslak", { status: "taslak", ...linkli() });
  await context.addCookies(yonetici.cerezler);

  await page.goto("/");
  await link(page, "Yönetici").click();
  const suAn = bolum(page, "Yayındaki etkinlikler");
  const gecmis = bolum(page, "Geçmiş ve iptal edilen etkinlikler");
  for (const [grup, etkinlik, yazilar] of [
    [suAn, acik, [a.name, "0 / 50 kişi kayıtlı"]],
    [suAn, gizli, [b.name, "Yalnızca linkle"]],
    [gecmis, iptalli, [a.name, "İptal edildi"]],
    [gecmis, biten, [b.name, "Sona erdi"]],
  ] as const) {
    await expect(grup.getByRole("heading", { name: etkinlik.title, exact: true })).toBeVisible();
    for (const yazi of yazilar) await expect(afis(page, etkinlik.title)).toContainText(yazi);
  }
  await expect(afis(page, acik.title)).not.toContainText("Yalnızca linkle");
  await expect(page.getByText(taslak.title)).toHaveCount(0);

  await link(page, gizli.title).click();
  await expect(page).toHaveURL(`/yonetici/etkinlik/${gizli.id}`);
  await expect(sayfaBasligi(page, "Etkinlik")).toBeVisible();
  const icerik = page.locator("main").filter({ visible: true });
  for (const yazi of ["14 Mart 2100 Pazar, 19.00", "Gizli yer", "50 kişi", "Gizli açıklama", b.name, "yalnızca linkle açılır"]) {
    await expect(icerik).toContainText(yazi);
  }
  // Okunur, düzenlenmez: tek düğme kaldırmadır, form ve düzenleme linki yoktur.
  await expect(icerik.getByRole("button")).toHaveText(["Kaldır"]);
  await expect(icerik.locator("input, textarea, select")).toHaveCount(0);
  await expect(icerik.locator('a[href*="duzenle"], a[href*="/link/"]')).toHaveCount(0);
  await page.goto(`/etkinlik/${acik.id}/duzenle`);
  await expect(bulunamadi(page)).toBeVisible();

  const yanit = async (yol: string, basliklar: Record<string, string>) =>
    (await sayfaIste(request, yol, basliklar, cerez(yonetici))).text();
  for (const [ad, basliklar] of Object.entries(ISTEMCILER)) {
    const sahte = randomUUID();
    const [liste, inceleme, taslakSayfasi, sahteSayfa] = await Promise.all(
      ["/yonetici", ...[gizli.id, taslak.id, sahte].map((id) => `/yonetici/etkinlik/${id}`)].map((yol) => yanit(yol, basliklar)),
    );
    expect(liste, ad).toContain(gizli.title);
    expect(inceleme, ad).toContain(gizli.title);
    for (const govde of [liste, inceleme]) expect(govde, ad).not.toContain(gizli.linkCode);
    for (const sir of [taslak.title, taslak.id, taslak.linkCode]) expect(liste, ad).not.toContain(sir);
    expect(yanitinIcerigi(taslakSayfasi, taslak.id), ad).toEqual(yanitinIcerigi(sahteSayfa, sahte));
  }
});

test("kaldırma onay sorar; etkinlik listeden ve adresinden kalkar, kulüp sayfasında yalnızca adı ve nedeni kalır", async ({
  page,
  context,
  browser,
  t,
}) => {
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Müzik", [yetkili]);
  const { id, title } = await yayinda(t, kulup.id, "Konser");
  const kalan = await yayinda(t, kulup.id, "Kalan");
  await context.addCookies(yonetici.cerezler);
  const [yetkiliTarayicisi, baskaTarayici] = [await browser.newContext(), await browser.newContext()];
  await yetkiliTarayicisi.addCookies(yetkili.cerezler);
  const [yetkiliSayfasi, ziyaretci] = [await yetkiliTarayicisi.newPage(), await baskaTarayici.newPage()];
  await ziyaretci.goto("/");
  await expect(afis(ziyaretci, title)).toBeVisible();

  await page.goto("/yonetici");
  await link(page, title).click();
  await dugme(page, `Kaldır: ${title}`).click();
  await expect(pencere(page)).toContainText("Etkinlik yayından kaldırılsın mı?");
  await expect(pencere(page)).toContainText("Bu geri alınamaz.");
  await dugme(page, "Vazgeç").click();
  await expect(pencere(page)).toHaveCount(0);
  expect(await taslakBul(t, id)).toMatchObject({ removedAt: null, removedBy: null, version: 1 });

  const basla = Date.now();
  await dugme(page, `Kaldır: ${title}`).click();
  await dugme(page, "Kaldır").click();
  await expect(sayfaBasligi(page, "Yönetici")).toBeVisible();
  await expect(page).toHaveURL("/yonetici");
  await expect(pencere(page)).toHaveCount(0);
  await expect(afis(page, kalan.title)).toBeVisible();
  await expect(afis(page, title)).toHaveCount(0);
  const { removedAt, removedBy } = await taslakBul(t, id);
  expect(removedBy).toBe(yonetici.id);
  expect(Math.abs(removedAt!.getTime() - basla)).toBeLessThan(60_000);
  // Sayfa donmaz, sıradaki etkinlik incelenebilir. Kaldırılanın yönetici adresi de artık açılmaz.
  await link(page, kalan.title).click();
  await expect(dugme(page, `Kaldır: ${kalan.title}`)).toBeVisible();
  await page.goto(`/yonetici/etkinlik/${id}`);
  await expect(bulunamadi(page)).toBeVisible();

  await ziyaretci.goto("/");
  await expect(afis(ziyaretci, kalan.title)).toBeVisible();
  await expect(afis(ziyaretci, title)).toHaveCount(0);
  for (const sayfa of [ziyaretci, yetkiliSayfasi]) {
    await sayfa.goto(`/etkinlik/${id}`);
    await expect(bulunamadi(sayfa)).toBeVisible();
    await expect(sayfa).toHaveTitle("Bulunamadı | Kampüs Etkinlik");
  }

  await yetkiliSayfasi.goto(`/kulup/${kulup.id}`);
  const kaldirilanlar = bolum(yetkiliSayfasi, "Kaldırılanlar");
  await expect(kaldirilanlar.locator("h2")).toHaveText(["Kaldırılanlar", title]);
  await expect(afis(yetkiliSayfasi, title)).toContainText("Yönetici tarafından kaldırıldı");
  await expect(kaldirilanlar.locator("a, button")).toHaveCount(0);
  await expect(kaldirilanlar).not.toContainText(/14 Mart|kayıtlı/);
  await expect(bolum(yetkiliSayfasi, "Yayındakiler").locator("h2")).toHaveText(["Yayındakiler", kalan.title]);
  await yetkiliTarayicisi.close();
  await baskaTarayici.close();
});

test("yönetici olmayan kişi istekle de kaldıramaz; yöneticiliği geri alınanın açık sayfası çalışmaz", async ({
  page,
  context,
  request,
  t,
}) => {
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  const yetkili = await t.oturumAc("Yetkili");
  const ogrenci = await t.oturumAc("Öğrenci");
  const kulup = await kulupAc(t, "İstek", [yetkili]);
  const etkinlik = await yayinda(t, kulup.id, "Konser");
  const { id, title } = etkinlik;
  await context.addCookies(yonetici.cerezler);
  const kaldir = async () => {
    await dugme(page, `Kaldır: ${title}`).click();
    await dugme(page, "Kaldır").click();
  };

  await page.goto(`/yonetici/etkinlik/${id}`);
  const istek = await istegiYakala(page, kaldir);
  const yanitlar = await Promise.all(
    [[], ogrenci.cerezler, yetkili.cerezler].map((cerezler) => yenidenGonder(request, istek, cerezler)),
  );
  expect(yanitlar.map((y) => y.status())).toEqual([404, 404, 404]);
  for (const y of yanitlar) expect(await y.text()).not.toContain(title);
  expect(await taslakBul(t, id)).toEqual(etkinlik);

  await page.goto(`/yonetici/etkinlik/${id}`);
  await dugme(page, `Kaldır: ${title}`).click();
  await t.yoneticiYap(yonetici.id, false);
  await dugme(page, "Kaldır").click();
  await expect(bulunamadi(page)).toBeVisible();
  expect(await taslakBul(t, id)).toEqual(etkinlik);

  // Aynı istek yöneticiyle çalışır, yani yukarıdaki ret bozuk bir istekten değildir.
  await t.yoneticiYap(yonetici.id);
  expect((await yenidenGonder(request, istek, yonetici.cerezler)).status()).toBeLessThan(400);
  expect((await taslakBul(t, id)).removedBy).toBe(yonetici.id);
});

test("kaldırılan etkinlik; sayfada, sekme başlığında ve link önizlemesinde olmayan adresten ayırt edilemez", async ({
  request,
  t,
}) => {
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Gizli Kulüp", [yetkili]);
  const acik = await yayinda(t, kulup.id, "Uygunsuz Açık", { linkCode: linkli().linkCode });
  const gizli = await yayinda(t, kulup.id, "Uygunsuz Linkli", linkli());

  async function yanit([bas, kimlik, son = ""]: string[], basliklar: Record<string, string>, cookie: string) {
    const y = await sayfaIste(request, `${bas}${kimlik}${son}`, basliklar, cookie);
    const govde = await y.text();
    return { govde, icerik: { kod: y.status(), basliklar: Object.keys(y.headers()).toSorted(), ...yanitinIcerigi(govde, kimlik) } };
  }
  // Kaldırılmadan önce aynı adresler etkinliği verir, yani aşağıdaki ret bozuk bir istekten değildir.
  for (const adres of [["/etkinlik/", acik.id], ["/link/", gizli.linkCode!]]) {
    expect((await yanit(adres, ISTEMCILER.whatsapp, "")).govde).toContain("og:title");
  }
  await t.db.update(event).set({ removedAt: new Date(), removedBy: yonetici.id }).where(eq(event.clubId, kulup.id));

  const kodlar = [acik.linkCode!, gizli.linkCode!];
  for (const [ad, basliklar] of Object.entries(ISTEMCILER)) {
    await Promise.all(
      ["", cerez(yetkili), cerez(yonetici)].map(async (cookie) => {
        const karsilastir = async (bas: string, kimlikler: string[], sahte: string, son = "") => {
          const [olmayan, ...kaldirilanlar] = await Promise.all(
            [sahte, ...kimlikler].map((kimlik) => yanit([bas, kimlik, son], basliklar, cookie)),
          );
          for (const y of kaldirilanlar) {
            for (const sir of [acik.title, gizli.title, acik.description, acik.place, kulup.name, "og:title", "kaldırıldı"]) {
              expect(y.govde, `${ad} ${bas}`).not.toContain(sir);
            }
            expect(y.icerik, `${ad} ${bas}`).toEqual(olmayan.icerik);
            expect(y.govde, `${ad} ${bas}`).toContain("Bulunamadı | Kampüs Etkinlik");
          }
        };
        await karsilastir("/etkinlik/", [acik.id, gizli.id], randomUUID());
        await karsilastir("/etkinlik/", [acik.id, gizli.id], randomUUID(), "/duzenle");
        await karsilastir("/link/", kodlar, linkli().linkCode);
        const anaSayfa = await (await sayfaIste(request, "/", basliklar, cookie)).text();
        expect(anaSayfa, ad).toContain("Bu hafta ne var?");
        for (const sir of [acik.id, acik.title, gizli.id]) expect(anaSayfa, ad).not.toContain(sir);
      }),
    );
  }
});

// Kayıt normalde taslakken kaldırılmaz. Taslak işlemleri de aynı kontrolden geçtiği için ayrıca denenir.
for (const status of ["yayinda", "taslak"] as const) {
  test(`kaldırılan etkinlikte yetkilinin istekleri çalışmaz: ${status}`, async ({ page, context, request, t }) => {
    const yetkili = await t.oturumAc("Yetkili");
    const kulup = await kulupAc(t, "Geri Getirme", [yetkili]);
    const ilk = await yayinda(t, kulup.id, "Konser", { status, ...linkli() });
    const { id, title } = ilk;
    await context.addCookies(yetkili.cerezler);
    const onayla = (ad: string) => async () => {
      await dugme(page, `${ad}: ${title}`).click();
      await dugme(page, ad).click();
    };
    const duzenle = async () => {
      await kutu(page, "Kontenjan").fill("7");
      await dugme(page, "Kaydet").click();
    };
    const islemler: [string, string, () => Promise<void>][] =
      status === "yayinda"
        ? [
            ["düzenle", `/etkinlik/${id}/duzenle`, duzenle],
            ["iptal", `/etkinlik/${id}`, onayla("İptal et")],
            ["link yenile", `/etkinlik/${id}`, onayla("Linki yenile")],
          ]
        : [
            ["yayınla", `/etkinlik/${id}`, onayla("Yayınla")],
            ["sil", `/kulup/${kulup.id}`, onayla("Sil")],
          ];
    const yaz = (degisen: Partial<typeof event.$inferInsert>) => t.db.update(event).set(degisen).where(eq(event.id, id));

    for (const [ad, yol, yap] of islemler) {
      // Yetkilinin sayfası etkinlik kaldırılmadan önce açıktı.
      await page.goto(yol);
      const istek = await istegiYakala(page, yap);
      await yaz({ removedAt: new Date() });
      const kaldirilan = await taslakBul(t, id);
      expect((await yenidenGonder(request, istek, yetkili.cerezler)).status(), ad).toBe(404);
      expect(await taslakBul(t, id), ad).toEqual(kaldirilan);
      // Kaldırılmamış olsaydı aynı istek çalışırdı.
      await yaz({ removedAt: null });
      expect((await yenidenGonder(request, istek, yetkili.cerezler)).status(), ad).toBeLessThan(400);
      expect(await taslakBul(t, id), ad).not.toEqual(ilk);
      await yaz(ilk);
    }
    if (status === "taslak") return;

    // Açık kalan sayfadan basan yetkili de "bulunamadı" görür.
    await page.goto(`/etkinlik/${id}`);
    await dugme(page, `İptal et: ${title}`).click();
    await yaz({ removedAt: new Date() });
    await dugme(page, "İptal et").click();
    await expect(bulunamadi(page)).toBeVisible();
    expect((await taslakBul(t, id)).status).toBe("yayinda");
  });
}
