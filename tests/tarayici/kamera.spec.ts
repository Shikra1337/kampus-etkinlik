// "Bilet okut" sayfasının kamerası (SPEC.md, 4.2). Sonuç ekranları okutma.spec.ts'te denenir.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { encode } from "uqr";
import { ticket } from "../../db/schema.ts";
import { dugme, link } from "./etkinlik.ts";
import { ADRES, alan, DONUSLER, hazirla, sonuc, sonucBekle, YESIL } from "./kapi.ts";
import { test } from "./oturum.ts";
import { ekraninNoktalari } from "./qr.ts";

// Chromium bu dosyadaki görüntüyü telefonun kamerasıymış gibi verir. Dosya, kamera açılınca okunur.
const KAMERA_DOSYASI = join(tmpdir(), "kampus-etkinlik-kamera.y4m");
// Testlerin tarayıcısında izin penceresi yoktur, "fake-ui" soruya kendisi evet der.
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-video-capture=${KAMERA_DOSYASI}`,
    ],
  },
});

const goruntu = (page: Page) => page.getByLabel("Kamera görüntüsü").filter({ visible: true });
const hazir = (page: Page) => expect(page.getByText("Biletin QR'ını kameraya göster.")).toBeVisible();
const AYNI = /^Bu QR az önce denendi/;
const kullanildi = (page: Page) => sonucBekle(page, "kullanilmis", "bg-yellow-400", "Zaten kullanıldı");

test("bilet sayfasındaki gerçek QR kameraya gösterilince baştan sona okunur ve Geçerli çıkar", async ({ page, browser, t }) => {
  const { biletler, sahipler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  const [bilet] = biletler;
  // Öğrencinin telefonu: ekranında biletin kendisi açıktır.
  const ogrenci = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  await ogrenci.addCookies(sahipler[0].cerezler);
  const ekran = await ogrenci.newPage();
  await ekran.goto(`/bilet/${bilet.id}`);
  const [en, boy] = [1280, 720];
  const { noktalar } = await ekraninNoktalari(ekran, ekran.getByRole("img", { name: "Biletin QR kodu" }), { en, boy, kenar: 420 });
  await ogrenci.close();
  // Y4M: önce her noktanın parlaklığı, sonra renkler. Renksiz görüntüde renkler hep 128'dir.
  const kare = Buffer.concat([
    Buffer.from("FRAME\n"),
    Buffer.from(Uint8Array.from({ length: en * boy }, (_, i) => 16 + (noktalar[i * 4] * 219) / 255)),
    Buffer.alloc((en * boy) / 2, 128),
  ]);
  writeFileSync(KAMERA_DOSYASI, Buffer.concat([Buffer.from(`YUV4MPEG2 W${en} H${boy} F10:1 Ip A1:1 C420jpeg\n`), ...Array(10).fill(kare)]));

  const adresler: string[] = [];
  page.on("request", (istek) => adresler.push(istek.url()));
  await page.goto(yol);
  await sonucBekle(page, "gecerli", ...YESIL);
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  await expect(page.getByText("1 / 1 giriş yaptı")).toBeVisible();
  expect((await t.db.select().from(ticket).where(eq(ticket.id, bilet.id)))[0].status).toBe("kullanildi");

  // QR hâlâ kameranın önünde.
  await dugme(page, "Sıradaki").click();
  await expect(page.getByText(AYNI)).toBeVisible();
  await page.waitForTimeout(3_000);
  await expect(sonuc(page)).toHaveCount(0);
  expect(adresler.filter((adres) => adres.endsWith("/api/okut"))).toHaveLength(1);
  // Okuyucu paket dahil her şey kendi sitemizden gelir, token hiçbir adreste yazmaz.
  for (const adres of adresler) {
    expect(adres).toMatch(/^(http:\/\/localhost:3100\/|data:|blob:)/);
    expect(adres).not.toContain(bilet.qrToken);
  }
});

type SahteKamera = {
  goster: (qrlar: boolean[][][]) => void;
  /** Açık kalan kamera sayısı. */
  acik: () => number;
  istekler: MediaStreamConstraints[];
  /** Kamera bu hatayla açılamaz. */
  hata: string;
  /** İzin penceresi açık: cevap `birak` çağrılınca gelir. */
  beklet: boolean;
  birak: () => void;
};
type Pencere = { kamera: SahteKamera };

/** Kameranın önündekini testin değiştirebildiği kamera. Görüntüyü bir tuvalden alır. */
async function sahteKamera(page: Page, hata = "") {
  await page.addInitScript((ilkHata) => {
    const tuval = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
    const kalem = tuval.getContext("2d")!;
    let qrlar: boolean[][][] = [];
    const izler: MediaStreamTrack[] = [];
    setInterval(() => {
      kalem.fillStyle = "#777777";
      kalem.fillRect(0, 0, 1280, 720);
      qrlar.forEach((qr, sira) => {
        const kare = Math.floor(330 / qr.length);
        const sol = qrlar.length === 1 ? 475 : 300 + sira * 350;
        qr.forEach((satir, y) =>
          satir.forEach((dolu, x) => {
            kalem.fillStyle = dolu ? "#000000" : "#ffffff";
            kalem.fillRect(sol + x * kare, 195 + y * kare, kare, kare);
          }),
        );
      });
    }, 50);
    let birak = () => {};
    const kamera: SahteKamera = {
      goster: (yeni) => (qrlar = yeni),
      acik: () => izler.filter((iz) => iz.readyState === "live").length,
      istekler: [],
      hata: ilkHata,
      beklet: false,
      birak: () => birak(),
    };
    Object.assign(window, { kamera });
    if (ilkHata === "yok") return Object.defineProperty(navigator, "mediaDevices", { value: undefined });
    navigator.mediaDevices.getUserMedia = async (istenen) => {
      kamera.istekler.push(istenen!);
      if (kamera.beklet) await new Promise<void>((cozul) => (birak = cozul));
      if (kamera.hata) throw new DOMException("", kamera.hata);
      const akis = tuval.captureStream(20);
      izler.push(...akis.getTracks());
      return akis;
    };
  }, hata);
}
/** Kameranın önüne verilen yazıların QR'larını koyar, boşsa hiçbir şey yoktur. */
const goster = (page: Page, ...yazilar: string[]) =>
  page.evaluate(
    (qrlar) => (window as unknown as Pencere).kamera.goster(qrlar),
    yazilar.map((yazi) => encode(yazi, { ecc: "M", border: 4 }).data),
  );
const acikKamera = (page: Page) => page.evaluate(() => (window as unknown as Pencere).kamera.acik());
const ayarla = (page: Page, degisen: Partial<Pick<SahteKamera, "hata" | "beklet">>) =>
  page.evaluate((yeni) => void Object.assign((window as unknown as Pencere).kamera, yeni), degisen);
const kilit = (page: Page, hali: "hidden" | "visible") =>
  page.evaluate((yeni) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => yeni });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hali);
function okutmalar(page: Page) {
  const govdeler: string[] = [];
  page.on("request", (istek) => {
    if (istek.url().endsWith("/api/okut")) govdeler.push(istek.postData()!);
  });
  return govdeler;
}

test("arka kamera açılır; sonuç ekrandayken okunmaz, aynı QR kadrajdan çıkmadan yeniden okunmaz", async ({ page, t }) => {
  await sahteKamera(page);
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz", "Mehmet Kaya"]);
  const [ayse, mehmet] = biletler.map((bilet) => bilet.qrToken);
  const istekler = okutmalar(page);
  await page.goto(yol);
  await hazir(page);
  expect(await page.evaluate(() => (window as unknown as Pencere).kamera.istekler)).toEqual([
    expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { ideal: "environment" } }) }),
  ]);
  await goster(page, ayse);
  await sonucBekle(page, "gecerli", ...YESIL);
  await expect(goruntu(page)).toHaveCount(0);

  // Sonuç ekrandayken başka bilet gösterilir.
  await goster(page, mehmet);
  await page.waitForTimeout(1_000);
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  expect(istekler).toHaveLength(1);

  // Ayşe bileti hâlâ tutuyor. Görüntü bir an bulanıklaşsa da yeniden okunmaz.
  await goster(page, ayse);
  await page.waitForTimeout(300);
  await dugme(page, "Sıradaki").click();
  await expect(page.getByText(AYNI)).toBeVisible();
  await goster(page);
  await page.waitForTimeout(500);
  await goster(page, ayse);
  await page.waitForTimeout(2_000);
  await expect(sonuc(page)).toHaveCount(0);
  expect(istekler).toHaveLength(1);

  // İki bilet yan yanayken yalnızca yeni olan okunur.
  await goster(page, ayse, mehmet);
  await page.waitForTimeout(500);
  await goster(page, mehmet);
  await sonucBekle(page, "gecerli", ...YESIL);
  await expect(sonuc(page)).toContainText("Mehmet Kaya");
  expect(istekler).toHaveLength(2);

  // Kadrajdan gerçekten çıkıp dönen bilet yeniden okunur.
  await goster(page);
  await dugme(page, "Sıradaki").click();
  await page.waitForTimeout(2_500);
  await goster(page, ayse);
  await kullanildi(page);
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  expect(istekler).toHaveLength(3);
});

test("bilet olmayan QR Geçersiz verir; içindeki link açılmaz ve sunucuya gitmez", async ({ page, context, t }) => {
  await sahteKamera(page);
  const { yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  const istekler = okutmalar(page);
  const adresler: string[] = [];
  page.on("request", (istek) => adresler.push(istek.url()));
  await page.goto(yol);
  for (const yazi of ["https://menu.invalid/kafe", "javascript:document.title='menu'", "WIFI:T:WPA;S:menu;P:gizli;;"]) {
    await goster(page, yazi);
    await sonucBekle(page, "gecersiz", "bg-red-700", "Geçersiz");
    await dugme(page, "Sıradaki").click();
  }
  await expect(page).toHaveURL(yol);
  await expect(page).toHaveTitle("Bilet okut | Kampüs Etkinlik");
  expect(context.pages()).toHaveLength(1);
  expect(istekler).toHaveLength(3);
  expect([...istekler, ...adresler].join()).not.toMatch(/menu|gizli/);
});

test("bağlantı yokken okutulan bilet Geçerli görünmez, yeniden denenince aynı bilet okutulur", async ({ page, context, t }) => {
  await sahteKamera(page);
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  await page.goto(yol);
  await hazir(page);
  // Uçak modu gibi: okuyucu sayfayla birlikte gelmiştir, internetsiz de okur.
  await context.setOffline(true);
  await goster(page, biletler[0].qrToken);
  const gri = () => sonucBekle(page, "baglanti", "bg-neutral-600", "Bağlantı yok, bilet kontrol edilemedi");
  await gri();
  await dugme(page, "Yeniden dene").click();
  await gri();
  await context.setOffline(false);
  await dugme(page, "Yeniden dene").click();
  await sonucBekle(page, "gecerli", ...YESIL);
});

for (const [hata, yazi] of [
  ["NotAllowedError", /^Kamera izni verilmedi/],
  ["NotFoundError", /^Kamera bulunamadı/],
  ["NotReadableError", /^Kamera açılamadı/],
  ["yok", /^Bu tarayıcı kamerayı açamıyor/],
] as const) {
  test(`kamera açılamayınca kod alanı ve nedeni gelir, bir sonraki bilette de kalır: ${hata}`, async ({ page, t }) => {
    await sahteKamera(page, hata);
    const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
    await page.goto(yol);
    await expect(page.getByText(yazi)).toBeVisible();
    await expect(alan(page)).toBeFocused();
    await alan(page).fill(biletler[0].shortCode);
    await page.keyboard.press("Enter");
    await sonucBekle(page, "gecerli", ...YESIL);
    await dugme(page, "Sıradaki").click();
    await expect(alan(page)).toBeFocused();
    if (hata === "yok") return;
    // İzin sonradan verilirse kamera bir dokunuşla açılır.
    await ayarla(page, { hata: "" });
    await dugme(page, "Kamerayla okut").click();
    await hazir(page);
    await expect(page.getByText(yazi)).toHaveCount(0);
  });
}

test("Kodu elle yaz tek dokunuşla hazır alan getirir ve kamerayı kapatır", async ({ page, t }) => {
  await sahteKamera(page);
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  await page.goto(yol);
  // İzin sorusu cevaplanmadan da çalışır, bu yüzden kameranın açılması beklenmez.
  await dugme(page, "Kodu elle yaz").click();
  await expect(alan(page)).toBeFocused();
  await expect.poll(() => acikKamera(page)).toBe(0);
  await alan(page).fill(biletler[0].shortCode);
  await dugme(page, "Kontrol et").click();
  await sonucBekle(page, "gecerli", ...YESIL);
  await dugme(page, "Sıradaki").click();
  await expect(alan(page)).toBeFocused();
  await dugme(page, "Kamerayla okut").click();
  await hazir(page);
  expect(await acikKamera(page)).toBe(1);
});

for (const [ad, { cik, don }] of Object.entries(DONUSLER)) {
  test(`sayfadan çıkınca kamera kapanır, dönünce kendiliğinden açılır: ${ad}`, async ({ page, t }) => {
    await sahteKamera(page);
    const { etkinlik, biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
    const disarida = async () => {
      await cik(page);
      await expect(page).toHaveURL(`/etkinlik/${etkinlik.id}`);
      await expect.poll(() => acikKamera(page)).toBe(0);
    };
    const iceride = async () => {
      await don(page);
      await expect(page).toHaveURL(yol);
      await hazir(page);
      expect(await acikKamera(page)).toBe(1);
    };
    await page.goto(`/etkinlik/${etkinlik.id}`);
    await link(page, "Bilet okut").click();
    await hazir(page);
    await disarida();
    // Gizlenen sayfa, kilit açılınca da kamerayı açmaz.
    await kilit(page, "hidden");
    await kilit(page, "visible");
    await page.waitForTimeout(500);
    expect(await acikKamera(page)).toBe(0);
    await iceride();
    await goster(page, biletler[0].qrToken);
    await sonucBekle(page, "gecerli", ...YESIL);
    await disarida();
    await goster(page);
    await iceride();
    await expect(sonuc(page)).toHaveCount(0);

    // Telefon kilitlenince kapanmış kamera için izin yeniden sorulur, cevap gelmeden sayfadan çıkılır.
    await ayarla(page, { beklet: true });
    await kilit(page, "hidden");
    expect(await acikKamera(page)).toBe(0);
    await kilit(page, "visible");
    await cik(page);
    await expect(page).toHaveURL(`/etkinlik/${etkinlik.id}`);
    await page.evaluate(() => (window as unknown as Pencere).kamera.birak());
    await expect.poll(() => acikKamera(page)).toBe(0);
    await page.waitForTimeout(500);
    expect(await acikKamera(page)).toBe(0);
  });
}

test("cevap beklenirken çıkılırsa bilet, dönünce beklemeden yeniden okunur", async ({ page, t }) => {
  await sahteKamera(page);
  const { etkinlik, biletler } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  await page.goto(`/etkinlik/${etkinlik.id}`);
  await link(page, "Bilet okut").click();
  await page.route(ADRES, async (y) => void (await y.fetch())); // Sunucu okutur, cevap gelmez.
  await goster(page, biletler[0].qrToken);
  await expect(page.getByText("Kontrol ediliyor…")).toBeVisible();
  await expect.poll(async () => (await t.db.select().from(ticket).where(eq(ticket.id, biletler[0].id)))[0].status).toBe("kullanildi");
  await link(page, "Etkinlik").click();
  await expect(page).toHaveURL(`/etkinlik/${etkinlik.id}`);
  await page.unroute(ADRES);
  await page.goBack();
  await kullanildi(page);
});

test("telefon kilitlenince kamera kapanır, açılınca döner; sonuç kalır, aynı QR yeniden okunmaz", async ({ page, t }) => {
  await sahteKamera(page);
  const { biletler, yol } = await hazirla(t, page, ["Ayşe Yılmaz"]);
  const istekler = okutmalar(page);
  await page.goto(yol);
  await hazir(page);
  await kilit(page, "hidden");
  expect(await acikKamera(page)).toBe(0);
  await kilit(page, "visible");
  await hazir(page);
  expect(await acikKamera(page)).toBe(1);

  await goster(page, biletler[0].qrToken);
  await sonucBekle(page, "gecerli", ...YESIL);
  await kilit(page, "hidden");
  await kilit(page, "visible");
  await expect(sonuc(page)).toContainText("Ayşe Yılmaz");
  await dugme(page, "Sıradaki").click();
  await expect(page.getByText(AYNI)).toBeVisible();
  await kilit(page, "hidden");
  await kilit(page, "visible");
  await expect(page.getByText(AYNI)).toBeVisible();
  await page.waitForTimeout(2_000);
  expect(istekler).toHaveLength(1);

  // Tarayıcı başka siteye geçerken sayfayı saklar, sonra geri getirir.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  expect(await acikKamera(page)).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect.poll(() => acikKamera(page)).toBe(1);
});
