import { randomBytes, randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { club, clubMember, event } from "../db/schema.ts";
import {
  etkinligiGetir,
  etkinlikDuzelt,
  etkinlikIptal,
  etkinlikKaldir,
  kulubunEtkinlikleri,
  linktekiEtkinlik,
  linkYenile,
  taslakEkle,
  taslakSil,
  taslakYayinla,
  yayindakileriGetir,
  yayinlanmisiGetir,
  yayinlanmislariGetir,
} from "../etkinlik/islemler.ts";
import {
  ACIKLAMA_SINIRI,
  asamaBul,
  BASLIK_SINIRI,
  EN_COK_KONTENJAN,
  etkinlikKontrol,
  YER_SINIRI,
  type EtkinlikBilgisi,
} from "../etkinlik/kurallar.ts";
import { ayinGunu, haftaninSonu, kisaTarih, turkiyeSaati, turkiyeSaatinden, uzunTarih } from "../etkinlik/zaman.ts";
import { kulupAdiAnahtari } from "../kulup/kurallar.ts";
import { yetkiKaldir } from "../kulup/islemler.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";

const SIMDI = new Date("2027-03-01T12:00Z");
const GECERLI = {
  baslik: "Bahar konseri",
  aciklama: "Herkes gelsin.",
  yer: "Açık hava sahnesi",
  baslangic: "2027-03-14T19:00",
  bitis: "2027-03-14T21:00",
  kontenjan: "50",
};

function kontrol(degisen: Record<string, string> = {}) {
  const form = new FormData();
  for (const [ad, deger] of Object.entries({ ...GECERLI, ...degisen })) form.set(ad, deger);
  return etkinlikKontrol(form, SIMDI);
}
function gecerli(degisen: Record<string, string> = {}): EtkinlikBilgisi {
  const sonuc = kontrol(degisen);
  if ("hatalar" in sonuc) throw new Error(JSON.stringify(sonuc.hatalar));
  return sonuc.bilgi;
}
const hatalar = (degisen: Record<string, string>) => {
  const sonuc = kontrol(degisen);
  return "hatalar" in sonuc ? Object.keys(sonuc.hatalar) : [];
};

describe("etkinlik bilgileri", () => {
  test("geçerli bilgiler kabul edilir, saatler Türkiye saatidir", () => {
    expect(gecerli()).toMatchObject({
      baslik: "Bahar konseri",
      baslangic: new Date("2027-03-14T16:00Z"),
      bitis: new Date("2027-03-14T18:00Z"),
      kontenjan: 50,
    });
  });

  test.each([
    ["2027-03-14T18:59", ["bitis"]],
    ["2027-03-14T19:00", ["bitis"]],
    ["2027-03-14T19:01", []],
    ["", ["bitis"]],
  ])("başlangıç 19.00 iken bitiş %j", (bitis, beklenen) => expect(hatalar({ bitis })).toEqual(beklenen));

  test.each(["", "yarın", "2027-02-30T19:00", "2027-03-14", "2027-03-14T19:00Z", "2027-03-14T25:00", "20277-03-14T19:00"])(
    "başlangıç reddedilir: %j",
    (baslangic) => expect(hatalar({ baslangic })).toContain("baslangic"),
  );

  test("geçmiş başlangıç reddedilir, şimdi Türkiye'de 15.00'tir", () => {
    expect(hatalar({ baslangic: "2027-03-01T15:00" })).toEqual(["baslangic"]);
    expect(hatalar({ baslangic: "2027-03-01T15:01" })).toEqual([]);
  });

  test.each(["", "0", "-1", "1.5", "1e2", "elli", String(EN_COK_KONTENJAN + 1), "9".repeat(400)])(
    "kontenjan reddedilir: %j",
    (kontenjan) => expect(hatalar({ kontenjan })).toEqual(["kontenjan"]),
  );
  test.each(["1", " 7 ", String(EN_COK_KONTENJAN)])("kontenjan kabul edilir: %j", (kontenjan) =>
    expect(gecerli({ kontenjan }).kontenjan).toBe(Number(kontenjan)),
  );

  test.each([
    ["baslik", BASLIK_SINIRI],
    ["yer", YER_SINIRI],
    ["aciklama", ACIKLAMA_SINIRI],
  ])("%s en fazla %i karakterdir, emoji tek karakter sayılır", (alan, sinir) => {
    expect(hatalar({ [alan]: "a" + "🎉".repeat(sinir - 1) })).toEqual([]);
    expect(hatalar({ [alan]: "a" + "🎉".repeat(sinir) })).toEqual([alan]);
  });

  test("başlık ve yer boş olamaz, açıklama olabilir", () => {
    expect(hatalar({ baslik: " \u200b ", yer: "...", aciklama: "" })).toEqual(["baslik", "yer"]);
  });

  test("açıklamanın satırları korunur, fazla boşluğu silinir", () => {
    expect(gecerli({ aciklama: "\r\n Bir \u0000  iki\r\n\r\n\r\n\r\nüç \r\n" }).aciklama).toBe("Bir iki\n\nüç");
  });

  test.each(["yok", "Mavi", "<svg onload=alert(1)>", "#2449D8", "__proto__", "constructor"])(
    "listede olmayan şekil ve renk reddedilir: %j",
    (deger) => {
      expect(kontrol({ sekil: deger })).toEqual({ hatalar: { sekil: "Bu şekil listede yok." } });
      expect(kontrol({ renk: deger })).toEqual({ hatalar: { renk: "Bu renk listede yok." } });
    },
  );
});

test("görünürlük: yalnızca iki seçenek kabul edilir, gönderilmezse alan yoktur", () => {
  expect(gecerli().gorunurluk).toBeUndefined();
  for (const gorunurluk of ["acik", "linkle"]) expect(gecerli({ gorunurluk }).gorunurluk).toBe(gorunurluk);
  for (const gorunurluk of ["gizli", "Linkle", "__proto__"]) expect(hatalar({ gorunurluk })).toEqual(["gorunurluk"]);
});

describe.each(["America/Los_Angeles", "UTC", "Europe/Istanbul", "Pacific/Auckland"])("bilgisayarın saati %s", (dilim) => {
  beforeAll(() => {
    vi.stubEnv("TZ", dilim);
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  test("Türkiye saati kaymaz", () => {
    // Deneme boşa gitmesin: dilim gerçekten değişmiş olmalı.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(dilim);
    expect(new Date("2027-03-14T00:00").getTime()).toBe(
      Date.UTC(2027, 2, 14) - { "America/Los_Angeles": -8, UTC: 0, "Europe/Istanbul": 3, "Pacific/Auckland": 13 }[dilim]! * 3_600_000,
    );
    for (const [yerel, utc] of [
      ["2027-03-14T19:00", "2027-03-14T16:00:00.000Z"],
      ["2027-03-14T00:30", "2027-03-13T21:30:00.000Z"], // Gün, UTC'de bir öncekidir.
      ["2027-07-31T23:59", "2027-07-31T20:59:00.000Z"],
      ["2028-01-01T00:00", "2027-12-31T21:00:00.000Z"],
      ["2027-03-14T02:30", "2027-03-13T23:30:00.000Z"], // Los Angeles'ta bu saat yoktur.
    ]) {
      expect(turkiyeSaatinden(yerel)?.toISOString()).toBe(utc);
      expect(turkiyeSaati(new Date(utc))).toBe(yerel);
    }
    expect(kisaTarih("2027-03-14T00:30")).toBe("14 Mart, 00.30");
    expect(uzunTarih("2027-03-14T19:00")).toBe("14 Mart 2027 Pazar, 19.00");
    expect(ayinGunu("2027-03-04T00:30")).toBe(4);
  });
});

test("tarih seçilmeden ya da yarım yazılınca afişte tarih olmaz", () => {
  for (const yerel of ["", "20277-03-14T19:00", "2027-13-14T19:00"]) expect(kisaTarih(yerel)).toBeUndefined();
  expect(ayinGunu("")).toBeUndefined();
});

test.each([
  ["2027-03-14T23:59", "2027-03-15T00:00"], // Pazar
  ["2027-03-15T00:00", "2027-03-22T00:00"], // Pazartesi
  ["2027-03-17T12:00", "2027-03-22T00:00"],
  ["2026-12-31T23:30", "2027-01-04T00:00"],
])("hafta pazartesi 00.00'da biter: %s", (simdi, son) =>
  expect(turkiyeSaati(haftaninSonu(turkiyeSaatinden(simdi)!))).toBe(son),
);

test("başladı ve bitti saatten hesaplanır, taslak ve iptal hep aynı kalır", () => {
  const saatler = { baslangic: new Date("2027-03-14T16:00Z"), bitis: new Date("2027-03-14T18:00Z") };
  const bul = (durum: "taslak" | "yayinda" | "iptal", an: string) => asamaBul({ durum, ...saatler }, new Date(an));
  expect(bul("yayinda", "2027-03-14T15:59:59Z")).toBe("yayinda");
  expect(bul("yayinda", "2027-03-14T16:00Z")).toBe("basladi");
  expect(bul("yayinda", "2027-03-14T17:59:59Z")).toBe("basladi");
  expect(bul("yayinda", "2027-03-14T18:00Z")).toBe("bitti");
  for (const an of ["2027-03-14T15:00Z", "2027-03-14T17:00Z", "2028-01-01T00:00Z"]) {
    expect(bul("taslak", an)).toBe("taslak");
    expect(bul("iptal", an)).toBe("iptal");
  }
});

// Her test birçok sorguyu sırayla yapar, yavaş ağda 30 saniyeyi geçebilir. Birlikte çalışırlar, hepsi uzamaz.
describe("etkinlik işlemleri", { concurrent: true, timeout: 90_000 }, () => {
  // İşlemler gerçek saate bakar, bu yüzden buradaki etkinlikler çok ileridedir.
  const bilgi = (degisen: Record<string, string> = {}) =>
    gecerli({ baslangic: "2100-03-14T19:00", bitis: "2100-03-14T21:00", ...degisen });
  let t: Awaited<ReturnType<typeof testGirisi>>;
  beforeAll(async () => {
    t = await testGirisi(testAyari());
  });
  afterAll(() => t.kapat());

  async function yetkiliyleKulup(ad: string) {
    const name = t.kulupAdi(ad);
    const [kulup] = await t.db
      .insert(club)
      .values({ name, nameKey: kulupAdiAnahtari(name), posterShape: "satranc", posterColor: "turuncu" })
      .returning();
    const yetkili = await t.oturumAc(`${ad} Yetkilisi`);
    await t.db.insert(clubMember).values({ clubId: kulup.id, userId: yetkili.id });
    return { kulup, yetkili };
  }
  const satir = async (id: string) => (await t.db.select().from(event).where(eq(event.id, id)))[0];

  test("taslak kulübün afişiyle başlar, seçilen afiş yerine geçer", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Afiş");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    expect(await satir(id)).toMatchObject({
      clubId: kulup.id,
      createdBy: yetkili.id,
      status: "taslak",
      version: 1,
      posterShape: "satranc",
      posterColor: "turuncu",
    });
    const secili = (await taslakEkle(kulup.id, yetkili.id, bilgi({ sekil: "konser", renk: "mor" })))!;
    expect(await satir(secili)).toMatchObject({ posterShape: "konser", posterColor: "mor" });

    expect(await etkinlikDuzelt(secili, yetkili.id, 1, bilgi({ baslik: "Yeni ad" }))).toBe("tamam");
    expect(await satir(secili)).toMatchObject({ title: "Yeni ad", posterShape: "konser", posterColor: "mor", version: 2 });
  });

  test("başka kulübün yetkilisi ve yetkili olmayan yönetici hiçbir işlem yapamaz", async () => {
    const a = await yetkiliyleKulup("A");
    const b = await yetkiliyleKulup("B");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const id = (await taslakEkle(b.kulup.id, b.yetkili.id, bilgi()))!;
    const once = await satir(id);

    const bos = { taslaklar: [], yayindakiler: [], gecmis: [], kaldirilanlar: [] };
    await Promise.all(
      [a.yetkili, yonetici].map(async ({ id: kisiId }) => {
        expect(
          await Promise.all([
            taslakEkle(b.kulup.id, kisiId, bilgi()),
            etkinligiGetir(id, kisiId),
            kulubunEtkinlikleri(b.kulup.id, kisiId),
            etkinlikDuzelt(id, kisiId, 1, bilgi({ baslik: "Ele geçirildi" })),
            taslakYayinla(id, kisiId, 1),
            etkinlikIptal(id, kisiId, 1),
            taslakSil(id, kisiId),
            linkYenile(id, kisiId, 1),
            // Olmayan taslağın yanıtı da aynıdır.
            etkinligiGetir(randomUUID(), kisiId),
            etkinlikDuzelt(randomUUID(), kisiId, 1, bilgi()),
            taslakSil(randomUUID(), kisiId),
          ]),
        ).toEqual([null, null, bos, "yok", "yok", "yok", "yok", "yok", null, "yok", "yok"]);
      }),
    );
    expect(await satir(id)).toEqual(once);
    expect((await kulubunEtkinlikleri(b.kulup.id, b.yetkili.id)).taslaklar).toHaveLength(1);

    // Yayınlanınca herkes görür, ama yetki yine yalnızca kulübündür.
    expect(await taslakYayinla(id, b.yetkili.id, 1)).toBe("tamam");
    for (const kisiId of [null, a.yetkili.id, yonetici.id]) {
      expect(await etkinligiGetir(id, kisiId)).toMatchObject({ id, asama: "yayinda", yetkili: false });
    }
    for (const kisi of [a.yetkili, yonetici]) {
      expect(await etkinlikDuzelt(id, kisi.id, 2, bilgi({ baslik: "Ele geçirildi" }))).toBe("yok");
      expect(await etkinlikIptal(id, kisi.id, 2)).toBe("yok");
    }
    expect(await satir(id)).toEqual({ ...once, status: "yayinda", version: 2 });
  });

  test("yetkisi kaldırılan kişi hemen işlem yapamaz", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Eski");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    const yayinda = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    expect(await taslakYayinla(yayinda, yetkili.id, 1)).toBe("tamam");
    await yetkiKaldir(kulup.id, yetkili.id);
    expect(await taslakYayinla(id, yetkili.id, 1)).toBe("yok");
    expect(await etkinlikIptal(yayinda, yetkili.id, 2)).toBe("yok");
    expect(await satir(yayinda)).toMatchObject({ status: "yayinda", version: 2 });
    expect(await taslakEkle(kulup.id, yetkili.id, bilgi())).toBeNull();
    expect(await etkinlikDuzelt(id, yetkili.id, 1, bilgi({ baslik: "Geç" }))).toBe("yok");
    expect(await taslakSil(id, yetkili.id)).toBe("yok");
    expect(await satir(id)).toMatchObject({ title: "Bahar konseri" });
  });

  test("aynı sürümden başlayan iki düzeltme aynı anda gelirse yalnızca biri kaydedilir", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Yarış");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    const adlar = ["Birinci", "İkinci", "Üçüncü"];
    const sonuclar = await Promise.all(adlar.map((baslik) => etkinlikDuzelt(id, yetkili.id, 1, bilgi({ baslik }))));
    expect(sonuclar.toSorted()).toEqual(["degisti", "degisti", "tamam"]);
    expect(await satir(id)).toMatchObject({ title: adlar[sonuclar.indexOf("tamam")], version: 2 });
  });

  const DAKIKA = 60_000;
  const sonra = (dakika: number) => new Date(Date.now() + dakika * DAKIKA);
  /** Durumu ve saatleri doğrudan yazar: geçmiş etkinlik uygulamadan açılamaz. */
  async function etkinlikAc(clubId: string, degisen: Partial<typeof event.$inferInsert>) {
    const { baslik, aciklama, yer, baslangic, bitis, kontenjan } = bilgi();
    const [{ id }] = await t.db
      .insert(event)
      .values({
        clubId,
        title: baslik,
        description: aciklama,
        place: yer,
        startsAt: baslangic,
        endsAt: bitis,
        capacity: kontenjan,
        posterShape: "duz",
        posterColor: "mavi",
        ...degisen,
      })
      .returning({ id: event.id });
    return id;
  }

  test("yayınlanan etkinlik düzenlenir ve iptal edilir, silinemez; iptal geri alınamaz", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Durum");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    expect(await etkinlikIptal(id, yetkili.id, 1)).toBe("degisti"); // Taslak iptal edilmez, silinir.
    expect(await taslakYayinla(id, yetkili.id, 1)).toBe("tamam");
    expect(await taslakSil(id, yetkili.id)).toBe("yayinlanmis");
    expect(await etkinlikDuzelt(id, yetkili.id, 2, bilgi({ baslik: "Yeni" }))).toBe("tamam");
    expect(await satir(id)).toMatchObject({ title: "Yeni", status: "yayinda", version: 3 });
    expect(await etkinlikIptal(id, yetkili.id, 3)).toBe("tamam");

    const iptalli = await satir(id);
    expect(iptalli).toMatchObject({ status: "iptal", version: 4 });
    for (const surum of [3, 4]) {
      expect(await taslakYayinla(id, yetkili.id, surum)).toBe("degisti");
      expect(await etkinlikDuzelt(id, yetkili.id, surum, bilgi({ baslik: "Geri al" }))).toBe("iptal");
      expect(await etkinlikIptal(id, yetkili.id, surum)).toBe("iptal");
    }
    expect(await taslakSil(id, yetkili.id)).toBe("yayinlanmis");
    expect(await satir(id)).toEqual(iptalli);

    const taslak = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    expect(await taslakSil(taslak, yetkili.id)).toBe("tamam");
    expect(await satir(taslak)).toBeUndefined();
  });

  test("geçmiş tarihli taslak yayınlanamaz, hiçbir etkinlik geçmişe alınamaz", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Geçmiş");
    const gecmis = await etkinlikAc(kulup.id, { startsAt: sonra(-1), endsAt: sonra(60) });
    expect(await taslakYayinla(gecmis, yetkili.id, 1)).toBe("gecmis");
    expect(await satir(gecmis)).toMatchObject({ status: "taslak", version: 1 });
    // Tarihi düzeltilince yayınlanır.
    expect(await etkinlikDuzelt(gecmis, yetkili.id, 1, bilgi())).toBe("tamam");
    expect(await taslakYayinla(gecmis, yetkili.id, 2)).toBe("tamam");
    expect(await etkinlikDuzelt(gecmis, yetkili.id, 3, { ...bilgi(), baslangic: sonra(-1) })).toBe("gecmis");
    expect(await satir(gecmis)).toMatchObject({ startsAt: bilgi().baslangic, version: 3 });
  });

  test("başlayan etkinlik düzenlenemez ama iptal edilir, biten iptal de edilemez", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Zaman");
    const baslayan = await etkinlikAc(kulup.id, { status: "yayinda", startsAt: sonra(-1), endsAt: sonra(60) });
    const biten = await etkinlikAc(kulup.id, { status: "yayinda", startsAt: sonra(-60), endsAt: sonra(-1) });
    expect(await etkinlikDuzelt(baslayan, yetkili.id, 1, bilgi())).toBe("basladi");
    expect(await etkinlikDuzelt(biten, yetkili.id, 1, bilgi())).toBe("bitti");
    expect(await etkinlikIptal(biten, yetkili.id, 1)).toBe("bitti");
    expect(await etkinlikIptal(baslayan, yetkili.id, 1)).toBe("tamam");
    expect(await satir(biten)).toMatchObject({ status: "yayinda", version: 1 });
  });

  /** Satırları kilitleyip `once`yi yapar. `basla`nın işlemleri kilidi beklerken `arada`yı yapar, sonra bırakır. */
  async function kilitliyken<S extends unknown[]>(
    idler: string[],
    basla: () => { [K in keyof S]: Promise<S[K]> },
    arada: (tx: Pick<typeof t.db, "update">) => Promise<unknown>,
    once: (tx: Pick<typeof t.db, "update">) => Promise<unknown> = async () => {},
  ): Promise<S> {
    let isler!: { [K in keyof S]: Promise<S[K]> };
    await t.db.transaction(async (tx) => {
      await tx.select().from(event).where(inArray(event.id, idler)).for("update");
      const { pid } = (await tx.execute(sql`select pg_backend_pid() as pid`)).rows[0];
      await once(tx);
      isler = basla();
      await vi.waitFor(
        async () => {
          const { rows } = await t.db.execute(
            sql`select count(*)::int as sayi from pg_stat_activity where ${pid}::int = any(pg_blocking_pids(pid))`,
          );
          expect(rows[0].sayi).toBe(isler.length);
        },
        { timeout: 10_000, interval: 100 },
      );
      await arada(tx);
    });
    return (await Promise.all(isler)) as S;
  }

  // Bu testler bağlantı tutar, sırayla çalışır.
  test("düzenleme kilidi beklerken gelen iptal kazanır, iptal beklerken gelen düzenleme de", { concurrent: false }, async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Sıra");
    const id = await etkinlikAc(kulup.id, { status: "yayinda" });
    const [iptal] = await kilitliyken(
      [id],
      () => [etkinlikIptal(id, yetkili.id, 1)],
      (tx) => tx.update(event).set({ title: "Düzenlendi", version: 2 }).where(eq(event.id, id)),
    );
    expect(iptal).toBe("degisti");
    expect(await satir(id)).toMatchObject({ title: "Düzenlendi", status: "yayinda", version: 2 });

    const [duzelt] = await kilitliyken(
      [id],
      () => [etkinlikDuzelt(id, yetkili.id, 2, bilgi({ baslik: "Geç kaldı" }))],
      (tx) => tx.update(event).set({ status: "iptal", version: 3 }).where(eq(event.id, id)),
    );
    expect(duzelt).toBe("iptal");
    expect(await satir(id)).toMatchObject({ title: "Düzenlendi", status: "iptal", version: 3 });
  });

  test("aynı anda gelen iptal ve düzenlemeden yalnızca biri yapılır", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Eşzamanlı");
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        const id = await etkinlikAc(kulup.id, { status: "yayinda" });
        const [iptal, duzelt] = await Promise.all([
          etkinlikIptal(id, yetkili.id, 1),
          etkinlikDuzelt(id, yetkili.id, 1, bilgi({ baslik: "Düzenlendi" })),
        ]);
        if (iptal === "tamam") {
          expect(duzelt).toBe("iptal");
          expect(await satir(id)).toMatchObject({ status: "iptal", title: "Bahar konseri", version: 2 });
        } else {
          expect([iptal, duzelt]).toEqual(["degisti", "tamam"]);
          expect(await satir(id)).toMatchObject({ status: "yayinda", title: "Düzenlendi", version: 2 });
        }
      }),
    );
  });

  test("aynı anda gelen yayınlama ve düzenlemeden yalnızca biri yapılır", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Yayın Yarışı");
    const id = await etkinlikAc(kulup.id, {});
    const sonuclar = await Promise.all([
      taslakYayinla(id, yetkili.id, 1),
      taslakYayinla(id, yetkili.id, 1),
      etkinlikDuzelt(id, yetkili.id, 1, bilgi({ baslik: "Düzenlendi" })),
    ]);
    expect(sonuclar.toSorted()).toEqual(["degisti", "degisti", "tamam"]);
    expect((await satir(id)).version).toBe(2);
  });

  test("kilit beklenirken etkinlik başlar ya da biterse işlem yapılmaz", { concurrent: false }, async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Kilit ve Saat");
    const [yayinda, taslak, biten] = await Promise.all([
      etkinlikAc(kulup.id, { status: "yayinda" }),
      etkinlikAc(kulup.id, {}),
      etkinlikAc(kulup.id, { status: "yayinda", startsAt: sonra(-60) }),
    ]);
    let an = 0;
    const sonuc = await kilitliyken(
      [yayinda, taslak, biten],
      () => {
        // İşlemler gerçekten bu andan önce gelmiş olmalı, yoksa deneme bir şey göstermez.
        expect(Date.now()).toBeLessThan(an);
        return [
          etkinlikDuzelt(yayinda, yetkili.id, 1, bilgi()),
          taslakYayinla(taslak, yetkili.id, 1),
          etkinlikIptal(biten, yetkili.id, 1),
        ];
      },
      () => new Promise((bitti) => setTimeout(bitti, Math.max(0, an - Date.now()) + 50)),
      async (tx) => {
        an = Date.now() + 4000;
        await Promise.all([
          tx.update(event).set({ startsAt: new Date(an) }).where(inArray(event.id, [yayinda, taslak])),
          tx.update(event).set({ endsAt: new Date(an) }).where(eq(event.id, biten)),
        ]);
      },
    );
    expect(sonuc).toEqual(["basladi", "gecmis", "bitti"]);
    expect(await satir(yayinda)).toMatchObject({ status: "yayinda", version: 1 });
    expect(await satir(taslak)).toMatchObject({ status: "taslak", version: 1 });
    expect(await satir(biten)).toMatchObject({ status: "yayinda", version: 1 });
  });

  const linkli = () => bilgi({ gorunurluk: "linkle" });
  const KOD = /^[\da-f]{40}$/; // 160 bit

  test("görünürlük seçilmezse etkinlik herkese açıktır ve kodu yoktur; mevcut etkinlikte değişmez", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Varsayılan");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    expect(await satir(id)).toMatchObject({ visibility: "acik", linkCode: null });
    const gizli = (await taslakEkle(kulup.id, yetkili.id, linkli()))!;
    const { linkCode } = await satir(gizli);
    expect(await etkinlikDuzelt(gizli, yetkili.id, 1, bilgi())).toBe("tamam");
    expect(await satir(gizli)).toMatchObject({ visibility: "linkle", linkCode, version: 2 });
  });

  test("kod rastgeledir, aynı bilgilerle açılan etkinliklerde de farklıdır", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Kod");
    const idler = await Promise.all(Array.from({ length: 8 }, () => taslakEkle(kulup.id, yetkili.id, linkli())));
    const satirlar = await Promise.all(idler.map((id) => satir(id!)));
    for (const { id, linkCode } of satirlar) {
      expect(linkCode).toMatch(KOD);
      // Kimliğin hiçbir parçası kodda geçmez.
      for (const parca of [id.slice(0, 8), id.slice(-12)]) expect(linkCode).not.toContain(parca);
    }
    expect(new Set(satirlar.map((e) => e.linkCode)).size).toBe(8);
  });

  test("linkli etkinlik normal adresinden ve listeden görünmez, linkinden görünür", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Linkli");
    const baskasi = await t.oturumAc("Başkası", { yonetici: true });
    const id = (await taslakEkle(kulup.id, yetkili.id, linkli()))!;
    const kod = (await satir(id)).linkCode!;
    const listede = async () => {
      const { buHafta, dahaSonra } = await yayindakileriGetir();
      return [...buHafta, ...dahaSonra].some((e) => e.id === id);
    };
    // Taslağın linki yalnızca yetkiliye açılır.
    for (const kisiId of [null, baskasi.id]) expect(await linktekiEtkinlik(kod, kisiId)).toBeNull();
    expect(await linktekiEtkinlik(kod, yetkili.id)).toMatchObject({ id, yetkili: true });

    expect(await taslakYayinla(id, yetkili.id, 1)).toBe("tamam");
    for (const kisiId of [null, baskasi.id]) {
      expect(await etkinligiGetir(id, kisiId)).toBeNull();
      expect(await linktekiEtkinlik(kod, kisiId)).toMatchObject({ id, yetkili: false, linkKodu: null });
    }
    expect(await etkinligiGetir(id, yetkili.id)).toMatchObject({ yetkili: true, linkKodu: kod });
    expect(await listede()).toBe(false);

    // Herkese açılınca kod durur ama kimseye gösterilmez, yeniden linkli olunca aynı link çalışır.
    expect(await etkinlikDuzelt(id, yetkili.id, 2, bilgi({ gorunurluk: "acik" }))).toBe("tamam");
    expect(await listede()).toBe(true);
    expect(await etkinligiGetir(id, null)).toMatchObject({ id, linkKodu: null });
    expect(await etkinligiGetir(id, yetkili.id)).toMatchObject({ linkKodu: null });
    expect(await linktekiEtkinlik(kod, null)).toMatchObject({ gorunurluk: "acik" });
    expect(await etkinlikDuzelt(id, yetkili.id, 3, linkli())).toBe("tamam");
    expect(await listede()).toBe(false);
    expect(await etkinligiGetir(id, null)).toBeNull();
    expect(await linktekiEtkinlik(kod, null)).toMatchObject({ id, gorunurluk: "linkle" });

    expect(await etkinlikIptal(id, yetkili.id, 4)).toBe("tamam");
    expect(await linktekiEtkinlik(kod, null)).toMatchObject({ asama: "iptal" });
    expect(await etkinligiGetir(id, null)).toBeNull();
  });

  test("link yenilenince eskisi hemen geçersizdir; bitende, iptal edilende ve herkese açıkta yenilenmez", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Yenileme");
    const linkliAc = (degisen: Partial<typeof event.$inferInsert> = {}) =>
      etkinlikAc(kulup.id, { visibility: "linkle", linkCode: randomBytes(20).toString("hex"), status: "yayinda", ...degisen });
    const [yayinda, taslak, suren, biten, iptalli, acik] = await Promise.all([
      linkliAc(),
      linkliAc({ status: "taslak" }),
      linkliAc({ startsAt: sonra(-1), endsAt: sonra(60) }),
      linkliAc({ startsAt: sonra(-60), endsAt: sonra(-1) }),
      linkliAc({ status: "iptal" }),
      linkliAc({ visibility: "acik" }),
    ]);
    for (const id of [yayinda, taslak, suren]) {
      const eski = (await satir(id)).linkCode!;
      expect(await linkYenile(id, yetkili.id, 1)).toBe("tamam");
      const yeni = await satir(id);
      expect(yeni).toMatchObject({ linkCode: expect.stringMatching(KOD), version: 2 });
      expect(yeni.linkCode).not.toBe(eski);
      expect(await linktekiEtkinlik(eski, yetkili.id)).toBeNull();
      expect(await linktekiEtkinlik(yeni.linkCode!, yetkili.id)).toMatchObject({ id });
      // Eski sayfadan yenilenmez.
      expect(await linkYenile(id, yetkili.id, 1)).toBe("degisti");
      expect(await satir(id)).toEqual(yeni);
    }
    for (const [id, sonuc] of [[biten, "bitti"], [iptalli, "iptal"], [acik, "degisti"]]) {
      const once = await satir(id);
      expect(await linkYenile(id, yetkili.id, 1)).toBe(sonuc);
      expect(await satir(id)).toEqual(once);
    }
    await yetkiKaldir(kulup.id, yetkili.id);
    expect(await linkYenile(yayinda, yetkili.id, 2)).toBe("yok");
  });

  test("aynı anda gelen iki yenilemeden, yenileme ile iptalden ve yenileme ile düzenlemeden yalnızca biri yapılır", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Link Yarışı");
    const yenile = (id: string) => linkYenile(id, yetkili.id, 1);
    await Promise.all(
      [
        yenile,
        (id: string) => etkinlikIptal(id, yetkili.id, 1),
        (id: string) => etkinlikDuzelt(id, yetkili.id, 1, bilgi({ gorunurluk: "acik" })),
      ].map(async (rakip) => {
        const linkCode = randomBytes(20).toString("hex");
        const id = await etkinlikAc(kulup.id, { status: "yayinda", visibility: "linkle", linkCode });
        const sonuclar = await Promise.all([yenile(id), rakip(id)]);
        expect(sonuclar.filter((s) => s === "tamam")).toHaveLength(1);
        const son = await satir(id);
        expect(son.version).toBe(2);
        expect(son.linkCode !== linkCode).toBe(sonuclar[0] === "tamam" || (rakip === yenile && sonuclar[1] === "tamam"));
      }),
    );
  });

  test("link yenileme kilidi beklerken gelen iptal kazanır", { concurrent: false }, async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Link Kilidi");
    const linkCode = randomBytes(20).toString("hex");
    const id = await etkinlikAc(kulup.id, { status: "yayinda", visibility: "linkle", linkCode });
    const [sonuc] = await kilitliyken(
      [id],
      () => [linkYenile(id, yetkili.id, 1)],
      (tx) => tx.update(event).set({ status: "iptal", version: 2 }).where(eq(event.id, id)),
    );
    expect(sonuc).toBe("iptal");
    expect(await satir(id)).toMatchObject({ linkCode, version: 2 });
  });

  test.each(["", "yok", "\u0000", "' or 1=1 --", "a".repeat(41), "A".repeat(40)])("kod olamayacak link hata vermez: %j", async (kod) => {
    expect(await linktekiEtkinlik(kod, null)).toBeNull();
  });

  test("etkinliği yalnızca yönetici kaldırır; kimin ne zaman kaldırdığı yazılır ve sonradan değişmez", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Kaldırma");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const ikinci = await t.oturumAc("İkinci Yönetici", { yonetici: true });
    const eski = await t.oturumAc("Eski Yönetici", { yonetici: true });
    await t.yoneticiYap(eski.id, false);
    const ogrenci = await t.oturumAc("Öğrenci");
    const id = await etkinlikAc(kulup.id, { status: "yayinda" });
    const taslak = await etkinlikAc(kulup.id, {});
    const once = await satir(id);

    for (const kisi of [yetkili, ogrenci, eski]) {
      expect(await etkinlikKaldir(id, kisi.id)).toBe("yok");
      expect(await yayinlanmisiGetir(id, kisi.id)).toBeNull();
      expect(await yayinlanmislariGetir(kisi.id)).toEqual({ yayindakiler: [], gecmis: [] });
    }
    expect(await satir(id)).toEqual(once);
    // Taslak yöneticiye olmayan etkinlik gibi görünür.
    for (const olmayan of [taslak, randomUUID()]) {
      expect(await etkinlikKaldir(olmayan, yonetici.id)).toBe("yok");
      expect(await yayinlanmisiGetir(olmayan, yonetici.id)).toBeNull();
    }
    expect((await satir(taslak)).removedAt).toBeNull();

    const basla = Date.now();
    expect(await etkinlikKaldir(id, yonetici.id)).toBe("tamam");
    const kaldirilan = await satir(id);
    expect(kaldirilan).toEqual({ ...once, version: 2, removedBy: yonetici.id, removedAt: expect.any(Date) });
    expect(kaldirilan.removedAt!.getTime()).toBeGreaterThanOrEqual(basla);
    expect(kaldirilan.removedAt!.getTime()).toBeLessThanOrEqual(Date.now());
    expect(await etkinlikKaldir(id, ikinci.id)).toBe("yok");
    expect(await satir(id)).toEqual(kaldirilan);
  });

  test("yönetici her kulübün yayınlanmış etkinliğini görür, taslağı ve linkin kodunu görmez", async () => {
    const a = await yetkiliyleKulup("Liste A");
    const b = await yetkiliyleKulup("Liste B");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const linkCode = randomBytes(20).toString("hex");
    const gizli = await etkinlikAc(a.kulup.id, { title: "Linkli", status: "yayinda", visibility: "linkle", linkCode });
    await etkinlikAc(b.kulup.id, { title: "Sürüyor", status: "yayinda", startsAt: sonra(-1), endsAt: sonra(60) });
    await etkinlikAc(b.kulup.id, { title: "Bitti", status: "yayinda", startsAt: sonra(-60), endsAt: sonra(-1) });
    await etkinlikAc(a.kulup.id, { title: "İptal", status: "iptal" });
    await etkinlikAc(a.kulup.id, { title: "Taslak" });
    await etkinlikAc(b.kulup.id, { title: "Kaldırılan", status: "yayinda", removedAt: sonra(-1) });

    const gruplar = await yayinlanmislariGetir(yonetici.id);
    const adlar = (liste: typeof gruplar.gecmis) =>
      liste.filter((e) => [a.kulup.id, b.kulup.id].includes(e.kulup.id)).map((e) => e.baslik);
    expect(adlar(gruplar.yayindakiler)).toEqual(["Sürüyor", "Linkli"]);
    expect(adlar(gruplar.gecmis)).toEqual(["İptal", "Bitti"]);
    const incelenen = await yayinlanmisiGetir(gizli, yonetici.id);
    expect(incelenen).toMatchObject({ baslik: "Linkli", gorunurluk: "linkle", kulup: { ad: a.kulup.name } });
    expect(JSON.stringify([gruplar, incelenen])).not.toContain(linkCode);
    for (const id of ["", "yok", "\u0000"]) expect(await yayinlanmisiGetir(id, yonetici.id)).toBeNull();
  });

  test("kaldırılan etkinlik hiçbir adreste görünmez, yetkilisi de üzerinde işlem yapamaz", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Kaldırılan");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const ac = async (degisen: Partial<typeof event.$inferInsert>) => {
      const kod = randomBytes(20).toString("hex");
      return { id: await etkinlikAc(kulup.id, { status: "yayinda", linkCode: kod, ...degisen }), kod };
    };
    // Sonuncusu bir zamanlar linkliydi, linki normal sayfaya yönlendiriyordu.
    const etkinlikler = [await ac({ visibility: "linkle" }), await ac({ visibility: "linkle", status: "iptal" }), await ac({})];
    await Promise.all(
      etkinlikler.map(async ({ id, kod }) => {
        expect(await linktekiEtkinlik(kod, null)).toMatchObject({ id });
        expect(await etkinlikKaldir(id, yonetici.id)).toBe("tamam");
        const kaldirilan = await satir(id);
        for (const kisiId of [null, yetkili.id, yonetici.id]) {
          expect(await etkinligiGetir(id, kisiId)).toBeNull();
          expect(await linktekiEtkinlik(kod, kisiId)).toBeNull();
        }
        for (const surum of [1, 2]) {
          expect([
            await etkinlikDuzelt(id, yetkili.id, surum, bilgi({ baslik: "Geri geldi" })),
            await taslakYayinla(id, yetkili.id, surum),
            await etkinlikIptal(id, yetkili.id, surum),
            await linkYenile(id, yetkili.id, surum),
            await taslakSil(id, yetkili.id),
          ]).toEqual(["yok", "yok", "yok", "yok", "yok"]);
        }
        expect(await satir(id)).toEqual(kaldirilan);
      }),
    );
    const { buHafta, dahaSonra } = await yayindakileriGetir();
    expect([...buHafta, ...dahaSonra].filter((e) => e.kulup.id === kulup.id)).toEqual([]);
    const { kaldirilanlar, ...digerleri } = await kulubunEtkinlikleri(kulup.id, yetkili.id);
    expect(digerleri).toEqual({ taslaklar: [], yayindakiler: [], gecmis: [] });
    expect(kaldirilanlar.map((e) => e.baslik)).toEqual(Array(3).fill("Bahar konseri"));
  });

  test("kaldırma beklerken kaydedilen düzenleme onu durdurmaz, düzenleme beklerken gelen kaldırma kazanır", { concurrent: false }, async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Kaldırma Kilidi");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const once = await etkinlikAc(kulup.id, { status: "yayinda" });
    const [kaldir] = await kilitliyken(
      [once],
      () => [etkinlikKaldir(once, yonetici.id)],
      (tx) => tx.update(event).set({ title: "Düzenlendi", version: 2 }).where(eq(event.id, once)),
    );
    expect(kaldir).toBe("tamam");
    expect(await satir(once)).toMatchObject({ title: "Düzenlendi", version: 3, removedBy: yonetici.id, removedAt: expect.any(Date) });

    // Kilidi bekleyen işlemler kaldırılmamış halini görüp gelmiştir, yine de hiçbiri yapılmaz.
    const linkli = { status: "yayinda", visibility: "linkle" } as const;
    const idler = await Promise.all(
      [1, 2, 3].map(() => etkinlikAc(kulup.id, { ...linkli, linkCode: randomBytes(20).toString("hex") })),
    );
    const eskiler = await Promise.all(idler.map(satir));
    const removedAt = new Date();
    const sonuclar = await kilitliyken(
      idler,
      () => [
        etkinlikDuzelt(idler[0], yetkili.id, 1, bilgi({ baslik: "Geç kaldı" })),
        etkinlikIptal(idler[1], yetkili.id, 1),
        linkYenile(idler[2], yetkili.id, 1),
      ],
      (tx) => tx.update(event).set({ removedAt, removedBy: yonetici.id }).where(inArray(event.id, idler)),
    );
    expect(sonuclar).toEqual(["yok", "yok", "yok"]);
    expect(await Promise.all(idler.map(satir))).toEqual(eskiler.map((e) => ({ ...e, removedAt, removedBy: yonetici.id })));
  });

  test("aynı anda gelen kaldırma ve başka bir işlemde etkinlik hep kaldırılmış kalır", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Kaldırma Yarışı");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const rakipler = [
      (id: string) => etkinlikDuzelt(id, yetkili.id, 1, bilgi({ baslik: "Düzenlendi" })),
      (id: string) => etkinlikIptal(id, yetkili.id, 1),
      (id: string) => linkYenile(id, yetkili.id, 1),
    ];
    await Promise.all(
      [...rakipler, ...rakipler].map(async (rakip, i) => {
        const linkCode = randomBytes(20).toString("hex");
        const id = await etkinlikAc(kulup.id, { status: "yayinda", visibility: "linkle", linkCode });
        const kaldir = () => etkinlikKaldir(id, yonetici.id);
        // Yarısında rakip önce yola çıkar, iki sıra da denensin.
        const [ilk, son] = await Promise.all(i < 3 ? [kaldir(), rakip(id)] : [rakip(id), kaldir()]);
        const [kaldirma, digeri] = i < 3 ? [ilk, son] : [son, ilk];
        expect(kaldirma).toBe("tamam");
        expect(["tamam", "yok"]).toContain(digeri);
        const sonHali = await satir(id);
        expect(sonHali).toMatchObject({ removedBy: yonetici.id, removedAt: expect.any(Date), version: digeri === "tamam" ? 3 : 2 });
        expect(await etkinligiGetir(id, yetkili.id)).toBeNull();
        expect(await linktekiEtkinlik(sonHali.linkCode!, null)).toBeNull();
      }),
    );
  });

  test("liste: yalnızca yayında ve bitmemiş olanlar, yakın tarihli önce, hafta hafta", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Liste");
    const simdi = new Date("2100-03-10T09:00Z"); // Çarşamba
    const ac = (title: string, startsAt: string, degisen: Partial<typeof event.$inferInsert> = {}) =>
      etkinlikAc(kulup.id, {
        title,
        status: "yayinda",
        startsAt: new Date(startsAt),
        endsAt: new Date(Date.parse(startsAt) + 60 * DAKIKA),
        ...degisen,
      });
    await ac("Pazartesi", "2100-03-14T21:00Z"); // Türkiye'de pazartesi 00.00
    await ac("Pazar", "2100-03-14T20:59Z");
    await ac("Yarın", "2100-03-11T09:00Z");
    await ac("Sürüyor", "2100-03-10T08:30Z");
    await ac("Bitti", "2100-03-10T08:00Z");
    await ac("Taslak", "2100-03-11T09:00Z", { status: "taslak" });
    await ac("İptal", "2100-03-11T09:00Z", { status: "iptal" });
    const { buHafta, dahaSonra } = await yayindakileriGetir(simdi);
    const adlar = (liste: typeof buHafta) => liste.filter((e) => e.kulup.id === kulup.id).map((e) => e.baslik);
    expect(adlar(buHafta)).toEqual(["Sürüyor", "Yarın", "Pazar"]);
    expect(adlar(dahaSonra)).toEqual(["Pazartesi"]);
    expect((await kulubunEtkinlikleri(kulup.id, yetkili.id)).taslaklar).toHaveLength(1);
  });

  test("kulüp sayfasındaki gruplar", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Gruplar");
    await etkinlikAc(kulup.id, { title: "Eski taslak", startsAt: sonra(-60), endsAt: sonra(-1) });
    await etkinlikAc(kulup.id, { title: "Yayında", status: "yayinda" });
    await etkinlikAc(kulup.id, { title: "Sürüyor", status: "yayinda", startsAt: sonra(-1), endsAt: sonra(60) });
    await etkinlikAc(kulup.id, { title: "Bitti", status: "yayinda", startsAt: sonra(-60), endsAt: sonra(-1) });
    await etkinlikAc(kulup.id, { title: "İptal", status: "iptal" });
    // Kaldırılan etkinlik hangi durumda olursa olsun yalnızca son gruptadır.
    await etkinlikAc(kulup.id, { title: "Kaldırılan", status: "yayinda", removedAt: sonra(-1) });
    await etkinlikAc(kulup.id, { title: "Kaldırılan iptal", status: "iptal", startsAt: sonra(-60), removedAt: sonra(-1) });
    const gruplar = await kulubunEtkinlikleri(kulup.id, yetkili.id);
    expect(Object.values(gruplar).map((g) => g.map((e) => e.baslik))).toEqual([
      ["Eski taslak"],
      ["Sürüyor", "Yayında"],
      ["İptal", "Bitti"],
      ["Kaldırılan", "Kaldırılan iptal"],
    ]);
  });

  test.each(["", "yok", "\u0000", "' or 1=1 --", "a".repeat(50)])("kimlik olamayacak adres hata vermez: %j", async (id) => {
    expect(await etkinligiGetir(id, null)).toBeNull();
  });

  test("bitiş ve kontenjan kuralını veritabanı da korur, etkinliği olan kulüp silinemez", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Veritabanı");
    const ekle = (degisen: Partial<EtkinlikBilgisi>) => taslakEkle(kulup.id, yetkili.id, { ...bilgi(), ...degisen });
    await expect(ekle({ bitis: bilgi().baslangic })).rejects.toMatchObject({ cause: { code: "23514" } });
    await expect(ekle({ kontenjan: 0 })).rejects.toMatchObject({ cause: { code: "23514" } });
    // Linkli etkinlik kodsuz kalamaz.
    await expect(etkinlikAc(kulup.id, { visibility: "linkle" })).rejects.toMatchObject({ cause: { code: "23514" } });
    await ekle({});
    await expect(t.db.delete(club).where(eq(club.id, kulup.id))).rejects.toMatchObject({ cause: { code: "23503" } });
  });
});
