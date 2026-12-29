// QR bilet, kayıt iptali, kod yenileme ve değişiklik uyarısı (SPEC.md, 3.2 ve 3.3). Sayfalar ve çizilen QR
// tests/tarayici/ altında, aynı anda gelen istekler tests/kayit.test.ts'te denenir.
import { randomBytes, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { biletiGetir, biletIzi, biletleriGetir, kaydiIptalEt, koduYenile } from "../bilet/islemler.ts";
import { KISA_KOD_HARFLERI, kisaKodYazisi, yeniKisaKod, yeniToken } from "../bilet/kodlar.ts";
import { club, clubMember, event, ticket, user } from "../db/schema.ts";
import { etkinligiGetir, kaydol, kulubunEtkinlikleri, linkYenile } from "../etkinlik/islemler.ts";
import { kulupAdiAnahtari } from "../kulup/kurallar.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";

const TOKEN = /^[\da-f]{40}$/;
const KISA_KOD = /^[2-9A-HJKMNP-Z]{8}$/;
const dakikaSonra = (dakika: number) => new Date(Date.now() + dakika * 60_000);

let t: Awaited<ReturnType<typeof testGirisi>>;
let kulup: typeof club.$inferSelect;
let yetkili: { id: string; ad: string };

beforeAll(async () => {
  t = await testGirisi(testAyari());
  const name = t.kulupAdi("Bilet");
  [kulup] = await t.db.insert(club).values({ name, nameKey: kulupAdiAnahtari(name) }).returning();
  [yetkili] = await t.kisilerAc(1);
  await t.db.insert(clubMember).values({ clubId: kulup.id, userId: yetkili.id });
});
afterAll(() => t.kapat());

async function etkinlikAc(degisen: Partial<typeof event.$inferInsert> = {}) {
  const [satir] = await t.db
    .insert(event)
    .values({
      clubId: kulup.id,
      title: "Bahar konseri",
      description: "Açıklama",
      place: "Amfi 1",
      startsAt: new Date("2100-03-14T16:00Z"),
      endsAt: new Date("2100-03-14T18:00Z"),
      capacity: 50,
      posterShape: "duz",
      posterColor: "mavi",
      status: "yayinda",
      ...degisen,
    })
    .returning();
  return satir;
}
const degistir = (id: string, degisen: Partial<typeof event.$inferInsert>) => t.db.update(event).set(degisen).where(eq(event.id, id));
async function kaydet(etkinlik: typeof event.$inferSelect, kisi: { id: string; ad: string }) {
  const adres = etkinlik.visibility === "linkle" ? { kod: etkinlik.linkCode! } : { id: etkinlik.id };
  expect(await kaydol(adres, kisi)).toBe("tamam");
  const biletler = await t.db.select().from(ticket).where(eq(ticket.eventId, etkinlik.id));
  return biletler.find(({ userId }) => userId === kisi.id)!;
}

describe("kodlar", () => {
  const kontrol = (kodlar: { token: string; kisaKod: string }[]) => {
    for (const { token, kisaKod } of kodlar) {
      expect(token).toMatch(TOKEN);
      expect(kisaKod).toMatch(KISA_KOD);
    }
    expect(new Set(kodlar.map((k) => k.token)).size).toBe(kodlar.length);
    expect(new Set(kodlar.map((k) => k.kisaKod)).size).toBe(kodlar.length);
    // Listedeki her karakter çıkar, başkası çıkmaz.
    expect([...new Set(kodlar.flatMap((k) => [...k.kisaKod]))].toSorted().join("")).toBe(KISA_KOD_HARFLERI);
  };

  test("uygulamanın kodları: token 160 bittir, kısa kodda karışan karakter yoktur", () => {
    expect(KISA_KOD_HARFLERI).not.toMatch(/[01OIL]/);
    kontrol(Array.from({ length: 2000 }, () => ({ token: yeniToken(), kisaKod: yeniKisaKod() })));
    expect(kisaKodYazisi("K7PM4XRT")).toBe("K7PM 4XRT");
  });

  test("veritabanının varsayılan kodları da aynı biçimde ve rastgeledir", async () => {
    // Varsayılan, tablonun kendisinden okunur: denenen, eski sürümün gerçekten alacağı koddur.
    const { rows } = await t.db.execute<{ ad: string; varsayilan: string }>(
      sql`select column_name as ad, column_default as varsayilan from information_schema.columns
          where table_schema = 'public' and table_name = 'ticket' and column_name in ('qr_token', 'short_code') order by 1`,
    );
    expect(rows.map(({ ad }) => ad)).toEqual(["qr_token", "short_code"]);
    const [token, kisaKod] = rows.map(({ varsayilan }) => sql.raw(varsayilan));
    const kodlar = await t.db.execute<{ token: string; kisaKod: string }>(
      sql`select ${token} as token, ${kisaKod} as "kisaKod" from generate_series(1, 500)`,
    );
    kontrol(kodlar.rows);
  });
});

describe("biletler", { concurrent: true, timeout: 60_000 }, () => {
  test("kısa kod çakışınca kayıt hata vermez, yeni kod denenir", async () => {
    const [ilk, ikinci, ucuncu] = await t.kisilerAc(3);
    const etkinlik = await etkinlikAc();
    const { shortCode: dolu } = await kaydet(etkinlik, ilk);
    const yeni = yeniKisaKod();
    const uret = vi.fn().mockReturnValueOnce(dolu).mockReturnValueOnce(dolu).mockReturnValue(yeni);
    // Çakışma başka bir etkinliğin biletiyle de olabilir.
    const baska = await etkinlikAc();
    expect(await kaydol({ id: baska.id }, ikinci, uret)).toBe("tamam");
    expect(uret).toHaveBeenCalledTimes(3);
    expect(await t.db.select().from(ticket).where(eq(ticket.eventId, baska.id))).toMatchObject([
      { userId: ikinci.id, shortCode: yeni, qrToken: expect.stringMatching(TOKEN) },
    ]);
    // Hep aynı kod çıksaydı sonsuza kadar denemez, yarım bilet de bırakmaz.
    await expect(kaydol({ id: baska.id }, ucuncu, () => dolu)).rejects.toThrow("kısa kod");
    expect(await t.db.$count(ticket, eq(ticket.eventId, baska.id))).toBe(1);
  });

  test("bileti yalnızca sahibi alır; yetkili, yönetici ve başkası olmayan biletin yanıtını alır", async () => {
    const [kisi, baskasi, yonetici] = await t.kisilerAc(3);
    await t.yoneticiYap(yonetici.id);
    const etkinlik = await etkinlikAc();
    const { id, qrToken: token, shortCode: kisaKod } = await kaydet(etkinlik, kisi);
    expect(await biletiGetir(id, kisi.id)).toMatchObject({ ad: kisi.ad, durum: "acik", kodlar: { token, kisaKod } });
    for (const { id: digeri } of [baskasi, yonetici, yetkili]) expect(await biletiGetir(id, digeri)).toBeNull();
    for (const yanlis of [randomUUID(), "", "yok", "\u0000", token, kisaKod]) expect(await biletiGetir(yanlis, kisi.id)).toBeNull();

    // Kodlar, sahibinin listesi dahil başka hiçbir bilgide yoktur.
    const digerleri = await Promise.all([
      biletleriGetir(kisi.id),
      biletleriGetir(yetkili.id),
      etkinligiGetir(etkinlik.id, kisi.id),
      etkinligiGetir(etkinlik.id, yetkili.id),
      kulubunEtkinlikleri(kulup.id, yetkili.id),
    ]);
    expect(JSON.stringify(digerleri)).toContain(id);
    expect(JSON.stringify(digerleri.slice(3))).not.toContain(id);
    for (const gizli of [token, kisaKod]) expect(JSON.stringify(digerleri)).not.toContain(gizli);
  });

  test("ad değişince ve link yenilenince bilet aynı kalır; yer ve saat günceldir; link kodu biletin bilgisinde yoktur", async () => {
    const [kisi] = await t.kisilerAc(1);
    const eski = randomBytes(20).toString("hex");
    const etkinlik = await etkinlikAc({ visibility: "linkle", linkCode: eski });
    const bilet = await kaydet(etkinlik, kisi);
    const once = await biletiGetir(bilet.id, kisi.id);

    await t.db.update(user).set({ confirmedName: "Yeni Ad" }).where(eq(user.id, kisi.id));
    expect(await linkYenile(etkinlik.id, yetkili.id, etkinlik.version)).toBe("tamam");
    expect(await biletiGetir(bilet.id, kisi.id)).toEqual(once);
    expect(once).toMatchObject({ ad: kisi.ad, durum: "acik", kodlar: { token: bilet.qrToken } });
    const [{ linkCode }] = await t.db.select().from(event).where(eq(event.id, etkinlik.id));
    expect(linkCode).not.toBe(eski);

    const startsAt = new Date("2100-03-15T16:00Z");
    await degistir(etkinlik.id, { place: "Amfi 2", startsAt, endsAt: new Date("2100-03-15T18:00Z") });
    const sonra = await biletiGetir(bilet.id, kisi.id);
    expect(sonra).toMatchObject({ baslangic: startsAt, etkinlik: { yer: "Amfi 2" }, kodlar: once!.kodlar });
    const hepsi = JSON.stringify([once, sonra, await biletleriGetir(kisi.id)]);
    for (const kod of [eski, linkCode!]) expect(hepsi).not.toContain(kod);
  });

  test("etkinlik iptal edilince, bitince ve kaldırılınca bilet kod vermez; kaldırılanın başlığı ve yeri de yoktur", async () => {
    const [kisi] = await t.kisilerAc(1);
    const etkinlik = await etkinlikAc({ title: "Gizlenen Başlık", place: "Gizlenen Yer" });
    const bilet = await kaydet(etkinlik, kisi);
    const bak = async (degisen: Partial<typeof event.$inferInsert>) => {
      await degistir(etkinlik.id, { startsAt: etkinlik.startsAt, endsAt: etkinlik.endsAt, status: "yayinda", ...degisen });
      return (await biletiGetir(bilet.id, kisi.id))!;
    };
    const biletYap = (status: "gecerli" | "kullanildi" | "iptal") => t.db.update(ticket).set({ status }).where(eq(ticket.id, bilet.id));

    // Başlamış etkinliğin bileti bitişe kadar kapıda gösterilebilir.
    expect(await bak({ startsAt: dakikaSonra(-5) })).toMatchObject({ durum: "acik", kodlar: { token: bilet.qrToken } });
    expect(await bak({ status: "iptal" })).toMatchObject({ durum: "etkinlikIptal", kodlar: null });
    expect(await bak({ startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) })).toMatchObject({ durum: "bitti", kodlar: null });
    await biletYap("kullanildi");
    expect(await bak({})).toMatchObject({ durum: "kullanildi", kodlar: null });
    await biletYap("iptal");
    expect(await bak({})).toMatchObject({ durum: "iptal", kodlar: null });
    expect((await biletleriGetir(kisi.id)).yaklasanlar).toEqual([]);
    await biletYap("gecerli");
    const kaldirilan = await bak({ removedAt: new Date() });
    expect(kaldirilan).toMatchObject({ durum: "kaldirildi", etkinlik: null, kodlar: null });
    const liste = await biletleriGetir(kisi.id);
    expect(liste.yaklasanlar).toMatchObject([{ id: bilet.id, durum: "kaldirildi", etkinlik: null }]);
    expect(JSON.stringify([kaldirilan, liste])).not.toMatch(/Gizlenen/);
  });

  test("yaklaşan ve geçmiş biletler ayrıdır; yalnızca kişininkiler gelir", async () => {
    const [kisi, baskasi] = await t.kisilerAc(2);
    const ac = async (title: string, kisiler: { id: string; ad: string }[], degisen: Partial<typeof event.$inferInsert> = {}) => {
      const etkinlik = await etkinlikAc({ title });
      for (const biri of kisiler) await kaydet(etkinlik, biri);
      if (Object.keys(degisen).length > 0) await degistir(etkinlik.id, degisen);
    };
    await ac("Uzak", [kisi, baskasi]);
    await ac("Yakın", [kisi], { startsAt: dakikaSonra(60), endsAt: dakikaSonra(120) });
    await ac("Şimdi", [kisi], { startsAt: dakikaSonra(-5), endsAt: dakikaSonra(60) });
    await ac("İptal", [kisi], { startsAt: dakikaSonra(90), endsAt: dakikaSonra(120), status: "iptal" });
    await ac("Eski", [kisi], { startsAt: dakikaSonra(-900), endsAt: dakikaSonra(-800) });
    await ac("Dün", [kisi], { startsAt: dakikaSonra(-90), endsAt: dakikaSonra(-60) });
    const { yaklasanlar, gecmis } = await biletleriGetir(kisi.id);
    expect(yaklasanlar.map((b) => b.etkinlik?.baslik)).toEqual(["Şimdi", "Yakın", "İptal", "Uzak"]);
    expect(gecmis.map((b) => b.etkinlik?.baslik)).toEqual(["Dün", "Eski"]);
    expect((await biletleriGetir(baskasi.id)).yaklasanlar.map((b) => b.etkinlik?.baslik)).toEqual(["Uzak"]);
  });

  const biletBul = async (id: string) => (await t.db.select().from(ticket).where(eq(ticket.id, id)))[0];
  const YAYINDA = { status: "yayinda", removedAt: null } as const;
  /** İkisinin de reddedildiği haller ve nedenleri. */
  const KAPALI: [string, Partial<typeof event.$inferInsert>, "gecerli" | "kullanildi" | "iptal", string][] = [
    ["kullanılmış", {}, "kullanildi", "kullanildi"],
    ["iptal edilmiş bilet", {}, "iptal", "iptal"],
    ["biten etkinlik", { startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) }, "gecerli", "bitti"],
    ["iptal edilen etkinlik", { status: "iptal" }, "gecerli", "etkinlikIptal"],
    ["kaldırılan etkinlik", { removedAt: new Date() }, "gecerli", "kaldirildi"],
  ];

  test("kullanılmış ya da iptal edilmiş bilette, biten, iptal edilen ve kaldırılan etkinlikte iptal ve yenileme reddedilir", async () => {
    const [kisi] = await t.kisilerAc(1);
    const etkinlik = await etkinlikAc();
    const { id } = await kaydet(etkinlik, kisi);
    for (const [ad, degisen, status, neden] of KAPALI) {
      await degistir(etkinlik.id, { ...YAYINDA, startsAt: etkinlik.startsAt, endsAt: etkinlik.endsAt, ...degisen });
      const [once] = await t.db.update(ticket).set({ status }).where(eq(ticket.id, id)).returning();
      // Sayfa da düğmeleri buna göre gizler.
      expect(await biletiGetir(id, kisi.id), ad).toMatchObject({ yenilenebilir: false, iptalEdilebilir: false });
      expect([await kaydiIptalEt(id, kisi.id), await koduYenile(id, kisi.id)], ad).toEqual([neden, neden]);
      expect(await biletBul(id), ad).toEqual(once);
    }
  });

  test("iptal ve yenilemeyi yalnızca sahibi yapar; yetkili, yönetici ve başkası olmayan biletin yanıtını alır", async () => {
    const [kisi, baskasi, yonetici] = await t.kisilerAc(3);
    await t.yoneticiYap(yonetici.id);
    const etkinlik = await etkinlikAc();
    const once = await kaydet(etkinlik, kisi);
    for (const islem of [kaydiIptalEt, koduYenile]) {
      for (const { id } of [baskasi, yonetici, yetkili]) expect(await islem(once.id, id)).toBe("yok");
      for (const yanlis of [randomUUID(), "", "yok", "\u0000", once.qrToken, etkinlik.id]) expect(await islem(yanlis, kisi.id)).toBe("yok");
    }
    expect(await biletBul(once.id)).toEqual(once);
  });

  test("iptal edilen yer açılır; yeniden kaydolan yeni bilet ve yeni kodlar alır, eskileri geçersiz kalır", async () => {
    const [kisi, baskasi] = await t.kisilerAc(2);
    const etkinlik = await etkinlikAc({ capacity: 1 });
    const eski = await kaydet(etkinlik, kisi);
    expect(await kaydol({ id: etkinlik.id }, baskasi)).toBe("dolu");
    expect(await kaydiIptalEt(eski.id, kisi.id)).toBe("tamam");
    expect(await etkinligiGetir(etkinlik.id, kisi.id)).toMatchObject({ kayitli: 0, biletId: null });
    // İptal, etkinliğin sürümünü artırmaz: yetkilinin açık düzenleme formu bozulmaz.
    expect((await t.db.select().from(event).where(eq(event.id, etkinlik.id)))[0]).toEqual(etkinlik);

    expect(await kaydol({ id: etkinlik.id }, kisi)).toBe("tamam");
    const [yeni] = (await t.db.select().from(ticket).where(eq(ticket.eventId, etkinlik.id))).filter((b) => b.status !== "iptal");
    expect(yeni.id).not.toBe(eski.id);
    expect(yeni.qrToken).not.toBe(eski.qrToken);
    expect(yeni.shortCode).not.toBe(eski.shortCode);
    expect(await biletBul(eski.id)).toEqual({ ...eski, status: "iptal" });
    expect(await biletiGetir(eski.id, kisi.id)).toMatchObject({ durum: "iptal", kodlar: null });
    // Eski bilet yenilenerek de geri getirilemez.
    expect(await koduYenile(eski.id, kisi.id)).toBe("iptal");
    expect((await biletleriGetir(kisi.id)).yaklasanlar.map(({ id }) => id)).toEqual([yeni.id]);
  });

  test("etkinliğin başlayıp başlamadığına biletteki eski saatle değil güncel saatle bakılır", async () => {
    const [kisi, ikinci] = await t.kisilerAc(2);
    const etkinlik = await etkinlikAc();
    const bilet = await kaydet(etkinlik, kisi);
    // Öne alındı ve başladı, bilette hâlâ 2100 yazıyor.
    await degistir(etkinlik.id, { startsAt: dakikaSonra(-1) });
    expect(await biletiGetir(bilet.id, kisi.id)).toMatchObject({ iptalEdilebilir: false, yenilenebilir: true });
    expect(await kaydiIptalEt(bilet.id, kisi.id)).toBe("basladi");
    expect(await koduYenile(bilet.id, kisi.id)).toBe("tamam");

    // Ertelendi: biletteki saat geçti ama etkinlik başlamadı.
    await degistir(etkinlik.id, { startsAt: etkinlik.startsAt });
    const ertelenen = await kaydet(etkinlik, ikinci);
    await t.db.update(ticket).set({ startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) }).where(eq(ticket.id, ertelenen.id));
    expect(await biletiGetir(ertelenen.id, ikinci.id)).toMatchObject({ iptalEdilebilir: true, yenilenebilir: true });
    expect(await kaydiIptalEt(ertelenen.id, ikinci.id)).toBe("tamam");
  });

  test("yenilemede iki kod da değişir, eskileri hiçbir bilette bulunmaz; biletin kalanı aynıdır", async () => {
    const [kisi] = await t.kisilerAc(1);
    const eski = await kaydet(await etkinlikAc(), kisi);
    const onceki = await biletiGetir(eski.id, kisi.id);
    expect(await koduYenile(eski.id, kisi.id)).toBe("tamam");
    const yeni = await biletBul(eski.id);
    expect(yeni).toEqual({ ...eski, qrToken: expect.stringMatching(TOKEN), shortCode: expect.stringMatching(KISA_KOD) });
    expect(yeni.qrToken).not.toBe(eski.qrToken);
    expect(yeni.shortCode).not.toBe(eski.shortCode);
    expect(await t.db.$count(ticket, eq(ticket.qrToken, eski.qrToken))).toBe(0);
    expect(await t.db.$count(ticket, eq(ticket.shortCode, eski.shortCode))).toBe(0);
    const sonraki = await biletiGetir(eski.id, kisi.id);
    expect(sonraki!.kodlar).toEqual({ token: yeni.qrToken, kisaKod: yeni.shortCode });
    // Başka sekmedeki sayfa, elindeki izin değiştiğini görüp yenilenir. Değişiklik yoksa iz de aynıdır.
    expect(biletIzi(sonraki)).not.toBe(biletIzi(onceki));
    expect(biletIzi(await biletiGetir(eski.id, kisi.id))).toBe(biletIzi(sonraki));
  });

  test("yenilemede kısa kod çakışınca hata çıkmaz, yeni kod denenir", async () => {
    const [kisi, baskasi] = await t.kisilerAc(2);
    const { shortCode: dolu } = await kaydet(await etkinlikAc(), baskasi);
    const eski = await kaydet(await etkinlikAc(), kisi);
    const yeni = yeniKisaKod();
    const uret = vi.fn().mockReturnValueOnce(dolu).mockReturnValueOnce(eski.shortCode).mockReturnValueOnce(dolu).mockReturnValue(yeni);
    expect(await koduYenile(eski.id, kisi.id, uret)).toBe("tamam");
    expect(uret).toHaveBeenCalledTimes(4);
    const yenilenen = await biletBul(eski.id);
    expect(yenilenen.shortCode).toBe(yeni);
    expect(yenilenen.qrToken).not.toBe(eski.qrToken);
    // Hep aynı kod çıksaydı sonsuza kadar denemez, bilet de yarım değişmez.
    await expect(koduYenile(eski.id, kisi.id, () => dolu)).rejects.toThrow("kısa kod");
    expect(await biletBul(eski.id)).toEqual(yenilenen);
  });

  test("uyarı yalnızca değişen bilgiyi gösterir, eski haline dönünce kalkar; sonradan kaydolan görmez", async () => {
    const [kisi, sonraki] = await t.kisilerAc(2);
    const etkinlik = await etkinlikAc();
    const { id, place, startsAt, endsAt } = etkinlik;
    const bilet = await kaydet(etkinlik, kisi);
    const uyari = async () => (await biletiGetir(bilet.id, kisi.id))!.degisiklikler;
    const listede = async () => (await biletleriGetir(kisi.id)).yaklasanlar[0].degisiklikler;
    expect(await uyari()).toEqual([]);
    // Başlık, açıklama ve kontenjan uyarı çıkarmaz.
    await degistir(id, { title: "Yeni başlık", description: "Yeni", capacity: 60 });
    expect(await uyari()).toEqual([]);

    const yer = { alan: "yer", eski: place, yeni: "Amfi 2" };
    await degistir(id, { place: "Amfi 2" });
    expect(await uyari()).toEqual([yer]);
    expect(await listede()).toEqual([yer]);
    const yeniBaslangic = new Date("2100-03-14T15:00Z");
    await degistir(id, { startsAt: yeniBaslangic });
    expect(await uyari()).toEqual([yer, { alan: "baslangic", eski: startsAt, yeni: yeniBaslangic }]);
    // Yeni haliyle kaydolan kişi için değişen bir şey yoktur.
    expect(await kaydol({ id }, sonraki)).toBe("tamam");
    expect((await biletleriGetir(sonraki.id)).yaklasanlar).toMatchObject([{ degisiklikler: [] }]);

    const yeniBitis = new Date("2100-03-14T19:00Z");
    await degistir(id, { place, startsAt, endsAt: yeniBitis });
    expect(await uyari()).toEqual([{ alan: "bitis", eski: endsAt, yeni: yeniBitis }]);
    await degistir(id, { endsAt });
    expect(await uyari()).toEqual([]);
    expect(await listede()).toEqual([]);
  });

  test("biten, iptal edilen ve kaldırılan etkinlikte uyarı yoktur; kaldırılanın eski yeri de verilmez", async () => {
    const [kisi] = await t.kisilerAc(1);
    const etkinlik = await etkinlikAc({ place: "Gizlenen Eski Yer" });
    const bilet = await kaydet(etkinlik, kisi);
    const bak = async (degisen: Partial<typeof event.$inferInsert>) => {
      await degistir(etkinlik.id, { ...YAYINDA, startsAt: etkinlik.startsAt, endsAt: etkinlik.endsAt, place: "Gizlenen Yeni Yer", ...degisen });
      const { yaklasanlar, gecmis } = await biletleriGetir(kisi.id);
      return [(await biletiGetir(bilet.id, kisi.id))!, ...yaklasanlar, ...gecmis];
    };
    for (const satir of await bak({})) expect(satir.degisiklikler).toHaveLength(1);
    // Başlamış etkinlikte uyarı durur: geç kalan kişi yeni yeri aramasın.
    for (const satir of await bak({ startsAt: dakikaSonra(-1) })) expect(satir.degisiklikler).toHaveLength(2);
    for (const degisen of [
      { status: "iptal" },
      { startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) },
      { removedAt: new Date() },
    ] as const) {
      const satirlar = await bak(degisen);
      expect(satirlar).toHaveLength(2);
      for (const satir of satirlar) expect(satir.degisiklikler).toEqual([]);
      if ("removedAt" in degisen) expect(JSON.stringify(satirlar)).not.toMatch(/Gizlenen/);
    }
  });
});
