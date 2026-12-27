import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { club, clubMember, event } from "../../db/schema.ts";
import { kulupAdiAnahtari } from "../../kulup/kurallar.ts";
import { RENKLER, type RenkAnahtari } from "../../tasarim/afis-sekilleri.tsx";
import type { testGirisi } from "../test-girisi.ts";
import { istegiYakala, yenidenGonder } from "./istek.ts";
import { test } from "./oturum.ts";

type T = Awaited<ReturnType<typeof testGirisi>>;
type Kisi = Awaited<ReturnType<T["oturumAc"]>>;

const dugme = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
// Next önceki sayfaları gizleyip saklar, yalnızca görünen kutuya bakılır.
const kutu = (page: Page, name: string) => page.getByLabel(name, { exact: true }).filter({ visible: true });
const taslakAcildi = (page: Page) => expect(page.getByRole("heading", { level: 1, name: "Taslak", exact: true })).toBeVisible();
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const bulunamadi = (page: Page) => page.getByRole("heading", { name: "Sayfa bulunamadı" });
const rgb = (renk: RenkAnahtari) =>
  `rgb(${RENKLER[renk].zemin.match(/\w\w/g)!.map((p) => parseInt(p, 16)).join(", ")})`;

async function kulupAc(t: T, ad: string, yetkililer: Kisi[], afis: Partial<typeof club.$inferInsert> = {}) {
  const name = t.kulupAdi(ad);
  const [kulup] = await t.db.insert(club).values({ name, nameKey: kulupAdiAnahtari(name), ...afis }).returning();
  for (const { id } of yetkililer) await t.db.insert(clubMember).values({ clubId: kulup.id, userId: id });
  return kulup;
}
async function taslakAc(t: T, clubId: string, title: string, degisen: Partial<typeof event.$inferInsert> = {}) {
  const [taslak] = await t.db
    .insert(event)
    .values({
      clubId,
      title,
      description: "Gizli açıklama",
      place: "Gizli yer",
      startsAt: new Date("2100-03-14T16:00Z"),
      endsAt: new Date("2100-03-14T18:00Z"),
      capacity: 50,
      posterShape: "satranc",
      posterColor: "turuncu",
      ...degisen,
    })
    .returning();
  return taslak;
}
const taslakBul = async (t: T, id: string) => (await t.db.select().from(event).where(eq(event.id, id)))[0];
const taslakSayisi = (t: T, clubId: string) => t.db.$count(event, eq(event.clubId, clubId));
const yetkiyiKaldir = (t: T, clubId: string, userId: string) =>
  t.db.delete(clubMember).where(and(eq(clubMember.clubId, clubId), eq(clubMember.userId, userId)));

async function doldur(page: Page, degisen: Record<string, string> = {}) {
  const degerler = {
    "Etkinliğin adı": "Bahar konseri",
    Başlangıç: "2100-03-14T19:00",
    Bitiş: "2100-03-14T21:00",
    Yer: "Açık hava sahnesi",
    Kontenjan: "50",
    ...degisen,
  };
  for (const [ad, deger] of Object.entries(degerler)) await kutu(page, ad).fill(deger);
}

test("yetkisiz kişi kulüp ve taslak sayfalarını açamaz, var olan ve olmayan adres aynı yanıtı verir", async ({
  page,
  context,
  request,
  t,
}) => {
  const bYetkilisi = await t.oturumAc("B Yetkilisi");
  const aYetkilisi = await t.oturumAc("A Yetkilisi");
  const ogrenci = await t.oturumAc("Öğrenci");
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  await kulupAc(t, "A Kulübü", [aYetkilisi]);
  const b = await kulupAc(t, "B Kulübü", [bYetkilisi]);
  const taslak = await taslakAc(t, b.id, "Gizli Konser");
  const yollar = (kulupId: string, etkinlikId: string) => [
    `/kulup/${kulupId}`,
    `/kulup/${kulupId}/yeni`,
    `/etkinlik/${etkinlikId}`,
    `/etkinlik/${etkinlikId}/duzenle`,
  ];
  const varOlan = yollar(b.id, taslak.id);
  const olmayanlar = [randomUUID(), randomUUID()];
  const olmayan = yollar(olmayanlar[0], olmayanlar[1]);

  /** Sunucunun gönderdiği yanıtın tamamı, adresteki kimlik ve istek başına değişen değerler dışında. */
  async function yanit(yol: string, cookie: string) {
    const y = await request.get(yol, { headers: { cookie } });
    const govde = await y.text();
    for (const gizli of [b.name, taslak.title, taslak.place, taslak.description]) expect(govde).not.toContain(gizli);
    return { kod: y.status(), uzunluk: govde.length, yazi: govde.replace(/<script[\s\S]*?<\/script>/g, "") };
  }

  for (const kisi of [null, ogrenci, aYetkilisi, yonetici]) {
    await context.clearCookies();
    if (kisi) await context.addCookies(kisi.cerezler);
    const cookie = kisi ? kisi.cerezler.map((c) => `${c.name}=${c.value}`).join("; ") : "";
    const [gercekler, sahteler] = await Promise.all(
      [varOlan, olmayan].map((liste) => Promise.all(liste.map((yol) => yanit(yol, cookie)))),
    );
    expect(gercekler).toEqual(sahteler);
    for (const yol of [varOlan[0], varOlan[2]]) {
      await page.goto(yol);
      await expect(bulunamadi(page)).toBeVisible();
      await expect(page).toHaveTitle("Bulunamadı | Kampüs Etkinlik");
    }
  }

  await context.clearCookies();
  await context.addCookies(bYetkilisi.cerezler);
  await page.goto(`/etkinlik/${taslak.id}`);
  await expect(page.getByRole("heading", { name: "Gizli Konser" })).toBeVisible();
  await expect(page).toHaveTitle("Gizli Konser | Kampüs Etkinlik");
});

test("yetkisiz kişi taslak işlemlerini doğrudan istekle de çağıramaz", async ({ page, context, request, t }) => {
  const bYetkilisi = await t.oturumAc("B Yetkilisi");
  const aYetkilisi = await t.oturumAc("A Yetkilisi");
  const ogrenci = await t.oturumAc("Öğrenci");
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  await kulupAc(t, "A Kulübü", [aYetkilisi]);
  const b = await kulupAc(t, "B Kulübü", [bYetkilisi]);
  const taslak = await taslakAc(t, b.id, "B Konseri");
  await context.addCookies(bYetkilisi.cerezler);

  const islemler = [
    {
      ad: "ekle",
      yol: `/kulup/${b.id}/yeni`,
      yap: async () => {
        await doldur(page);
        await dugme(page, "Taslağı kaydet").click();
      },
      olduMu: async () => (await taslakSayisi(t, b.id)) === 2,
    },
    {
      ad: "düzelt",
      yol: `/etkinlik/${taslak.id}/duzenle`,
      yap: async () => {
        await kutu(page, "Etkinliğin adı").fill("Ele geçirildi");
        await dugme(page, "Kaydet").click();
      },
      olduMu: async () => (await taslakBul(t, taslak.id)).title === "Ele geçirildi",
    },
    {
      ad: "sil",
      yol: `/kulup/${b.id}`,
      yap: async () => {
        await page.getByRole("button", { name: /^Sil: (B Konseri|Ele geçirildi)$/ }).click();
        await dugme(page, "Sil").click();
      },
      olduMu: async () => !(await taslakBul(t, taslak.id)),
    },
  ];
  for (const { ad, yol, yap, olduMu } of islemler) {
    await page.goto(yol);
    const istek = await istegiYakala(page, yap);
    const yetkisizler = [[], ogrenci.cerezler, aYetkilisi.cerezler, yonetici.cerezler];
    const yanitlar = await Promise.all(yetkisizler.map((cerezler) => yenidenGonder(request, istek, cerezler)));
    expect(yanitlar.map((y) => y.status()), ad).toEqual([404, 404, 404, 404]);
    expect(await olduMu(), ad).toBe(false);
    // Aynı istek kulübün yetkilisiyle çalışır, yani ret bozuk bir istekten değildir.
    expect((await yenidenGonder(request, istek, bYetkilisi.cerezler)).status(), ad).toBeLessThan(400);
    expect(await olduMu(), ad).toBe(true);
  }
});

test("yetkisi kaldırılan kişi açık kalan sayfasından işlem yapamaz", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Eski Yetkili");
  const kulup = await kulupAc(t, "Eski", [kisi]);
  const taslak = await taslakAc(t, kulup.id, "Kalan Taslak");
  await context.addCookies(kisi.cerezler);
  const yetkiVer = () => t.db.insert(clubMember).values({ clubId: kulup.id, userId: kisi.id });

  await page.goto(`/etkinlik/${taslak.id}/duzenle`);
  await kutu(page, "Etkinliğin adı").fill("Geç kalan");
  await yetkiyiKaldir(t, kulup.id, kisi.id);
  await dugme(page, "Kaydet").click();
  await expect(bulunamadi(page)).toBeVisible();

  await yetkiVer();
  await page.goto(`/kulup/${kulup.id}`);
  await dugme(page, "Sil: Kalan Taslak").click();
  await yetkiyiKaldir(t, kulup.id, kisi.id);
  await dugme(page, "Sil").click();
  await expect(bulunamadi(page)).toBeVisible();

  await yetkiVer();
  await page.goto(`/kulup/${kulup.id}/yeni`);
  await doldur(page);
  await yetkiyiKaldir(t, kulup.id, kisi.id);
  await dugme(page, "Taslağı kaydet").click();
  await expect(bulunamadi(page)).toBeVisible();

  expect(await taslakSayisi(t, kulup.id)).toBe(1);
  expect(await taslakBul(t, taslak.id)).toEqual(taslak);
  await page.goto("/");
  await expect(link(page, "Eski Yetkili")).toBeVisible();
  await expect(link(page, "Kulüplerim")).toHaveCount(0);
});

test("'Kulüplerim' linkini yalnızca yetkili görür, bütün kulüplerine ulaşır", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Çok Kulüplü");
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  const ogrenci = await t.oturumAc("Öğrenci");
  const kulupler = [await kulupAc(t, "Dans", [yetkili]), await kulupAc(t, "Satranç", [yetkili])];
  const baskasi = await kulupAc(t, "Başkasının", []);

  for (const kisi of [null, ogrenci, yonetici]) {
    await context.clearCookies();
    if (kisi) await context.addCookies(kisi.cerezler);
    await page.goto("/");
    await expect(link(page, kisi?.ad ?? "Giriş yap").first()).toBeVisible();
    await expect(page.locator('a[href^="/kulup"]')).toHaveCount(0);
    await page.goto("/kulup");
    await expect(bulunamadi(page)).toBeVisible();
  }

  await context.clearCookies();
  await context.addCookies(yetkili.cerezler);
  for (const { name } of kulupler) {
    await page.goto("/");
    await link(page, "Kulüplerim").click();
    await expect(page.locator("[data-afis]")).toHaveCount(2);
    await expect(page.getByText(baskasi.name)).toHaveCount(0);
    await link(page, `Taslaklar: ${name}`).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(page.getByText("Henüz taslak yok.")).toBeVisible();
  }
});

test("taslak eklenir, düzenlenir ve onayla silinir; afiş yazdıkça değişir", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Müzik", [yetkili], { posterShape: "konser", posterColor: "mor" });
  await context.addCookies(yetkili.cerezler);
  const afis = page.locator("form [data-afis]").filter({ visible: true });
  const sec = (name: string) => page.getByRole("radio", { name, exact: true }).click();
  const secili = (name: string) => expect(page.getByRole("radio", { name, exact: true })).toBeChecked();

  await page.goto(`/kulup/${kulup.id}`);
  await link(page, "Etkinlik ekle").click();
  await secili("Mor");
  await secili("Konser");
  await expect(afis).toHaveCSS("background-color", rgb("mor"));
  await expect(afis.locator("h2")).toHaveText("Etkinliğin adı");

  await doldur(page, { "Açıklama (isteğe bağlı)": "Kapılar 18.30'da açılır." });
  await expect(afis.locator("h2")).toHaveText("Bahar konseri");
  await expect(afis).toContainText("14 Mart, 19.00");
  await expect(afis).toContainText("50 yer");
  await expect(afis.locator("svg text")).toHaveCount(0);
  await sec("Düz renk");
  await expect(afis.locator("svg text")).toHaveText("14");
  await kutu(page, "Başlangıç").fill("2100-03-04T19:00");
  await expect(afis.locator("svg text")).toHaveText("4");
  await sec("Sarı");
  await expect(afis).toHaveCSS("background-color", rgb("sari"));
  await dugme(page, "Taslağı kaydet").click();

  await taslakAcildi(page);
  await expect(page.getByText("4 Mart 2100 Perşembe, 19.00")).toBeVisible();
  await expect(page.getByText("Kapılar 18.30'da açılır.").filter({ visible: true })).toBeVisible();
  const [kayit] = await t.db.select().from(event).where(eq(event.clubId, kulup.id));
  expect(kayit).toMatchObject({
    title: "Bahar konseri",
    place: "Açık hava sahnesi",
    capacity: 50,
    posterShape: "duz",
    posterColor: "sari",
    status: "taslak",
    createdBy: yetkili.id,
  });

  // Kulüp sayfasında afiş olarak durur, afişe basınca taslak açılır.
  await link(page, kulup.name).click();
  const taslakAfisi = page.locator("[data-afis]", { hasText: "Bahar konseri" }).filter({ visible: true });
  await expect(taslakAfisi).toHaveCSS("background-color", rgb("sari"));
  await expect(taslakAfisi).toContainText("4 Mart, 19.00");
  await taslakAfisi.click({ position: { x: 5, y: 5 } });
  await expect(page).toHaveURL(`/etkinlik/${kayit.id}`);
  await link(page, kulup.name).click();

  // Yeni form boş başlar, az önce eklenenin yazıları durmaz.
  await link(page, "Etkinlik ekle").click();
  await expect(kutu(page, "Etkinliğin adı")).toHaveValue("");
  await link(page, kulup.name).click();

  await link(page, "Düzenle: Bahar konseri").click();
  await expect(kutu(page, "Başlangıç")).toHaveValue("2100-03-04T19:00");
  await expect(kutu(page, "Kontenjan")).toHaveValue("50");
  await secili("Sarı");
  await kutu(page, "Etkinliğin adı").fill("Yaz konseri");
  await sec("Kutlama");
  await dugme(page, "Kaydet").click();
  await taslakAcildi(page);
  await expect(page.getByRole("heading", { name: "Yaz konseri" })).toBeVisible();
  expect(await taslakBul(t, kayit.id)).toMatchObject({ title: "Yaz konseri", posterShape: "kutlama", version: 2 });

  // İkinci düzeltme de sayfa yenilenmeden çalışır.
  await link(page, "Düzenle").click();
  await expect(kutu(page, "Etkinliğin adı")).toHaveValue("Yaz konseri");
  await kutu(page, "Kontenjan").fill("60");
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("60 kişi", { exact: true })).toBeVisible();

  await link(page, kulup.name).click();
  await dugme(page, "Sil: Yaz konseri").click();
  await expect(page.getByRole("alertdialog")).toContainText("Yaz konseri silinecek. Bu geri alınamaz.");
  await dugme(page, "Vazgeç").click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await taslakSayisi(t, kulup.id)).toBe(1);
  await dugme(page, "Sil: Yaz konseri").click();
  await dugme(page, "Sil").click();
  await expect(page.getByText("Henüz taslak yok.")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await taslakSayisi(t, kulup.id)).toBe(0);
});

for (const timezoneId of ["America/Los_Angeles", "Asia/Tokyo"]) {
  test.describe(`tarayıcının saati ${timezoneId}`, () => {
    test.use({ timezoneId });
    test("girilen ve görünen saat Türkiye saatidir", async ({ page, context, t }) => {
      const yetkili = await t.oturumAc("Gezgin");
      const kulup = await kulupAc(t, "Gezgin", [yetkili]);
      await context.addCookies(yetkili.cerezler);
      await page.goto(`/kulup/${kulup.id}/yeni`);
      expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(timezoneId);
      // Gece yarısından hemen sonrası: UTC'de ve Los Angeles'ta gün bir öncekidir.
      await doldur(page, { Başlangıç: "2100-03-14T00:30", Bitiş: "2100-03-14T23:45" });
      await expect(page.locator("form [data-afis] svg text")).toHaveText("14");
      await dugme(page, "Taslağı kaydet").click();
      await expect(page.getByText("14 Mart 2100 Pazar, 00.30")).toBeVisible();
      await expect(page.getByText("14 Mart 2100 Pazar, 23.45")).toBeVisible();
      await expect(page.locator("[data-afis] svg text").filter({ visible: true })).toHaveText("14");
      const [kayit] = await t.db.select().from(event).where(eq(event.clubId, kulup.id));
      expect(kayit.startsAt.toISOString()).toBe("2100-03-13T21:30:00.000Z");
      expect(kayit.endsAt.toISOString()).toBe("2100-03-14T20:45:00.000Z");

      await link(page, "Düzenle").click();
      await expect(kutu(page, "Başlangıç")).toHaveValue("2100-03-14T00:30");
      await kutu(page, "Kontenjan").fill("51");
      await dugme(page, "Kaydet").click();
      await expect(page.getByText("51 kişi")).toBeVisible();
      expect((await taslakBul(t, kayit.id)).startsAt).toEqual(kayit.startsAt);
    });
  });
}

test("hata çıkınca, bağlantı kopsa bile, yazılanlar kaybolmaz", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Hatalı", [yetkili]);
  await context.addCookies(yetkili.cerezler);
  await page.goto(`/kulup/${kulup.id}/yeni`);
  const yazilan = {
    "Etkinliğin adı": "Uzun ".repeat(17).trim(), // 84 karakter
    Başlangıç: "2100-03-14T19:00",
    Bitiş: "2100-03-14T18:00",
    Yer: "Amfi 1",
    Kontenjan: "0",
    "Açıklama (isteğe bağlı)": "Birinci satır\nİkinci satır",
  };
  await doldur(page, yazilan);
  await page.getByRole("radio", { name: "Yeşil", exact: true }).click();
  await page.getByRole("radio", { name: "Kamp", exact: true }).click();
  const duruyor = async (beklenen: Record<string, string>) => {
    for (const [ad, deger] of Object.entries(beklenen)) await expect(kutu(page, ad)).toHaveValue(deger);
    await expect(page.getByRole("radio", { name: "Yeşil", exact: true })).toBeChecked();
    await expect(page.getByRole("radio", { name: "Kamp", exact: true })).toBeChecked();
  };

  await dugme(page, "Taslağı kaydet").click();
  await expect(page.getByText("En fazla 80 karakter olabilir, 4 karakter fazla.")).toBeVisible();
  await expect(page.getByText("Bitiş, başlangıçtan sonra olmalı.")).toBeVisible();
  await expect(page.getByText("Kontenjan 1 ile 1000 arasında bir tam sayı olmalı.")).toBeVisible();
  await expect(kutu(page, "Etkinliğin adı")).toBeFocused();
  await duruyor(yazilan);

  const duzeltilen = { ...yazilan, "Etkinliğin adı": "Kısa ad", Bitiş: "2100-03-14T20:00", Kontenjan: "1000" };
  await doldur(page, duzeltilen);
  await context.setOffline(true);
  await dugme(page, "Taslağı kaydet").click();
  await expect(page.getByText("Bağlantı kurulamadı, kaydedilmedi.")).toBeVisible();
  await duruyor(duzeltilen);
  expect(await taslakSayisi(t, kulup.id)).toBe(0);

  await context.setOffline(false);
  await dugme(page, "Taslağı kaydet").click();
  await expect(page.getByText("1000 kişi", { exact: true })).toBeVisible();
  expect(await taslakSayisi(t, kulup.id)).toBe(1);
});

test("başka yerde değişen taslağın üzerine yazılmaz", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Eski Form", [yetkili]);
  const { id } = await taslakAc(t, kulup.id, "İlk hali");
  await context.addCookies(yetkili.cerezler);
  await page.goto(`/etkinlik/${id}/duzenle`);
  await kutu(page, "Yer").fill("Benim yazdığım yer");

  const diger = await context.newPage();
  await diger.goto(`/etkinlik/${id}/duzenle`);
  await kutu(diger, "Etkinliğin adı").fill("Arkadaşımın düzelttiği");
  await dugme(diger, "Kaydet").click();
  await taslakAcildi(diger);

  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Bu taslak başka yerde değiştirilmiş")).toBeVisible();
  await expect(kutu(page, "Yer")).toHaveValue("Benim yazdığım yer");
  expect(await taslakBul(t, id)).toMatchObject({ title: "Arkadaşımın düzelttiği", place: "Gizli yer", version: 2 });

  // Sayfadan çıkıp dönünce de eski form yeni sürüm sanılmaz.
  await link(page, kulup.name).click();
  await link(page, "Düzenle: Arkadaşımın düzelttiği").click();
  await expect(kutu(page, "Etkinliğin adı")).toHaveValue("Arkadaşımın düzelttiği");
  await expect(kutu(page, "Yer")).toHaveValue("Gizli yer");
  await kutu(page, "Yer").fill("Benim yazdığım yer");
  await dugme(page, "Kaydet").click();
  await taslakAcildi(page);
  expect(await taslakBul(t, id)).toMatchObject({
    title: "Arkadaşımın düzelttiği",
    place: "Benim yazdığım yer",
    version: 3,
  });
});

test("açıklamadaki HTML ve link düz yazı olarak görünür", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Düz Yazı", [yetkili]);
  await context.addCookies(yetkili.cerezler);
  const kod = `<img src=x onerror="window.calisti=1"><script>window.calisti=1</script>`;
  const aciklama = `${kod}\n<a href="https://ornek.com">tıkla</a> https://ornek.com`;
  await page.goto(`/kulup/${kulup.id}/yeni`);
  await doldur(page, { "Etkinliğin adı": `<b>Kalın</b>`, Yer: `<i>Amfi</i>`, "Açıklama (isteğe bağlı)": aciklama });
  await dugme(page, "Taslağı kaydet").click();
  for (let i = 0; i < 2; i++) {
    await taslakAcildi(page);
    await expect(page.getByRole("heading", { name: "<b>Kalın</b>" })).toBeVisible();
    await expect(page.getByText("<i>Amfi</i>", { exact: true })).toBeVisible();
    const yazi = page.locator("main p", { hasText: "onerror" }).filter({ visible: true });
    expect(await yazi.innerText()).toBe(aciklama);
    await expect(page.locator('a[href*="ornek.com"], main img, main b, main i')).toHaveCount(0);
    expect(await page.evaluate(() => "calisti" in window)).toBe(false);
    await page.reload(); // Sayfa sunucudan ilk açılışta da aynı görünür.
  }
});

test("sayfadan gönderilen listede olmayan şekil ve renk reddedilir", async ({ page, context, t }) => {
  const yetkili = await t.oturumAc("Yetkili");
  const kulup = await kulupAc(t, "Kötü Afiş", [yetkili]);
  await context.addCookies(yetkili.cerezler);
  for (const [alan, hata] of [
    ["sekil", "Bu şekil listede yok."],
    ["renk", "Bu renk listede yok."],
  ]) {
    await page.goto(`/kulup/${kulup.id}/yeni`);
    await doldur(page);
    await page.locator(`input[name=${alan}]`).evaluate((e) => {
      (e as HTMLInputElement).value = "<svg onload=alert(1)>";
    });
    await dugme(page, "Taslağı kaydet").click();
    await expect(page.getByText(hata)).toBeVisible();
  }
  expect(await taslakSayisi(t, kulup.id)).toBe(0);
});
