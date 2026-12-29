// Etkinliklerin veritabanı işlemleri. Her biri kişinin yetkisini kendi içinde kontrol eder.
// Etkinliğin kulübü çağırandan alınmaz, veritabanındaki etkinlikten okunur.
import { randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNotNull, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { kodsuzHata, yeniKisaKod, yeniToken } from "../bilet/kodlar.ts";
import { getDb } from "../db/index.ts";
import { club, clubMember, event, ticket, user } from "../db/schema.ts";
import { KULUP, kulupYetkilisiMi, yetkiliKulubu } from "../kulup/islemler.ts";
import {
  asamaBul,
  iptalEdilebilir,
  linkYenilenebilir,
  type Asama,
  type EtkinlikAdresi,
  type EtkinlikBilgisi,
} from "./kurallar.ts";
import { haftaninSonu, turkiyeSaati } from "./zaman.ts";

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

/** Etkinlikte yer tutan biletler. Kayıtlı sayısı hep bunlardan sayılır, ayrı bir sayaç tutulmaz. */
export const yerTutan = (etkinlikId: string | typeof event.id) =>
  and(eq(ticket.eventId, etkinlikId), ne(ticket.status, "iptal"));
/** Kapıda okutulmuş bilet. */
export const OKUTULMUS = eq(ticket.status, "kullanildi");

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
  // Etkinliklerle aynı sorguda sayılır, liste uzasa da veritabanına bir kez gidilir.
  kayitli: sql<number>`(select count(*) from ${ticket} where ${yerTutan(event.id)})`.mapWith(Number),
};

const kendiBileti = alias(ticket, "kendi_bileti");
/** Kişinin iptal edilmemiş bileti. En fazla bir tane olduğu için etkinlik sonuçta iki kez çıkmaz. */
const bileti = (kisiId: string | null) =>
  and(eq(kendiBileti.eventId, event.id), eq(kendiBileti.userId, kisiId ?? ""), ne(kendiBileti.status, "iptal"));

type Kayit = { durum: "taslak" | "yayinda" | "iptal"; baslangic: Date; bitis: Date };
const asamali = <T extends Kayit>(etkinlik: T, simdi = new Date()) => ({ ...etkinlik, asama: asamaBul(etkinlik, simdi) });

/** Adresler herkese açık. Kimlik olamayacak bir yazı veritabanına hiç sorulmaz. */
export const kimlikMi = (yazi: string) => /^[\da-f-]{36}$/.test(yazi);
const kodMu = (yazi: string) => /^[\da-f]{40}$/.test(yazi);

const YETKILI = isNotNull(clubMember.userId);
/** Yöneticinin kaldırdığı etkinlik, kulübün yetkilisine de olmayan etkinlik gibi davranır. */
const KALDIRILMAMIS = isNull(event.removedAt);

async function gorulebilen(kosul: SQL | undefined, kisiId: string | null) {
  const [etkinlik] = await getDb()
    .select({
      ...ETKINLIK,
      kulup: KULUP,
      yetkili: sql<boolean>`${YETKILI}`,
      // Kod yetkili olmayan kişinin sayfasına hiç ulaşmaz.
      linkKodu: sql<string | null>`case when ${YETKILI} and ${event.visibility} = 'linkle' then ${event.linkCode} end`,
      // Yalnızca kişinin kendi bileti. Kaydolmadıysa ikisi de null'dır.
      biletId: kendiBileti.id,
      biletAdi: kendiBileti.holderName,
      // Kapıda okutulmuş bilet sayısı. İlkinden sonra saatler kilitlenir.
      girdi: sql<number>`(select count(*) from ${ticket} where ${and(eq(ticket.eventId, event.id), OKUTULMUS)})`.mapWith(Number),
    })
    .from(event)
    .innerJoin(club, eq(club.id, event.clubId))
    .leftJoin(clubMember, and(eq(clubMember.clubId, event.clubId), eq(clubMember.userId, kisiId ?? "")))
    .leftJoin(kendiBileti, bileti(kisiId))
    .where(and(kosul, KALDIRILMAMIS));
  return etkinlik ? asamali(etkinlik) : null;
}

/**
 * Kişinin normal adresinden görebileceği etkinlik. Taslağı ve linkli etkinliği yalnızca kulübün yetkilisi görür,
 * kalanını ziyaretçi dahil herkes. Etkinlik yoksa da kişi göremiyorsa da null döner, ikisi ayırt edilemez.
 */
export async function etkinligiGetir(etkinlikId: string, kisiId: string | null) {
  if (!kimlikMi(etkinlikId)) return null;
  const herkese = and(ne(event.status, "taslak"), eq(event.visibility, "acik"));
  return gorulebilen(and(eq(event.id, etkinlikId), or(herkese, YETKILI)), kisiId);
}

/**
 * Kodu bilen kişinin görebileceği etkinlik. Taslağın linki yayınlanana kadar yalnızca yetkiliye açılır.
 * Etkinlik sonradan herkese açık yapılmış olabilir, çağıran `gorunurluk`a bakar.
 */
export async function linktekiEtkinlik(kod: string, kisiId: string | null) {
  if (!kodMu(kod)) return null;
  return gorulebilen(and(eq(event.linkCode, kod), or(ne(event.status, "taslak"), YETKILI)), kisiId);
}

/**
 * Ana sayfadaki liste: yayında olan, bitmemiş ve herkese açık etkinlikler, en yakın tarihli önce.
 * Kişi verilirse kaydoldukları da işaretlenir.
 */
export async function yayindakileriGetir(simdi = new Date(), kisiId: string | null = null) {
  const satirlar = await getDb()
    .select({ ...ETKINLIK, kulup: KULUP, kaydoldu: sql<boolean>`${kendiBileti.id} is not null` })
    .from(event)
    .innerJoin(club, eq(club.id, event.clubId))
    .leftJoin(kendiBileti, bileti(kisiId))
    .where(and(eq(event.status, "yayinda"), eq(event.visibility, "acik"), gt(event.endsAt, simdi), KALDIRILMAMIS))
    .orderBy(asc(event.startsAt), asc(event.id));
  const etkinlikler = satirlar.map((satir) => asamali(satir, simdi));
  const sinir = haftaninSonu(simdi);
  return {
    buHafta: etkinlikler.filter((e) => e.baslangic < sinir),
    dahaSonra: etkinlikler.filter((e) => e.baslangic >= sinir),
  };
}

/** Kulübün bütün etkinlikleri, dört grupta. Kişi yetkili değilse gruplar boştur. */
export async function kulubunEtkinlikleri(kulupId: string, kisiId: string) {
  const satirlar = await getDb()
    .select({ ...ETKINLIK, kaldirildi: sql<boolean>`${event.removedAt} is not null` })
    .from(event)
    .innerJoin(clubMember, eq(clubMember.clubId, event.clubId))
    .where(and(eq(event.clubId, kulupId), eq(clubMember.userId, kisiId)))
    .orderBy(asc(event.startsAt), asc(event.id));
  const simdi = new Date();
  const etkinlikler = satirlar.map((satir) => asamali(satir, simdi));
  const duranlar = etkinlikler.filter((e) => !e.kaldirildi);
  return {
    taslaklar: duranlar.filter((e) => e.asama === "taslak"),
    ...yayinlanmisGruplari(duranlar),
    kaldirilanlar: etkinlikler.filter((e) => e.kaldirildi).reverse(),
  };
}

const yayinlanmisGruplari = <T extends { asama: Asama }>(etkinlikler: T[]) => ({
  yayindakiler: etkinlikler.filter((e) => iptalEdilebilir(e.asama)),
  // En son olan en üstte.
  gecmis: etkinlikler.filter((e) => e.asama === "bitti" || e.asama === "iptal").reverse(),
});

const yoneticiMi = (kisiId: string) => and(eq(user.id, kisiId), eq(user.isAdmin, true));

/**
 * Yöneticinin kaldırabileceği etkinlikler: her kulüpten, linkli olanlar dahil, taslaklar hariç.
 * Kişi yönetici değilse sonuç boştur. Linkin kodu hiç okunmaz, yöneticinin sayfasına ulaşamaz.
 */
const yoneticiyeGorunen = (yoneticiId: string, kosul?: SQL) =>
  getDb()
    .select({ ...ETKINLIK, kulup: KULUP })
    .from(event)
    .innerJoin(club, eq(club.id, event.clubId))
    .innerJoin(user, yoneticiMi(yoneticiId))
    .where(and(ne(event.status, "taslak"), KALDIRILMAMIS, kosul))
    .orderBy(asc(event.startsAt), asc(event.id));

export async function yayinlanmislariGetir(yoneticiId: string) {
  const satirlar = await yoneticiyeGorunen(yoneticiId);
  const simdi = new Date();
  return yayinlanmisGruplari(satirlar.map((satir) => asamali(satir, simdi)));
}

/** Etkinlik yoksa, taslaksa ya da kaldırıldıysa null döner, hangisi olduğu anlaşılmaz. */
export async function yayinlanmisiGetir(etkinlikId: string, yoneticiId: string) {
  if (!kimlikMi(etkinlikId)) return null;
  const [etkinlik] = await yoneticiyeGorunen(yoneticiId, eq(event.id, etkinlikId));
  return etkinlik ? asamali(etkinlik) : null;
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

export type Islem = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type Satir = typeof event.$inferSelect;
type Yapilacak<T> = (tx: Islem, etkinlik: Satir, asama: Asama, simdi: Date) => Promise<T>;

/**
 * SPEC.md, "Aynı anda gelen istekler": önce etkinlik satırı kilitlenir, kurallar kilitten sonra kontrol edilir.
 * Kilit beklenirken etkinlik başlamış ya da bitmiş olabilir, bu yüzden `simdi` de kilitten sonra okunur.
 * Etkinlik yoksa, kaldırıldıysa ya da kişiye izin yoksa `yap` çalışmaz ve "yok" döner.
 */
function kilitle<T>(
  hangisi: SQL,
  izinVarMi: (tx: Islem, etkinlik: Satir) => boolean | Promise<boolean>,
  yap: Yapilacak<T>,
): Promise<T | "yok"> {
  return getDb().transaction(async (tx) => {
    const [etkinlik] = await tx.select().from(event).where(hangisi).for("update");
    if (!etkinlik || etkinlik.removedAt || !(await izinVarMi(tx, etkinlik))) return "yok";
    const simdi = new Date();
    const { status: durum, startsAt: baslangic, endsAt: bitis } = etkinlik;
    return yap(tx, etkinlik, asamaBul({ durum, baslangic, bitis }, simdi), simdi);
  });
}

/** Etkinliği yöneten işlemler için. Yetkili, aksi söylenmedikçe etkinliğin kulübünün yetkilisidir. */
export const etkinligiKilitle = <T>(
  etkinlikId: string,
  kisiId: string,
  yap: Yapilacak<T>,
  yetkiliMi = (tx: Islem, etkinlik: Satir) => kulupYetkilisiMi(etkinlik.clubId, kisiId, tx),
) => kilitle(eq(event.id, etkinlikId), yetkiliMi, yap);

const yaz = (tx: Islem, id: string, degisen: Partial<typeof event.$inferInsert>) =>
  tx
    .update(event)
    .set({ ...degisen, version: sql`${event.version} + 1` })
    .where(eq(event.id, id));

// Aşağıdaki `surum`, kişinin ekranda gördüğü sürümdür. Etkinlik o arada değiştiyse işlem yapılmaz, "degisti" döner.

/** Formdaki saatte saniye yoktur, bu yüzden dakikaya kadar bakılır. */
const ayniSaatler = (a: { baslangic: Date; bitis: Date }, b: { baslangic: Date; bitis: Date }) =>
  turkiyeSaati(a.baslangic) === turkiyeSaati(b.baslangic) && turkiyeSaati(a.bitis) === turkiyeSaati(b.bitis);

/**
 * Taslağı ya da başlamamış etkinliği düzeltir. Başka aşamadaysa o aşamayı, yeni başlangıç geçmişteyse "gecmis" döner.
 * İlk bilet okutulduysa saatler değişemez: değiştirilmek istenirse kaydetmez, geçerli saatleri döner.
 * Kontenjan kayıtlı sayısının altına inecekse kaydetmez, kayıtlı sayısını döner.
 */
export async function etkinlikDuzelt(etkinlikId: string, kisiId: string, surum: number, bilgi: EtkinlikBilgisi) {
  return etkinligiKilitle(etkinlikId, kisiId, async (tx, etkinlik, asama, simdi) => {
    if (asama === "basladi" || asama === "bitti" || asama === "iptal") return asama;
    if (etkinlik.version !== surum) return "degisti";
    if ((await tx.$count(ticket, and(eq(ticket.eventId, etkinlik.id), OKUTULMUS))) > 0) {
      const saatler = { baslangic: etkinlik.startsAt, bitis: etkinlik.endsAt };
      if (!ayniSaatler(bilgi, saatler)) return { saatler };
      bilgi = { ...bilgi, ...saatler };
    } else if (bilgi.baslangic <= simdi) return "gecmis";
    const kayitli = await tx.$count(ticket, yerTutan(etkinlik.id));
    if (bilgi.kontenjan < kayitli) return { kayitli };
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

/**
 * Yönetici etkinliği yayından kaldırır. Geri alan bir işlem yoktur. Taslakta da "yok" döner.
 * Bilerek sürüme bakmaz: kaldırma beklerken kaydedilen bir düzenleme onu durduramaz.
 */
export async function etkinlikKaldir(etkinlikId: string, yoneticiId: string) {
  return etkinligiKilitle(
    etkinlikId,
    yoneticiId,
    async (tx, etkinlik, asama, simdi) => {
      if (asama === "taslak") return "yok";
      await yaz(tx, etkinlik.id, { removedAt: simdi, removedBy: yoneticiId });
      return "tamam";
    },
    async (tx) => (await tx.$count(user, yoneticiMi(yoneticiId))) > 0,
  );
}

/**
 * Kişiye bilet verir. Biletteki ad, yer ve saatler kayıt anındaki halleridir.
 * `kisi.ad` ekranda gördüğü addır, istekten gelir. Yalnızca karşılaştırılır: bilete hep veritabanındaki onaylı ad
 * yazılır. İkisi farklıysa bilet kesilmez, "ad" döner.
 * Linkli etkinlikte kimlik yetmez, şu an geçerli olan kod gerekir. Link kilit beklenirken yenilendiyse
 * PostgreSQL koşula güncel satırla yeniden bakar ve etkinliği bulmaz.
 * Etkinlik satırı değişmez, sürümü de artmaz: yoksa her kayıt, yetkilinin açık düzenleme formunu geçersiz kılardı.
 * Kayıt kapandıysa etkinliğin aşamasını, kişi zaten kayıtlıysa "kayitli", yer yoksa "dolu" döner.
 * `kisaKodUret` yalnızca testte verilir: çakışma tesadüfen denk getirilemez.
 */
export async function kaydol(adres: EtkinlikAdresi, kisi: { id: string; ad: string }, kisaKodUret = yeniKisaKod) {
  const linkten = "kod" in adres;
  if (linkten ? !kodMu(adres.kod) : !kimlikMi(adres.id)) return "yok";
  return kilitle(
    linkten ? eq(event.linkCode, adres.kod) : eq(event.id, adres.id),
    (_tx, { status, visibility }) => status !== "taslak" && (linkten || visibility === "acik"),
    async (tx, etkinlik, asama) => {
      if (asama !== "yayinda") return asama;
      const yerTutanlar = yerTutan(etkinlik.id);
      if ((await tx.$count(ticket, and(yerTutanlar, eq(ticket.userId, kisi.id)))) > 0) return "kayitli";
      if ((await tx.$count(ticket, yerTutanlar)) >= etkinlik.capacity) return "dolu";
      const [hesap] = await tx.select({ ad: user.confirmedName }).from(user).where(eq(user.id, kisi.id));
      if (!hesap?.ad || hesap.ad !== kisi.ad) return "ad";
      const bilet = {
        eventId: etkinlik.id,
        userId: kisi.id,
        holderName: hesap.ad,
        place: etkinlik.place,
        startsAt: etkinlik.startsAt,
        endsAt: etkinlik.endsAt,
        qrToken: yeniToken(),
      };
      // Kısa kod başka bir bilette varsa satır yazılmaz ama hata da çıkmaz, yeni kod denenir.
      for (let deneme = 0; deneme < 10; deneme++) {
        const yazilan = await kodsuzHata(
          tx
            .insert(ticket)
            .values({ ...bilet, shortCode: kisaKodUret() })
            .onConflictDoNothing({ target: ticket.shortCode })
            .returning({ id: ticket.id }),
        );
        if (yazilan.length > 0) return "tamam";
      }
      throw new Error("Kullanılmayan kısa kod bulunamadı.");
    },
  );
}
