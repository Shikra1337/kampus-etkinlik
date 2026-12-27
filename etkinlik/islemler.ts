// Etkinliklerin veritabanı işlemleri. Her biri kişinin yetkisini kendi içinde kontrol eder.
// Etkinliğin kulübü çağırandan alınmaz, veritabanındaki etkinlikten okunur.
import { randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { club, clubMember, event } from "../db/schema.ts";
import { KULUP, kulupYetkilisiMi, yetkiliKulubu } from "../kulup/islemler.ts";
import { asamaBul, iptalEdilebilir, linkYenilenebilir, type Asama, type EtkinlikBilgisi } from "./kurallar.ts";
import { haftaninSonu } from "./zaman.ts";

const alanlar = ({ baslik, aciklama, yer, baslangic, bitis, kontenjan, sekil, renk, gorunurluk }: EtkinlikBilgisi) => ({
  title: baslik,
  description: aciklama,
  place: yer,
  startsAt: baslangic,
  endsAt: bitis,
  capacity: kontenjan,
  posterShape: sekil,
  posterColor: renk,
  visibility: gorunurluk,
});

/** 160 bit. Harf ve rakamdan oluşur, mesajlaşma uygulamaları linkin sonunu kesmez. */
const yeniLinkKodu = () => randomBytes(20).toString("hex");

const ETKINLIK = {
  id: event.id,
  baslik: event.title,
  aciklama: event.description,
  yer: event.place,
  baslangic: event.startsAt,
  bitis: event.endsAt,
  kontenjan: event.capacity,
  sekil: event.posterShape,
  renk: event.posterColor,
  durum: event.status,
  surum: event.version,
  gorunurluk: event.visibility,
};

type Kayit = { durum: "taslak" | "yayinda" | "iptal"; baslangic: Date; bitis: Date };
const asamali = <T extends Kayit>(etkinlik: T, simdi = new Date()) => ({ ...etkinlik, asama: asamaBul(etkinlik, simdi) });

const YETKILI = isNotNull(clubMember.userId);

async function gorulebilen(kosul: SQL | undefined, kisiId: string | null) {
  const [etkinlik] = await getDb()
    .select({
      ...ETKINLIK,
      kulup: KULUP,
      yetkili: sql<boolean>`${YETKILI}`,
      // Kod yetkili olmayan kişinin sayfasına hiç ulaşmaz.
      linkKodu: sql<string | null>`case when ${YETKILI} and ${event.visibility} = 'linkle' then ${event.linkCode} end`,
    })
    .from(event)
    .innerJoin(club, eq(club.id, event.clubId))
    .leftJoin(clubMember, and(eq(clubMember.clubId, event.clubId), eq(clubMember.userId, kisiId ?? "")))
    .where(kosul);
  return etkinlik ? asamali(etkinlik) : null;
}

/**
 * Kişinin normal adresinden görebileceği etkinlik. Taslağı ve linkli etkinliği yalnızca kulübün yetkilisi görür,
 * kalanını ziyaretçi dahil herkes. Etkinlik yoksa da kişi göremiyorsa da null döner, ikisi ayırt edilemez.
 */
export async function etkinligiGetir(etkinlikId: string, kisiId: string | null) {
  // Adres herkese açık. Kimlik olamayacak bir yazı veritabanına hiç sorulmaz.
  if (!/^[\da-f-]{36}$/.test(etkinlikId)) return null;
  const herkese = and(ne(event.status, "taslak"), eq(event.visibility, "acik"));
  return gorulebilen(and(eq(event.id, etkinlikId), or(herkese, YETKILI)), kisiId);
}

/**
 * Kodu bilen kişinin görebileceği etkinlik. Taslağın linki yayınlanana kadar yalnızca yetkiliye açılır.
 * Etkinlik sonradan herkese açık yapılmış olabilir, çağıran `gorunurluk`a bakar.
 */
export async function linktekiEtkinlik(kod: string, kisiId: string | null) {
  if (!/^[\da-f]{40}$/.test(kod)) return null;
  return gorulebilen(and(eq(event.linkCode, kod), or(ne(event.status, "taslak"), YETKILI)), kisiId);
}

/** Ana sayfadaki liste: yayında olan, bitmemiş ve herkese açık etkinlikler, en yakın tarihli önce. */
export async function yayindakileriGetir(simdi = new Date()) {
  const etkinlikler = await getDb()
    .select({ ...ETKINLIK, kulup: KULUP })
    .from(event)
    .innerJoin(club, eq(club.id, event.clubId))
    .where(and(eq(event.status, "yayinda"), eq(event.visibility, "acik"), gt(event.endsAt, simdi)))
    .orderBy(asc(event.startsAt), asc(event.id));
  const sinir = haftaninSonu(simdi);
  return {
    buHafta: etkinlikler.filter((e) => e.baslangic < sinir),
    dahaSonra: etkinlikler.filter((e) => e.baslangic >= sinir),
  };
}

/** Kulübün bütün etkinlikleri, üç grupta. Kişi yetkili değilse gruplar boştur. */
export async function kulubunEtkinlikleri(kulupId: string, kisiId: string) {
  const satirlar = await getDb()
    .select(ETKINLIK)
    .from(event)
    .innerJoin(clubMember, eq(clubMember.clubId, event.clubId))
    .where(and(eq(event.clubId, kulupId), eq(clubMember.userId, kisiId)))
    .orderBy(asc(event.startsAt), asc(event.id));
  const simdi = new Date();
  const etkinlikler = satirlar.map((satir) => asamali(satir, simdi));
  return {
    taslaklar: etkinlikler.filter((e) => e.asama === "taslak"),
    yayindakiler: etkinlikler.filter((e) => iptalEdilebilir(e.asama)),
    // En son olan en üstte.
    gecmis: etkinlikler.filter((e) => e.asama === "bitti" || e.asama === "iptal").reverse(),
  };
}

/** Yeni taslağın kimliğini verir. Kişi kulübün yetkilisi değilse null döner. */
export async function taslakEkle(kulupId: string, kisiId: string, bilgi: EtkinlikBilgisi): Promise<string | null> {
  const kulup = await yetkiliKulubu(kulupId, kisiId);
  if (!kulup) return null;
  const { sekil = kulup.sekil, renk = kulup.renk } = bilgi;
  const [yeni] = await getDb()
    .insert(event)
    .values({
      ...alanlar(bilgi),
      posterShape: sekil,
      posterColor: renk,
      linkCode: bilgi.gorunurluk === "linkle" ? yeniLinkKodu() : null,
      clubId: kulup.id,
      createdBy: kisiId,
    })
    .returning({ id: event.id });
  return yeni.id;
}

type Islem = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/**
 * SPEC.md, "Aynı anda gelen istekler": önce etkinlik satırı kilitlenir, kurallar kilitten sonra kontrol edilir.
 * Kilit beklenirken etkinlik başlamış ya da bitmiş olabilir, bu yüzden `simdi` de kilitten sonra okunur.
 * Etkinlik yoksa da kişi kulübünün yetkilisi değilse de `yap` çalışmaz ve "yok" döner.
 */
function etkinligiKilitle<T>(
  etkinlikId: string,
  kisiId: string,
  yap: (tx: Islem, etkinlik: typeof event.$inferSelect, asama: Asama, simdi: Date) => Promise<T>,
): Promise<T | "yok"> {
  return getDb().transaction(async (tx) => {
    const [etkinlik] = await tx.select().from(event).where(eq(event.id, etkinlikId)).for("update");
    if (!etkinlik || !(await kulupYetkilisiMi(etkinlik.clubId, kisiId, tx))) return "yok";
    const simdi = new Date();
    const { status: durum, startsAt: baslangic, endsAt: bitis } = etkinlik;
    return yap(tx, etkinlik, asamaBul({ durum, baslangic, bitis }, simdi), simdi);
  });
}

const yaz = (tx: Islem, id: string, degisen: Partial<typeof event.$inferInsert>) =>
  tx
    .update(event)
    .set({ ...degisen, version: sql`${event.version} + 1` })
    .where(eq(event.id, id));

// Aşağıdaki `surum`, kişinin ekranda gördüğü sürümdür. Etkinlik o arada değiştiyse işlem yapılmaz, "degisti" döner.

/** Taslağı ya da başlamamış etkinliği düzeltir. Başka aşamadaysa o aşamayı, yeni başlangıç geçmişteyse "gecmis" döner. */
export async function etkinlikDuzelt(etkinlikId: string, kisiId: string, surum: number, bilgi: EtkinlikBilgisi) {
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, etkinlik, asama, simdi) => {
    if (asama === "basladi" || asama === "bitti" || asama === "iptal") return asama;
    if (etkinlik.version !== surum) return "degisti";
    if (bilgi.baslangic <= simdi) return "gecmis";
    // Daha önce linkli olduysa eski kodu geçerli kalır, dağıtılmış linkler yeniden çalışır.
    const linkCode = etkinlik.linkCode ?? (bilgi.gorunurluk === "linkle" ? yeniLinkKodu() : null);
    await yaz(tx, etkinlik.id, { ...alanlar(bilgi), linkCode });
    return "tamam";
  });
}

/** Başlangıcı geçmişte olan taslak yayınlanmaz, "gecmis" döner. */
export async function taslakYayinla(etkinlikId: string, kisiId: string, surum: number) {
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, etkinlik, asama, simdi) => {
    if (asama !== "taslak" || etkinlik.version !== surum) return "degisti";
    if (etkinlik.startsAt <= simdi) return "gecmis";
    await yaz(tx, etkinlik.id, { status: "yayinda" });
    return "tamam";
  });
}

/** Geri alan bir işlem yoktur. Biten etkinlikte "bitti", zaten iptal edilmişte "iptal" döner. */
export async function etkinlikIptal(etkinlikId: string, kisiId: string, surum: number) {
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, etkinlik, asama) => {
    if (asama === "bitti" || asama === "iptal") return asama;
    if (asama === "taslak" || etkinlik.version !== surum) return "degisti";
    await yaz(tx, etkinlik.id, { status: "iptal" });
    return "tamam";
  });
}

/** Eski link hemen geçersiz olur. Bitende "bitti", iptal edilmişte "iptal" döner. */
export async function linkYenile(etkinlikId: string, kisiId: string, surum: number) {
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, etkinlik, asama) => {
    if (!linkYenilenebilir(asama)) return asama === "iptal" ? "iptal" : "bitti";
    if (etkinlik.visibility !== "linkle" || etkinlik.version !== surum) return "degisti";
    await yaz(tx, etkinlik.id, { linkCode: yeniLinkKodu() });
    return "tamam";
  });
}

/** Yalnızca taslak silinir, yayınlanmış etkinlikte "yayinlanmis" döner. */
export async function taslakSil(etkinlikId: string, kisiId: string) {
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, etkinlik, asama) => {
    if (asama !== "taslak") return "yayinlanmis";
    await tx.delete(event).where(eq(event.id, etkinlik.id));
    return "tamam";
  });
}
