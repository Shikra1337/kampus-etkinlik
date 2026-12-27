// Kulüplerin veritabanı işlemleri. Kulübü ve yetkilileri değiştirenler yetkiyi kendileri kontrol etmez:
// çağıran her sayfa ve işlem önce yoneticiGerekli() çağırır (giris/oturum.ts).
import { and, count, eq } from "drizzle-orm";
import { getDb } from "../db/index.ts";
import { club, clubMember, user } from "../db/schema.ts";
import { kulupAdiAnahtari, type KayitliKulup, type KulupBilgisi } from "./kurallar.ts";

const alanlar = ({ ad, sekil, renk }: KulupBilgisi) => ({
  name: ad,
  nameKey: kulupAdiAnahtari(ad),
  posterShape: sekil,
  posterColor: renk,
});

export const KULUP = { id: club.id, ad: club.name, sekil: club.posterShape, renk: club.posterColor };

export async function kulupleriGetir() {
  const kulupler = await getDb()
    .select({ ...KULUP, yetkiliSayisi: count(clubMember.userId) })
    .from(club)
    .leftJoin(clubMember, eq(clubMember.clubId, club.id))
    .groupBy(club.id);
  return kulupler.sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
}

export async function kulupGetir(id: string) {
  const [kulup] = await getDb().select(KULUP).from(club).where(eq(club.id, id));
  return kulup ?? null;
}

export async function yetkilileriGetir(kulupId: string) {
  const kisiler = await getDb()
    .select({ id: user.id, onaylananAd: user.confirmedName, googleAdi: user.name, eposta: user.email })
    .from(clubMember)
    .innerJoin(user, eq(user.id, clubMember.userId))
    .where(eq(clubMember.clubId, kulupId));
  return kisiler
    .map(({ id, onaylananAd, googleAdi, eposta }) => ({ id, ad: onaylananAd ?? googleAdi, eposta }))
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
}

/** Yeni kulübün kimliğini verir. Aynı adla bir kulüp varsa null döner. */
export async function kulupEkle(bilgi: KulupBilgisi): Promise<string | null> {
  const [yeni] = await getDb()
    .insert(club)
    .values(alanlar(bilgi))
    .onConflictDoNothing({ target: club.nameKey })
    .returning({ id: club.id });
  return yeni?.id ?? null;
}

/** `temel`, düzeltmeye başlarken görülen haldir. Kulüp o arada değiştiyse üzerine yazılmaz, "degisti" döner. */
export async function kulupDuzelt(
  id: string,
  temel: KayitliKulup,
  bilgi: KulupBilgisi,
): Promise<"tamam" | "yok" | "ayni-ad" | "degisti"> {
  const degismedi = and(
    eq(club.id, id),
    eq(club.name, temel.ad),
    eq(club.posterShape, temel.sekil),
    eq(club.posterColor, temel.renk),
  );
  try {
    const degisen = await getDb().update(club).set(alanlar(bilgi)).where(degismedi).returning({ id: club.id });
    if (degisen.length > 0) return "tamam";
    return (await kulupGetir(id)) ? "degisti" : "yok";
  } catch (hata) {
    // 23505: tekillik kuralı. Bu tabloda değişebilen tek tekil alan adın anahtarıdır.
    if (hata instanceof Error && (hata.cause as { code?: string } | undefined)?.code === "23505") return "ayni-ad";
    throw hata;
  }
}

/** Kişiyi e-postasıyla bulup yetkili yapar. `eposta`, epostaDuzelt() sonucu olmalıdır. */
export async function yetkiliAta(kulupId: string, eposta: string): Promise<{ ad: string; yeni: boolean } | null> {
  const [kisi] = await getDb().select().from(user).where(eq(user.email, eposta));
  if (!kisi) return null;
  const eklenen = await getDb()
    .insert(clubMember)
    .values({ clubId: kulupId, userId: kisi.id })
    .onConflictDoNothing()
    .returning();
  return { ad: kisi.confirmedName ?? kisi.name, yeni: eklenen.length > 0 };
}

const uyelik = (kulupId: string, kisiId: string) =>
  and(eq(clubMember.clubId, kulupId), eq(clubMember.userId, kisiId));

export async function yetkiKaldir(kulupId: string, kisiId: string): Promise<void> {
  await getDb().delete(clubMember).where(uyelik(kulupId, kisiId));
}

/**
 * Kulüp yetkisi. Saklanmaz, her seferinde veritabanından okunur.
 * Bir transaction içinde kontrol edilecekse `db` olarak o verilir.
 */
export async function kulupYetkilisiMi(
  kulupId: string,
  kisiId: string,
  db: Pick<ReturnType<typeof getDb>, "$count"> = getDb(),
): Promise<boolean> {
  return (await db.$count(clubMember, uyelik(kulupId, kisiId))) > 0;
}

/** Kişinin yetkili olduğu kulüpler. */
export async function kisininKulupleri(kisiId: string) {
  const kulupler = await getDb()
    .select(KULUP)
    .from(club)
    .innerJoin(clubMember, eq(clubMember.clubId, club.id))
    .where(eq(clubMember.userId, kisiId));
  return kulupler.sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
}

/** Kulüp yoksa da kişi o kulübün yetkilisi değilse de null döner. */
export async function yetkiliKulubu(kulupId: string, kisiId: string) {
  const [kulup] = await getDb()
    .select(KULUP)
    .from(club)
    .innerJoin(clubMember, eq(clubMember.clubId, club.id))
    .where(uyelik(kulupId, kisiId));
  return kulup ?? null;
}
