import { expect, test } from "vitest";
import { AD_SINIRI, adKontrol } from "../giris/ad.ts";

test.each([
  ["  Ayşe Yılmaz  ", "Ayşe Yılmaz"],
  ["\u00a0Ayşe \t\n  Yılmaz\u3000", "Ayşe Yılmaz"],
  ["Şükrü Çağrı Iğdırlı İnönü", "Şükrü Çağrı Iğdırlı İnönü"],
  ["Şükrü Çağrı İnönü".normalize("NFD"), "Şükrü Çağrı İnönü"],
  ["O'Neil-Öz J.", "O'Neil-Öz J."],
])("ad düzeltilip kabul edilir: %j", (yazilan, ad) => {
  expect(adKontrol(yazilan)).toEqual({ ad });
});

test.each(["", "   ", "\u00a0\t\n", "\u200b\u200b", "\u0000", "123", "...", null, undefined, ["Ayşe"]])(
  "boş ya da harfsiz ad reddedilir: %j",
  (yazilan) => expect(adKontrol(yazilan)).toHaveProperty("hata"),
);

test("uzunluk sınırı boşluklar silindikten sonra, Türkçe harfler tek sayılarak ölçülür", () => {
  const tam = "ş".repeat(AD_SINIRI);
  expect(adKontrol(`  ${tam.normalize("NFD")}  `)).toEqual({ ad: tam });
  expect(adKontrol(`${tam}ş`)).toHaveProperty("hata");
});
