// Kaydı iptal et, kodu yenile ve değişiklik uyarısı (SPEC.md, 3.3). Kurallar ve yarışlar tests/bilet.test.ts ile
// tests/kayit.test.ts'te denenir.
import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { kisaKodYazisi } from "../../bilet/kodlar.ts";
import { clubMember, event, ticket } from "../../db/schema.ts";
import { biletAc, dugme, kulupAc, link, taslakAc, type T } from "./etkinlik.ts";
import { cerez, sayfaIste, yenidenGonder } from "./istek.ts";
import { test } from "./oturum.ts";

const pencere = (page: Page) => page.getByRole("alertdialog");
const qr = (page: Page) => page.getByRole("img", { name: "Biletin QR kodu" }).filter({ visible: true });
const uyari = (page: Page) => page.getByRole("region", { name: "Değişiklik" });
const kod = (page: Page, { shortCode }: { shortCode: string }) => page.getByText(kisaKodYazisi(shortCode), { exact: true });
const biletBul = async (t: T, id: string) => (await t.db.select().from(ticket).where(eq(ticket.id, id)))[0];
const etkinligiDegistir = (t: T, id: string, degisen: Partial<typeof event.$inferInsert>) =>
  t.db.update(event).set(degisen).where(eq(event.id, id));
const dakikaSonra = (dakika: number) => new Date(Date.now() + dakika * 60_000);

/** Kişinin yayındaki bir etkinliğe bileti. Sayfa kişinin oturumuyla açılır. */
async function hazirla(t: T, page: Page, degisen: Partial<typeof event.$inferInsert> = {}) {
  const [kisi, kulup] = [await t.oturumAc("Ayşe Yılmaz"), await kulupAc(t, "Bilet İşlemleri", [])];
  const etkinlik = await taslakAc(t, kulup.id, "Bahar konseri", { status: "yayinda", ...degisen });
  const bilet = await biletAc(t, etkinlik, kisi);
  await page.context().addCookies(kisi.cerezler);
  return { kisi, kulup, etkinlik, bilet, yol: `/bilet/${bilet.id}` };
}

test("kod yenileme onay sorar; vazgeçilirse değişmez, onaylanınca QR ve kısa kod birlikte değişir", async ({ page, t }) => {
  const { bilet, yol } = await hazirla(t, page);
  await page.goto(yol);
  const eskiQr = await qr(page).innerHTML();
  // Görseldeki gibi yan yana ve aynı boydadırlar: soldaki siyah, sağdaki beyaz.
  const [yenile, iptal] = [dugme(page, "Kodu yenile"), dugme(page, "Kaydı iptal et")];
  const [sol, sag] = [(await yenile.boundingBox())!, (await iptal.boundingBox())!];
  expect(sol.y).toBe(sag.y);
  expect(sol.x + sol.width).toBeLessThan(sag.x);
  expect(sol.width).toBeCloseTo(sag.width, 0);
  await expect(yenile).toHaveCSS("background-color", "rgb(17, 17, 17)");
  await expect(iptal).toHaveCSS("background-color", "rgb(255, 255, 255)");

  await yenile.click();
  await expect(pencere(page)).toContainText("Eski kodun artık çalışmayacak");
  await dugme(page, "Vazgeç").click();
  await expect(pencere(page)).toHaveCount(0);
  expect(await biletBul(t, bilet.id)).toEqual(bilet);
  await expect(kod(page, bilet)).toBeVisible();

  await yenile.click();
  await dugme(page, "Kodu yenile").click();
  await expect(pencere(page)).toHaveCount(0);
  const yeni = await biletBul(t, bilet.id);
  expect(yeni.qrToken).not.toBe(bilet.qrToken);
  await expect(kod(page, yeni)).toBeVisible();
  await expect(kod(page, bilet)).toHaveCount(0);
  expect(await qr(page).innerHTML()).not.toBe(eskiQr);
});

test("kayıt iptali onay sorar; iptal edilince yer açılır, yeniden kaydolan yeni bilet alır", async ({ page, t }) => {
  const { etkinlik, bilet, yol } = await hazirla(t, page, { capacity: 1 });
  await page.goto(yol);
  await dugme(page, "Kaydı iptal et").click();
  await expect(pencere(page)).toContainText("Etkinlik dolarsa yerini geri alamayabilirsin.");
  await expect(pencere(page)).not.toContainText("link");
  await dugme(page, "Vazgeç").click();
  await expect(qr(page)).toBeVisible();
  expect(await biletBul(t, bilet.id)).toEqual(bilet);

  await dugme(page, "Kaydı iptal et").click();
  await dugme(page, "Kaydı iptal et").click();
  await expect(page.getByText("Bu bilet iptal edildi.")).toBeVisible();
  await expect(qr(page)).toHaveCount(0);
  await expect(page.locator("main button").filter({ visible: true })).toHaveCount(0);
  await link(page, "Biletlerim").click();
  await expect(page.getByText("Yaklaşan biletin yok.")).toBeVisible();

  await page.goto(`/etkinlik/${etkinlik.id}`);
  await expect(page.getByText("1 yer kaldı")).toBeVisible();
  await dugme(page, "Kaydol").click();
  await link(page, "Bileti aç").click();
  await expect(qr(page)).toBeVisible();
  await expect(page).not.toHaveURL(yol);
  await expect(kod(page, bilet)).toHaveCount(0);
});

test("linkli etkinlikte iptal penceresi, yeniden kaydolmak için linkin gerektiğini yazar", async ({ page, request, t }) => {
  const linkCode = randomBytes(20).toString("hex");
  const { kisi, yol } = await hazirla(t, page, { visibility: "linkle", linkCode });
  await page.goto(yol);
  await dugme(page, "Kaydı iptal et").click();
  await expect(pencere(page)).toContainText("Etkinlik dolarsa yerini geri alamayabilirsin.");
  await expect(pencere(page)).toContainText("yeniden kaydolmak için linki gerekir");
  // Linkin kendisi bilette yer almaz.
  expect(await (await sayfaIste(request, yol, {}, cerez(kisi))).text()).not.toContain(linkCode);
});

test("işlem yapılamıyorsa düğme görünmez, eski sayfadan basılınca nedeni yazar", async ({ page, t }) => {
  const { etkinlik, bilet, yol } = await hazirla(t, page);
  /** Pencere açıkken durum değişir, sonra onaylanır. Neden pencerede kalır, arkadaki sayfa günceldir. */
  async function eskiSayfadan(ad: "Kodu yenile" | "Kaydı iptal et", degistir: () => Promise<unknown>, neden: string) {
    await page.goto(yol);
    await dugme(page, ad).click();
    await expect(pencere(page)).toBeVisible();
    await degistir();
    await dugme(page, ad).click();
    await expect(pencere(page).getByText(neden)).toBeVisible();
    await dugme(page, "Kapat").click();
    await expect(pencere(page)).toHaveCount(0);
    await expect(dugme(page, ad)).toHaveCount(0);
  }
  await eskiSayfadan(
    "Kaydı iptal et",
    () => etkinligiDegistir(t, etkinlik.id, { startsAt: dakikaSonra(-1) }),
    "Etkinlik başladı, kayıt artık iptal edilemez.",
  );
  // Başlayan etkinlikte kod hâlâ yenilenir.
  await expect(dugme(page, "Kodu yenile")).toBeVisible();
  await eskiSayfadan("Kodu yenile", () => t.db.update(ticket).set({ status: "kullanildi" }).where(eq(ticket.id, bilet.id)), "Bu bilet kullanıldı.");

  await t.db.update(ticket).set({ status: "gecerli" }).where(eq(ticket.id, bilet.id));
  await etkinligiDegistir(t, etkinlik.id, { startsAt: etkinlik.startsAt });
  await eskiSayfadan("Kaydı iptal et", () => etkinligiDegistir(t, etkinlik.id, { status: "iptal" }), "Bu etkinlik iptal edildi.");
  await etkinligiDegistir(t, etkinlik.id, { status: "yayinda" });
  await eskiSayfadan(
    "Kodu yenile",
    () => etkinligiDegistir(t, etkinlik.id, { removedAt: new Date() }),
    "Bu etkinlik yönetici tarafından kaldırıldı",
  );
  await expect(page.getByText(etkinlik.title)).toHaveCount(0);
  expect(await biletBul(t, bilet.id)).toEqual(bilet);
});

test("iptal ve yenileme isteğini başkası gönderince olmayan biletle aynı yanıtı alır, hiçbir şey değişmez", async ({
  page,
  request,
  t,
}) => {
  const { kisi, kulup, bilet, yol } = await hazirla(t, page);
  const [yetkili, yonetici, ogrenci] = [
    await t.oturumAc("Yetkili"),
    await t.oturumAc("Yönetici", { yonetici: true }),
    await t.oturumAc("Öğrenci"),
  ];
  await t.db.insert(clubMember).values({ clubId: kulup.id, userId: yetkili.id });
  await page.goto(yol);
  for (const ad of ["Kodu yenile", "Kaydı iptal et"]) {
    await dugme(page, ad).click();
    // Sayfa dönüşte kendisi de istek gönderir. Aranan istek, düğmeye basınca çıkan ve izi taşımayandır.
    await page.route("**/bilet/**", (y) => (y.request().method() === "POST" ? y.abort() : y.fallback()));
    const [istek] = await Promise.all([
      page.waitForRequest((i) => i.method() === "POST" && !/[\da-f]{64}/.test(i.postData() ?? "")),
      dugme(page, ad).click(),
    ]);
    await expect(pencere(page)).toContainText("Bağlantı kurulamadı.");
    await page.unrouteAll();
    await dugme(page, "Kapat").click();

    const gonder = async (cerezler: Parameters<typeof yenidenGonder>[2], id: string) => {
      const yanit = await yenidenGonder(request, istek, cerezler, (govde) => govde.replaceAll(bilet.id, id));
      return { kod: yanit.status(), yon: yanit.headers()["x-action-redirect"]?.replace(id, "KIMLIK") };
    };
    for (const baskasi of [yetkili, yonetici, ogrenci]) {
      const gercek = await gonder(baskasi.cerezler, bilet.id);
      expect(gercek, `${ad} ${baskasi.ad}`).toEqual({ kod: 404, yon: undefined });
      expect(await gonder(baskasi.cerezler, randomUUID())).toEqual(gercek);
    }
    const girissiz = await gonder([], bilet.id);
    expect(girissiz.yon).toContain("/giris");
    expect(await gonder([], randomUUID())).toEqual(girissiz);
    expect(await biletBul(t, bilet.id), ad).toEqual(bilet);
    // Aynı istek sahibinden gelince çalışır, yani yukarıdaki ret bozuk bir istekten değildir.
    expect((await gonder(kisi.cerezler, bilet.id)).kod).toBe(200);
    const sonra = await biletBul(t, bilet.id);
    if (ad === "Kodu yenile") {
      expect(sonra.qrToken).not.toBe(bilet.qrToken);
      Object.assign(bilet, sonra);
    } else expect(sonra.status).toBe("iptal");
  }
});

test("sayfaya geri dönünce bilet güncellenir; o an internet yoksa QR kaybolmaz, internet gelince güncellenir", async ({
  page,
  context,
  t,
}) => {
  const { bilet, yol } = await hazirla(t, page);
  await page.goto(yol);
  await expect(kod(page, bilet)).toBeVisible();
  const baska = await context.newPage();
  await baska.goto(yol);
  const yenile = async () => {
    await dugme(baska, "Kodu yenile").click();
    await dugme(baska, "Kodu yenile").click();
    await expect(pencere(baska)).toHaveCount(0);
    return biletBul(t, bilet.id);
  };
  /** Testteki tarayıcıda sekmeler hep görünür sayılır. Kişinin dönmesi, tarayıcının bildirdiği olayla taklit edilir. */
  const don = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  const ikinci = await yenile();
  await expect(kod(page, bilet)).toBeVisible();
  await don();
  await expect(kod(page, ikinci)).toBeVisible();
  await expect(kod(page, bilet)).toHaveCount(0);

  // Değişen bir şey yoksa ekran yeniden çizilmez.
  await qr(page).evaluate((e) => e.setAttribute("data-ayni", ""));
  const [yanit] = await Promise.all([page.waitForResponse((y) => y.request().method() === "POST"), don()]);
  expect(yanit.ok()).toBe(true);
  await yanit.finished();
  await expect(qr(page)).toHaveAttribute("data-ayni", "");

  // İnternet yalnızca bu sayfada kopar. "online" olayı gelmeden de istek başarısız olur (Wi-Fi var, internet yok).
  const ucuncu = await yenile();
  await page.route("**/*", (y) => y.abort("internetdisconnected"));
  const kopan = page.waitForEvent("requestfailed");
  await don();
  await kopan;
  // Sayfa hata ekranına gitseydi ya da boşalsaydı bu sürede olurdu.
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(yol);
  await expect(kod(page, ikinci)).toBeVisible();
  await expect(qr(page)).toBeVisible();
  await page.unrouteAll();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(kod(page, ucuncu)).toBeVisible();

  // Site içinde başka sayfaya gidip geri gelince de eski kod kalmaz.
  await link(page, "Biletlerim").click();
  await expect(page).toHaveURL("/biletlerim");
  const dorduncu = await yenile();
  await page.goBack();
  await expect(kod(page, dorduncu)).toBeVisible();
  await expect(kod(page, ucuncu)).toHaveCount(0);

  // Dönünce oturum bitmişse giriş istenir.
  await context.clearCookies();
  await don();
  await expect(page).toHaveURL(`/giris?donus=${encodeURIComponent(yol)}`);
});

test("yer ya da saat değişince bilette eskisi ve yenisi yan yana yazar, listede Değişti etiketi çıkar", async ({ page, request, t }) => {
  const { kisi, etkinlik, bilet, yol } = await hazirla(t, page, { place: "Amfi 1" });
  const etiket = () => page.getByText("Değişti", { exact: true }).filter({ visible: true });
  await page.goto(yol);
  await expect(qr(page)).toBeVisible();
  await expect(uyari(page)).toHaveCount(0);
  await expect(etiket()).toHaveCount(0);

  await etkinligiDegistir(t, etkinlik.id, { place: "Spor salonu" });
  await page.goto(yol);
  // Yalnızca değişen bilgi yazar, saatler uyarıda yoktur.
  await expect(uyari(page).getByRole("heading", { level: 3 })).toHaveText(["Yer"]);
  await expect(uyari(page).getByRole("definition")).toHaveText(["Amfi 1", "Spor salonu"]);
  const [eski, yeni] = await Promise.all(["Amfi 1", "Spor salonu"].map((yazi) => uyari(page).getByText(yazi).boundingBox()));
  expect(eski!.y).toBe(yeni!.y);
  expect(eski!.x + eski!.width).toBeLessThanOrEqual(yeni!.x);
  await expect(etiket()).toHaveCount(1);
  await page.goto("/biletlerim");
  await expect(etiket()).toHaveCount(1);

  await etkinligiDegistir(t, etkinlik.id, {
    place: "Amfi 1",
    startsAt: new Date("2101-03-14T16:00Z"),
    endsAt: new Date("2101-03-14T18:00Z"),
  });
  await page.goto(yol);
  await expect(uyari(page).getByRole("heading", { level: 3 })).toHaveText(["Başlangıç", "Bitiş"]);
  await expect(uyari(page).getByRole("definition")).toHaveText([
    "14 Mart 2100 Pazar, 19.00",
    "14 Mart 2101 Pazartesi, 19.00",
    "14 Mart 2100 Pazar, 21.00",
    "14 Mart 2101 Pazartesi, 21.00",
  ]);

  // Eski haline dönünce, etkinlik iptal edilince ve kaldırılınca uyarı kalkar.
  const degisik = { place: "Spor salonu", startsAt: etkinlik.startsAt, endsAt: etkinlik.endsAt };
  for (const [degisen, yazi] of [
    [{ ...degisik, place: "Amfi 1" }, "Amfi 1"],
    [{ ...degisik, status: "iptal" }, "Bu etkinlik iptal edildi."],
    [{ ...degisik, status: "yayinda", removedAt: new Date() }, "Bu etkinlik yönetici tarafından kaldırıldı"],
  ] as const) {
    await etkinligiDegistir(t, etkinlik.id, degisen);
    await page.goto(yol);
    await expect(page.getByText(yazi, { exact: true })).toBeVisible();
    await expect(uyari(page)).toHaveCount(0);
    await expect(etiket()).toHaveCount(0);
    await page.goto("/biletlerim");
    await expect(page.locator("[data-afis]")).toHaveCount(1);
    await expect(etiket()).toHaveCount(0);
  }
  for (const adres of [yol, "/biletlerim"]) {
    const govde = await (await sayfaIste(request, adres, {}, cerez(kisi))).text();
    for (const gizli of [bilet.place, degisik.place]) expect(govde, adres).not.toContain(gizli);
  }
});
