// Kişinin kendi biletleri. Her sorgu biletin sahibine bakar, yetkili ve yönetici de başkasının biletini alamaz.
import { and, asc, eq, ne, type SQL } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { event, ticket } from "../db/schema.ts";
import { kimlikMi } from "../etkinlik/islemler.ts";
import { asamaBul } from "../etkinlik/kurallar.ts";

/** `acik`: kapıda gösterilebilir. Kodlar yalnızca bu durumda verilir. */
export type BiletDurumu = "acik" | "kullanildi" | "bitti" | "iptal" | "etkinlikIptal" | "kaldirildi";

type Satir = { bilet: typeof ticket.$inferSelect; etkinlik: typeof event.$inferSelect };

function durumBul({ bilet, etkinlik }: Satir, simdi: Date): BiletDurumu {
  if (etkinlik.removedAt) return "kaldirildi";
  if (bilet.status === "iptal") return "iptal";
  const { status: durum, startsAt: baslangic, endsAt: bitis } = etkinlik;
  const asama = asamaBul({ durum, baslangic, bitis }, simdi);
  if (asama === "iptal") return "etkinlikIptal";
  if (asama === "bitti") return "bitti";
  return bilet.status === "kullanildi" ? "kullanildi" : "acik";
}

/** Yer ve saat etkinliğin güncel halidir. Kaldırılan etkinliğin başlığı, yeri ve afişi verilmez. */
function ozet(satir: Satir, simdi: Date) {
  const { bilet, etkinlik } = satir;
  const durum = durumBul(satir, simdi);
  const { title: baslik, place: yer, posterShape: sekil, posterColor: renk } = etkinlik;
  return {
    id: bilet.id,
    ad: bilet.holderName,
    durum,
    baslangic: etkinlik.startsAt,
    bitis: etkinlik.endsAt,
    etkinlik: durum === "kaldirildi" ? null : { baslik, yer, sekil, renk },
  };
}

const kisininBiletleri = (kisiId: string, kosul: SQL) =>
  getDb()
    .select({ bilet: ticket, etkinlik: event })
    .from(ticket)
    .innerJoin(event, eq(event.id, ticket.eventId))
    .where(and(eq(ticket.userId, kisiId), kosul))
    .orderBy(asc(event.startsAt), asc(ticket.id));

/** Bilet yoksa da başkasınınsa da null döner, ikisi ayırt edilemez. */
export async function biletiGetir(biletId: string, kisiId: string, simdi = new Date()) {
  if (!kimlikMi(biletId)) return null;
  const [satir] = await kisininBiletleri(kisiId, eq(ticket.id, biletId));
  if (!satir) return null;
  const bilgi = ozet(satir, simdi);
  const { qrToken: token, shortCode: kisaKod } = satir.bilet;
  return { ...bilgi, kodlar: bilgi.durum === "acik" ? { token, kisaKod } : null };
}

/**
 * Kişinin iptal etmediği biletleri, kodları olmadan. Yaklaşanlar bitişe kadar üsttedir: iptal edilen ya da kaldırılan
 * etkinlik de orada kalır, kişi günü gelmeden haberi olsun.
 */
export async function biletleriGetir(kisiId: string, simdi = new Date()) {
  const biletler = (await kisininBiletleri(kisiId, ne(ticket.status, "iptal"))).map((satir) => ozet(satir, simdi));
  return {
    yaklasanlar: biletler.filter(({ bitis }) => bitis > simdi),
    // En son olan en üstte.
    gecmis: biletler.filter(({ bitis }) => bitis <= simdi).reverse(),
  };
}
