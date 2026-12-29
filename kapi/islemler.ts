// Kapıda bilet okutma ve katılımcı listesi (SPEC.md, "Kapı"). İkisi de kulübün yetkilisine açıktır.
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { kodsuzHata, koduOku } from "../bilet/kodlar.ts";
import { getDb } from "../db/index.ts";
import { clubMember, event, ticket } from "../db/schema.ts";
import { etkinligiKilitle, kimlikMi, OKUTULMUS, yerTutan, type Islem } from "../etkinlik/islemler.ts";
import { okutmaEngeli, type Sayac } from "./kurallar.ts";

async function say(tx: Islem, etkinlikId: string): Promise<Sayac> {
  const [sayac] = await tx
    .select({ kayitli: count(), girdi: sql<number>`count(*) filter (where ${OKUTULMUS})`.mapWith(Number) })
    .from(ticket)
    .where(yerTutan(etkinlikId));
  return sayac;
}

/** Bilet geçerliyse kullanılmış yapar. `yazi` QR'dan okunan token ya da elle yazılan kısa koddur. */
async function biletiKullan(tx: Islem, etkinlikId: string, kisiId: string, yazi: string, simdi: Date) {
  const kod = koduOku(yazi);
  if (!kod) return { sonuc: "gecersiz" as const };
  const kosul = "token" in kod ? eq(ticket.qrToken, kod.token) : eq(ticket.shortCode, kod.kisaKod);
  const [bulunan] = await kodsuzHata(tx.select({ id: ticket.id, etkinlikId: ticket.eventId }).from(ticket).where(kosul));
  if (!bulunan) return { sonuc: "gecersiz" as const };
  // Başka etkinliğin bileti kilitlenmez, adı da okunmaz.
  if (bulunan.etkinlikId !== etkinlikId) return { sonuc: "baska" as const };

  // Etkinlik kilitliyken biletin kodu ve durumu değişemez: yenileme ve iptal de önce etkinliği kilitler.
  const buBilet = eq(ticket.id, bulunan.id);
  const [bilet] = await tx.select().from(ticket).where(buBilet).for("update");
  const { status, holderName: ad, usedAt: ilkGiris } = bilet;
  if (status === "iptal") return { sonuc: "iptal" as const };
  if (status === "kullanildi") return { sonuc: "kullanilmis" as const, ad, ilkGiris };
  await tx.update(ticket).set({ status: "kullanildi", usedAt: simdi, usedBy: kisiId }).where(buBilet);
  return { sonuc: "gecerli" as const, ad };
}

/**
 * Elle yazılan kod ve kamera bu işlemi kullanır. Önce etkinlik, sonra bilet kilitlenir. Yetkiye, saate ve bilete
 * kilitten sonra bakılır. Etkinliğin sürümü artmaz: artsaydı yetkilinin açık düzenleme formu geçersiz olurdu.
 */
export async function okut(etkinlikId: string, kisiId: string, yazi: string) {
  if (!kimlikMi(etkinlikId)) return "yok";
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, { startsAt: baslangic }, asama, simdi) => {
    const engel = okutmaEngeli({ asama, baslangic }, simdi);
    if (engel) return { sonuc: "kapali" as const, engel, baslangic };
    const bilet = await biletiKullan(tx, etkinlikId, kisiId, yazi, simdi);
    return { ...bilet, simdi, sayac: await say(tx, etkinlikId) };
  });
}

/**
 * Etkinliğe kayıtlı kişiler, Türkçe alfabe sırasıyla. Kişi kulübün yetkilisi değilse liste boştur.
 * E-posta ve kodlar hiç okunmaz, sayfaya ulaşamaz.
 */
export async function katilimcilariGetir(etkinlikId: string, kisiId: string) {
  const kisiler = await getDb()
    .select({ ad: ticket.holderName, girdi: sql<boolean>`${OKUTULMUS}`, giris: ticket.usedAt })
    .from(ticket)
    .innerJoin(event, eq(event.id, ticket.eventId))
    .innerJoin(clubMember, and(eq(clubMember.clubId, event.clubId), eq(clubMember.userId, kisiId)))
    .where(and(yerTutan(etkinlikId), isNull(event.removedAt)));
  // Veritabanı ç, ğ, ı, ö, ş ve ü'yü alfabedeki yerine koymayabilir. Adı silinmiş biletler sondadır.
  const sirala = new Intl.Collator("tr").compare;
  return kisiler.sort((a, b) => (a.ad === null ? 1 : 0) - (b.ad === null ? 1 : 0) || sirala(a.ad ?? "", b.ad ?? ""));
}
