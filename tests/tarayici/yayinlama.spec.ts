import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { event } from "../../db/schema.ts";
import { bulunamadi, dugme, kulupAc, kutu, link, taslakAc, taslakBul, yetkiyiKaldir } from "./etkinlik.ts";
import { istegiYakala, sayfaIste, yanitinIcerigi, yenidenGonder } from "./istek.ts";
import { test } from "./oturum.ts";

// Ana sayfayı bütün testler paylaşır, bu yüzden her test yalnızca kendi etkinliğinin adına bakar.
const afis = (page: Page, baslik: string) =>
  page.locator("[data-afis]").filter({ visible: true, has: page.getByRole("heading", { name: baslik, exact: true }) });
const sayfaBasligi = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const pencere = (page: Page) => page.getByRole("alertdialog");
async function anaSayfa(page: Page) {
  await page.goto("/");
  await expect(page.getByText("…", { exact: true })).toHaveCount(0);
}

test("etkinlik yayınlanır, düzenlenir ve iptal edilir; hepsi listede hemen görünür", async ({ page, context, browser, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Müzik", [yetkili]);
  const ad = t.kulupAdi("Konser");
  const { id } = await taslakAc(t, kulup.id, ad, { place: "Amfi 1" });
  await context.addCookies(yetkili.cerezler);
  const ziyaretciSayfasi = await browser.newContext({ timezoneId: "America/Los_Angeles" });
  const ziyaretci = await ziyaretciSayfasi.newPage();

  await anaSayfa(ziyaretci);
  await expect(afis(ziyaretci, ad)).toHaveCount(0);
  await ziyaretci.goto(`/etkinlik/${id}`);
  await expect(bulunamadi(ziyaretci)).toBeVisible();

  // Yetkili listeyi önceden açmış olsa da yeni halini görür.
  await anaSayfa(page);
  await expect(afis(page, ad)).toHaveCount(0);
  await link(page, "Kulüplerim").click();
  await link(page, `Etkinlikler: ${kulup.name}`).click();
  await afis(page, ad).click({ position: { x: 5, y: 5 } });
  await dugme(page, `Yayınla: ${ad}`).click();
  await expect(pencere(page)).toContainText("Etkinlik yayınlansın mı?");
  await dugme(page, "Vazgeç").click();
  await expect(pencere(page)).toHaveCount(0);
  expect((await taslakBul(t, id)).status).toBe("taslak");
  await dugme(page, `Yayınla: ${ad}`).click();
  await dugme(page, "Yayınla").click();
  await expect(sayfaBasligi(page, "Etkinlik")).toBeVisible();
  await expect(pencere(page)).toHaveCount(0);
  await expect(dugme(page, `Yayınla: ${ad}`)).toHaveCount(0);

  const listeyeGit = async () => {
    await link(page, kulup.name).click();
    await link(page, "Kulüplerim").click();
    await link(page, "Ana sayfa").click();
    await expect(sayfaBasligi(page, "Bu hafta ne var?")).toBeVisible();
    await expect(page.getByText("…", { exact: true }).filter({ visible: true })).toHaveCount(0);
  };
  await listeyeGit();
  await expect(afis(page, ad)).toContainText("50 yer kaldı");
  await anaSayfa(ziyaretci);
  await expect(afis(ziyaretci, ad)).toContainText("14 Mart, 19.00");
  await afis(ziyaretci, ad).click({ position: { x: 5, y: 5 } });
  await expect(ziyaretci).toHaveURL(`/etkinlik/${id}`);
  await expect(sayfaBasligi(ziyaretci, "Etkinlik")).toBeVisible();
  await expect(ziyaretci).toHaveTitle(`${ad} | Kampüs Etkinlik`);
  await expect(ziyaretci.getByText("14 Mart 2100 Pazar, 19.00")).toBeVisible();
  await expect(ziyaretci.getByText("50 kişi", { exact: true })).toBeVisible();
  await expect(ziyaretci.getByText("50 yer kaldı", { exact: true }).filter({ visible: true })).toBeVisible();
  // Ziyaretçide yetkilinin düğmeleri yoktur, "Kaydol" da girişe götüren bir linktir.
  await expect(link(ziyaretci, "Kaydol")).toBeVisible();
  await expect(ziyaretci.locator("main button")).toHaveCount(0);
  await expect(ziyaretci.locator('a[href*="duzenle"]')).toHaveCount(0);
  await link(ziyaretci, "Ana sayfa").click();
  await expect(sayfaBasligi(ziyaretci, "Bu hafta ne var?")).toBeVisible();

  await page.goto(`/etkinlik/${id}`);
  await link(page, "Düzenle").click();
  await expect(sayfaBasligi(page, "Etkinliği düzenle")).toBeVisible();
  await kutu(page, "Kontenjan").fill("75");
  await kutu(page, "Başlangıç").fill("2100-03-14T18:30");
  await dugme(page, "Kaydet").click();
  await expect(sayfaBasligi(page, "Etkinlik")).toBeVisible();
  await listeyeGit();
  await expect(afis(page, ad)).toContainText("75 yer kaldı");
  await anaSayfa(ziyaretci);
  await expect(afis(ziyaretci, ad)).toContainText("14 Mart, 18.30");

  await afis(page, ad).click({ position: { x: 5, y: 5 } });
  await dugme(page, `İptal et: ${ad}`).click();
  await expect(pencere(page)).toContainText("Bu geri alınamaz");
  await dugme(page, "Vazgeç").click();
  expect((await taslakBul(t, id)).status).toBe("yayinda");
  await dugme(page, `İptal et: ${ad}`).click();
  await dugme(page, "İptal et").click();
  await expect(sayfaBasligi(page, "İptal edildi")).toBeVisible();
  await expect(page.locator("main").filter({ visible: true }).getByRole("button")).toHaveCount(0);
  await expect(link(page, "Düzenle")).toHaveCount(0);
  await listeyeGit();
  await expect(afis(page, ad)).toHaveCount(0);

  await anaSayfa(ziyaretci);
  await expect(afis(ziyaretci, ad)).toHaveCount(0);
  await ziyaretci.goto(`/etkinlik/${id}`);
  await expect(sayfaBasligi(ziyaretci, "İptal edildi")).toBeVisible();
  await expect(ziyaretci).toHaveTitle(`İptal edildi: ${ad} | Kampüs Etkinlik`);
  // Düzenleme adresi de artık etkinliğin sayfasına döner.
  await page.goto(`/etkinlik/${id}/duzenle`);
  await expect(page).toHaveURL(`/etkinlik/${id}`);
  await expect(sayfaBasligi(page, "İptal edildi")).toBeVisible();
  await ziyaretciSayfasi.close();
});

test("taslak; sayfada, sekme başlığında ve link önizlemesinde olmayan adresten ayırt edilemez", async ({ request, t }) => {
  const yetkili = await t.oturumAc("B Yetkilisi");
  const baskasi = await t.oturumAc("A Yetkilisi", { yonetici: true });
  await kulupAc(t, "A", [baskasi]);
  const kulup = await kulupAc(t, "B", [yetkili]);
  const taslak = await taslakAc(t, kulup.id, "Gizli Konser");
  const gizliler = [taslak.title, taslak.place, taslak.description, kulup.name];

  const istemciler: Record<string, Record<string, string>> = {
    tarayici: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0" },
    whatsapp: { "user-agent": "WhatsApp/2.23.20.0" },
    facebook: { "user-agent": "facebookexternalhit/1.1" },
    twitter: { "user-agent": "Twitterbot/1.0" },
    google: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
    "site içi geçiş": { rsc: "1" },
  };
  async function yanit(id: string, basliklar: Record<string, string>, cookie: string) {
    const y = await sayfaIste(request, `/etkinlik/${id}`, basliklar, cookie);
    const govde = await y.text();
    const icerik = { kod: y.status(), basliklar: Object.keys(y.headers()).toSorted(), ...yanitinIcerigi(govde, id) };
    return { govde, icerik };
  }
  const cerez = (kisi: typeof yetkili) => kisi.cerezler.map((c) => `${c.name}=${c.value}`).join("; ");

  for (const [ad, basliklar] of Object.entries(istemciler)) {
    for (const cookie of ["", cerez(baskasi)]) {
      const [gercek, sahte] = await Promise.all([taslak.id, randomUUID()].map((id) => yanit(id, basliklar, cookie)));
      for (const gizli of gizliler) expect(gercek.govde, ad).not.toContain(gizli);
      expect(gercek.icerik, ad).toEqual(sahte.icerik);
      expect(gercek.govde, ad).toContain("Bulunamadı | Kampüs Etkinlik");
      expect(gercek.govde, ad).not.toContain("og:title");
    }
  }

  // Aynı istekler yayınlanınca başlığı ve önizlemeyi verir, yani yukarıdaki ret bozuk bir istekten değildir.
  await t.db.update(event).set({ status: "yayinda" }).where(eq(event.id, taslak.id));
  for (const [ad, basliklar] of Object.entries(istemciler)) {
    const { govde, icerik } = await yanit(taslak.id, basliklar, "");
    expect(icerik.kod, ad).toBe(200);
    expect(govde, ad).toContain("Gizli Konser | Kampüs Etkinlik");
    if (basliklar.rsc) continue;
    expect(govde, ad).toContain('<meta property="og:title" content="Gizli Konser | Kampüs Etkinlik"/>');
    expect(govde, ad).toContain(`<meta property="og:description" content="14 Mart, 19.00, Gizli yer. ${kulup.name}."/>`);
  }
});

test("yetkisiz kişi yayınlama, düzenleme ve iptali doğrudan istekle de çağıramaz", async ({ page, context, request, t }) => {
  const yetkili = await t.oturumAc("B Yetkilisi");
  const baskasi = await t.oturumAc("A Yetkilisi");
  const ogrenci = await t.oturumAc("Öğrenci");
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  await kulupAc(t, "A", [baskasi]);
  const kulup = await kulupAc(t, "B", [yetkili]);
  const { id } = await taslakAc(t, kulup.id, "B Konseri");
  await context.addCookies(yetkili.cerezler);
  const bul = () => taslakBul(t, id);

  for (const { ad, yol, yap, olduMu } of [
    {
      ad: "yayınla",
      yol: `/etkinlik/${id}`,
      yap: async () => {
        await dugme(page, "Yayınla: B Konseri").click();
        await dugme(page, "Yayınla").click();
      },
      olduMu: async () => (await bul()).status === "yayinda",
    },
    {
      ad: "düzenle",
      yol: `/etkinlik/${id}/duzenle`,
      yap: async () => {
        await kutu(page, "Kontenjan").fill("7");
        await dugme(page, "Kaydet").click();
      },
      olduMu: async () => (await bul()).capacity === 7,
    },
    {
      ad: "iptal",
      yol: `/etkinlik/${id}`,
      yap: async () => {
        await dugme(page, "İptal et: B Konseri").click();
        await dugme(page, "İptal et").click();
      },
      olduMu: async () => (await bul()).status === "iptal",
    },
  ]) {
    await page.goto(yol);
    const istek = await istegiYakala(page, yap);
    const yetkisizler = [[], ogrenci.cerezler, baskasi.cerezler, yonetici.cerezler];
    const yanitlar = await Promise.all(yetkisizler.map((cerezler) => yenidenGonder(request, istek, cerezler)));
    expect(yanitlar.map((y) => y.status()), ad).toEqual([404, 404, 404, 404]);
    expect(await olduMu(), ad).toBe(false);
    expect((await yenidenGonder(request, istek, yetkili.cerezler)).status(), ad).toBeLessThan(400);
    expect(await olduMu(), ad).toBe(true);
  }
});

test("yetkisi kaldırılan kişi açık sayfasından yayınlayamaz ve iptal edemez", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Eski Yetkili");
  const kulupler = [await kulupAc(t, "Bir", [kisi]), await kulupAc(t, "İki", [kisi])];
  const taslak = await taslakAc(t, kulupler[0].id, "Taslak Kalan");
  const yayinda = await taslakAc(t, kulupler[1].id, "Yayında Kalan", { status: "yayinda" });
  await context.addCookies(kisi.cerezler);
  for (const [kayit, ad, sonra] of [
    [taslak, "Yayınla", bulunamadi(page)],
    // Yayındaki etkinliği artık herkes gibi görür, düğmeleri kalkar.
    [yayinda, "İptal et", page.getByRole("link", { name: "Ana sayfa", exact: true })],
  ] as const) {
    await page.goto(`/etkinlik/${kayit.id}`);
    await dugme(page, `${ad}: ${kayit.title}`).click();
    await yetkiyiKaldir(t, kayit.clubId, kisi.id);
    await dugme(page, ad).click();
    await expect(sonra).toBeVisible();
    await expect(page.getByRole("button", { name: /^(Yayınla|İptal et|Sil)/ })).toHaveCount(0);
    expect(await taslakBul(t, kayit.id)).toEqual(kayit);
  }
});

test("eski sayfadan yayınlanmaz ve iptal edilmez, nedeni yazar; pencere kapanınca güncel hali görünür", async ({
  page,
  context,
  t,
}) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Eski Sayfa", [yetkili]);
  const { id } = await taslakAc(t, kulup.id, "İlk adı");
  await context.addCookies(yetkili.cerezler);
  const baskaYerde = (degisen: Partial<typeof event.$inferInsert>, version: number) =>
    t.db.update(event).set({ ...degisen, version }).where(eq(event.id, id));

  await page.goto(`/etkinlik/${id}`);
  await dugme(page, "Yayınla: İlk adı").click();
  await baskaYerde({ title: "İkinci ad" }, 2);
  await dugme(page, "Yayınla").click();
  await expect(pencere(page)).toContainText("başka yerde değiştirilmiş");
  await expect(dugme(page, "Yayınla")).toHaveCount(0);
  await dugme(page, "Kapat").click();
  expect((await taslakBul(t, id)).status).toBe("taslak");
  await dugme(page, "Yayınla: İkinci ad").click();
  await dugme(page, "Yayınla").click();
  await expect(sayfaBasligi(page, "Etkinlik")).toBeVisible();

  await dugme(page, "İptal et: İkinci ad").click();
  await baskaYerde({ title: "Üçüncü ad" }, 4);
  await dugme(page, "İptal et").click();
  await expect(pencere(page)).toContainText("başka yerde değiştirilmiş");
  await dugme(page, "Kapat").click();
  await expect(afis(page, "Üçüncü ad")).toBeVisible();
  expect((await taslakBul(t, id)).status).toBe("yayinda");

  // Form açıkken iptal edilir ya da başlarsa kaydedilmez, yazılanlar durur.
  await link(page, "Düzenle").click();
  await kutu(page, "Yer").fill("Yeni yer");
  await baskaYerde({ startsAt: new Date(Date.now() - 60_000) }, 4);
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Etkinlik başladı, bilgileri artık değiştirilemez.").filter({ visible: true })).toBeVisible();
  await baskaYerde({ status: "iptal" }, 5);
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Bu etkinlik iptal edildi, artık değiştirilemez.")).toBeVisible();
  await expect(kutu(page, "Yer")).toHaveValue("Yeni yer");
  expect(await taslakBul(t, id)).toMatchObject({ place: "Gizli yer", status: "iptal", version: 5 });
});

test("geçmiş tarihli taslak yayınlanamaz; başlayan etkinlik iptal edilir, biten edilemez", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Saat", [yetkili]);
  const once = (dakika: number) => new Date(Date.now() - dakika * 60_000);
  const taslak = await taslakAc(t, kulup.id, "Geç Kalan", { startsAt: once(1) });
  const baslayan = await taslakAc(t, kulup.id, "Başlayan", { startsAt: once(1), status: "yayinda" });
  const biten = await taslakAc(t, kulup.id, "Biten", { startsAt: once(9), endsAt: once(1), status: "yayinda" });
  await context.addCookies(yetkili.cerezler);

  await page.goto(`/etkinlik/${taslak.id}`);
  await dugme(page, "Yayınla: Geç Kalan").click();
  await dugme(page, "Yayınla").click();
  await expect(pencere(page)).toContainText("Başlangıcı geçmişte olan etkinlik yayınlanamaz.");
  expect((await taslakBul(t, taslak.id)).status).toBe("taslak");

  await page.goto(`/etkinlik/${biten.id}/duzenle`);
  await expect(page).toHaveURL(`/etkinlik/${biten.id}`);
  await expect(sayfaBasligi(page, "Sona erdi")).toBeVisible();
  await expect(page.locator("main button")).toHaveCount(0);

  await page.goto(`/etkinlik/${baslayan.id}/duzenle`);
  await expect(page).toHaveURL(`/etkinlik/${baslayan.id}`);
  await expect(link(page, "Düzenle")).toHaveCount(0);
  await dugme(page, "İptal et: Başlayan").click();
  // Pencere açıkken biterse iptal edilmez.
  await t.db.update(event).set({ startsAt: once(9), endsAt: once(1) }).where(eq(event.id, baslayan.id));
  await dugme(page, "İptal et").click();
  await expect(sayfaBasligi(page, "Sona erdi")).toBeVisible();
  expect((await taslakBul(t, baslayan.id)).status).toBe("yayinda");
});

test("bağlantı kopunca iptal penceresi nedenini yazar", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Kopuk", [yetkili]);
  const { id } = await taslakAc(t, kulup.id, "Kopan", { status: "yayinda" });
  await context.addCookies(yetkili.cerezler);
  await page.goto(`/etkinlik/${id}`);
  await dugme(page, "İptal et: Kopan").click();
  await context.setOffline(true);
  await dugme(page, "İptal et").click();
  await expect(pencere(page)).toContainText("Bağlantı kurulamadı.");
  await context.setOffline(false);
  await dugme(page, "Kapat").click();
  await dugme(page, "İptal et: Kopan").click();
  await expect(pencere(page)).not.toContainText("Bağlantı kurulamadı.");
  await dugme(page, "İptal et").click();
  await expect(sayfaBasligi(page, "İptal edildi")).toBeVisible();
});

test("kulüp sayfasında taslaklar, yayındakiler ve geçmiş ayrı durur", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Gruplar", [yetkili]);
  const once = (dakika: number) => new Date(Date.now() - dakika * 60_000);
  await context.addCookies(yetkili.cerezler);
  await page.goto(`/kulup/${kulup.id}`);
  await expect(page.getByText("Henüz taslak yok.")).toBeVisible();
  await expect(page.getByText("Şu an yayında etkinlik yok.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Geçmiş ve iptal edilenler" })).toHaveCount(0);

  await taslakAc(t, kulup.id, "Bir Taslak");
  await taslakAc(t, kulup.id, "Bir Yayında", { status: "yayinda" });
  await taslakAc(t, kulup.id, "Bir İptal", { status: "iptal" });
  await taslakAc(t, kulup.id, "Bir Biten", { status: "yayinda", startsAt: once(9), endsAt: once(1) });
  await page.reload();
  const bolum = (name: string) => page.getByRole("region", { name, exact: true });
  await expect(bolum("Taslaklar").locator("h2")).toHaveText(["Taslaklar", "Bir Taslak"]);
  await expect(bolum("Yayındakiler").locator("h2")).toHaveText(["Yayındakiler", "Bir Yayında"]);
  const gecmis = bolum("Geçmiş ve iptal edilenler");
  await expect(gecmis.locator("h2")).toHaveText(["Geçmiş ve iptal edilenler", "Bir İptal", "Bir Biten"]);
  await expect(gecmis).toContainText("İptal edildi");
  await expect(gecmis).toContainText("Sona erdi");
  // Yalnızca taslak silinir, geçmişte yapılacak bir şey yoktur.
  await expect(page.getByRole("button", { name: /^Sil:/ })).toHaveCount(1);
  await expect(link(page, "Düzenle: Bir Yayında")).toBeVisible();
  await expect(gecmis.getByRole("button")).toHaveCount(0);
});
