// Kişinin kendi biletleri. Her sorgu biletin sahibine bakar, yetkili ve yönetici de başkasının biletini alamaz.
import { createHash } from "node:crypto";
import { and, asc, eq, ne, type SQL } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { event, ticket } from "../db/schema.ts";
import { kimlikMi } from "../etkinlik/islemler.ts";
import { asamaBul } from "../etkinlik/kurallar.ts";
import { kodsuzHata, yeniKisaKod, yeniToken } from "./kodlar.ts";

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

/** Bir işlemin neden yapılamadığı. */
export type BiletEngeli = Exclude<BiletDurumu, "acik"> | "basladi";

/** Kod, bilet kapıda gösterilebildiği sürece yenilenir. */
function yenilemeEngeli(satir: Satir, simdi: Date): BiletEngeli | null {
  const durum = durumBul(satir, simdi);
  return durum === "acik" ? null : durum;
}

/** Kayıt başlangıca kadar iptal edilir. Biletteki eski saate değil, etkinliğin güncel saatine bakılır. */
const iptalEngeli = (satir: Satir, simdi: Date): BiletEngeli | null =>
  yenilemeEngeli(satir, simdi) ?? (simdi < satir.etkinlik.startsAt ? null : "basladi");

type Degisiklik = { alan: "yer"; eski: string; yeni: string } | { alan: "baslangic" | "bitis"; eski: Date; yeni: Date };

/**
 * Yer ve saatlerden, kayıttan beri değişenler. Eski haline dönen bilgi listede olmaz.
 * Biten, iptal edilen ve kaldırılan etkinlikte liste boştur, böylece kaldırılanın eski yeri de sızmaz.
 */
function degisiklikler(satir: Satir, simdi: Date): Degisiklik[] {
  const durum = durumBul(satir, simdi);
  if (durum !== "acik" && durum !== "kullanildi") return [];
  const { bilet, etkinlik } = satir;
  const hepsi: Degisiklik[] = [
    { alan: "yer", eski: bilet.place, yeni: etkinlik.place },
    { alan: "baslangic", eski: bilet.startsAt, yeni: etkinlik.startsAt },
    { alan: "bitis", eski: bilet.endsAt, yeni: etkinlik.endsAt },
  ];
  return hepsi.filter(({ eski, yeni }) => eski.valueOf() !== yeni.valueOf());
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
    degisiklikler: degisiklikler(satir, simdi),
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
  return {
    ...bilgi,
    kodlar: bilgi.durum === "acik" ? { token, kisaKod } : null,
    linkli: satir.etkinlik.visibility === "linkle",
    yenilenebilir: yenilemeEngeli(satir, simdi) === null,
    iptalEdilebilir: iptalEngeli(satir, simdi) === null,
  };
}

/** Biletin ekrandaki halinin özeti. Aynıysa sayfada değişen bir şey yoktur. Kodlar özetten geri çıkarılamaz. */
export const biletIzi = (bilet: Awaited<ReturnType<typeof biletiGetir>>) =>
  createHash("sha256").update(JSON.stringify(bilet)).digest("hex");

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

type Islem = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/**
 * SPEC.md, "Aynı anda gelen istekler": önce etkinlik, sonra bilet kilitlenir, kurallar kilitten sonra kontrol edilir.
 * Bilet yoksa da başkasınınsa da "yok" döner, ikisi ayırt edilemez.
 */
function biletiKilitle<T>(biletId: string, kisiId: string, yap: (tx: Islem, satir: Satir, simdi: Date) => Promise<T>) {
  if (!kimlikMi(biletId)) return "yok" as const;
  const kendiBileti = and(eq(ticket.id, biletId), eq(ticket.userId, kisiId));
  return getDb().transaction(async (tx) => {
    const etkinligi = tx.select({ id: ticket.eventId }).from(ticket).where(kendiBileti);
    const [etkinlik] = await tx.select().from(event).where(eq(event.id, etkinligi)).for("update");
    if (!etkinlik) return "yok" as const;
    const [bilet] = await tx.select().from(ticket).where(kendiBileti).for("update");
    if (!bilet) return "yok" as const;
    // Kilit beklenirken etkinlik başlamış ya da bitmiş olabilir.
    return yap(tx, { bilet, etkinlik }, new Date());
  });
}

/** Yer hemen açılır, kişi yeniden kaydolursa yeni bilet alır. İptal edilemiyorsa nedenini döner. */
export async function kaydiIptalEt(biletId: string, kisiId: string) {
  return biletiKilitle(biletId, kisiId, async (tx, satir, simdi) => {
    const engel = iptalEngeli(satir, simdi);
    if (engel) return engel;
    await tx.update(ticket).set({ status: "iptal" }).where(eq(ticket.id, satir.bilet.id));
    return "tamam";
  });
}

const kisaKodDolu = (hata: unknown) => {
  const { cause } = hata as { cause?: { code?: string; constraint?: string } };
  return cause?.code === "23505" && cause.constraint === "ticket_short_code_unique";
};

/**
 * QR ve kısa kod birlikte değişir, eskileri hemen geçersiz olur. Yenilenemiyorsa nedenini döner.
 * `kisaKodUret` yalnızca testte verilir: çakışma tesadüfen denk getirilemez.
 */
export async function koduYenile(biletId: string, kisiId: string, kisaKodUret = yeniKisaKod) {
  return biletiKilitle(biletId, kisiId, async (tx, satir, simdi) => {
    const engel = yenilemeEngeli(satir, simdi);
    if (engel) return engel;
    for (let deneme = 0; deneme < 10; deneme++) {
      const shortCode = kisaKodUret();
      if (shortCode === satir.bilet.shortCode) continue;
      try {
        // Güncellemede "çakışırsa yazma" seçeneği yoktur ve hata, transaction'ı kullanılmaz yapar. İçteki transaction
        // bir kayıt noktasıdır: hata olunca yalnızca oraya dönülür, kilitler durur, yeni kod denenebilir.
        await tx.transaction((ic) =>
          kodsuzHata(ic.update(ticket).set({ qrToken: yeniToken(), shortCode }).where(eq(ticket.id, satir.bilet.id))),
        );
        return "tamam";
      } catch (hata) {
        if (!kisaKodDolu(hata)) throw hata;
      }
    }
    throw new Error("Kullanılmayan kısa kod bulunamadı.");
  });
}
