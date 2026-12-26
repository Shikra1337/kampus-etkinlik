export const AD_SINIRI = 80;

/** Baştaki ve sondaki boşlukları siler, aradakileri teke indirir. "ş" gibi harfleri tek biçimde yazar. */
export function adDuzelt(ad: string): string {
  // Bazı cihazlar "ş"yi "s" ve ayrı bir çengel olarak gönderir. NFC ikisini tek harfte birleştirir.
  return ad.normalize("NFC").replace(/[\s\p{Cc}]+/gu, " ").trim();
}

/** Kişinin yazdığı adı kontrol eder. Ya kaydedilecek adı ya da gösterilecek hatayı verir. */
export function adKontrol(deger: unknown): { ad: string } | { hata: string } {
  const ad = typeof deger === "string" ? adDuzelt(deger) : "";
  // Harf şartı, yalnızca görünmeyen karakterlerden oluşan adı da boş sayar.
  if (!/\p{L}/u.test(ad)) return { hata: "Adını ve soyadını yaz." };
  if ([...ad].length > AD_SINIRI) return { hata: `Ad en fazla ${AD_SINIRI} karakter olabilir.` };
  return { ad };
}
