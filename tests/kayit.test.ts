// Kayıt, kayıt iptali ve kod yenileme (SPEC.md, 3.1 ve 3.3). Yarış testlerinde her istek ayrı bir sunucudan ve ayrı bir bağlantıdan gelir.
import { randomBytes, randomUUID } from "node:crypto";
import type { Pool } from "@neondatabase/serverless";
import { and, eq, ne, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { dogrudanAdres } from "../db/adres.ts";
import { club, clubMember, event, ticket, user } from "../db/schema.ts";
import {
  etkinligiGetir,
  etkinlikDuzelt,
  kaydol,
  kulubunEtkinlikleri,
  linktekiEtkinlik,
  linkYenile,
} from "../etkinlik/islemler.ts";
import { yerYazisi, type EtkinlikBilgisi } from "../etkinlik/kurallar.ts";
import { kulupAdiAnahtari } from "../kulup/kurallar.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";

const havuzu = (db: unknown) => (db as { $client: Pool }).$client;
const dakikaSonra = (dakika: number) => new Date(Date.now() + dakika * 60_000);
const yeniKod = () => randomBytes(20).toString("hex");
const BILGI: EtkinlikBilgisi = {
  baslik: "Bahar konseri",
  aciklama: "",
  yer: "Amfi 1",
  baslangic: new Date("2100-03-14T16:00Z"),
  bitis: new Date("2100-03-14T18:00Z"),
  kontenjan: 50,
};

let t: Awaited<ReturnType<typeof testGirisi>>;
let kulup: typeof club.$inferSelect;
let yetkili: { id: string; ad: string };

beforeAll(async () => {
  // Havuzdan geçmeyen adres: her bağlantının PostgreSQL'de kendi işlemi (pid) olur, ayrı oldukları sayılabilir.
  vi.stubEnv("DATABASE_URL", dogrudanAdres(process.env.TEST_DATABASE_URL!));
  t = await testGirisi(testAyari());
  const name = t.kulupAdi("Kayıt");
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
      title: BILGI.baslik,
      description: BILGI.aciklama,
      place: BILGI.yer,
      startsAt: BILGI.baslangic,
      endsAt: BILGI.bitis,
      capacity: BILGI.kontenjan,
      posterShape: "duz",
      posterColor: "mavi",
      status: "yayinda",
      ...degisen,
    })
    .returning();
  return satir;
}
const etkinlikBul = async (id: string) => (await t.db.select().from(event).where(eq(event.id, id)))[0];
const biletler = (eventId: string) => t.db.select().from(ticket).where(eq(ticket.eventId, eventId));
const yerTutanSayisi = (eventId: string) => t.db.$count(ticket, and(eq(ticket.eventId, eventId), ne(ticket.status, "iptal")));
/** Uygulamadan geçmeden bilet yazar. Sahibi olmayan bilet, adı 6 ay sonra silinmiş bilettir. */
const biletYaz = (eventId: string, ...biletler: Partial<typeof ticket.$inferInsert>[]) =>
  t.db
    .insert(ticket)
    .values(biletler.map((bilet) => ({ eventId, place: BILGI.yer, startsAt: BILGI.baslangic, endsAt: BILGI.bitis, ...bilet })));

// Her test birçok sorguyu sırayla yapar, yavaş ağda uzun sürer. Birlikte çalışırlar, hepsi uzamaz.
describe("kayıt", { concurrent: true, timeout: 120_000 }, () => {
  type Sunucu = Awaited<ReturnType<typeof sunucuYukle>>;
  type Istek<S> = (sunucu: Sunucu) => Promise<S>;

  /** Uygulama kodunun ayrı yüklenmiş kopyası: Vercel'deki ayrı bir sunucu gibi kendi veritabanı bağlantısı vardır. */
  async function sunucuYukle() {
    vi.resetModules();
    const islemler = await import("../etkinlik/islemler.ts");
    const { kaydiIptalEt, koduYenile } = await import("../bilet/islemler.ts");
    const { getDb } = await import("../db/index.ts");
    return { ...islemler, kaydiIptalEt, koduYenile, db: getDb() };
  }
  let sonYukleme: Promise<unknown> = Promise.resolve();
  /** Kopyaları sırayla yükler (yoksa parçaları karışır), birlikte bağlar. `pidler` PostgreSQL'deki numaralarıdır. */
  async function sunucularla<S>(sayi: number, yap: (sunucular: Sunucu[], pidler: number[]) => Promise<S>): Promise<S> {
    const sunucular = await Promise.all(
      Array.from({ length: sayi }, () => {
        const yukleme = sonYukleme.then(sunucuYukle);
        sonYukleme = yukleme;
        return yukleme;
      }),
    );
    try {
      const yanitlar = await Promise.all(sunucular.map(({ db }) => db.execute(sql`select pg_backend_pid() as pid`)));
      const pidler = yanitlar.map(({ rows }) => Number(rows[0].pid));
      expect(new Set(pidler).size, "bağlantılar gerçekten ayrı olmalı").toBe(sayi);
      return await yap(sunucular, pidler);
    } finally {
      await Promise.all(sunucular.map(({ db }) => havuzu(db).end()));
    }
  }

  /** Her isteği ayrı sunucudan aynı anda gönderir. */
  const bekletmeden = <S>(_etkinlikId: string, istekler: Istek<S>[]) =>
    sunucularla(istekler.length, (sunucular) => Promise.all(istekler.map((istek, i) => istek(sunucular[i]))));

  /**
   * Bundan başka, bir sunucu da etkinlik satırını tutar. İsteklerin hepsi veritabanına ulaşıp o satırı beklemeye
   * başlayınca satırı bırakır. `sirayla`: istekler sıraya verildikleri gibi girer. `degisen` etkinliğe, `biletDegisen`
   * biletlerine bırakmadan hemen önce yazılır.
   */
  const birlikte = <S>(
    etkinlikId: string,
    istekler: Istek<S>[],
    {
      sirayla = false,
      degisen,
      biletDegisen,
    }: {
      sirayla?: boolean;
      degisen?: Partial<typeof event.$inferInsert>;
      biletDegisen?: Partial<typeof ticket.$inferInsert>;
    } = {},
  ) =>
    sunucularla(istekler.length + 1, async ([tutan, ...sunucular], [, ...pidler]) => {
      const isler: Promise<S>[] = [];
      const hepsiBekliyor = () =>
        vi.waitFor(
          async () => {
            const { rows } = await t.db.execute(
              sql`select count(*)::int as sayi from pg_stat_activity where pid in ${pidler} and wait_event_type = 'Lock'`,
            );
            expect(rows[0].sayi).toBe(isler.length);
          },
          { timeout: 20_000, interval: 100 },
        );
      await tutan.db.transaction(async (tx) => {
        await tx.select().from(event).where(eq(event.id, etkinlikId)).for("update");
        for (const [i, istek] of istekler.entries()) {
          isler.push(istek(sunucular[i]));
          if (sirayla) await hepsiBekliyor();
        }
        await hepsiBekliyor();
        if (degisen) await tx.update(event).set(degisen).where(eq(event.id, etkinlikId));
        if (biletDegisen) await tx.update(ticket).set(biletDegisen).where(eq(ticket.eventId, etkinlikId));
      });
      return Promise.all(isler);
    });

  // Kalabalık testler çok bağlantı açar, bu yüzden sırayla çalışır.
  test.each([
    ["hepsi hazır beklerken birlikte bırakılınca", birlikte],
    ["hiç bekletilmeden", bekletmeden],
  ])("1 yer kalmışken aynı anda gelen 20 farklı kişiden yalnızca biri kaydolur: %s", { concurrent: false }, async (_ad, gonder) => {
    const [kisiler, { id }] = await Promise.all([t.kisilerAc(20), etkinlikAc({ capacity: 3 })]);
    // İki yer dolu. İptal edilen bilet yer tutmaz.
    await biletYaz(id, {}, { status: "kullanildi" }, { status: "iptal" });

    const sonuclar = await gonder(id, kisiler.map((kisi) => ({ kaydol }: Sunucu) => kaydol({ id }, kisi)));
    expect(await yerTutanSayisi(id)).toBe(3);
    expect(sonuclar.toSorted()).toEqual([...Array(19).fill("dolu"), "tamam"]);
    const kazanan = kisiler[sonuclar.indexOf("tamam")];
    expect((await biletler(id)).filter((b) => b.userId !== null)).toMatchObject([{ userId: kazanan.id, holderName: kazanan.ad }]);
  });

  // Tek yerlikte de ikinci istek "doldu" değil, kayıtlı olduğunu söyler.
  test.each([50, 1])("aynı kişinin aynı anda gelen iki isteği tek bilet üretir, kontenjan %i", async (capacity) => {
    const [[kisi], { id }] = await Promise.all([t.kisilerAc(1), etkinlikAc({ capacity })]);
    const istek = ({ kaydol }: Sunucu) => kaydol({ id }, kisi);
    expect((await birlikte(id, [istek, istek])).toSorted()).toEqual(["kayitli", "tamam"]);
    expect(await biletler(id)).toHaveLength(1);
  });

  test("son yere kayıt ile kontenjan düşürme aynı anda gelince yalnızca önce işlenen yapılır", async () => {
    const [kisi] = await t.kisilerAc(1);
    const dene = async (yap: (id: string, kayit: Istek<unknown>, dusur: Istek<unknown>) => Promise<unknown[]>) => {
      const { id } = await etkinlikAc({ capacity: 2 });
      await biletYaz(id, {});
      const sonuclar = await yap(
        id,
        ({ kaydol }) => kaydol({ id }, kisi),
        ({ etkinlikDuzelt }) => etkinlikDuzelt(id, yetkili.id, 1, { ...BILGI, kontenjan: 1 }),
      );
      return { sonuclar, kontenjan: (await etkinlikBul(id)).capacity, kayitli: await yerTutanSayisi(id) };
    };
    const kayitKazandi = { sonuclar: ["tamam", { kayitli: 2 }], kontenjan: 2, kayitli: 2 };
    const dusurmeKazandi = { sonuclar: ["dolu", "tamam"], kontenjan: 1, kayitli: 1 };
    const [once, sonra, ...serbest] = await Promise.all([
      dene((id, kayit, dusur) => birlikte(id, [kayit, dusur], { sirayla: true })),
      dene(async (id, kayit, dusur) => (await birlikte(id, [dusur, kayit], { sirayla: true })).reverse()),
      ...[1, 2, 3].map(() => dene((id, kayit, dusur) => bekletmeden(id, [kayit, dusur]))),
    ]);
    expect(once).toEqual(kayitKazandi);
    expect(sonra).toEqual(dusurmeKazandi);
    // Sırayı test belirlemeyince de ikisinden biri olur, kayıtlı sayısı kontenjanı geçmez.
    for (const sonuc of serbest) expect([kayitKazandi, dusurmeKazandi]).toContainEqual(sonuc);
  });

  const kod = yeniKod();
  test.each<[string, Partial<typeof event.$inferInsert>, Partial<typeof event.$inferInsert>, string]>([
    ["başladı", {}, { startsAt: dakikaSonra(-1) }, "basladi"],
    ["iptal edildi", {}, { status: "iptal" }, "iptal"],
    ["kaldırıldı", {}, { removedAt: new Date() }, "yok"],
    ["kontenjanı düştü", { capacity: 2 }, { capacity: 1 }, "dolu"],
    ["yalnızca linkle açılır oldu", {}, { visibility: "linkle", linkCode: yeniKod() }, "yok"],
    ["linki yenilendi", { visibility: "linkle", linkCode: kod }, { linkCode: yeniKod() }, "yok"],
  ])("istek kilidi beklerken etkinlik değiştiyse güncel haline bakılır: %s", async (_ad, ilk, degisen, beklenen) => {
    const [[kisi], { id }] = await Promise.all([t.kisilerAc(1), etkinlikAc(ilk)]);
    await biletYaz(id, {});
    const adres = ilk.linkCode ? { kod } : { id };
    expect(await birlikte(id, [({ kaydol }) => kaydol(adres, kisi)], { degisen })).toEqual([beklenen]);
    expect(await biletler(id)).toHaveLength(1);
  });

  /** Kişinin bileti olan etkinlik. Kalan yerleri sahibi olmayan biletler doldurur. */
  async function doluEtkinlik(capacity: number) {
    const [[kisi], { id }] = await Promise.all([t.kisilerAc(1), etkinlikAc({ capacity })]);
    await biletYaz(id, { userId: kisi.id, holderName: kisi.ad }, ...Array.from({ length: capacity - 1 }, () => ({})));
    const bilet = (await biletler(id)).find(({ userId }) => userId === kisi.id)!;
    return { id, kisi, bilet, iptal: ({ kaydiIptalEt }: Sunucu) => kaydiIptalEt(bilet.id, kisi.id) };
  }

  test("dolu etkinlikte biri iptal ederken aynı anda kaydolanlar kontenjanı aşamaz", async () => {
    const dene = async (yap: (id: string, iptal: Istek<string>, kayitlar: Istek<string>[]) => Promise<string[]>) => {
      const [{ id, iptal }, kisiler] = await Promise.all([doluEtkinlik(3), t.kisilerAc(4)]);
      const sonuclar = await yap(id, iptal, kisiler.map((kisi) => ({ kaydol }) => kaydol({ id }, kisi)));
      return { sonuclar: sonuclar.toSorted(), dolu: await yerTutanSayisi(id) };
    };
    // Açılan tek yeri, iptalden sonra sıraya giren tek bir kişi alır. İptal en sondaysa kimse alamaz, yer boş kalır.
    const biriAldi = { sonuclar: ["dolu", "dolu", "dolu", "tamam", "tamam"], dolu: 3 };
    const kimseAlamadi = { sonuclar: ["dolu", "dolu", "dolu", "dolu", "tamam"], dolu: 2 };
    const once = await dene((id, iptal, kayitlar) => birlikte(id, [iptal, ...kayitlar], { sirayla: true }));
    const arada = await dene((id, iptal, [a, b, ...kalan]) => birlikte(id, [a, b, iptal, ...kalan], { sirayla: true }));
    const sonra = await dene((id, iptal, kayitlar) => birlikte(id, [...kayitlar, iptal], { sirayla: true }));
    expect([once, arada, sonra]).toEqual([biriAldi, biriAldi, kimseAlamadi]);
    // Sırayı test belirlemeyince de kontenjan aşılmaz.
    for (let i = 0; i < 3; i++) {
      expect([biriAldi, kimseAlamadi]).toContainEqual(await dene((id, iptal, kayitlar) => bekletmeden(id, [iptal, ...kayitlar])));
    }
  });

  test("aynı bilete aynı anda gelen iptal ve yenilemede önce işlenen geçerlidir, iki iptalden biri yapılır", async () => {
    const [a, b, c] = await Promise.all([doluEtkinlik(1), doluEtkinlik(1), doluEtkinlik(1)]);
    const yenile = ({ bilet, kisi }: typeof a) => ({ koduYenile }: Sunucu) => koduYenile(bilet.id, kisi.id);
    expect(await birlikte<string>(a.id, [a.iptal, yenile(a)], { sirayla: true })).toEqual(["tamam", "iptal"]);
    expect(await biletler(a.id)).toEqual([{ ...a.bilet, status: "iptal" }]);
    expect(await birlikte<string>(b.id, [yenile(b), b.iptal], { sirayla: true })).toEqual(["tamam", "tamam"]);
    expect(await biletler(b.id)).toMatchObject([{ status: "iptal" }]);
    expect((await birlikte<string>(c.id, [c.iptal, c.iptal])).toSorted()).toEqual(["iptal", "tamam"]);
  });

  test.each<[string, { degisen?: Partial<typeof event.$inferInsert>; biletDegisen?: Partial<typeof ticket.$inferInsert> }, [string, string]]>([
    ["etkinlik başladı", { degisen: { startsAt: dakikaSonra(-1) } }, ["basladi", "tamam"]],
    ["etkinlik bitti", { degisen: { startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) } }, ["bitti", "bitti"]],
    ["etkinlik iptal edildi", { degisen: { status: "iptal" } }, ["etkinlikIptal", "etkinlikIptal"]],
    ["etkinlik kaldırıldı", { degisen: { removedAt: new Date() } }, ["kaldirildi", "kaldirildi"]],
    // Bekleyen istek bileti etkinlikten önce kilitleseydi bu yazma onu, o da etkinliği beklerdi (deadlock).
    ["bilet okutuldu", { biletDegisen: { status: "kullanildi" } }, ["kullanildi", "kullanildi"]],
  ])("iptal ve yenileme kilidi beklerken güncel hale bakar: %s", async (_ad, arada, beklenen) => {
    const { id, kisi, bilet, iptal } = await doluEtkinlik(1);
    expect(await birlikte<string>(id, [iptal, ({ koduYenile }) => koduYenile(bilet.id, kisi.id)], arada)).toEqual(beklenen);
    expect(await yerTutanSayisi(id)).toBe(1);
  });

  test("bilet kayıt anındaki adı, yeri ve saatleri saklar; etkinlik ve ad değişince bilet değişmez", async () => {
    const [kisi] = await t.kisilerAc(1);
    const once = await etkinlikAc();
    expect(await kaydol({ id: once.id }, kisi)).toBe("tamam");
    // Kayıt etkinliğe dokunmaz: açık duran düzenleme formu hâlâ güncel sürümdedir.
    expect(await etkinlikBul(once.id)).toEqual(once);
    const yeni = { ...BILGI, yer: "Amfi 2", baslangic: new Date("2100-03-15T16:00Z"), bitis: new Date("2100-03-15T18:00Z") };
    expect(await etkinlikDuzelt(once.id, yetkili.id, once.version, yeni)).toBe("tamam");
    await t.db.update(user).set({ confirmedName: "Yeni Ad" }).where(eq(user.id, kisi.id));
    expect(await biletler(once.id)).toEqual([
      {
        id: expect.any(String),
        eventId: once.id,
        userId: kisi.id,
        holderName: kisi.ad,
        status: "gecerli",
        place: BILGI.yer,
        startsAt: BILGI.baslangic,
        endsAt: BILGI.bitis,
        qrToken: expect.any(String),
        shortCode: expect.any(String),
      },
    ]);
    expect(await etkinligiGetir(once.id, kisi.id)).toMatchObject({ yer: "Amfi 2", biletAdi: kisi.ad, kayitli: 1 });
  });

  test("ekranda görünen ad onaylı addan farklıysa ya da hiç gelmediyse bilet kesilmez", async () => {
    const [kisi] = await t.kisilerAc(1);
    const { id } = await etkinlikAc();
    const adiyla = (ad: unknown) => kaydol({ id }, { id: kisi.id, ad } as Parameters<typeof kaydol>[1]);
    for (const ad of ["Uydurma Ad", "", undefined, null, [kisi.ad], `${kisi.ad} `]) {
      expect(await adiyla(ad), String(ad)).toBe("ad");
    }
    // Kişi adını değiştirdi, açık sayfasında hâlâ eskisi yazıyor.
    await t.db.update(user).set({ confirmedName: "Yeni Ad" }).where(eq(user.id, kisi.id));
    expect(await adiyla(kisi.ad)).toBe("ad");
    expect(await biletler(id)).toEqual([]);
    expect(await adiyla("Yeni Ad")).toBe("tamam");
    expect(await biletler(id)).toMatchObject([{ userId: kisi.id, holderName: "Yeni Ad" }]);
    // Zaten kayıtlı kişiye adının değiştiği söylenmez, kaydını görür.
    expect(await adiyla(kisi.ad)).toBe("kayitli");
  });

  test("taslak, iptal edilmiş, kaldırılmış, başlamış, bitmiş, dolu ya da olmayan etkinliğe kaydolunamaz", async () => {
    // Yetkili kendi kulübünün taslağını görür ama ona da kaydolamaz.
    const kisiler = [...(await t.kisilerAc(1)), yetkili];
    const dolu = await etkinlikAc({ capacity: 1 });
    await biletYaz(dolu.id, {});
    const etkinlikler = [
      [await etkinlikAc({ status: "taslak" }), "yok"],
      [await etkinlikAc({ status: "iptal" }), "iptal"],
      [await etkinlikAc({ removedAt: new Date() }), "yok"],
      [await etkinlikAc({ startsAt: dakikaSonra(-1) }), "basladi"],
      [await etkinlikAc({ startsAt: dakikaSonra(-9), endsAt: dakikaSonra(-1) }), "bitti"],
      [dolu, "dolu"],
      ...[randomUUID(), "", "yok", "\u0000", "' or 1=1 --"].map((id) => [{ id }, "yok"] as const),
    ] as const;
    for (const kisi of kisiler) {
      const sonuclar = await Promise.all(etkinlikler.map(([{ id }]) => kaydol({ id }, kisi)));
      expect(sonuclar).toEqual(etkinlikler.map(([, beklenen]) => beklenen));
    }
    const sayilar = await Promise.all(etkinlikler.slice(0, 6).map(([{ id }]) => yerTutanSayisi(id)));
    expect(sayilar).toEqual([0, 0, 0, 0, 0, 1]);
    // Yayındakine yetkili de kaydolur.
    const acik = await etkinlikAc();
    expect(await kaydol({ id: acik.id }, yetkili)).toBe("tamam");
    expect(await kaydol({ id: acik.id }, yetkili)).toBe("kayitli");
  });

  test("linkli etkinliğe yalnızca geçerli kodla kaydolunur; kimlik ve eski kod yetmez", async () => {
    const [kisi, ikinci, ucuncu] = await t.kisilerAc(3);
    const eski = yeniKod();
    const { id } = await etkinlikAc({ visibility: "linkle", linkCode: eski });
    expect(await Promise.all([kisi, yetkili].map((biri) => kaydol({ id }, biri)))).toEqual(["yok", "yok"]);
    expect(await linkYenile(id, yetkili.id, 1)).toBe("tamam");
    const kod = (await etkinlikBul(id)).linkCode!;
    const yanlislar = [eski, yeniKod(), id, "", "\u0000", kod.toUpperCase()];
    expect(await Promise.all(yanlislar.map((yanlis) => kaydol({ kod: yanlis }, kisi)))).toEqual(yanlislar.map(() => "yok"));
    expect(await biletler(id)).toEqual([]);

    expect(await kaydol({ kod }, kisi)).toBe("tamam");
    expect(await linktekiEtkinlik(kod, kisi.id)).toMatchObject({ biletAdi: kisi.ad, kayitli: 1 });
    expect(await kaydol({ id }, ikinci)).toBe("yok");
    const gizliler = await Promise.all([
      etkinlikAc({ visibility: "linkle", linkCode: yeniKod(), status: "taslak" }),
      etkinlikAc({ visibility: "linkle", linkCode: yeniKod(), removedAt: new Date() }),
    ]);
    expect(await Promise.all(gizliler.map(({ linkCode }) => kaydol({ kod: linkCode! }, kisi)))).toEqual(["yok", "yok"]);

    // Herkese açılınca kimlik yeter, dağıtılmış link de çalışmaya devam eder.
    expect(await etkinlikDuzelt(id, yetkili.id, 2, { ...BILGI, gorunurluk: "acik" })).toBe("tamam");
    expect(await kaydol({ id }, ikinci)).toBe("tamam");
    expect(await kaydol({ kod }, ucuncu)).toBe("tamam");
  });

  test("kontenjan kayıtlı sayısının altına düşürülemez, eşitine düşürülür", async () => {
    const { id } = await etkinlikAc({ capacity: 5 });
    await biletYaz(id, {}, { status: "kullanildi" }, { status: "iptal" });
    expect(await etkinlikDuzelt(id, yetkili.id, 1, { ...BILGI, baslik: "Yeni", kontenjan: 1 })).toEqual({ kayitli: 2 });
    expect(await etkinlikBul(id)).toMatchObject({ title: BILGI.baslik, capacity: 5, version: 1 });
    expect(await etkinlikDuzelt(id, yetkili.id, 1, { ...BILGI, kontenjan: 2 })).toBe("tamam");
    const [kisi] = await t.kisilerAc(1);
    expect(await kaydol({ id }, kisi)).toBe("dolu");
  });

  test("kişinin iptal edilmemiş ikinci biletini veritabanı da kabul etmez", async () => {
    const [kisi] = await t.kisilerAc(1);
    const { id } = await etkinlikAc();
    const sahipli = { userId: kisi.id, holderName: kisi.ad };
    await biletYaz(id, { ...sahipli, status: "iptal" }, { ...sahipli, status: "iptal" });
    // İptal edilen bilet yeni kayda engel değildir.
    expect(await kaydol({ id }, kisi)).toBe("tamam");
    for (const status of ["gecerli", "kullanildi"] as const) {
      await expect(biletYaz(id, { ...sahipli, status })).rejects.toMatchObject({ cause: { code: "23505" } });
    }
    await biletYaz((await etkinlikAc()).id, sahipli);
    expect(await biletler(id)).toHaveLength(3);
    // Bileti olan etkinlik ve hesap yanlışlıkla silinemez.
    await expect(t.db.delete(event).where(eq(event.id, id))).rejects.toMatchObject({ cause: { code: "23503" } });
    await expect(t.db.delete(user).where(eq(user.id, kisi.id))).rejects.toMatchObject({ cause: { code: "23503" } });
  });

  test("kişi yalnızca kendi biletini görür; yetkiliye giden bilgide kayıtlı sayısı vardır, ad yoktur", async () => {
    const [kisi, baskasi] = await t.kisilerAc(2);
    const { id } = await etkinlikAc({ capacity: 7 });
    await t.db.update(user).set({ confirmedName: "Gizli Katılımcı" }).where(eq(user.id, kisi.id));
    expect(await kaydol({ id }, { id: kisi.id, ad: "Gizli Katılımcı" })).toBe("tamam");
    await biletYaz(id, { status: "iptal", holderName: "Gizli İptal" });
    expect(await etkinligiGetir(id, kisi.id)).toMatchObject({ biletAdi: "Gizli Katılımcı" });
    const digerleri = await Promise.all([null, baskasi.id, yetkili.id].map((kisiId) => etkinligiGetir(id, kisiId)));
    for (const etkinlik of digerleri) expect(etkinlik).toMatchObject({ biletAdi: null, kayitli: 1 });
    const gruplar = await kulubunEtkinlikleri(kulup.id, yetkili.id);
    expect(gruplar.yayindakiler.find((e) => e.id === id)).toMatchObject({ kayitli: 1, kontenjan: 7 });
    expect(JSON.stringify([digerleri, gruplar])).not.toMatch(/Gizli/);
  });

  test("liste kalan yerleri tek sorguyla sayar", async () => {
    const [kisi] = await t.kisilerAc(1);
    const etkinlikler = await Promise.all([0, 1, 2, 3].map(() => etkinlikAc({ capacity: 3 })));
    const [bos, birinci, ikinci, dolu] = etkinlikler.map(({ id }) => id);
    await Promise.all([
      biletYaz(bos, { status: "iptal" }),
      biletYaz(birinci, {}),
      biletYaz(ikinci, {}, {}),
      biletYaz(dolu, {}, {}, {}),
    ]);
    expect(await kaydol({ id: birinci }, kisi)).toBe("tamam");

    const { buHafta, dahaSonra } = await sunucularla(1, async ([sunucu]) => {
      const sorgu = vi.spyOn(havuzu(sunucu.db), "query");
      const liste = await sunucu.yayindakileriGetir(new Date(), kisi.id);
      expect(sorgu).toHaveBeenCalledTimes(1);
      return liste;
    });
    const listede = etkinlikler.map(({ id }) => [...buHafta, ...dahaSonra].find((e) => e.id === id)!);
    expect(listede.map((e) => [yerYazisi(e), e.kaydoldu])).toEqual([
      ["3 yer kaldı", false],
      ["1 yer kaldı", true],
      ["1 yer kaldı", false],
      ["Doldu", false],
    ]);
  });
});

test("yer yazısı: başlayınca kalan yer yazılmaz", () => {
  const yaz = (asama: Parameters<typeof yerYazisi>[0]["asama"], kayitli: number) => yerYazisi({ asama, kontenjan: 50, kayitli });
  expect([yaz("yayinda", 0), yaz("yayinda", 38), yaz("yayinda", 49)]).toEqual(["50 yer kaldı", "12 yer kaldı", "1 yer kaldı"]);
  expect(yaz("yayinda", 50)).toBe("Doldu");
  expect([yaz("basladi", 38), yaz("basladi", 50)]).toEqual(["Başladı", "Başladı"]);
  for (const asama of ["taslak", "bitti", "iptal"] as const) expect(yaz(asama, 0)).toBeUndefined();
});
