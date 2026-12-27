// Etkinliklerin veritabanı işlemleri. Her biri kişinin yetkisini kendi içinde kontrol eder.
// Etkinliğin kulübü çağırandan alınmaz, veritabanındaki etkinlikten okunur.
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { club, clubMember, event } from "../db/schema.ts";
import { KULUP, kulupYetkilisiMi, yetkiliKulubu } from "../kulup/islemler.ts";
import type { EtkinlikBilgisi } from "./kurallar.ts";

const alanlar = ({ baslik, aciklama, yer, baslangic, bitis, kontenjan, sekil, renk }: EtkinlikBilgisi) => ({
  title: baslik,
  description: aciklama,
  place: yer,
  startsAt: baslangic,
  endsAt: bitis,
  capacity: kontenjan,
  posterShape: sekil,
  posterColor: renk,
});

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
  surum: event.version,
};

/** Taslak yoksa da kişi kulübünün yetkilisi değilse de null döner, ikisi ayırt edilemez. */
export async function yetkiliTaslagi(etkinlikId: string, kisiId: string) {
  const [taslak] = await getDb()
    .select({ ...ETKINLIK, kulup: KULUP })
    .from(event)
    .innerJoin(club, eq(club.id, event.clubId))
    .innerJoin(clubMember, eq(clubMember.clubId, event.clubId))
    .where(and(eq(event.id, etkinlikId), eq(event.status, "taslak"), eq(clubMember.userId, kisiId)));
  return taslak ?? null;
}

/** Kulübün taslakları, en yakın tarihli önce. Kişi yetkili değilse liste boştur. */
export async function taslaklariGetir(kulupId: string, kisiId: string) {
  return getDb()
    .select(ETKINLIK)
    .from(event)
    .innerJoin(clubMember, eq(clubMember.clubId, event.clubId))
    .where(and(eq(event.clubId, kulupId), eq(event.status, "taslak"), eq(clubMember.userId, kisiId)))
    .orderBy(asc(event.startsAt), asc(event.id));
}

/** Yeni taslağın kimliğini verir. Kişi kulübün yetkilisi değilse null döner. */
export async function taslakEkle(kulupId: string, kisiId: string, bilgi: EtkinlikBilgisi): Promise<string | null> {
  const kulup = await yetkiliKulubu(kulupId, kisiId);
  if (!kulup) return null;
  const { sekil = kulup.sekil, renk = kulup.renk } = bilgi;
  const [yeni] = await getDb()
    .insert(event)
    .values({ ...alanlar(bilgi), posterShape: sekil, posterColor: renk, clubId: kulup.id, createdBy: kisiId })
    .returning({ id: event.id });
  return yeni.id;
}

type Islem = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/**
 * SPEC.md, "Aynı anda gelen istekler": önce etkinlik satırı kilitlenir, kurallar kilitten sonra kontrol edilir.
 * Taslak yoksa da kişi kulübünün yetkilisi değilse de `yap` çalışmaz ve null döner.
 */
function taslagiKilitle<T>(
  etkinlikId: string,
  kisiId: string,
  yap: (tx: Islem, taslak: typeof event.$inferSelect) => Promise<T>,
): Promise<T | null> {
  return getDb().transaction(async (tx) => {
    const [taslak] = await tx
      .select()
      .from(event)
      .where(and(eq(event.id, etkinlikId), eq(event.status, "taslak")))
      .for("update");
    if (!taslak || !(await kulupYetkilisiMi(taslak.clubId, kisiId, tx))) return null;
    return yap(tx, taslak);
  });
}

/** `surum`, düzenlemeye başlarken görülen sürümdür. Taslak o arada değiştiyse üzerine yazılmaz. */
export async function taslakDuzelt(
  etkinlikId: string,
  kisiId: string,
  surum: number,
  bilgi: EtkinlikBilgisi,
): Promise<"tamam" | "yok" | "degisti"> {
  const sonuc = await taslagiKilitle(etkinlikId, kisiId, async (tx, taslak) => {
    if (taslak.version !== surum) return "degisti";
    await tx
      .update(event)
      .set({ ...alanlar(bilgi), version: sql`${event.version} + 1` })
      .where(eq(event.id, taslak.id));
    return "tamam";
  });
  return sonuc ?? "yok";
}

/** Silinen taslak varsa true döner. */
export async function taslakSil(etkinlikId: string, kisiId: string): Promise<boolean> {
  const sonuc = await taslagiKilitle(etkinlikId, kisiId, async (tx, taslak) => {
    await tx.delete(event).where(eq(event.id, taslak.id));
    return true;
  });
  return sonuc ?? false;
}
