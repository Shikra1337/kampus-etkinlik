import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { event } from "../../db/schema.ts";
import { bulunamadi, doldur, dugme, kulupAc, link, taslakAc, taslakAcildi, taslakBul, yetkiyiKaldir, type T } from "./etkinlik.ts";
import { istegiYakala, yanitinIcerigi, yenidenGonder } from "./istek.ts";
import { test } from "./oturum.ts";

const sayfaBasligi = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true }).filter({ visible: true });
const pencere = (page: Page) => page.getByRole("alertdialog");
const secenek = (page: Page, name: string) => page.getByRole("radio", { name, exact: true }).filter({ visible: true });
const linkKutusu = (page: Page) => page.getByLabel("Etkinliğin linki", { exact: true }).filter({ visible: true });
const afis = (page: Page, baslik: string) =>
  page.locator("[data-afis]").filter({ visible: true, has: page.getByRole("heading", { name: baslik, exact: true }) });
const yeniKod = () => randomBytes(20).toString("hex");
const linkliAc = (t: T, clubId: string, title: string, degisen: Partial<typeof event.$inferInsert> = {}) =>
  taslakAc(t, clubId, title, { status: "yayinda", visibility: "linkle", linkCode: yeniKod(), ...degisen });
async function listedeYok(page: Page, baslik: string) {
  await page.goto("/");
  await expect(page.getByText("…", { exact: true })).toHaveCount(0);
  await expect(afis(page, baslik)).toHaveCount(0);
}
const cerez = (kisi: { cerezler: { name: string; value: string }[] }) => kisi.cerezler.map((c) => `${c.name}=${c.value}`).join("; ");

const ISTEMCILER: Record<string, Record<string, string>> = {
  tarayici: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0" },
  whatsapp: { "user-agent": "WhatsApp/2.23.20.0" },
  facebook: { "user-agent": "facebookexternalhit/1.1" },
  twitter: { "user-agent": "Twitterbot/1.0" },
  google: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  "site içi geçiş": { rsc: "1" },
};

test("formdan linkli etkinlik açılır; herkese açık yapılınca linki yönlendirir, yeniden linkli olunca normal adres kapanır", async ({
  page,
  context,
  browser,
  t,
}) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Müzik", [yetkili]);
  const ad = t.kulupAdi("Gizli Konser");
  await context.addCookies(yetkili.cerezler);
  const baskaTarayici = await browser.newContext();
  const ziyaretci = await baskaTarayici.newPage();

  await page.goto(`/kulup/${kulup.id}/yeni`);
  await expect(secenek(page, "Herkese açık")).toBeChecked();
  await expect(secenek(page, "Herkese açık")).toContainText("Ana sayfadaki listede görünür, herkes açabilir.");
  await expect(secenek(page, "Yalnızca linkle")).toContainText("Listede görünmez, yalnızca linkini bilen açabilir.");
  await secenek(page, "Yalnızca linkle").click();
  await doldur(page, { "Etkinliğin adı": ad, Bitiş: "" });
  await dugme(page, "Taslağı kaydet").click();
  // Hata çıkınca seçim de kaybolmaz.
  await expect(page.getByText("Bitiş gününü ve saatini seç.")).toBeVisible();
  await expect(secenek(page, "Yalnızca linkle")).toBeChecked();
  await doldur(page, { "Etkinliğin adı": ad });
  await dugme(page, "Taslağı kaydet").click();
  await taslakAcildi(page);
  await expect(linkKutusu(page)).toHaveValue(/^http:\/\/localhost:3100\/link\/[\da-f]{40}$/);
  const adres = await linkKutusu(page).inputValue();
  const id = page.url().split("/").at(-1)!;

  await ziyaretci.goto(adres);
  await expect(bulunamadi(ziyaretci)).toBeVisible();
  // Yetkili taslağın linkini açabilir.
  await page.goto(adres);
  await expect(page.getByText("Bu link, etkinlik yayınlanana kadar yalnızca kulübün yetkililerine açılır.")).toBeVisible();
  await link(page, "Etkinliği yönet").click();
  await dugme(page, `Yayınla: ${ad}`).click();
  await expect(pencere(page)).toContainText("ana sayfada görünmeyecek");
  await dugme(page, "Yayınla").click();
  await expect(sayfaBasligi(page, "Etkinlik")).toBeVisible();

  await ziyaretci.goto(adres);
  await expect(sayfaBasligi(ziyaretci, "Etkinlik")).toBeVisible();
  await expect(ziyaretci).toHaveTitle(`${ad} | Kampüs Etkinlik`);
  await expect(ziyaretci.locator("main button")).toHaveCount(0);
  await expect(link(ziyaretci, "Etkinliği yönet")).toHaveCount(0);
  await listedeYok(ziyaretci, ad);
  await ziyaretci.goto(`/etkinlik/${id}`);
  await expect(bulunamadi(ziyaretci)).toBeVisible();

  const gorunurlukSec = async (secim: string) => {
    await page.goto(`/etkinlik/${id}/duzenle`);
    await secenek(page, secim).click();
    await dugme(page, "Kaydet").click();
    await expect(sayfaBasligi(page, "Etkinlik")).toBeVisible();
  };
  await gorunurlukSec("Herkese açık");
  await expect(linkKutusu(page)).toHaveCount(0);
  // Kalıcı yönlendirme (308) saklanır, etkinlik yeniden linkli olunca yanlış yere giderdi. Next tarayıcıya
  // yönlendirmeyi 200'lü yanıtın içinde, botlara doğrudan 307 olarak gönderir.
  for (const ad of ["tarayici", "whatsapp"]) {
    const yanit = await baskaTarayici.request.get(adres, { headers: ISTEMCILER[ad], maxRedirects: 0 });
    expect(yanit.status(), ad).toBe(ad === "tarayici" ? 200 : 307);
    expect(await yanit.text(), ad).toContain(`NEXT_REDIRECT;replace;/etkinlik/${id};307;`);
    expect(yanit.headers()["cache-control"], ad).toContain("no-store");
  }
  await ziyaretci.goto(adres);
  await expect(ziyaretci).toHaveURL(`/etkinlik/${id}`);
  await expect(sayfaBasligi(ziyaretci, "Etkinlik")).toBeVisible();
  await ziyaretci.goto("/");
  await expect(afis(ziyaretci, ad)).toBeVisible();

  await gorunurlukSec("Yalnızca linkle");
  await expect(linkKutusu(page)).toHaveValue(adres);
  await ziyaretci.goto(`/etkinlik/${id}`);
  await expect(bulunamadi(ziyaretci)).toBeVisible();
  await listedeYok(ziyaretci, ad);
  await ziyaretci.goto(adres);
  await expect(ziyaretci).toHaveURL(adres);
  await expect(sayfaBasligi(ziyaretci, "Etkinlik")).toBeVisible();

  await dugme(page, `İptal et: ${ad}`).click();
  await dugme(page, "İptal et").click();
  await expect(sayfaBasligi(page, "İptal edildi")).toBeVisible();
  await expect(dugme(page, `Linki yenile: ${ad}`)).toHaveCount(0);
  await ziyaretci.goto(adres);
  await expect(sayfaBasligi(ziyaretci, "İptal edildi")).toBeVisible();
  await expect(ziyaretci).toHaveTitle(`İptal edildi: ${ad} | Kampüs Etkinlik`);
  await ziyaretci.goto(`/etkinlik/${id}`);
  await expect(bulunamadi(ziyaretci)).toBeVisible();
  await baskaTarayici.close();
});

test("yetkisiz kişi linkli etkinliğin normal adresini ve taslağın linkini olmayan adresten ayırt edemez, kod sızmaz", async ({
  request,
  t,
}) => {
  const yetkili = await t.oturumAc("B Yetkilisi");
  const baskasi = await t.oturumAc("A Yetkilisi", { yonetici: true });
  await kulupAc(t, "A", [baskasi]);
  const kulup = await kulupAc(t, "B", [yetkili]);
  const [yayinda, iptalli, taslak] = await Promise.all([
    linkliAc(t, kulup.id, "Gizli Konser"),
    linkliAc(t, kulup.id, "Gizli İptal", { status: "iptal" }),
    linkliAc(t, kulup.id, "Gizli Taslak", { status: "taslak" }),
  ]);
  // Bir zamanlar linkliydi: kodu durur ama herkese açık sayfasında da görünmez.
  const acik = await linkliAc(t, kulup.id, "Açık Konser", { visibility: "acik" });

  async function yanit(yol: string, basliklar: Record<string, string>, cookie: string) {
    const y = await request.get(yol, { headers: { ...basliklar, cookie } });
    const govde = await y.text();
    const icerik = { kod: y.status(), basliklar: Object.keys(y.headers()).toSorted(), ...yanitinIcerigi(govde, yol.split("/")[2]) };
    return { govde, icerik, hepsi: govde + JSON.stringify(y.headers()) };
  }

  for (const [ad, basliklar] of Object.entries(ISTEMCILER)) {
    await Promise.all(
      ["", cerez(baskasi)].map(async (cookie) => {
        const [normal, iptal, sahte, duzenle, sahteDuzenle, taslakLinki, sahteLink, acikSayfa, anaSayfa] = await Promise.all(
          [
            `/etkinlik/${yayinda.id}`,
            `/etkinlik/${iptalli.id}`,
            `/etkinlik/${randomUUID()}`,
            `/etkinlik/${yayinda.id}/duzenle`,
            `/etkinlik/${randomUUID()}/duzenle`,
            `/link/${taslak.linkCode}`,
            `/link/${yeniKod()}`,
            `/etkinlik/${acik.id}`,
            "/",
          ].map((yol) => yanit(yol, basliklar, cookie)),
        );
        for (const y of [normal, iptal, duzenle, taslakLinki]) {
          for (const gizli of [yayinda.title, iptalli.title, taslak.title, yayinda.place, yayinda.description, kulup.name]) {
            expect(y.govde, ad).not.toContain(gizli);
          }
          expect(y.govde, ad).not.toContain("og:title");
        }
        for (const y of [normal, iptal, duzenle, acikSayfa, anaSayfa]) {
          for (const { linkCode } of [yayinda, iptalli, taslak, acik]) expect(y.hepsi, ad).not.toContain(linkCode);
        }
        expect(anaSayfa.govde, ad).not.toContain(yayinda.id);
        expect(normal.govde, ad).toContain("Bulunamadı | Kampüs Etkinlik");
        expect(normal.icerik, ad).toEqual(sahte.icerik);
        expect(iptal.icerik, ad).toEqual(sahte.icerik);
        expect(duzenle.icerik, ad).toEqual(sahteDuzenle.icerik);
        expect(taslakLinki.icerik, ad).toEqual(sahteLink.icerik);
        expect(acikSayfa.govde, ad).toContain(acik.title);
      }),
    );
  }

  // Aynı istek linkinden etkinliği verir, yani yukarıdaki ret bozuk bir istekten değildir.
  const linkten = await yanit(`/link/${yayinda.linkCode}`, ISTEMCILER.whatsapp, "");
  expect(linkten.icerik.kod).toBe(200);
  expect(linkten.govde).toContain('<meta property="og:title" content="Gizli Konser | Kampüs Etkinlik"/>');
  // Kulüp sayfası da kodu taşımaz, yalnızca etkinliğin kendi sayfası yetkiliye gösterir.
  const kulupSayfasi = await yanit(`/kulup/${kulup.id}`, {}, cerez(yetkili));
  expect(kulupSayfasi.govde).toContain("Gizli Konser");
  expect(kulupSayfasi.govde).not.toContain(yayinda.linkCode);
  expect((await yanit(`/etkinlik/${yayinda.id}`, {}, cerez(yetkili))).govde).toContain(yayinda.linkCode);
});

test("linkli sayfa arama motorlarına kapalıdır, geçilen siteye adresini iletmez", async ({ page, request, t }) => {
  const kulup = await kulupAc(t, "Gizlilik", []);
  const { linkCode, id } = await linkliAc(t, kulup.id, "Aranmaz");
  const acik = await taslakAc(t, kulup.id, "Aranır", { status: "yayinda" });
  const yanit = await request.get(`/link/${linkCode}`);
  expect(yanit.headers()).toMatchObject({ "referrer-policy": "no-referrer", "x-robots-tag": "noindex" });
  expect(yanit.headers()["cache-control"]).toContain("no-store");
  expect(await yanit.text()).not.toContain(id);
  const digeri = await request.get(`/etkinlik/${acik.id}`);
  expect(digeri.headers()["x-robots-tag"]).toBeUndefined();
  expect(await digeri.text()).not.toContain('name="robots"');

  await page.goto(`/link/${linkCode}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  // Gerçekten iletilmez: sayfadan başka bir adrese gidilince Referer başlığı yoktur.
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

test("link kopyalanır, kopyalama çalışmazsa seçilir; yenileme onay sorar ve eskisini hemen kapatır", async ({
  page,
  context,
  browser,
  t,
}) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Kopya", [yetkili]);
  const { id, linkCode } = await linkliAc(t, kulup.id, "Kopyalanan");
  await context.addCookies(yetkili.cerezler);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const eski = `http://localhost:3100/link/${linkCode}`;
  const baskaTarayici = await browser.newContext();
  const ziyaretci = await baskaTarayici.newPage();

  await page.goto(`/etkinlik/${id}`);
  await expect(linkKutusu(page)).toHaveValue(eski);
  await dugme(page, "Linki kopyala").click();
  await expect(page.getByText("Kopyalandı", { exact: true })).toBeVisible();
  const panodaki = await page.evaluate(() => navigator.clipboard.readText());
  expect(panodaki).toBe(eski);
  await ziyaretci.goto(panodaki);
  await expect(sayfaBasligi(ziyaretci, "Etkinlik")).toBeVisible();

  await dugme(page, "Linki yenile: Kopyalanan").click();
  await expect(pencere(page)).toContainText("Link yenilensin mi?");
  await expect(pencere(page)).toContainText("Eski link hemen çalışmaz olacak");
  await dugme(page, "Vazgeç").click();
  await expect(pencere(page)).toHaveCount(0);
  expect((await taslakBul(t, id)).linkCode).toBe(linkCode);
  await dugme(page, "Linki yenile: Kopyalanan").click();
  await dugme(page, "Linki yenile").click();
  await expect(pencere(page)).toHaveCount(0);
  await expect(linkKutusu(page)).not.toHaveValue(eski);
  await expect(page.getByText("Kopyalandı", { exact: true })).toHaveCount(0);
  const yeni = await linkKutusu(page).inputValue();
  await ziyaretci.goto(eski);
  await expect(bulunamadi(ziyaretci)).toBeVisible();
  await ziyaretci.goto(yeni);
  await expect(sayfaBasligi(ziyaretci, "Etkinlik")).toBeVisible();
  await baskaTarayici.close();

  // Tarayıcı izin vermezse ya da site HTTPS değilse pano yoktur.
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));
  await dugme(page, "Linki kopyala").click();
  await expect(page.getByText("Kopyalanamadı. Link seçili, elle kopyala.")).toBeVisible();
  await expect(linkKutusu(page)).toBeFocused();
  expect(await page.evaluate(() => {
    const kutu = document.activeElement as HTMLInputElement;
    return kutu.value.slice(kutu.selectionStart!, kutu.selectionEnd!);
  })).toBe(yeni);
});

test("linki yalnızca kulübün yetkilisi yeniler, istekle de; eski sayfadan yenilenmez", async ({ page, context, request, t }) => {
  const yetkili = await t.oturumAc("B Yetkilisi");
  const baskasi = await t.oturumAc("A Yetkilisi");
  const ogrenci = await t.oturumAc("Öğrenci");
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  await kulupAc(t, "A", [baskasi]);
  const kulup = await kulupAc(t, "B", [yetkili]);
  const { id, linkCode } = await linkliAc(t, kulup.id, "B Konseri");
  await context.addCookies(yetkili.cerezler);
  const yenile = async () => {
    await dugme(page, "Linki yenile: B Konseri").click();
    await dugme(page, "Linki yenile").click();
  };

  await page.goto(`/etkinlik/${id}`);
  const istek = await istegiYakala(page, yenile);
  const yetkisizler = [[], ogrenci.cerezler, baskasi.cerezler, yonetici.cerezler];
  const yanitlar = await Promise.all(yetkisizler.map((cerezler) => yenidenGonder(request, istek, cerezler)));
  expect(yanitlar.map((y) => y.status())).toEqual([404, 404, 404, 404]);
  for (const y of yanitlar) expect(await y.text()).not.toContain(linkCode);
  expect((await taslakBul(t, id)).linkCode).toBe(linkCode);
  expect((await yenidenGonder(request, istek, yetkili.cerezler)).status()).toBeLessThan(400);
  const yenilenen = await taslakBul(t, id);
  expect(yenilenen.linkCode).not.toBe(linkCode);

  // Açık kalan sayfa artık eski sürümdedir.
  await page.goto(`/etkinlik/${id}`);
  await dugme(page, "Linki yenile: B Konseri").click();
  await t.db.update(event).set({ version: 9 }).where(eq(event.id, id));
  await dugme(page, "Linki yenile").click();
  await expect(pencere(page)).toContainText("başka yerde değiştirilmiş");
  await dugme(page, "Kapat").click();
  expect((await taslakBul(t, id)).linkCode).toBe(yenilenen.linkCode);

  await dugme(page, "Linki yenile: B Konseri").click();
  await yetkiyiKaldir(t, kulup.id, yetkili.id);
  await dugme(page, "Linki yenile").click();
  await expect(bulunamadi(page)).toBeVisible();
  expect((await taslakBul(t, id)).linkCode).toBe(yenilenen.linkCode);
});

test("kulüp sayfasında yalnızca linkli etkinliğin afişinde etiket vardır", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Etiket", [yetkili]);
  await linkliAc(t, kulup.id, "Linkli Taslak", { status: "taslak" });
  await linkliAc(t, kulup.id, "Linkli Yayında");
  await linkliAc(t, kulup.id, "Linkli İptal", { status: "iptal" });
  await taslakAc(t, kulup.id, "Açık Yayında", { status: "yayinda" });
  await context.addCookies(yetkili.cerezler);
  await page.goto(`/kulup/${kulup.id}`);
  for (const ad of ["Linkli Taslak", "Linkli Yayında", "Linkli İptal"]) await expect(afis(page, ad)).toContainText("Yalnızca linkle");
  await expect(afis(page, "Linkli İptal")).toContainText("İptal edildi");
  await expect(afis(page, "Açık Yayında")).not.toContainText("Yalnızca linkle");
});

test("adını onaylamamış yetkili, linkli etkinlikte önce ad onayına gider; adrese kod yazılmaz", async ({ page, context, t }) => {
  const adsiz = await t.oturumAc("Adsız", { onayli: false });
  const kulup = await kulupAc(t, "Adsız", [adsiz]);
  const { id, linkCode } = await linkliAc(t, kulup.id, "Onay Bekler", { status: "taslak" });
  await context.addCookies(adsiz.cerezler);
  for (const yol of [`/etkinlik/${id}`, `/link/${linkCode}`]) {
    await page.goto(yol);
    await expect(page).toHaveURL(`/ad-onayi?donus=${encodeURIComponent(`/etkinlik/${id}`)}`);
  }
});
