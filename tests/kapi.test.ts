// Kapıda okutma, saat kilidi ve katılımcı listesi (SPEC.md, 4.1). Yarış testlerinde her istek ayrı bir sunucudan ve
// ayrı bir bağlantıdan gelir. Sayfalar tests/tarayici/okutma.spec.ts'te denenir.
import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { kaydiIptalEt, koduYenile } from "../bilet/islemler.ts";
import { kodsuzHata, koduOku, yeniKisaKod, yeniToken } from "../bilet/kodlar.ts";
import { dogrudanAdres } from "../db/adres.ts";
import { club, clubMember, event, ticket } from "../db/schema.ts";
import { etkinlikDuzelt, etkinlikIptal } from "../etkinlik/islemler.ts";
import type { EtkinlikBilgisi } from "../etkinlik/kurallar.ts";
import { katilimcilariGetir, okut } from "../kapi/islemler.ts";
import { okutmaEngeli } from "../kapi/kurallar.ts";
import { yetkiKaldir } from "../kulup/islemler.ts";
import { kulupAdiAnahtari } from "../kulup/kurallar.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";
import { havuzu, yarisAraclari, type Istek, type Sunucu } from "./yaris.ts";

/** Formdaki gibi saniyesiz. */
const dakikaSonra = (dakika: number) => new Date(Math.ceil(Date.now() / 60_000 + dakika) * 60_000);

let t: Awaited<ReturnType<typeof testGirisi>>;
let kulup: typeof club.$inferSelect;
let yetkili: { id: string; ad: string };
let ikinciYetkili: { id: string; ad: string };

async function kulupAc(ad: string, ...yetkililer: { id: string }[]) {
  const name = t.kulupAdi(ad);
  const [yeni] = await t.db.insert(club).values({ name, nameKey: kulupAdiAnahtari(name) }).returning();
  await t.db.insert(clubMember).values(yetkililer.map(({ id }) => ({ clubId: yeni.id, userId: id })));
  return yeni;
}

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", dogrudanAdres(process.env.TEST_DATABASE_URL!));
  t = await testGirisi(testAyari());
  [yetkili, ikinciYetkili] = await t.kisilerAc(2);
  kulup = await kulupAc("Kapı", yetkili, ikinciYetkili);
});
afterAll(() => t.kapat());

/** Bir saat sonra başlayan, okutması açık etkinlik. */
async function etkinlikAc(degisen: Partial<typeof event.$inferInsert> = {}) {
  const [satir] = await t.db
    .insert(event)
    .values({
      clubId: kulup.id,
      title: "Gizli Etkinlik",
      description: "",
      place: "Amfi 1",
      startsAt: dakikaSonra(60),
      endsAt: dakikaSonra(120),
      capacity: 50,
      posterShape: "duz",
      posterColor: "mavi",
      status: "yayinda",
      ...degisen,
    })
    .returning();
  return satir;
}
async function biletAc({ id: eventId, place, startsAt, endsAt }: typeof event.$inferSelect, degisen: Partial<typeof ticket.$inferInsert> = {}) {
  const [bilet] = await t.db
    .insert(ticket)
    .values({ eventId, place, startsAt, endsAt, holderName: "Ayşe Yılmaz", ...degisen })
    .returning();
  return bilet;
}
const etkinlikBul = async (id: string) => (await t.db.select().from(event).where(eq(event.id, id)))[0];
const biletBul = async (id: string) => (await t.db.select().from(ticket).where(eq(ticket.id, id)))[0];
const bilgisi = (etkinlik: typeof event.$inferSelect, degisen: Partial<EtkinlikBilgisi> = {}): EtkinlikBilgisi => ({
  baslik: etkinlik.title,
  aciklama: etkinlik.description,
  yer: etkinlik.place,
  baslangic: etkinlik.startsAt,
  bitis: etkinlik.endsAt,
  kontenjan: etkinlik.capacity,
  ...degisen,
});
/** Okutmanın kısa sonucu: "gecerli" gibi, okutma kapalıysa nedeni. */
const kisaca = (cevap: Awaited<ReturnType<typeof okut>>) =>
  cevap === "yok" ? cevap : cevap.sonuc === "kapali" ? `kapali: ${cevap.engel}` : cevap.sonuc;

test("yazılan kod: küçük harf, boşluk ve tire fark etmez; token da tanınır, gerisi reddedilir", () => {
  for (const yazi of ["K7PM4XRT", "k7pm4xrt", "K7PM 4XRT", " k7pm-4xrt ", "K7PM–4XRT", "K 7 P M\u00a04 X R T\n"]) {
    expect(koduOku(yazi), yazi).toEqual({ kisaKod: "K7PM4XRT" });
  }
  const token = yeniToken();
  expect(koduOku(token)).toEqual({ token });
  expect(koduOku(` ${token}\n`)).toEqual({ token });
  // 0/O ve 1/I/L kodlarda yoktur.
  for (const yazi of ["", " ", "K7PM4XR", "K7PM4XRTT", "K7PM4XR0", "K7PM4XRL", "K7PM4XRı", token.slice(1), `${token}0`, "\u0000", "' or 1=1"]) {
    expect(koduOku(yazi), yazi).toBeNull();
  }
});

test("okutma başlangıçtan 2 saat önce açılır, bitişte kapanır", () => {
  const baslangic = new Date("2027-03-14T16:00Z");
  const bak = (an: string, asama: Parameters<typeof okutmaEngeli>[0]["asama"] = "yayinda") => okutmaEngeli({ asama, baslangic }, new Date(an));
  expect([bak("2027-03-14T13:59:59Z"), bak("2027-03-14T14:00Z"), bak("2027-03-14T17:00Z", "basladi")]).toEqual(["erken", null, null]);
  for (const asama of ["taslak", "bitti", "iptal"] as const) expect(bak("2027-03-14T15:00Z", asama)).toBe(asama);
});

describe("kapı", { concurrent: true, timeout: 120_000 }, () => {
  const { sunucularla, bekletmeden, birlikte } = yarisAraclari(() => t.db);
  const okutan =
    (etkinlikId: string, yazi: string, kisi = yetkili): Istek<string> =>
    async ({ okut }: Sunucu) =>
      kisaca(await okut(etkinlikId, kisi.id, yazi));

  /**
   * İki isteği önce bir sırayla, sonra tersiyle, sonra da sırasız gönderir. Her deneme yeni bir etkinlik ve bilet açar.
   * Sırasız denemeler ilk iki sonuçtan birini vermelidir.
   */
  async function ikiSirayla<H>(
    hazirla: () => Promise<H & { id: string }>,
    istekler: (h: H) => [Istek<unknown>, Istek<unknown>],
    bak: (h: H) => Promise<unknown>,
  ) {
    const dene = async (sira: "ilk" | "ters" | "serbest") => {
      const h = await hazirla();
      const [a, b] = istekler(h);
      if (sira === "serbest") return { sonuclar: await bekletmeden(h.id, [a, b]), son: await bak(h) };
      const sonuclar = await birlikte(h.id, sira === "ilk" ? [a, b] : [b, a], { sirayla: true });
      return { sonuclar: sira === "ilk" ? sonuclar : sonuclar.reverse(), son: await bak(h) };
    };
    const [ilk, ters, ...serbest] = await Promise.all([dene("ilk"), dene("ters"), dene("serbest"), dene("serbest")]);
    for (const sonuc of serbest) expect([ilk, ters]).toContainEqual(sonuc);
    return { ilk, ters };
  }
  /** Sahibi olan bir bilet ve etkinliği. */
  async function biletli() {
    const [[kisi], etkinlik] = await Promise.all([t.kisilerAc(1), etkinlikAc()]);
    return { id: etkinlik.id, etkinlik, kisi, bilet: await biletAc(etkinlik, { userId: kisi.id, holderName: kisi.ad }) };
  }
  type Biletli = Awaited<ReturnType<typeof biletli>>;
  const durumu = async ({ bilet }: Biletli) => (await biletBul(bilet.id)).status;

  test.each([
    ["hepsi hazır beklerken birlikte bırakılınca", birlikte],
    ["hiç bekletilmeden", bekletmeden],
  ])("aynı bilete aynı anda gelen 10 okutmadan yalnızca biri geçerli olur: %s", { concurrent: false }, async (_ad, gonder) => {
    const { id, bilet } = await biletli();
    const kisiler = Array.from({ length: 10 }, (_, i) => (i % 2 ? yetkili : ikinciYetkili));
    // Yarısı QR'ı, yarısı kısa kodu okutur.
    const sonuclar = await gonder(id, kisiler.map((kisi, i) => okutan(id, i % 3 ? bilet.qrToken : bilet.shortCode, kisi)));
    expect(sonuclar.toSorted()).toEqual(["gecerli", ...Array(9).fill("kullanilmis")]);
    expect(await biletBul(bilet.id)).toEqual({
      ...bilet,
      status: "kullanildi",
      usedAt: expect.any(Date),
      usedBy: kisiler[sonuclar.indexOf("gecerli")].id,
    });
  });

  test("okutma ve kod yenileme aynı anda gelince yalnızca biri kabul edilir", async () => {
    const { ilk, ters } = await ikiSirayla(
      biletli,
      ({ id, bilet, kisi }) => [okutan(id, bilet.shortCode), ({ koduYenile }) => koduYenile(bilet.id, kisi.id)],
      durumu,
    );
    expect(ilk).toEqual({ sonuclar: ["gecerli", "kullanildi"], son: "kullanildi" });
    expect(ters).toEqual({ sonuclar: ["gecersiz", "tamam"], son: "gecerli" });
  });

  test("okutma ve bilet iptali aynı anda gelince yalnızca biri kabul edilir", async () => {
    const { ilk, ters } = await ikiSirayla(
      biletli,
      ({ id, bilet, kisi }) => [okutan(id, bilet.qrToken), ({ kaydiIptalEt }) => kaydiIptalEt(bilet.id, kisi.id)],
      durumu,
    );
    expect(ilk).toEqual({ sonuclar: ["gecerli", "kullanildi"], son: "kullanildi" });
    expect(ters).toEqual({ sonuclar: ["iptal", "tamam"], son: "iptal" });
  });

  test("ilk okutma ve saat değişikliği aynı anda gelince yalnızca biri kabul edilir", async () => {
    // Yeni saat okutmanın açılmasına 2 saatten fazla bırakır: değişiklik önceyse okutma kapanır.
    const yeniSaat = { baslangic: dakikaSonra(600), bitis: dakikaSonra(700) };
    const { ilk, ters } = await ikiSirayla(
      biletli,
      ({ id, bilet, etkinlik }) => [
        okutan(id, bilet.qrToken),
        async ({ etkinlikDuzelt }) => {
          const sonuc = await etkinlikDuzelt(id, yetkili.id, 1, bilgisi(etkinlik, yeniSaat));
          return typeof sonuc === "object" ? Object.keys(sonuc) : sonuc;
        },
      ],
      async (h) => [await durumu(h), (await etkinlikBul(h.id)).startsAt > dakikaSonra(300)],
    );
    expect(ilk).toEqual({ sonuclar: ["gecerli", ["saatler"]], son: ["kullanildi", false] });
    expect(ters).toEqual({ sonuclar: ["kapali: erken", "tamam"], son: ["gecerli", true] });
  });

  test("okutma ve kaldırma aynı anda gelince etkinlik her durumda kaldırılmış kalır", async () => {
    const [yonetici] = await t.kisilerAc(1);
    await t.yoneticiYap(yonetici.id);
    const { ilk, ters } = await ikiSirayla(
      biletli,
      ({ id, bilet }) => [okutan(id, bilet.qrToken), ({ etkinlikKaldir }) => etkinlikKaldir(id, yonetici.id)],
      async (h) => [await durumu(h), (await etkinlikBul(h.id)).removedAt !== null],
    );
    expect(ilk).toEqual({ sonuclar: ["gecerli", "tamam"], son: ["kullanildi", true] });
    expect(ters).toEqual({ sonuclar: ["yok", "tamam"], son: ["gecerli", true] });
  });

  test.each<[string, Parameters<typeof birlikte>[2], string]>([
    ["etkinlik bitti", { degisen: { startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) } }, "kapali: bitti"],
    ["etkinlik iptal edildi", { degisen: { status: "iptal" } }, "kapali: iptal"],
    ["etkinlik kaldırıldı", { degisen: { removedAt: new Date() } }, "yok"],
    ["etkinlik ertelendi", { degisen: { startsAt: dakikaSonra(500), endsAt: dakikaSonra(600) } }, "kapali: erken"],
    ["bilet iptal edildi", { biletDegisen: { status: "iptal" } }, "iptal"],
    ["kod yenilendi", { biletDegisen: { qrToken: yeniToken() } }, "gecersiz"],
  ])("okutma kilidi beklerken güncel hale bakar: %s", async (_ad, arada, beklenen) => {
    const { id, bilet } = await biletli();
    expect(await birlikte(id, [okutan(id, bilet.qrToken)], arada)).toEqual([beklenen]);
    expect(await biletBul(bilet.id)).toMatchObject({ usedAt: null, usedBy: null });
  });

  test("okutma kilidi beklerken yetki alınırsa okutulmaz", async () => {
    const [kisi] = await t.kisilerAc(1);
    const { id: clubId } = await kulupAc("Yetkisi Alınan", kisi);
    const etkinlik = await etkinlikAc({ clubId });
    const bilet = await biletAc(etkinlik);
    const istek = okutan(etkinlik.id, bilet.qrToken, kisi);
    expect(await birlikte(etkinlik.id, [istek], { arada: () => yetkiKaldir(clubId, kisi.id) })).toEqual(["yok"]);
    expect(await biletBul(bilet.id)).toEqual(bilet);
  });

  test("token ve kısa kod okutulur; saat ve okutan yazılır, ikinci okutma bunları değiştirmez, etkinlik değişmez", async () => {
    const etkinlik = await etkinlikAc();
    const [a, b] = [await biletAc(etkinlik), await biletAc(etkinlik, { holderName: "Mehmet Kaya" })];
    const once = Date.now();
    const yazi = `${a.shortCode.slice(0, 4)}-${a.shortCode.slice(4)}`.toLowerCase();
    expect(await okut(etkinlik.id, yetkili.id, yazi)).toMatchObject({ sonuc: "gecerli", ad: "Ayşe Yılmaz", sayac: { girdi: 1, kayitli: 2 } });
    expect(await okut(etkinlik.id, ikinciYetkili.id, b.qrToken)).toMatchObject({ sonuc: "gecerli", ad: "Mehmet Kaya", sayac: { girdi: 2, kayitli: 2 } });
    const okunan = await biletBul(a.id);
    expect(okunan).toEqual({ ...a, status: "kullanildi", usedAt: expect.any(Date), usedBy: yetkili.id });
    expect(Math.abs(okunan.usedAt!.valueOf() - once)).toBeLessThan(60_000);

    const ikinci = await okut(etkinlik.id, ikinciYetkili.id, a.qrToken);
    expect(ikinci).toMatchObject({ sonuc: "kullanilmis", ad: "Ayşe Yılmaz", ilkGiris: okunan.usedAt });
    expect(await biletBul(a.id)).toEqual(okunan);
    // Sürüm artsaydı yetkilinin açık düzenleme formu geçersiz olurdu.
    expect(await etkinlikBul(etkinlik.id)).toEqual(etkinlik);
  });

  test("başka etkinliğin bileti kullanılmaz ve kimin olduğu dönmez; iptal edilmiş ve bilinmeyen kod doğru sonucu verir", async () => {
    const [etkinlik, baska] = await Promise.all([etkinlikAc({ capacity: 9 }), etkinlikAc({ title: "Başka Etkinlik" })]);
    const [gecerli, iptal, yabanci] = [
      await biletAc(etkinlik),
      await biletAc(etkinlik, { status: "iptal", holderName: "Gizli İptal" }),
      await biletAc(baska, { holderName: "Gizli Kişi" }),
    ];
    // Kayıtlı sayısı kontenjan (9) değildir, iptal edilen bilet de sayılmaz.
    const ortak = { simdi: expect.any(Date), sayac: { girdi: 0, kayitli: 1 } };
    for (const kod of [yabanci.qrToken, yabanci.shortCode]) {
      expect(await okut(etkinlik.id, yetkili.id, kod)).toEqual({ sonuc: "baska", ...ortak });
    }
    expect(await okut(etkinlik.id, yetkili.id, iptal.shortCode)).toEqual({ sonuc: "iptal", ...ortak });
    for (const kod of [yeniToken(), yeniKisaKod(), "", "abc", "\u0000", gecerli.id]) {
      expect(await okut(etkinlik.id, yetkili.id, kod)).toEqual({ sonuc: "gecersiz", ...ortak });
    }
    for (const bilet of [gecerli, iptal, yabanci]) expect(await biletBul(bilet.id)).toEqual(bilet);
    expect(await okut(baska.id, yetkili.id, yabanci.qrToken)).toMatchObject({ sonuc: "gecerli" });
  });

  test("yetkisiz kişi okutamaz ve listeyi göremez; olmayan etkinlikle aynı yanıtı alır", async () => {
    const [yonetici, baskaYetkili, ogrenci] = await t.kisilerAc(3);
    await t.yoneticiYap(yonetici.id);
    await kulupAc("Başka Kulüp", baskaYetkili);
    const { id, kisi, bilet } = await biletli();
    for (const biri of [yonetici, baskaYetkili, ogrenci, kisi]) {
      expect(await okut(id, biri.id, bilet.qrToken)).toBe("yok");
      expect(await katilimcilariGetir(id, biri.id)).toEqual([]);
    }
    for (const yanlis of [randomUUID(), "", "\u0000", "yok"]) expect(await okut(yanlis, yetkili.id, bilet.qrToken)).toBe("yok");
    expect(await biletBul(bilet.id)).toEqual(bilet);
    expect(await okut(id, yetkili.id, bilet.qrToken)).toMatchObject({ sonuc: "gecerli" });
  });

  test("2 saatten erken, bitişten sonra, iptal edilmiş, kaldırılmış ve taslak etkinlikte okutulmaz", async () => {
    for (const [degisen, beklenen] of [
      [{ startsAt: dakikaSonra(122), endsAt: dakikaSonra(180) }, "kapali: erken"],
      [{ startsAt: dakikaSonra(-60), endsAt: dakikaSonra(-1) }, "kapali: bitti"],
      [{ status: "iptal" }, "kapali: iptal"],
      [{ status: "taslak" }, "kapali: taslak"],
      [{ removedAt: new Date() }, "yok"],
    ] as const) {
      const etkinlik = await etkinlikAc(degisen);
      const bilet = await biletAc(etkinlik);
      expect(kisaca(await okut(etkinlik.id, yetkili.id, bilet.qrToken)), beklenen).toBe(beklenen);
      expect(await biletBul(bilet.id)).toEqual(bilet);
    }
    // Sınırın içinde ve etkinlik sürerken okutulur.
    for (const startsAt of [dakikaSonra(118), dakikaSonra(-30)]) {
      const etkinlik = await etkinlikAc({ startsAt, endsAt: dakikaSonra(180) });
      expect(kisaca(await okut(etkinlik.id, yetkili.id, (await biletAc(etkinlik)).qrToken))).toBe("gecerli");
    }
  });

  test("okutulan bilet iptal edilemez ve kodu yenilenemez; saat kilitlenir, diğer bilgiler değişir", async () => {
    const { id, etkinlik, kisi, bilet } = await biletli();
    await biletAc(etkinlik, { status: "iptal" });
    // İlk okutmaya kadar saat de değişir.
    const yeni = { baslangic: dakikaSonra(70), bitis: dakikaSonra(130) };
    expect(await etkinlikDuzelt(id, yetkili.id, 1, bilgisi(etkinlik, yeni))).toBe("tamam");
    expect(await okut(id, yetkili.id, bilet.qrToken)).toMatchObject({ sonuc: "gecerli" });
    const okunan = await biletBul(bilet.id);
    expect(await kaydiIptalEt(bilet.id, kisi.id)).toBe("kullanildi");
    expect(await koduYenile(bilet.id, kisi.id)).toBe("kullanildi");
    expect(await biletBul(bilet.id)).toEqual(okunan);

    const guncel = await etkinlikBul(id);
    for (const degisen of [{ baslangic: dakikaSonra(65) }, { bitis: dakikaSonra(140) }, { baslangic: dakikaSonra(-5) }]) {
      expect(await etkinlikDuzelt(id, yetkili.id, 2, bilgisi(guncel, { yer: "Amfi 9", ...degisen }))).toEqual({ saatler: yeni });
    }
    expect(await etkinlikBul(id)).toEqual(guncel);
    // Eski sürümden gelen kayıtta asıl neden, etkinliğin değişmiş olmasıdır.
    expect(await etkinlikDuzelt(id, yetkili.id, 1, bilgisi(guncel, { bitis: dakikaSonra(140) }))).toBe("degisti");
    const kalan = { baslik: "Yeni ad", yer: "Amfi 2", aciklama: "Yeni", kontenjan: 3, gorunurluk: "linkle" } as const;
    expect(await etkinlikDuzelt(id, yetkili.id, 2, bilgisi(guncel, kalan))).toBe("tamam");
    expect(await etkinlikBul(id)).toMatchObject({ title: "Yeni ad", place: "Amfi 2", capacity: 3, visibility: "linkle", startsAt: yeni.baslangic, endsAt: yeni.bitis });
  });

  test("liste Türkçe alfabe sırasındadır; iptal edilen bilet, e-posta ve kodlar yoktur", async () => {
    const etkinlik = await etkinlikAc();
    const adlar = ["Zeynep Ak", "Şule Er", "Ilgın Su", "Çağla Tan", "Ayşe Can", "İnci Oz", "Sude Al", "Cem Ay", "Öykü Su", "Oya Su"];
    const [ilk] = await Promise.all(adlar.map((holderName) => biletAc(etkinlik, { holderName })));
    await biletAc(etkinlik, { holderName: null });
    await biletAc(etkinlik, { holderName: "Gizli İptal", status: "iptal" });
    await okut(etkinlik.id, yetkili.id, ilk.qrToken);
    const { usedAt } = await biletBul(ilk.id);
    const liste = await katilimcilariGetir(etkinlik.id, yetkili.id);
    const sirali = ["Ayşe Can", "Cem Ay", "Çağla Tan", "Ilgın Su", "İnci Oz", "Oya Su", "Öykü Su", "Sude Al", "Şule Er", "Zeynep Ak", null];
    expect(liste).toEqual(sirali.map((ad) => ({ ad, girdi: ad === "Zeynep Ak", giris: ad === "Zeynep Ak" ? usedAt : null })));

    // Etkinlik iptal edilince ve bitince de açılır, kaldırılınca açılmaz.
    expect(await etkinlikIptal(etkinlik.id, yetkili.id, 1)).toBe("tamam");
    expect(await katilimcilariGetir(etkinlik.id, yetkili.id)).toEqual(liste);
    await t.db.update(event).set({ status: "yayinda", startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) }).where(eq(event.id, etkinlik.id));
    expect(await katilimcilariGetir(etkinlik.id, yetkili.id)).toEqual(liste);
    await t.db.update(event).set({ removedAt: new Date() }).where(eq(event.id, etkinlik.id));
    expect(await katilimcilariGetir(etkinlik.id, yetkili.id)).toEqual([]);
  });

  test("kodu taşıyan sorgu hata verince hatada kod yazmaz", async () => {
    const { id, etkinlik, kisi, bilet } = await biletli();
    const [yeniKisi] = await t.kisilerAc(1);
    const gizli = yeniKisaKod();
    // Sarılmasaydı yazardı: Drizzle değerleri hatanın metnine koyar.
    const bozuk = () => t.db.execute(sql`select ${bilet.qrToken}::int`);
    expect(inspect(await bozuk().catch((hata) => hata))).toContain(bilet.qrToken);
    expect(inspect(await kodsuzHata(bozuk()).catch((hata) => hata))).not.toContain(bilet.qrToken);

    await sunucularla(1, async ([sunucu]) => {
      // Kod taşıyan her sorgu veritabanında hata almış gibi olur, diğerleri çalışır.
      const havuz = havuzu(sunucu.db);
      const baglan = havuz.connect.bind(havuz) as () => Promise<{ query: (...a: unknown[]) => Promise<unknown> }>;
      const kodlar = [bilet.qrToken, bilet.shortCode, gizli];
      let bozulan = 0;
      havuz.connect = (async () => {
        const baglanti = await baglan();
        const sor = baglanti.query.bind(baglanti);
        baglanti.query = (...girdi) => {
          if (!kodlar.some((kod) => JSON.stringify(girdi).includes(kod))) return sor(...girdi);
          bozulan++;
          return Promise.reject(Object.assign(new Error("bağlantı koptu"), { code: "08006" }));
        };
        return baglanti;
      }) as unknown as typeof havuz.connect;
      const isler = [
        () => sunucu.okut(id, yetkili.id, bilet.qrToken),
        () => sunucu.okut(id, yetkili.id, bilet.shortCode),
        () => sunucu.koduYenile(bilet.id, kisi.id, () => gizli),
        () => sunucu.kaydol({ id }, yeniKisi, () => gizli),
      ];
      for (const is of isler) {
        const hata = await is().then(() => "hata çıkmadı", (h) => inspect(h, { depth: 9 }));
        expect(hata).toContain("Bilet kodu taşıyan sorgu hata verdi.");
        for (const kod of kodlar) expect(hata).not.toContain(kod);
      }
      expect(bozulan).toBe(isler.length);
    });
    expect(await biletBul(bilet.id)).toEqual(bilet);
    expect(await t.db.$count(ticket, and(eq(ticket.eventId, etkinlik.id)))).toBe(1);
  });
});
