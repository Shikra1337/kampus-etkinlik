// QR bilet (SPEC.md, 3.2). Sayfalar ve çizilen QR tests/tarayici/bilet.spec.ts'te denenir.
import { randomBytes, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { biletiGetir, biletleriGetir } from "../bilet/islemler.ts";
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
});
