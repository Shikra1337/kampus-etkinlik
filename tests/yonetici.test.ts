import { spawn } from "node:child_process";
import { once } from "node:events";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { user } from "../db/schema.ts";
import { veritabaniTuru } from "../giris/yonetici-komutu.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";

const ayar = testAyari();
let t: Awaited<ReturnType<typeof testGirisi>>;
beforeAll(async () => {
  t = await testGirisi(ayar);
});
afterAll(() => t.kapat());

const kisiyiOku = async (id: string) => (await t.db.select().from(user).where(eq(user.id, id)))[0];

test("Better Auth'un kullanıcı güncelleme adresi yöneticiliği değiştiremez", async () => {
  const kisi = await t.oturumAc("Eski Ad");
  const guncelle = (govde: object) =>
    t.giris.handler(
      new Request(`${ayar.adres}/api/auth/update-user`, {
        method: "POST",
        headers: { cookie: kisi.basliklar.get("cookie")!, origin: ayar.adres, "content-type": "application/json" },
        body: JSON.stringify(govde),
      }),
    );

  // Adres gerçekten çalışır, yani aşağıdaki ret başka bir nedenden değildir.
  expect((await guncelle({ name: "Yeni Ad" })).status).toBe(200);
  expect(await kisiyiOku(kisi.id)).toMatchObject({ name: "Yeni Ad", isAdmin: false });

  for (const alan of ["isAdmin", "is_admin"]) {
    for (const deger of [true, "true", 1]) {
      await guncelle({ [alan]: deger });
      await guncelle({ name: "Sızan Ad", [alan]: deger });
      expect((await kisiyiOku(kisi.id)).isAdmin, `${alan}=${deger}`).toBe(false);
    }
  }
  expect((await guncelle({ isAdmin: true })).status).toBe(400);

  // Yönetici de bu adresten kendi yöneticiliğini kaldıramaz.
  await t.yoneticiYap(kisi.id);
  await guncelle({ isAdmin: false });
  await guncelle({ isAdmin: null });
  expect((await kisiyiOku(kisi.id)).isAdmin).toBe(true);
});

test("komut veritabanının türünü adından anlar, tanımadığında durur", () => {
  const adres = (ad: string) => `postgresql://u:gizli@ep-a.eu-central-1.aws.neon.tech/${ad}?sslmode=require`;
  expect(veritabaniTuru(adres("kampus_dev"))).toBe("GELİŞTİRME");
  expect(veritabaniTuru(adres("kampus_prod"))).toBe("YAYIN");
  expect(() => veritabaniTuru(adres("neondb"))).toThrow("_dev, _prod");
  expect(() => veritabaniTuru("gizli-ama-bozuk")).toThrow(/^(?!.*gizli-ama-bozuk)/);
});

// Test süreci terminal değildir. Komut, yazılanı gizleyebilen bir terminalde çalıştığını sansın.
const TERMINAL_TAKLIDI = [
  "--import",
  "data:text/javascript,process.stdin.isTTY=true;process.stdin.setRawMode=()=>process.stdin",
];

/** Komutu gerçekten çalıştırır ve sorularını klavyeden yazar gibi yanıtlar. */
async function komut(yanitlar: [soru: string, yanit: string][], ekler: string[] = [], onAyar = TERMINAL_TAKLIDI) {
  const surec = spawn(process.execPath, [...onAyar, "scripts/yonetici.ts", ...ekler], { stdio: "pipe" });
  let ekran = "";
  let okunan = 0;
  const kalan = [...yanitlar];
  const oku = (parca: Buffer) => {
    ekran += parca;
    const sira = kalan[0] ? ekran.indexOf(kalan[0][0], okunan) : -1;
    if (sira === -1) return;
    okunan = sira + kalan[0][0].length;
    surec.stdin.write(`${kalan.shift()![1]}\r`);
  };
  surec.stdout.on("data", oku);
  surec.stderr.on("data", oku);
  const [kod] = await once(surec, "exit");
  return { ekran, kod, sorulmayan: kalan.length };
}

test("komut yöneticiliği onayla verir ve aynı komutla geri alır, bağlantıyı ekrana yazmaz", async () => {
  const adres = process.env.TEST_DATABASE_URL!;
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  const calistir = (onay: string) =>
    komut([
      ["bağlantısını yapıştır", `"${adres}"`],
      ["e-postası", ` ${kisi.eposta.toUpperCase()} `],
      ["evet yaz", onay],
    ]);

  const vazgecen = await calistir("hayır");
  expect(vazgecen.ekran).toContain("Veritabanı: TEST");
  expect(vazgecen.ekran).toContain("hiçbir şey değişmedi");
  expect((await kisiyiOku(kisi.id)).isAdmin).toBe(false);

  const veren = await calistir("evet");
  expect(veren).toMatchObject({ kod: 0, sorulmayan: 0 });
  expect(veren.ekran).toContain("TEST veritabanında YÖNETİCİ YAPILACAK");
  expect((await kisiyiOku(kisi.id)).isAdmin).toBe(true);

  const alan = await calistir("EVET");
  expect(alan.ekran).toContain("TEST veritabanında YÖNETİCİLİĞİ GERİ ALINACAK");
  expect((await kisiyiOku(kisi.id)).isAdmin).toBe(false);

  const { hostname, password } = new URL(adres);
  for (const { ekran } of [vazgecen, veren, alan]) {
    // Yazılanlar ekrana yansıyor (e-posta görünür), yani bağlantı gerçekten gizlenmiştir.
    expect(ekran).toContain(kisi.eposta.toUpperCase());
    for (const gizli of [adres, hostname, password]) expect(ekran.includes(gizli)).toBe(false);
  }
});

test("komut, yazılanı gizleyemediği terminalde bağlantıyı sormadan durur", async () => {
  const { ekran, kod, sorulmayan } = await komut([["bağlantısını yapıştır", "cok-gizli-deger"]], [], []);
  expect({ kod, sorulmayan }).toEqual({ kod: 1, sorulmayan: 1 });
  expect(ekran).toContain("yazdıklarını gizleyemiyor");
  expect(ekran).toContain("PowerShell");
});

test("komut hiç giriş yapmamış kişiyi, bozuk bağlantıyı ve komut satırındaki değeri kabul etmez", async () => {
  const [yok, bozuk, ekli] = await Promise.all([
    komut([
      ["bağlantısını yapıştır", process.env.TEST_DATABASE_URL!],
      ["e-postası", "hic-girmemis@test.invalid"],
    ]),
    komut([["bağlantısını yapıştır", "cok-gizli-deger"]]),
    komut([], ["ayse@ornek.com"]),
  ]);
  expect(yok.ekran).toContain("Önce o siteye bir kez Google ile giriş yapmalı");
  expect(bozuk.kod).toBe(1);
  expect(bozuk.ekran).toContain("Bağlantı adresi okunamadı");
  expect(bozuk.ekran).not.toContain("cok-gizli-deger");
  expect(ekli.kod).toBe(1);
  expect(ekli.ekran).toContain("komut geçmişinde kalır");
});
