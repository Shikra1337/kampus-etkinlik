// Etkinlik saatleri. Formda ve ekranda saat, dilimi yazılmayan Türkiye saatidir ("2027-03-14T19:00").
// Veritabanındaki ana yalnızca sunucuda çevrilir, bu yüzden tarayıcının saat dilimi hiçbir şeyi değiştirmez.

const YEREL = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;

// İsveç biçimi "2027-03-14 19:00" verir, araya yalnızca T koymak yeter.
const turkiye = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Istanbul",
  dateStyle: "short",
  timeStyle: "short",
});

export function turkiyeSaati(an: Date): string {
  return turkiye.format(an).replace(" ", "T");
}

/** Türkiye saatinin gösterdiği an. Biçimi yanlış ya da takvimde olmayan (30 Şubat gibi) saatte null döner. */
export function turkiyeSaatinden(yerel: unknown): Date | null {
  if (typeof yerel !== "string" || !YEREL.test(yerel)) return null;
  const utc = Date.parse(`${yerel}Z`);
  if (Number.isNaN(utc)) return null;
  const fark = Date.parse(`${turkiyeSaati(new Date(utc))}Z`) - utc;
  const an = new Date(utc - fark);
  return turkiyeSaati(an) === yerel ? an : null;
}

/** Bu haftanın bittiği an: Türkiye'de önümüzdeki pazartesi 00.00. */
export function haftaninSonu(an: Date): Date {
  const gun = new Date(`${turkiyeSaati(an).slice(0, 10)}T00:00Z`);
  gun.setUTCDate(gun.getUTCDate() + (gun.getUTCDay() === 0 ? 1 : 8 - gun.getUTCDay()));
  return turkiyeSaatinden(gun.toISOString().slice(0, 16))!;
}

const kisa = new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", day: "numeric", month: "long" });
const uzun = new Intl.DateTimeFormat("tr-TR", { timeZone: "UTC", dateStyle: "full" });

function yaz(yerel: string, bicim: Intl.DateTimeFormat): string | undefined {
  // Sonuna Z eklenen saat, UTC ile yazılınca aynen geri çıkar.
  const an = YEREL.test(yerel) ? Date.parse(`${yerel}Z`) : NaN;
  return Number.isNaN(an) ? undefined : `${bicim.format(an)}, ${yerel.slice(11).replace(":", ".")}`;
}

/** Afişteki yazı: "14 Mart, 19.00". Tarih henüz seçilmediyse yoktur. */
export const kisaTarih = (yerel: string) => yaz(yerel, kisa);
/** Etkinlik sayfasındaki yazı: "14 Mart 2027 Pazar, 19.00". */
export const uzunTarih = (yerel: string) => yaz(yerel, uzun);
/** Düz renkli afişe yazılan gün sayısı. */
export const ayinGunu = (yerel: string) => (YEREL.test(yerel) ? Number(yerel.slice(8, 10)) : undefined);
