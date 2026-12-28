// Bilet sayfası ve Biletlerim (SPEC.md, 3.2). Kodların üretimi tests/bilet.test.ts'te denenir.
import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import jsQR from "jsqr";
import { kisaKodYazisi } from "../../bilet/kodlar.ts";
import { event, ticket } from "../../db/schema.ts";
import { bulunamadi, dugme, kulupAc, link, taslakAc, type Kisi, type T } from "./etkinlik.ts";
import { cerez, ISTEMCILER, sayfaIste, yanitinIcerigi } from "./istek.ts";
import { test } from "./oturum.ts";

const yayinla = (t: T, clubId: string, title: string, degisen: Partial<typeof event.$inferInsert> = {}) =>
  taslakAc(t, clubId, title, { status: "yayinda", ...degisen });
async function biletAc(t: T, { id: eventId, place, startsAt, endsAt }: typeof event.$inferSelect, kisi: Kisi) {
  const [bilet] = await t.db.insert(ticket).values({ eventId, userId: kisi.id, holderName: kisi.ad, place, startsAt, endsAt }).returning();
  return bilet;
}
const qr = (page: Page) => page.getByRole("img", { name: "Biletin QR kodu" }).filter({ visible: true });
const UYARI = "Bu kodu kimseyle paylaşma. İlk okutan girer, bilet bir daha kullanılamaz.";

/** Ekranın görüntüsünü alıp QR'ı bir telefon gibi okur. Görüntünün noktalarını boş bir sayfada tarayıcı çıkarır. */
async function qrOku(page: Page, hedef: Page | Locator) {
  const goruntu = (await hedef.screenshot()).toString("base64");
  const bos = await page.context().newPage();
  const { noktalar, en, boy } = await bos.evaluate(async (veri) => {
    const resim = new Image();
    resim.src = `data:image/png;base64,${veri}`;
    await resim.decode();
    const tuval = new OffscreenCanvas(resim.width, resim.height).getContext("2d")!;
    tuval.drawImage(resim, 0, 0);
    const { data } = tuval.getImageData(0, 0, resim.width, resim.height);
    let yazi = "";
    for (let i = 0; i < data.length; i += 8192) yazi += String.fromCharCode(...data.subarray(i, i + 8192));
    return { noktalar: btoa(yazi), en: resim.width, boy: resim.height };
  }, goruntu);
  await bos.close();
  return jsQR(new Uint8ClampedArray(Buffer.from(noktalar, "base64")), en, boy);
}

test("kaydolan kişi yeşil kutudan biletini açar; ekrandaki QR okununca yalnızca token çıkar, dışarıya istek gitmez", async ({
  page,
  context,
  t,
}) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  const kulup = await kulupAc(t, "Bilet", []);
  const etkinlik = await yayinla(t, kulup.id, "Bahar konseri", { place: "Açık hava sahnesi", posterShape: "konser", posterColor: "mavi" });
  const disariya: string[] = [];
  page.on("request", (istek) => {
    if (!/^(http:\/\/localhost:3100\/|data:|blob:)/.test(istek.url())) disariya.push(istek.url());
  });
  const adresler: string[] = [];
  page.on("request", (istek) => adresler.push(istek.url()));
  await context.addCookies(kisi.cerezler);
  await page.goto(`/etkinlik/${etkinlik.id}`);
  await dugme(page, "Kaydol").click();
  await link(page, "Bileti aç").click();
  const [bilet] = await t.db.select().from(ticket).where(eq(ticket.eventId, etkinlik.id));
  await expect(page).toHaveURL(`/bilet/${bilet.id}`);

  await expect(qr(page)).toBeVisible();
  for (const yazi of ["Bahar konseri", "14 Mart, 19.00", "Açık hava sahnesi", kisaKodYazisi(bilet.shortCode), "Ayşe Yılmaz", UYARI]) {
    await expect(page.getByText(yazi, { exact: true }).filter({ visible: true }), yazi).toBeVisible();
  }
  // Tek QR'ın içinde tek parça vardır, o da tokendır.
  for (const hedef of [qr(page), page]) {
    const okunan = await qrOku(page, hedef);
    expect(okunan?.data).toBe(bilet.qrToken);
    expect(okunan?.chunks).toHaveLength(1);
  }
  // Kod yenileme ve kayıt iptali 3.3'te gelir.
  await expect(page.locator("main button").filter({ visible: true })).toHaveCount(0);
  expect(disariya).toEqual([]);
  // Token, kendi sitemize giden bir adreste de yazmaz.
  for (const adres of adresler) for (const gizli of [bilet.qrToken, bilet.shortCode]) expect(adres).not.toContain(gizli);

  // Adı değişse ve yer, saat güncellense de aynı QR kalır.
  await t.db
    .update(event)
    .set({ place: "Spor salonu", startsAt: new Date("2100-03-15T15:30Z"), endsAt: new Date("2100-03-15T18:00Z") })
    .where(eq(event.id, etkinlik.id));
  await page.goto("/profil");
  await page.getByRole("textbox", { name: "Ad soyad" }).fill("Yeni Ad");
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Adın kaydedildi.")).toBeVisible();
  await page.goto(`/bilet/${bilet.id}`);
  for (const yazi of ["15 Mart, 18.30", "Spor salonu", "Ayşe Yılmaz"]) await expect(page.getByText(yazi, { exact: true })).toBeVisible();
  expect((await qrOku(page, page))?.data).toBe(bilet.qrToken);

  await link(page, "Biletlerim").click();
  await expect(page).toHaveURL("/biletlerim");

  // Çıkış yapınca bileti adresini bilen de açamaz.
  await page.goto(`/bilet/${bilet.id}`);
  await link(page, "Biletlerim").click();
  await link(page, "Yeni Ad").click();
  await dugme(page, "Çıkış yap").click();
  await expect(page).not.toHaveURL("/profil");
  await page.goto(`/bilet/${bilet.id}`);
  await expect(page).toHaveURL(`/giris?donus=${encodeURIComponent(`/bilet/${bilet.id}`)}`);
  expect(await page.content()).not.toContain(kisaKodYazisi(bilet.shortCode));
});

test("sahibi olmayan herkes olmayan biletle aynı yanıtı alır, kodlar hiçbir yanıtta geçmez", async ({ request, t }) => {
  const [sahibi, yetkili, yonetici, ogrenci] = await Promise.all([
    t.oturumAc("Gizli Sahip"),
    t.oturumAc("Yetkili"),
    t.oturumAc("Yönetici", { yonetici: true }),
    t.oturumAc("Öğrenci"),
  ]);
  const kulup = await kulupAc(t, "Sahip", [yetkili]);
  const etkinlik = await yayinla(t, kulup.id, "Gizli Bilet Etkinliği");
  const bilet = await biletAc(t, etkinlik, sahibi);
  const gizliler = [bilet.qrToken, bilet.shortCode, kisaKodYazisi(bilet.shortCode)];

  async function yanit(id: string, basliklar: Record<string, string>, cookie: string) {
    const y = await sayfaIste(request, `/bilet/${id}`, basliklar, cookie);
    const govde = await y.text();
    // Girişsiz kişinin yönlendirildiği adreste biletin kimliği yazar, o da maskelenir.
    const yon = y.headers().location?.replaceAll(id, "KIMLIK");
    return { govde, basliklar: y.headers(), icerik: { kod: y.status(), yon, adlar: Object.keys(y.headers()).toSorted(), ...yanitinIcerigi(govde, id) } };
  }

  await Promise.all(
    Object.entries(ISTEMCILER).flatMap(([ad, basliklar]) =>
      [yetkili, yonetici, ogrenci, null].map(async (kisi) => {
        const cookie = kisi ? cerez(kisi) : "";
        const [gercek, sahte] = await Promise.all([bilet.id, randomUUID()].map((id) => yanit(id, basliklar, cookie)));
        expect(gercek.icerik, `${ad} ${kisi?.ad}`).toEqual(sahte.icerik);
        for (const gizli of [...gizliler, etkinlik.title, sahibi.ad]) expect(gercek.govde, ad).not.toContain(gizli);
        if (kisi) expect(gercek.govde, ad).toContain("Bulunamadı | Kampüs Etkinlik");
        else expect(gercek.govde + gercek.icerik.yon, ad).toContain("/giris?donus=");
      }),
    ),
  );

  // Aynı istek sahibine bileti verir, yani yukarıdaki ret bozuk bir istekten değildir.
  const kendi = await yanit(bilet.id, {}, cerez(sahibi));
  expect(kendi.govde).toContain(kisaKodYazisi(bilet.shortCode));
  expect(kendi.basliklar["cache-control"]).toContain("no-store");

  // Kodlar başka hiçbir sayfada yoktur, sahibinin kendi sayfalarında da.
  const yollar = ["/", `/etkinlik/${etkinlik.id}`, "/biletlerim", `/kulup/${kulup.id}`, "/yonetici", `/yonetici/etkinlik/${etkinlik.id}`];
  await Promise.all(
    [sahibi, yetkili, yonetici, ogrenci].flatMap((kisi) =>
      yollar.flatMap((yol) =>
        [{}, { rsc: "1" }].map(async (basliklar) => {
          const govde = await (await sayfaIste(request, yol, basliklar as Record<string, string>, cerez(kisi))).text();
          for (const gizli of gizliler) expect(govde, `${kisi.ad} ${yol}`).not.toContain(gizli);
          if (kisi !== sahibi) expect(govde, `${kisi.ad} ${yol}`).not.toContain(bilet.id);
        }),
      ),
    ),
  );
});

test("başkasının bileti ekranda bulunamadı der; bilet noindex taşır, adresi başka siteye gitmez", async ({ page, context, request, t }) => {
  const [sahibi, baskasi] = [await t.oturumAc("Sahip"), await t.oturumAc("Başkası")];
  const kulup = await kulupAc(t, "Adres", []);
  const bilet = await biletAc(t, await yayinla(t, kulup.id, "Adresi Gizli"), sahibi);
  const yanit = await request.get(`/bilet/${bilet.id}`, { headers: { cookie: cerez(sahibi) } });
  expect(yanit.headers()).toMatchObject({ "referrer-policy": "same-origin", "x-robots-tag": "noindex" });

  await context.addCookies(baskasi.cerezler);
  await page.goto(`/bilet/${bilet.id}`);
  await expect(bulunamadi(page)).toBeVisible();
  await expect(page).toHaveTitle("Bulunamadı | Kampüs Etkinlik");

  // Site içinden geçilince belge değişmez, kural sayfanın kendi etiketinden gelir.
  await context.addCookies(sahibi.cerezler);
  await page.goto("/biletlerim");
  await link(page, "Adresi Gizli").click();
  await expect(qr(page)).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "same-origin");
  await page.route("http://baska.invalid/", (yol) => yol.fulfill({ body: "tamam", contentType: "text/plain" }));
  const [giden] = await Promise.all([
    page.waitForRequest("http://baska.invalid/"),
    page.evaluate(() => {
      const a = document.createElement("a");
      a.href = "http://baska.invalid/";
      document.body.append(a);
      a.click();
    }),
  ]);
  expect((await giden.allHeaders()).referer).toBeUndefined();
});

test("iptal edilen, biten ve kaldırılan etkinliğin biletinde QR yerine durumu yazar; link kodu hiç görünmez", async ({
  page,
  context,
  request,
  t,
}) => {
  const kisi = await t.oturumAc("Durum Gören");
  const kulup = await kulupAc(t, "Durum", []);
  const linkCode = randomBytes(20).toString("hex");
  const etkinlik = await yayinla(t, kulup.id, "Durumu Değişen", { visibility: "linkle", linkCode });
  const bilet = await biletAc(t, etkinlik, kisi);
  await context.addCookies(kisi.cerezler);
  const gizliler = [bilet.qrToken, bilet.shortCode, kisaKodYazisi(bilet.shortCode)];
  const sayfa = async () => (await sayfaIste(request, `/bilet/${bilet.id}`, {}, cerez(kisi))).text();

  const acik = await sayfa();
  expect(acik).toContain(kisaKodYazisi(bilet.shortCode));
  expect(acik).not.toContain(linkCode);

  const gecmis = { startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) };
  for (const [degisen, yazi] of [
    [{ status: "iptal" }, "Bu etkinlik iptal edildi."],
    [{ status: "yayinda", ...gecmis }, "Bu etkinlik sona erdi."],
    [{ removedAt: new Date() }, "Bu etkinlik yönetici tarafından kaldırıldı"],
  ] as const) {
    await t.db.update(event).set(degisen).where(eq(event.id, etkinlik.id));
    await page.goto(`/bilet/${bilet.id}`);
    await expect(page.getByText(yazi, { exact: true })).toBeVisible();
    await expect(page.getByText("Durum Gören", { exact: true })).toBeVisible();
    await expect(qr(page)).toHaveCount(0);
    await expect(page.getByText(UYARI)).toHaveCount(0);
    await expect(page.getByText(etkinlik.title)).toHaveCount("removedAt" in degisen ? 0 : 1);
    const govde = await sayfa();
    for (const gizli of [...gizliler, linkCode]) expect(govde, yazi).not.toContain(gizli);
  }
  await page.goto("/biletlerim");
  await expect(page.getByRole("link", { name: "Bu etkinlik yönetici tarafından kaldırıldı" })).toBeVisible();
  for (const govde of [await sayfa(), await (await sayfaIste(request, "/biletlerim", {}, cerez(kisi))).text()]) {
    for (const gizli of [etkinlik.title, etkinlik.place, linkCode]) expect(govde).not.toContain(gizli);
  }
});

for (const [ad, width, height] of [["telefon", 390, 844], ["bilgisayar", 1280, 800]] as const) {
  test(`menüden Biletlerim'e gidilir, yaklaşan ve geçmiş biletler ayrıdır: ${ad}`, async ({ page, context, t }) => {
    await page.setViewportSize({ width, height });
    const menu = page.getByRole("navigation", { name: "Menü" }).filter({ visible: true });
    // Girişsiz kişi önce giriş yapar, sonra biletlerine döner.
    await page.goto("/");
    await expect(menu.getByRole("link")).toHaveText(["Etkinlikler", "Biletlerim"]);
    await menu.getByRole("link", { name: "Biletlerim" }).click();
    await expect(page).toHaveURL(`/giris?donus=${encodeURIComponent("/biletlerim")}`);

    const kisi = await t.oturumAc("Biletli Kişi");
    await context.addCookies(kisi.cerezler);
    await page.goto("/biletlerim");
    await expect(page.getByText("Yaklaşan biletin yok.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Geçmiş" })).toHaveCount(0);

    const kulup = await kulupAc(t, "Biletlerim", []);
    const saat = (fark: number) => new Date(Date.now() + fark * 3_600_000);
    await biletAc(t, await yayinla(t, kulup.id, "Gelecek Etkinlik"), kisi);
    await biletAc(t, await yayinla(t, kulup.id, "İptal Etkinlik", { status: "iptal", startsAt: new Date("2100-03-14T17:00Z") }), kisi);
    await biletAc(t, await yayinla(t, kulup.id, "Eski Etkinlik", { startsAt: saat(-3), endsAt: saat(-2) }), kisi);
    await page.goto("/");
    await expect(menu.getByRole("link", { name: "Etkinlikler" })).toHaveAttribute("aria-current", "page");
    // Telefonda menü ekranın altında, bilgisayarda üstündedir ve kaydırınca da tamamı görünür.
    const kutusu = (await menu.boundingBox())!;
    if (ad === "telefon") expect(kutusu.y + kutusu.height).toBeCloseTo(height, 0);
    else expect(kutusu.y).toBeLessThan(100);
    await menu.getByRole("link", { name: "Biletlerim" }).click();
    await expect(page).toHaveURL("/biletlerim");
    await expect(menu.getByRole("link", { name: "Biletlerim" })).toHaveAttribute("aria-current", "page");
    const basliklar = (bolum: string) => page.getByRole("region", { name: bolum }).filter({ visible: true }).locator("[data-afis] h2");
    await expect(basliklar("Yaklaşan")).toHaveText(["Gelecek Etkinlik", "İptal Etkinlik"]);
    await expect(basliklar("Geçmiş")).toHaveText(["Eski Etkinlik"]);
    await expect(page.getByText("İptal edildi", { exact: true })).toBeVisible();
    await link(page, "Eski Etkinlik").click();
    await expect(page.getByText("Bu etkinlik sona erdi.")).toBeVisible();
  });
}
