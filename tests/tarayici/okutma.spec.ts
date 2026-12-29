// "Bilet okut" sayfası, katılımcı listesi ve saat kilidi (SPEC.md, 4.1). Kurallar ve yarışlar tests/kapi.test.ts'te denenir.
import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { kisaKodYazisi } from "../../bilet/kodlar.ts";
import { event, ticket } from "../../db/schema.ts";
import { biletAc, bulunamadi, dugme, kulupAc, kutu, link, taslakAc, taslakBul, yetkiyiKaldir, type T } from "./etkinlik.ts";
import { cerez, ISTEMCILER, sayfaIste, yanitinIcerigi } from "./istek.ts";
import { test } from "./oturum.ts";

/** Formdaki gibi saniyesiz. */
const dakikaSonra = (dakika: number) => new Date(Math.ceil(Date.now() / 60_000 + dakika) * 60_000);
let sira = 0;
const ADRES = "**/api/okut";
const alan = (page: Page) => kutu(page, "Bilet kodu");
const sonuc = (page: Page) => page.locator("[data-sonuc]").filter({ visible: true });
const YESIL = ["bg-green-700", "Geçerli"] as const;

/** Okutması açık etkinlik, yetkilisi ve verilen adlarla biletler. Sayfa yetkilinin oturumuyla açılır. */
async function hazirla(t: T, page: Page, adlar: string[], degisen: Partial<typeof event.$inferInsert> = {}) {
  const yetkili = await t.oturumAc("Kapı Görevlisi");
  const kulup = await kulupAc(t, `Kapı ${++sira}`, [yetkili]);
  const etkinlik = await taslakAc(t, kulup.id, "Bahar konseri", {
    status: "yayinda",
    startsAt: dakikaSonra(60),
    endsAt: dakikaSonra(120),
    ...degisen,
  });
  const biletler = [];
  for (const ad of adlar) biletler.push(await biletAc(t, etkinlik, await t.oturumAc(ad)));
  await page.context().addCookies(yetkili.cerezler);
  return { yetkili, kulup, etkinlik, biletler, yol: `/etkinlik/${etkinlik.id}/okut` };
}
async function yaz(page: Page, kod: string) {
  await alan(page).fill(kod);
  await dugme(page, "Kontrol et").click();
}
/** Sonucun rengi, simgesi ve yazısı birlikte vardır, kod alanı yoktur. */
async function sonucBekle(page: Page, tur: string, renk: string, yazi: string) {
  await expect(sonuc(page)).toHaveAttribute("data-sonuc", tur);
  await expect(sonuc(page)).toHaveClass(new RegExp(renk));
  await expect(sonuc(page).locator("svg")).toBeVisible();
  await expect(sonuc(page).getByRole("heading")).toHaveText(yazi);
  await expect(alan(page)).toHaveCount(0);
}
async function siradaki(page: Page) {
  await dugme(page, "Sıradaki").click();
  await expect(sonuc(page)).toHaveCount(0);
  await expect(alan(page)).toHaveValue("");
  await expect(alan(page)).toBeFocused();
}
const okutulmusYap = (t: T, id: string, usedAt = new Date()) =>
  t.db.update(ticket).set({ status: "kullanildi", usedAt }).where(eq(ticket.id, id));

test("görevli kodu yazıp okutur; her sonuçta renk, simge ve yazı vardır, sıradaki boş ve hazır gelir", async ({ page, t }) => {
  const { kulup, etkinlik, biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz", "Mehmet Kaya", "Gizli İptal"]);
  const [ayse, mehmet, iptal] = biletler;
  await t.db.update(ticket).set({ status: "iptal" }).where(eq(ticket.id, iptal.id));
  const baska = await taslakAc(t, kulup.id, "Gizli Etkinlik", { status: "yayinda" });
  const yabanci = await biletAc(t, baska, await t.oturumAc("Gizli Kişi"));
  const adresler: string[] = [];
  page.on("request", (istek) => adresler.push(istek.url()));
  page.on("framenavigated", (cerceve) => adresler.push(cerceve.url()));

  await page.goto(`/etkinlik/${etkinlik.id}`);
  await link(page, "Bilet okut").click();
  await expect(page).toHaveURL(yol);
  await expect(alan(page)).toBeFocused();
  // Kontenjan 50, kayıtlı 2 kişi. İptal edilen bilet sayılmaz.
  await expect(page.getByText("0 / 2 giriş yaptı")).toBeVisible();
  await expect(page.locator("main [data-afis]").filter({ visible: true })).toHaveCount(0);

  await alan(page).pressSequentially(kisaKodYazisi(ayse.shortCode).toLowerCase());
  await page.keyboard.press("Enter");
  await sonucBekle(page, "gecerli", ...YESIL);
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  await expect(page.getByText("1 / 2 giriş yaptı")).toBeVisible();
  // Sonuç ekranın çoğunu kaplar, "Sıradaki" başparmağın yetiştiği alttadır.
  const { height } = page.viewportSize()!;
  expect((await sonuc(page).boundingBox())!.height).toBeGreaterThan(height / 2);
  const kutusu = (await dugme(page, "Sıradaki").boundingBox())!;
  expect(kutusu.y).toBeGreaterThan(height * 0.75);
  expect(kutusu.y + kutusu.height).toBeLessThanOrEqual(height);
  // Enter'a bir kez daha basılınca sonuç kaybolmaz.
  await page.keyboard.press("Enter");
  await expect(sonuc(page)).toBeVisible();
  await siradaki(page);

  await yaz(page, `${ayse.shortCode.slice(0, 4)}-${ayse.shortCode.slice(4)}`);
  await sonucBekle(page, "kullanilmis", "bg-yellow-400", "Zaten kullanıldı");
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  await expect(sonuc(page)).toContainText(/İlk giriş: \d+ \S+, \d\d\.\d\d\d+ saniye önce/);
  await siradaki(page);

  const [yanit] = await Promise.all([page.waitForResponse(ADRES), yaz(page, yabanci.shortCode)]);
  expect(await yanit.json()).toEqual({ sonuc: "baska", sayac: { girdi: 1, kayitli: 2 } });
  await sonucBekle(page, "baska", "bg-red-700", "Bu bilet başka etkinliğe ait");
  await expect(page.getByText(/Gizli/).filter({ visible: true })).toHaveCount(0);
  await siradaki(page);
  await yaz(page, iptal.shortCode);
  await sonucBekle(page, "iptal", "bg-red-700", "İptal edilmiş");
  await siradaki(page);
  await yaz(page, "yanlış kod");
  await sonucBekle(page, "gecersiz", "bg-red-700", "Geçersiz");
  await expect(sonuc(page)).toContainText("öğrenciden bilet sayfasını yeniden açmasını iste");
  await siradaki(page);

  // Başka görevli Mehmet'i okuttu, bu arada bir kişi daha kaydoldu. İkisi de sonraki sonuçta sayaca yansır.
  await okutulmusYap(t, mehmet.id, new Date(Date.now() - 3 * 60_000 - 5_000));
  const [yeni, { qrToken }] = [await t.oturumAc("Yeni Kişi"), mehmet];
  await biletAc(t, etkinlik, yeni);
  await yaz(page, qrToken);
  await sonucBekle(page, "kullanilmis", "bg-yellow-400", "Zaten kullanıldı");
  await expect(sonuc(page)).toContainText("3 dakika önce");
  await expect(page.getByText("2 / 3 giriş yaptı")).toBeVisible();

  const kodlar = [...biletler, yabanci].flatMap((b) => [b.shortCode, b.shortCode.toLowerCase(), b.qrToken, b.shortCode.slice(4)]);
  expect(adresler.length).toBeGreaterThan(5);
  for (const adres of adresler) for (const kod of kodlar) expect(adres).not.toContain(kod);
});

test("bağlantı koparsa, cevap gelmezse ya da bozuk gelirse gri sonuç çıkar; sonraki bilet beklemez", async ({ page, t }) => {
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz", "Mehmet Kaya"]);
  const [ayse, mehmet] = biletler;
  const gri = () => sonucBekle(page, "baglanti", "bg-neutral-600", "Bağlantı yok, bilet kontrol edilemedi");
  await page.goto(yol);

  // Kampüs Wi-Fi'ının giriş sayfası gibi, "tamam" diyen ama bizden gelmeyen cevaplar da geçerli sayılmaz.
  for (const cevap of [
    { status: 200, contentType: "text/html", body: "<h1>Geçerli</h1>" },
    { status: 200, json: {} },
    { status: 200, json: null },
    { status: 200, json: { sonuc: "toString" } },
    { status: 500, body: "Internal Server Error" },
  ]) {
    await page.route(ADRES, (y) => y.fulfill(cevap));
    await yaz(page, ayse.shortCode);
    await gri();
    await expect(page.getByText("0 / 2 giriş yaptı")).toBeVisible();
    await page.unroute(ADRES);
    await siradaki(page);
  }

  // İstek sunucuya ulaşır, cevabı yolda kaybolur. Yeniden deneyince görevli adı "zaten kullanıldı"da görür.
  await page.route(ADRES, async (y) => {
    await y.fetch();
    await y.abort("internetdisconnected");
  });
  await yaz(page, ayse.shortCode);
  await gri();
  await expect(page.getByText("Ayşe Yılmaz")).toHaveCount(0);
  await page.unroute(ADRES);
  await dugme(page, "Yeniden dene").click();
  await sonucBekle(page, "kullanilmis", "bg-yellow-400", "Zaten kullanıldı");
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  await siradaki(page);

  // Cevap hiç gelmez. Süre dolunca gri sonuç çıkar, geç gelen cevap sonraki biletin ekranını değiştirmez.
  let birak!: () => void;
  const bekle = new Promise<void>((cozul) => (birak = cozul));
  await page.route(ADRES, async (y) => {
    await bekle;
    await y.fulfill({ json: { sonuc: "gecerli", ad: "Geç Gelen", sayac: { girdi: 9, kayitli: 9 } } }).catch(() => {});
  });
  await yaz(page, mehmet.shortCode);
  await expect(dugme(page, "Kontrol ediliyor…")).toBeDisabled();
  await gri();
  await siradaki(page);
  await page.unroute(ADRES);
  await yaz(page, mehmet.shortCode);
  await sonucBekle(page, "gecerli", ...YESIL);
  birak();
  await page.waitForTimeout(500);
  await expect(sonuc(page)).toContainText("Mehmet Kaya");
  await expect(page.getByText("2 / 2 giriş yaptı")).toBeVisible();
});

test("çift basış tek istek gönderir; sayfa tam yüklenmeden gönderilen kod adrese yazılmaz", async ({ page, t }) => {
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  let istek = 0;
  page.on("request", (i) => (istek += Number(i.url().endsWith("/api/okut"))));
  await page.goto(yol);
  await alan(page).fill(biletler[0].shortCode);
  await dugme(page, "Kontrol et").evaluate((d) => {
    for (let i = 0; i < 3; i++) (d as HTMLButtonElement).form!.requestSubmit();
  });
  await sonucBekle(page, "gecerli", ...YESIL);
  expect(istek).toBe(1);

  // JavaScript dosyaları gelmezse formu tarayıcının kendisi gönderir.
  await page.route("**/*.js*", (y) => y.abort());
  await page.goto(yol);
  await alan(page).fill(biletler[0].shortCode);
  await Promise.all([page.waitForEvent("framenavigated"), page.keyboard.press("Enter")]);
  expect(page.url()).not.toContain(biletler[0].shortCode);
});

test("okutma kapalıyken nedeni yazar; sayfa açıkken kapanırsa sonraki okutmada yazar", async ({ page, t }) => {
  const { etkinlik, biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"], {
    startsAt: new Date("2100-03-14T16:00Z"),
    endsAt: new Date("2100-03-14T18:00Z"),
  });
  const degistir = (degisen: Partial<typeof event.$inferInsert>) => t.db.update(event).set(degisen).where(eq(event.id, etkinlik.id));
  const kapali = page.getByRole("alert").filter({ visible: true, hasText: "Okutma kapalı" });
  await page.goto(yol);
  await expect(kapali).toContainText("Başlangıçtan 2 saat önce açılır: 14 Mart 2100 Pazar, 17.00.");
  await expect(alan(page)).toHaveCount(0);
  await degistir({ startsAt: dakikaSonra(60), endsAt: dakikaSonra(120) });
  await link(page, "Sayfayı yenile").click();
  await expect(alan(page)).toBeVisible();

  await degistir({ status: "iptal" });
  await yaz(page, biletler[0].shortCode);
  await expect(kapali).toContainText("Bu bilet okutulmadı. Etkinlik iptal edildi, bilet okutulamaz.");
  await expect(alan(page)).toHaveCount(0);
  await page.goto(yol);
  await expect(kapali).toContainText("Etkinlik iptal edildi, bilet okutulamaz.");
  // Kırmızı, yeşil ve sarı burada yalnızca bilet sonucudur.
  await expect(kapali).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await degistir({ status: "yayinda", startsAt: dakikaSonra(-60), endsAt: dakikaSonra(-1) });
  await page.goto(yol);
  await expect(kapali).toContainText("Etkinlik bitti, artık bilet okutulamaz.");
  // Biten etkinlikte okutma linki yoktur, liste durur.
  await page.goto(`/etkinlik/${etkinlik.id}`);
  await expect(link(page, "Katılımcılar")).toBeVisible();
  await expect(link(page, "Bilet okut")).toHaveCount(0);
  expect((await t.db.select().from(ticket).where(eq(ticket.eventId, etkinlik.id)))[0]).toEqual(biletler[0]);
});

test("yetkisiz kişi sayfaları açamaz ve istekle okutamaz; yetkisi alınan açık sayfasından da okutamaz", async ({ page, context, request, t }) => {
  const { yetkili, kulup, etkinlik, biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  const [bilet] = biletler;
  const baskaYetkili = await t.oturumAc("Başka Yetkili");
  await kulupAc(t, "Başka", [baskaYetkili]);
  const digerleri = [baskaYetkili, await t.oturumAc("Yönetici", { yonetici: true }), await t.oturumAc("Öğrenci")];
  const okut = (cookie: string, etkinlikId: unknown, ek: Record<string, string> = {}) =>
    request.post("/api/okut", { headers: { cookie, ...ek }, data: { etkinlikId, kod: bilet.shortCode } });
  for (const kisi of digerleri) {
    for (const id of [etkinlik.id, randomUUID(), "yok"]) {
      const yanit = await okut(cerez(kisi), id);
      expect([yanit.status(), await yanit.json()], kisi.ad).toEqual([404, { sonuc: "yok" }]);
    }
    for (const sayfa of ["okut", "katilimcilar"]) {
      for (const istemci of ["tarayici", "site içi geçiş"]) {
        const iste = async (id: string) =>
          yanitinIcerigi(await (await sayfaIste(request, `/etkinlik/${id}/${sayfa}`, ISTEMCILER[istemci], cerez(kisi))).text(), id);
        const gercek = await iste(etkinlik.id);
        expect(JSON.stringify(gercek)).not.toMatch(/Bahar konseri|Ayşe Yılmaz/);
        if (istemci === "tarayici") expect(gercek, `${kisi.ad} ${sayfa}`).toEqual(await iste(randomUUID()));
      }
    }
  }
  const girissiz = await okut("", etkinlik.id);
  expect([girissiz.status(), await girissiz.json()]).toEqual([401, { sonuc: "giris" }]);
  // Başka sitenin formu yalnızca düz yazı gönderebilir.
  expect((await okut(cerez(yetkili), etkinlik.id, { "content-type": "text/plain" })).status()).toBe(415);
  expect((await okut(cerez(yetkili), { id: etkinlik.id })).status()).toBe(400);
  expect((await request.get(`/api/okut?etkinlikId=${etkinlik.id}`, { headers: { cookie: cerez(yetkili) } })).status()).toBe(405);

  await page.goto(yol);
  await expect(alan(page)).toBeVisible();
  await yetkiyiKaldir(t, kulup.id, yetkili.id);
  await yaz(page, bilet.shortCode);
  await expect(bulunamadi(page)).toBeVisible();
  expect((await t.db.select().from(ticket).where(eq(ticket.id, bilet.id)))[0]).toEqual(bilet);

  // Oturumu biten yetkili girişe gider ve aynı sayfaya döner.
  const ikinci = await hazirla(t, page, []);
  await page.goto(ikinci.yol);
  await expect(alan(page)).toBeVisible();
  await context.clearCookies();
  await yaz(page, bilet.shortCode);
  await expect(page).toHaveURL(`/giris?donus=${encodeURIComponent(ikinci.yol)}`);
});

test("form açıkken ilk bilet okutulursa yazılanlar kaybolmaz, saatler kapanır, kalanı kaydedilir", async ({ page, t }) => {
  const { etkinlik, biletler } = await hazirla(t, page, ["Ayşe Yılmaz", "Mehmet Kaya"]);
  const yol = `/etkinlik/${etkinlik.id}/duzenle`;
  const NEDEN = "İlk bilet okutuldu, saat artık değiştirilemez.";
  await page.goto(yol);
  const [baslangic, bitis] = [await kutu(page, "Başlangıç").inputValue(), await kutu(page, "Bitiş").inputValue()];
  await expect(page.getByText(NEDEN)).toHaveCount(0);
  await kutu(page, "Etkinliğin adı").fill("Yeni ad");
  await kutu(page, "Yer").fill("Amfi 9");
  await kutu(page, "Başlangıç").fill("2100-05-01T10:00");
  // Bitiş artık başlangıçtan önce: düzeltilemeyecek bu hata yerine asıl neden yazmalıdır.
  await okutulmusYap(t, biletler[0].id);
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Bu sırada ilk bilet okutuldu, saat artık değiştirilemez.")).toBeVisible();
  await expect(kutu(page, "Başlangıç")).toBeDisabled();
  await expect(kutu(page, "Bitiş")).toBeDisabled();
  await expect(kutu(page, "Başlangıç")).toHaveValue(baslangic);
  await expect(kutu(page, "Bitiş")).toHaveValue(bitis);
  await expect(kutu(page, "Etkinliğin adı")).toHaveValue("Yeni ad");
  await expect(kutu(page, "Yer")).toHaveValue("Amfi 9");
  expect(await taslakBul(t, etkinlik.id)).toEqual(etkinlik);

  // Araya başka bir hata girince de saatler kapalı kalır.
  await kutu(page, "Kontenjan").fill("1");
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Şu an 2 kişi kayıtlı")).toBeVisible();
  await expect(kutu(page, "Başlangıç")).toBeDisabled();
  await kutu(page, "Kontenjan").fill("40");
  await dugme(page, "Kaydet").click();
  await expect(page).toHaveURL(`/etkinlik/${etkinlik.id}`);
  const kaydedilen = { ...etkinlik, title: "Yeni ad", place: "Amfi 9", capacity: 40, version: 2 };
  expect(await taslakBul(t, etkinlik.id)).toEqual(kaydedilen);

  // Sonradan açılan formda saatler baştan kapalıdır ve nedeni yazar.
  await page.goto(yol);
  await expect(kutu(page, "Başlangıç")).toBeDisabled();
  await expect(kutu(page, "Bitiş")).toBeDisabled();
  await expect(page.getByText(NEDEN)).toHaveCount(2);
  await kutu(page, "Yer").fill("Amfi 3");
  // Form açıkken başka bilet de okutulsa, saat değişmediği için kayıt normal yapılır.
  await okutulmusYap(t, biletler[1].id);
  await dugme(page, "Kaydet").click();
  await expect(page).toHaveURL(`/etkinlik/${etkinlik.id}`);
  expect(await taslakBul(t, etkinlik.id)).toEqual({ ...kaydedilen, place: "Amfi 3", version: 3 });
});

test("katılımcı listesi ad, giriş durumu ve saatini gösterir; e-posta ve kodlar sayfaya gönderilmez", async ({ page, request, t }) => {
  const { yetkili, etkinlik, biletler } = await hazirla(t, page, ["Zeynep Ak", "Şule Er", "Çağla Tan", "Cem Ay", "Gizli İptal"]);
  await t.db.update(ticket).set({ status: "iptal" }).where(eq(ticket.id, biletler[4].id));
  await okutulmusYap(t, biletler[1].id, new Date("2026-03-14T16:04Z"));
  const yol = `/etkinlik/${etkinlik.id}/katilimcilar`;
  await page.goto(`/etkinlik/${etkinlik.id}`);
  await link(page, "Katılımcılar").click();
  await expect(page).toHaveURL(yol);
  const satirlar = page.getByRole("listitem").filter({ visible: true });
  const beklenen = ["Cem AyGirmedi", "Çağla TanGirmedi", "Şule ErGirdi14 Mart, 19.04", "Zeynep AkGirmedi"];
  await expect(satirlar).toHaveText(beklenen);
  await expect(page.getByText("1 / 4 giriş yaptı")).toBeVisible();

  const sahipler = biletler.map((b) => b.userId!);
  for (const istemci of ["tarayici", "site içi geçiş"]) {
    const govde = await (await sayfaIste(request, yol, ISTEMCILER[istemci], cerez(yetkili))).text();
    expect(govde).toContain("Çağla Tan");
    expect(govde).not.toMatch(/@test\.invalid|Gizli İptal/);
    for (const gizli of [...sahipler, ...biletler.flatMap((b) => [b.id, b.qrToken, b.shortCode, kisaKodYazisi(b.shortCode)])]) {
      expect(govde).not.toContain(gizli);
    }
  }
  // İptal edilince ve bitince açılır, kaldırılınca yetkiliye de açılmaz.
  for (const degisen of [{ status: "iptal" }, { status: "yayinda", startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) }] as const) {
    await t.db.update(event).set(degisen).where(eq(event.id, etkinlik.id));
    await page.goto(`/etkinlik/${etkinlik.id}`);
    await link(page, "Katılımcılar").click();
    await expect(satirlar).toHaveText(beklenen);
  }
  await t.db.update(event).set({ removedAt: new Date() }).where(eq(event.id, etkinlik.id));
  for (const sayfa of ["katilimcilar", "okut"]) {
    await page.goto(`/etkinlik/${etkinlik.id}/${sayfa}`);
    await expect(bulunamadi(page)).toBeVisible();
  }
  expect(await t.db.$count(ticket, and(eq(ticket.eventId, etkinlik.id), eq(ticket.status, "kullanildi")))).toBe(1);
});
