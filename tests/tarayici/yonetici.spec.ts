import { expect, type APIRequestContext, type Page, type Request } from "@playwright/test";
import { eq } from "drizzle-orm";
import { club, clubMember, user } from "../../db/schema.ts";
import { kulupAdiAnahtari } from "../../kulup/kurallar.ts";
import { RENKLER, type RenkAnahtari } from "../../tasarim/afis-sekilleri.tsx";
import type { testGirisi } from "../test-girisi.ts";
import { test } from "./oturum.ts";

type T = Awaited<ReturnType<typeof testGirisi>>;

const dugme = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const kutu = (page: Page, name: string) => page.getByRole("textbox", { name });
const rgb = (renk: RenkAnahtari) =>
  `rgb(${RENKLER[renk].zemin.match(/\w\w/g)!.map((p) => parseInt(p, 16)).join(", ")})`;

async function kulupAc(t: T, ad: string) {
  const name = t.kulupAdi(ad);
  const [kulup] = await t.db.insert(club).values({ name, nameKey: kulupAdiAnahtari(name) }).returning();
  return kulup;
}
const kulupBul = async (t: T, ad: string) =>
  (await t.db.select().from(club).where(eq(club.nameKey, kulupAdiAnahtari(ad))))[0];
const yetkiliSayisi = (t: T, kulupId: string) => t.db.$count(clubMember, eq(clubMember.clubId, kulupId));

test("yönetici olmayan kişi yönetici sayfalarını açamaz ve linkini görmez", async ({ page, context, t }) => {
  const kulup = await kulupAc(t, "Gizli Kulüp");
  const ogrenci = await t.oturumAc("Öğrenci");
  const yetkili = await t.oturumAc("Yetkili");
  await t.db.insert(clubMember).values({ clubId: kulup.id, userId: yetkili.id });

  for (const kisi of [null, ogrenci, yetkili]) {
    await context.clearCookies();
    if (kisi) await context.addCookies(kisi.cerezler);
    for (const yol of ["/yonetici", "/yonetici/kulup/yeni", `/yonetici/kulup/${kulup.id}`]) {
      const yanit = await page.goto(yol);
      await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
      await expect(page).toHaveTitle("Bulunamadı | Kampüs Etkinlik");
      expect(page.url()).toContain(yol);
      // Sayfanın içeriği gizlenmiş olarak da gönderilmez.
      expect(await yanit!.text()).not.toContain(kulup.name);
    }
    for (const yol of kisi ? ["/", "/profil"] : ["/"]) {
      await page.goto(yol);
      await expect(page.getByRole("link", { name: kisi && yol === "/" ? kisi.ad : /Giriş yap|Ana sayfa/ })).toBeVisible();
      await expect(page.locator('a[href*="yonetici"]')).toHaveCount(0);
    }
  }
});

/** Yöneticinin tarayıcısından çıkan işlem isteğini yakalar ve sunucuya ulaşmadan durdurur. */
async function istegiYakala(page: Page, yap: () => Promise<void>): Promise<Request> {
  const islemMi = (istek: Request) => istek.method() === "POST" && "next-action" in istek.headers();
  await page.route("**/*", (yol) => (islemMi(yol.request()) ? yol.abort() : yol.fallback()));
  const [istek] = await Promise.all([page.waitForRequest(islemMi), yap()]);
  await page.unrouteAll();
  return istek;
}

async function yenidenGonder(request: APIRequestContext, istek: Request, cerezler: { name: string; value: string }[]) {
  const basliklar = await istek.allHeaders();
  const headers: Record<string, string> = {
    origin: new URL(istek.url()).origin,
    cookie: cerezler.map((c) => `${c.name}=${c.value}`).join("; "),
  };
  for (const ad of ["accept", "content-type", "next-action", "next-router-state-tree"]) headers[ad] = basliklar[ad];
  return request.post(istek.url(), { headers, data: istek.postDataBuffer()!, maxRedirects: 0 });
}

test("yönetici olmayan kişi işlemleri doğrudan istekle de çağıramaz", async ({ page, context, request, t }) => {
  const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
  const ogrenci = await t.oturumAc("Öğrenci");
  const yetkili = await t.oturumAc("Yetkili");
  const aday = await t.oturumAc("Aday");
  const kulup = await kulupAc(t, "İstek Kulübü");
  await t.db.insert(clubMember).values({ clubId: kulup.id, userId: yetkili.id });
  await context.addCookies(yonetici.cerezler);

  const yeniAd = t.kulupAdi("İstekle Eklenen");
  const duzeltilenAd = t.kulupAdi("İstekle Düzeltilen");
  const kulupSayfasi = `/yonetici/kulup/${kulup.id}`;

  const islemler = [
    {
      ad: "kulüp ekle",
      yol: "/yonetici/kulup/yeni",
      yap: async () => {
        await kutu(page, "Kulübün adı").fill(yeniAd);
        await dugme(page, "Kulübü ekle").click();
      },
      olduMu: async () => Boolean(await kulupBul(t, yeniAd)),
    },
    {
      ad: "kulübü düzelt",
      yol: kulupSayfasi,
      yap: async () => {
        await kutu(page, "Kulübün adı").fill(duzeltilenAd);
        await dugme(page, "Kaydet").click();
      },
      olduMu: async () => Boolean(await kulupBul(t, duzeltilenAd)),
    },
    {
      ad: "yetkili ata",
      yol: kulupSayfasi,
      yap: async () => {
        await kutu(page, "e-postası").fill(aday.eposta);
        await dugme(page, "Yetkili yap").click();
      },
      olduMu: async () => (await yetkiliSayisi(t, kulup.id)) === 2,
    },
    {
      ad: "yetkiyi kaldır",
      yol: kulupSayfasi,
      yap: async () => {
        await dugme(page, "Yetkiyi kaldır: Yetkili").click();
        await dugme(page, "Yetkiyi kaldır").click();
      },
      olduMu: async () =>
        !(await t.db.select().from(clubMember).where(eq(clubMember.userId, yetkili.id))).length,
    },
  ];

  for (const { ad, yol, yap, olduMu } of islemler) {
    await page.goto(yol);
    const istek = await istegiYakala(page, yap);
    for (const cerezler of [[], ogrenci.cerezler, yetkili.cerezler]) {
      const yanit = await yenidenGonder(request, istek, cerezler);
      expect(yanit.status(), ad).toBe(404);
      expect(await olduMu(), ad).toBe(false);
    }
    // Aynı istek yöneticiyle çalışır, yani ret bozuk bir istekten değildir.
    expect((await yenidenGonder(request, istek, yonetici.cerezler)).status(), ad).toBeLessThan(400);
    expect(await olduMu(), ad).toBe(true);
  }
});

test("yöneticiliği geri alınan kişinin açık kalmış sayfası da çalışmaz", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Eski Yönetici", { yonetici: true });
  await context.addCookies(kisi.cerezler);
  await page.goto("/");
  await page.getByRole("link", { name: "Yönetici", exact: true }).click();
  await page.getByRole("link", { name: "Kulüp ekle" }).click();
  const ad = t.kulupAdi("Geç Kalan");
  await kutu(page, "Kulübün adı").fill(ad);

  await t.yoneticiYap(kisi.id, false);
  await dugme(page, "Kulübü ekle").click();
  await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
  expect(await kulupBul(t, ad)).toBeUndefined();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Eski Yönetici" })).toBeVisible();
  await expect(page.locator('a[href*="yonetici"]')).toHaveCount(0);
});

test("profil formuna eklenen is_admin yok sayılır", async ({ page, context, t }) => {
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  await context.addCookies(kisi.cerezler);
  await page.goto("/profil");
  await page.locator("form:has(#ad)").evaluate((form) => {
    for (const ad of ["is_admin", "isAdmin"]) {
      const alan = document.createElement("input");
      Object.assign(alan, { type: "hidden", name: ad, value: "true" });
      form.append(alan);
    }
  });
  await kutu(page, "Ad soyad").fill("Ayşe Gül");
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Adın kaydedildi.")).toBeVisible();
  const [satir] = await t.db.select().from(user).where(eq(user.id, kisi.id));
  expect(satir).toMatchObject({ confirmedName: "Ayşe Gül", isAdmin: false });
});

test("kulüp eklenir ve düzeltilir, afiş seçtikçe değişir, aynı ad reddedilir", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  const ad = t.kulupAdi("Işık Kulübü");
  const afis = page.locator("form [data-afis]");
  const sec = (name: string) => page.getByRole("radio", { name, exact: true }).click();
  const secili = (name: string) => expect(page.getByRole("radio", { name, exact: true })).toBeChecked();

  await page.goto("/yonetici");
  await page.getByRole("link", { name: "Kulüp ekle" }).click();
  await secili("Mavi");
  await secili("Düz renk");
  await expect(afis).toHaveCSS("background-color", rgb("mavi"));
  await expect(afis.locator("svg")).toHaveCount(0);

  await kutu(page, "Kulübün adı").fill(ad);
  await expect(afis.locator("h2")).toHaveText(ad);
  await sec("Mor");
  await expect(afis).toHaveCSS("background-color", rgb("mor"));
  await sec("Atölye"); // Listenin sonuncusu: afiş, aşağı kaydırınca da görünür kalır.
  await expect(afis.locator("svg")).toHaveCount(1);
  await expect(afis).toBeInViewport();
  await dugme(page, "Kulübü ekle").click();
  await expect(page.getByRole("heading", { level: 1, name: ad })).toBeVisible();
  expect(await kulupBul(t, ad)).toMatchObject({ name: ad, posterShape: "atolye", posterColor: "mor", isDemo: false });

  // Harfleri farklı aynı ad. Hatadan sonra yazılan ve seçilen kaybolmaz, yeniden gönderilince de doğru gider.
  await page.getByRole("link", { name: "Kulüpler" }).click();
  await expect(page.locator("[data-afis]", { hasText: ad })).toHaveCSS("background-color", rgb("mor"));
  await page.getByRole("link", { name: "Kulüp ekle" }).click();
  await sec("Yeşil");
  await sec("Kamp");
  await kutu(page, "Kulübün adı").fill(ad.toLocaleUpperCase("tr"));
  await dugme(page, "Kulübü ekle").click();
  await expect(page.getByText("Bu adla bir kulüp zaten var.")).toBeVisible();
  await expect(kutu(page, "Kulübün adı")).toHaveValue(ad.toLocaleUpperCase("tr"));
  await secili("Yeşil");
  await secili("Kamp");
  const ikinciAd = t.kulupAdi("Kampçılar");
  await kutu(page, "Kulübün adı").fill(ikinciAd);
  await dugme(page, "Kulübü ekle").click();
  await expect(page.getByRole("heading", { level: 1, name: ikinciAd })).toBeVisible();
  expect(await kulupBul(t, ikinciAd)).toMatchObject({ posterShape: "kamp", posterColor: "yesil" });

  // Düzeltme: başka kulübün adı olmaz, kendi adı ve afişi değişir.
  await kutu(page, "Kulübün adı").fill(ad.toLowerCase());
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Bu adla bir kulüp zaten var.")).toBeVisible();
  const yeniAd = t.kulupAdi("Doğa Kampçıları");
  await kutu(page, "Kulübün adı").fill(yeniAd);
  await sec("Sarı");
  await dugme(page, "Kaydet").click();
  await expect(page.getByText("Kulüp kaydedildi.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: yeniAd })).toBeVisible();
  expect(await kulupBul(t, yeniAd)).toMatchObject({ posterShape: "kamp", posterColor: "sari" });

  await page.getByRole("link", { name: "Kulüpler" }).click();
  await expect(page.locator("[data-afis]", { hasText: yeniAd })).toHaveCSS("background-color", rgb("sari"));
  await expect(page.getByText(ikinciAd)).toHaveCount(0);
});

test("'Kulüp kaydedildi' yazısı kaydedilmemiş değişikliğin yanında durmaz", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  const kulup = await kulupAc(t, "Kaydetme");
  const kaydedildi = page.getByText("Kulüp kaydedildi.").filter({ visible: true });
  const sec = (name: string) => page.getByRole("radio", { name, exact: true }).click();
  await page.goto("/yonetici");
  const duzenle = page.getByRole("link", { name: `Düzenle: ${kulup.name}` });
  await duzenle.click();
  await sec("Sarı");
  await dugme(page, "Kaydet").click();
  await expect(kaydedildi).toBeVisible();

  await sec("Mor");
  await expect(kaydedildi).toHaveCount(0);
  // Next sayfayı saklar: geri dönünce seçim durur ama kaydedilmiş gibi görünmez.
  await page.getByRole("link", { name: "Kulüpler" }).click();
  await duzenle.click();
  await expect(page.getByRole("radio", { name: "Mor", exact: true })).toBeChecked();
  await expect(kaydedildi).toHaveCount(0);
  expect(await kulupBul(t, kulup.name)).toMatchObject({ posterColor: "sari" });

  await dugme(page, "Kaydet").click();
  await expect(kaydedildi).toBeVisible();
  expect(await kulupBul(t, kulup.name)).toMatchObject({ posterColor: "mor" });
});

test("eski kalmış form, başka yerde yapılan düzeltmeyi silmez", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  const kulup = await kulupAc(t, "Eski Form");
  await page.goto(`/yonetici/kulup/${kulup.id}`);
  const yeniAd = t.kulupAdi("Başka Yerde Düzeltilen");
  await t.db.update(club).set({ name: yeniAd, nameKey: kulupAdiAnahtari(yeniAd) }).where(eq(club.id, kulup.id));

  const kaydet = async () => {
    await page.getByRole("radio", { name: "Sarı", exact: true }).click();
    await dugme(page, "Kaydet").click();
  };
  await kaydet();
  await expect(page.getByText("Bu kulüp başka yerde değiştirilmiş.")).toBeVisible();
  expect(await kulupBul(t, yeniAd)).toMatchObject({ name: yeniAd, posterColor: "mavi" });

  await page.reload();
  await expect(kutu(page, "Kulübün adı")).toHaveValue(yeniAd);
  await kaydet();
  await expect(page.getByText("Kulüp kaydedildi.")).toBeVisible();
  expect(await kulupBul(t, yeniAd)).toMatchObject({ name: yeniAd, posterColor: "sari" });
});

test("sayfadan gönderilen listede olmayan şekil ve renk reddedilir", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  const ad = t.kulupAdi("Kötü Afiş");
  for (const [alan, hata] of [
    ["sekil", "Bu şekil listede yok."],
    ["renk", "Bu renk listede yok."],
  ]) {
    await page.goto("/yonetici/kulup/yeni");
    await kutu(page, "Kulübün adı").fill(ad);
    await page.locator(`input[name=${alan}]`).evaluate((e) => {
      (e as HTMLInputElement).value = "<svg onload=alert(1)>";
    });
    await dugme(page, "Kulübü ekle").click();
    await expect(page.getByText(hata)).toBeVisible();
    expect(await kulupBul(t, ad)).toBeUndefined();
  }
});

test("e-postayla yetkili atanır ve kaldırılır", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  const kulup = await kulupAc(t, "Atama");
  const kisi = await t.oturumAc("Can Demir");
  await page.goto(`/yonetici/kulup/${kulup.id}`);
  await expect(page.getByText("henüz yetkilisi yok")).toBeVisible();
  const ata = async (eposta: string) => {
    await kutu(page, "e-postası").fill(eposta);
    await dugme(page, "Yetkili yap").click();
  };

  await ata("e-posta değil");
  await expect(page.getByText("Geçerli bir e-posta yaz.")).toBeVisible();
  await ata("hic-girmemis@test.invalid");
  await expect(page.getByText("hic-girmemis@test.invalid siteye hiç giriş yapmamış.")).toBeVisible();
  await expect(kutu(page, "e-postası")).toHaveValue("hic-girmemis@test.invalid");
  expect(await yetkiliSayisi(t, kulup.id)).toBe(0);

  await ata(`  ${kisi.eposta.toUpperCase()} `);
  await expect(page.getByText("Can Demir artık yetkili.")).toBeVisible();
  await expect(page.getByText(kisi.eposta)).toBeVisible();
  await expect(kutu(page, "e-postası")).toHaveValue("");
  await ata(kisi.eposta);
  await expect(page.getByText("Can Demir zaten bu kulübün yetkilisi.")).toBeVisible();
  expect(await yetkiliSayisi(t, kulup.id)).toBe(1);

  await dugme(page, "Yetkiyi kaldır: Can Demir").click();
  const pencere = page.getByRole("alertdialog");
  await expect(pencere).toContainText("Can Demir artık");
  await dugme(page, "Vazgeç").click();
  await expect(pencere).toHaveCount(0);
  expect(await yetkiliSayisi(t, kulup.id)).toBe(1);

  await dugme(page, "Yetkiyi kaldır: Can Demir").click();
  await dugme(page, "Yetkiyi kaldır").click();
  await expect(page.getByText("henüz yetkilisi yok")).toBeVisible();
  await expect(pencere).toHaveCount(0);
  expect(await yetkiliSayisi(t, kulup.id)).toBe(0);
  // Pencere kapanınca sayfa yeniden kullanılabilir.
  await ata(kisi.eposta);
  await expect(page.getByText("Can Demir artık yetkili.")).toBeVisible();
});

test("yetkisi kaldırılan kişi için 'artık yetkili' yazısı kalmaz", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  const kulup = await kulupAc(t, "Yanlış Atama");
  const kisi = await t.oturumAc("Can Demir");
  await page.goto(`/yonetici/kulup/${kulup.id}`);
  await kutu(page, "e-postası").fill(kisi.eposta);
  await dugme(page, "Yetkili yap").click();
  await expect(page.getByText("Can Demir artık yetkili.")).toBeVisible();

  await dugme(page, "Yetkiyi kaldır: Can Demir").click();
  await dugme(page, "Yetkiyi kaldır").click();
  await expect(page.getByText("henüz yetkilisi yok")).toBeVisible();
  await expect(page.getByText("Can Demir artık yetkili.")).toHaveCount(0);
});

test("olmayan kulübün adresi yöneticiye de bulunamadı verir", async ({ page, context, t }) => {
  await context.addCookies((await t.oturumAc("Yönetici", { yonetici: true })).cerezler);
  await page.goto("/yonetici/kulup/yok");
  await expect(page.getByRole("heading", { name: "Sayfa bulunamadı" })).toBeVisible();
});
