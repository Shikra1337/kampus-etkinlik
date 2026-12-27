import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { club } from "../db/schema.ts";
import { epostaDuzelt } from "../giris/eposta.ts";
import {
  kulupDuzelt,
  kulupEkle,
  kulupGetir,
  kulupYetkilisiMi,
  yetkiKaldir,
  yetkiliAta,
  yetkilileriGetir,
} from "../kulup/islemler.ts";
import { KULUP_ADI_SINIRI, kulupAdiAnahtari, kulupKontrol } from "../kulup/kurallar.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";

let t: Awaited<ReturnType<typeof testGirisi>>;
beforeAll(async () => {
  t = await testGirisi(testAyari());
});
afterAll(() => t.kapat());

function form(alanlar: Record<string, string>) {
  const f = new FormData();
  for (const [ad, deger] of Object.entries(alanlar)) f.set(ad, deger);
  return f;
}

describe("kulüp bilgileri", () => {
  test.each([
    ["Satranç Kulübü", "SATRANÇ KULÜBÜ"],
    ["Satranç Kulübü", "  satranç \t kulübü "],
    ["Bilişim", "BİLİŞİM"],
    ["Bilişim", "BİLİŞİM".toLowerCase()], // İngilizce küçültme "i" ve ayrı bir nokta üretir.
    ["Işık", "IŞIK"],
    ["IEEE", "ieee"],
    ["Şiir", "Şiir".normalize("NFD")],
    ["Şiir", "Şi\u200bir"],
  ])("aynı ad sayılır: %j ve %j", (a, b) => {
    expect(kulupAdiAnahtari(a)).toBe(kulupAdiAnahtari(b));
  });

  test("farklı adlar farklı kalır", () => {
    const adlar = ["Satranç", "Satranc", "Satranç 2", "Dans", "Dağ"];
    expect(new Set(adlar.map(kulupAdiAnahtari)).size).toBe(adlar.length);
  });

  test.each(["", "   ", "...", "\u200b", "ş".repeat(KULUP_ADI_SINIRI + 1)])("ad reddedilir: %j", (ad) => {
    expect(kulupKontrol(form({ ad }))).toHaveProperty("hata");
  });

  test.each(["yok", "Mavi", "SATRANC", "<svg onload=alert(1)>", "#2449D8", "__proto__", "constructor", " "])(
    "listede olmayan şekil ve renk reddedilir: %j",
    (deger) => {
      expect(kulupKontrol(form({ ad: "Dans", sekil: deger }))).toEqual({ hata: "Bu şekil listede yok." });
      expect(kulupKontrol(form({ ad: "Dans", renk: deger }))).toEqual({ hata: "Bu renk listede yok." });
    },
  );
});

test("şekil ve renk seçilmezse kulüp düz mavi olur, düzeltirken de eskisi korunur", async () => {
  const ekle = async (alanlar: Record<string, string>) => {
    const kontrol = kulupKontrol(form(alanlar));
    if ("hata" in kontrol) throw new Error(kontrol.hata);
    return (await kulupEkle(kontrol.bilgi))!;
  };
  const duz = await ekle({ ad: t.kulupAdi("Seçimsiz") });
  expect(await kulupGetir(duz)).toMatchObject({ sekil: "duz", renk: "mavi" });
  const bos = await ekle({ ad: t.kulupAdi("Boş seçim"), sekil: "", renk: "" });
  expect(await kulupGetir(bos)).toMatchObject({ sekil: "duz", renk: "mavi" });

  const secili = await ekle({ ad: t.kulupAdi("Seçili"), sekil: "satranc", renk: "turuncu" });
  await kulupDuzelt(secili, (await kulupGetir(secili))!, { ad: t.kulupAdi("Yeni ad") });
  expect(await kulupGetir(secili)).toMatchObject({ ad: t.kulupAdi("Yeni ad"), sekil: "satranc", renk: "turuncu" });
});

test("aynı adla ikinci kulüp, istekler aynı anda gelse bile eklenemez", async () => {
  const ad = t.kulupAdi("Işık İzcileri");
  const yazilislar = [ad, ad.toLocaleUpperCase("tr"), ad.toLocaleLowerCase("tr"), ad.toUpperCase()];
  const sonuclar = await Promise.all([...yazilislar, ...yazilislar].map((yazilis) => kulupEkle({ ad: yazilis })));
  expect(sonuclar.filter(Boolean)).toHaveLength(1);
  expect(await t.db.$count(club, eq(club.nameKey, kulupAdiAnahtari(ad)))).toBe(1);
});

test("kulüp düzeltilirken başka kulübün adı alınamaz, kendi adının harfleri değişebilir", async () => {
  const birinci = (await kulupEkle({ ad: t.kulupAdi("Tiyatro") }))!;
  const ikinci = (await kulupEkle({ ad: t.kulupAdi("Sinema"), sekil: "film" }))!;
  const tiyatro = (await kulupGetir(birinci))!;
  const sinema = (await kulupGetir(ikinci))!;
  expect(await kulupDuzelt(ikinci, sinema, { ad: t.kulupAdi("TİYATRO"), sekil: "dans" })).toBe("ayni-ad");
  expect(await kulupGetir(ikinci)).toMatchObject({ ad: t.kulupAdi("Sinema"), sekil: "film" });

  expect(await kulupDuzelt(birinci, tiyatro, { ad: t.kulupAdi("TİYATRO") })).toBe("tamam");
  expect(await kulupDuzelt(randomUUID(), tiyatro, { ad: t.kulupAdi("Olmayan") })).toBe("yok");
});

test("aynı halden başlayan iki düzeltme aynı anda gelirse yalnızca biri kaydedilir", async () => {
  const id = (await kulupEkle({ ad: t.kulupAdi("Dans") }))!;
  const temel = (await kulupGetir(id))!;
  const sonuclar = await Promise.all([
    kulupDuzelt(id, temel, { ad: t.kulupAdi("Dans Topluluğu"), sekil: "duz", renk: "mavi" }),
    kulupDuzelt(id, temel, { ad: temel.ad, sekil: "duz", renk: "sari" }),
  ]);
  expect(sonuclar.toSorted()).toEqual(["degisti", "tamam"]);
  expect(await kulupGetir(id)).toMatchObject(
    sonuclar[0] === "tamam" ? { ad: t.kulupAdi("Dans Topluluğu"), renk: "mavi" } : { ad: temel.ad, renk: "sari" },
  );
});

test.each([
  ["ayse@ornek.com", "ayse@ornek.com"],
  ["  Ayse@Ornek.COM \t\n", "ayse@ornek.com"],
  ["\u00a0AYSE.YILMAZ@MAIL.INVALID\u200b", "ayse.yilmaz@mail.invalid"],
  ["ayse @ ornek.com", "ayse@ornek.com"],
  ["AYSE.YİLMAZ@MAİL.İNVALİD", "ayse.yilmaz@mail.invalid"],
])("e-posta düzeltilir: %j", (yazilan, eposta) => expect(epostaDuzelt(yazilan)).toBe(eposta));

test.each(["", "  ", "ayse", "@ornek.com", "ayse@", "ayse@ornek", "a@b@c.com", null, undefined, ["a@b.co"]])(
  "e-posta olmayan reddedilir: %j",
  (yazilan) => expect(epostaDuzelt(yazilan)).toBeNull(),
);

test("yetki yalnızca o kulüpte geçerlidir, kaldırılınca hemen biter", async () => {
  const kulup = (await kulupEkle({ ad: t.kulupAdi("Yetki") }))!;
  const baska = (await kulupEkle({ ad: t.kulupAdi("Başka") }))!;
  const kisi = await t.oturumAc("Ayşe Yılmaz");
  const ikinci = await t.oturumAc("Can Demir");

  expect(await yetkiliAta(kulup, `${randomUUID()}@test.invalid`)).toBeNull();
  expect(await kulupYetkilisiMi(kulup, kisi.id)).toBe(false);

  expect(await yetkiliAta(kulup, kisi.eposta)).toEqual({ ad: "Ayşe Yılmaz", yeni: true });
  expect(await yetkiliAta(kulup, kisi.eposta)).toEqual({ ad: "Ayşe Yılmaz", yeni: false });
  await yetkiliAta(kulup, ikinci.eposta);
  expect(await yetkilileriGetir(kulup)).toHaveLength(2);
  expect(await kulupYetkilisiMi(kulup, kisi.id)).toBe(true);
  expect(await kulupYetkilisiMi(baska, kisi.id)).toBe(false);

  await yetkiKaldir(kulup, kisi.id);
  expect(await kulupYetkilisiMi(kulup, kisi.id)).toBe(false);
  expect(await kulupYetkilisiMi(kulup, ikinci.id)).toBe(true);
});
