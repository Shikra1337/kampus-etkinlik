import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { club, clubMember, event } from "../db/schema.ts";
import {
  taslakDuzelt,
  taslakEkle,
  taslaklariGetir,
  taslakSil,
  yetkiliTaslagi,
} from "../etkinlik/islemler.ts";
import {
  ACIKLAMA_SINIRI,
  BASLIK_SINIRI,
  EN_COK_KONTENJAN,
  etkinlikKontrol,
  YER_SINIRI,
  type EtkinlikBilgisi,
} from "../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati, turkiyeSaatinden, uzunTarih } from "../etkinlik/zaman.ts";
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
function bilgi(degisen: Record<string, string> = {}): EtkinlikBilgisi {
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
    expect(bilgi()).toMatchObject({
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
    expect(bilgi({ kontenjan }).kontenjan).toBe(Number(kontenjan)),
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
    expect(bilgi({ aciklama: "\r\n Bir \u0000  iki\r\n\r\n\r\n\r\nüç \r\n" }).aciklama).toBe("Bir iki\n\nüç");
  });

  test.each(["yok", "Mavi", "<svg onload=alert(1)>", "#2449D8", "__proto__", "constructor"])(
    "listede olmayan şekil ve renk reddedilir: %j",
    (deger) => {
      expect(kontrol({ sekil: deger })).toEqual({ hatalar: { sekil: "Bu şekil listede yok." } });
      expect(kontrol({ renk: deger })).toEqual({ hatalar: { renk: "Bu renk listede yok." } });
    },
  );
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

describe("taslak işlemleri", () => {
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

    expect(await taslakDuzelt(secili, yetkili.id, 1, bilgi({ baslik: "Yeni ad" }))).toBe("tamam");
    expect(await satir(secili)).toMatchObject({ title: "Yeni ad", posterShape: "konser", posterColor: "mor", version: 2 });
  });

  test("başka kulübün yetkilisi ve yetkili olmayan yönetici hiçbir işlem yapamaz", async () => {
    const a = await yetkiliyleKulup("A");
    const b = await yetkiliyleKulup("B");
    const yonetici = await t.oturumAc("Yönetici", { yonetici: true });
    const id = (await taslakEkle(b.kulup.id, b.yetkili.id, bilgi()))!;
    const once = await satir(id);

    for (const kisi of [a.yetkili, yonetici]) {
      expect(await taslakEkle(b.kulup.id, kisi.id, bilgi())).toBeNull();
      expect(await yetkiliTaslagi(id, kisi.id)).toBeNull();
      expect(await taslaklariGetir(b.kulup.id, kisi.id)).toEqual([]);
      expect(await taslakDuzelt(id, kisi.id, 1, bilgi({ baslik: "Ele geçirildi" }))).toBe("yok");
      expect(await taslakSil(id, kisi.id)).toBe(false);
      // Olmayan taslağın yanıtı da aynıdır.
      expect(await taslakDuzelt(randomUUID(), kisi.id, 1, bilgi())).toBe("yok");
      expect(await taslakSil(randomUUID(), kisi.id)).toBe(false);
    }
    expect(await satir(id)).toEqual(once);
    expect(await taslaklariGetir(b.kulup.id, b.yetkili.id)).toHaveLength(1);
  });

  test("yetkisi kaldırılan kişi hemen işlem yapamaz", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Eski");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    await yetkiKaldir(kulup.id, yetkili.id);
    expect(await taslakEkle(kulup.id, yetkili.id, bilgi())).toBeNull();
    expect(await taslakDuzelt(id, yetkili.id, 1, bilgi({ baslik: "Geç" }))).toBe("yok");
    expect(await taslakSil(id, yetkili.id)).toBe(false);
    expect(await satir(id)).toMatchObject({ title: "Bahar konseri" });
  });

  test("aynı sürümden başlayan iki düzeltme aynı anda gelirse yalnızca biri kaydedilir", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Yarış");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    const adlar = ["Birinci", "İkinci", "Üçüncü"];
    const sonuclar = await Promise.all(adlar.map((baslik) => taslakDuzelt(id, yetkili.id, 1, bilgi({ baslik }))));
    expect(sonuclar.toSorted()).toEqual(["degisti", "degisti", "tamam"]);
    expect(await satir(id)).toMatchObject({ title: adlar[sonuclar.indexOf("tamam")], version: 2 });
  });

  test("yalnızca taslak düzeltilir ve silinir", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Durum");
    const id = (await taslakEkle(kulup.id, yetkili.id, bilgi()))!;
    await t.db.update(event).set({ status: "yayinda" }).where(eq(event.id, id));
    expect(await taslakDuzelt(id, yetkili.id, 1, bilgi({ baslik: "Yeni" }))).toBe("yok");
    expect(await taslakSil(id, yetkili.id)).toBe(false);
    expect(await taslaklariGetir(kulup.id, yetkili.id)).toEqual([]);
    await t.db.update(event).set({ status: "taslak" }).where(eq(event.id, id));
    expect(await taslakSil(id, yetkili.id)).toBe(true);
    expect(await satir(id)).toBeUndefined();
  });

  test("bitiş ve kontenjan kuralını veritabanı da korur, etkinliği olan kulüp silinemez", async () => {
    const { kulup, yetkili } = await yetkiliyleKulup("Veritabanı");
    const ekle = (degisen: Partial<EtkinlikBilgisi>) => taslakEkle(kulup.id, yetkili.id, { ...bilgi(), ...degisen });
    await expect(ekle({ bitis: bilgi().baslangic })).rejects.toMatchObject({ cause: { code: "23514" } });
    await expect(ekle({ kontenjan: 0 })).rejects.toMatchObject({ cause: { code: "23514" } });
    await ekle({});
    await expect(t.db.delete(club).where(eq(club.id, kulup.id))).rejects.toMatchObject({ cause: { code: "23503" } });
  });
});
