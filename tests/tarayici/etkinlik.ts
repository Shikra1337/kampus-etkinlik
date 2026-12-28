// Kulüp ve etkinlik testlerinin ortak yardımcıları.
import { expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { club, clubMember, event, ticket } from "../../db/schema.ts";
import { kulupAdiAnahtari } from "../../kulup/kurallar.ts";
import { RENKLER, type RenkAnahtari } from "../../tasarim/afis-sekilleri.tsx";
import type { testGirisi } from "../test-girisi.ts";

export type T = Awaited<ReturnType<typeof testGirisi>>;
export type Kisi = Awaited<ReturnType<T["oturumAc"]>>;

export const dugme = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
// Next önceki sayfaları gizleyip saklar, yalnızca görünen kutuya bakılır.
export const kutu = (page: Page, name: string) => page.getByLabel(name, { exact: true }).filter({ visible: true });
export const taslakAcildi = (page: Page) => expect(page.getByRole("heading", { level: 1, name: "Taslak", exact: true })).toBeVisible();
export const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
export const bulunamadi = (page: Page) => page.getByRole("heading", { name: "Sayfa bulunamadı" });
export const rgb = (renk: RenkAnahtari) =>
  `rgb(${RENKLER[renk].zemin.match(/\w\w/g)!.map((p) => parseInt(p, 16)).join(", ")})`;

export async function kulupAc(t: T, ad: string, yetkililer: Kisi[], afis: Partial<typeof club.$inferInsert> = {}) {
  const name = t.kulupAdi(ad);
  const [kulup] = await t.db.insert(club).values({ name, nameKey: kulupAdiAnahtari(name), ...afis }).returning();
  for (const { id } of yetkililer) await t.db.insert(clubMember).values({ clubId: kulup.id, userId: id });
  return kulup;
}
export async function taslakAc(t: T, clubId: string, title: string, degisen: Partial<typeof event.$inferInsert> = {}) {
  const [taslak] = await t.db
    .insert(event)
    .values({
      clubId,
      title,
      description: "Gizli açıklama",
      place: "Gizli yer",
      startsAt: new Date("2100-03-14T16:00Z"),
      endsAt: new Date("2100-03-14T18:00Z"),
      capacity: 50,
      posterShape: "satranc",
      posterColor: "turuncu",
      ...degisen,
    })
    .returning();
  return taslak;
}
/** Uygulamadan geçmeden bilet yazar, kodlarını veritabanı verir. */
export async function biletAc(t: T, { id: eventId, place, startsAt, endsAt }: typeof event.$inferSelect, kisi: Kisi) {
  const [bilet] = await t.db.insert(ticket).values({ eventId, userId: kisi.id, holderName: kisi.ad, place, startsAt, endsAt }).returning();
  return bilet;
}
export const taslakBul = async (t: T, id: string) => (await t.db.select().from(event).where(eq(event.id, id)))[0];
export const taslakSayisi = (t: T, clubId: string) => t.db.$count(event, eq(event.clubId, clubId));
export const yetkiyiKaldir = (t: T, clubId: string, userId: string) =>
  t.db.delete(clubMember).where(and(eq(clubMember.clubId, clubId), eq(clubMember.userId, userId)));

export async function doldur(page: Page, degisen: Record<string, string> = {}) {
  const degerler = {
    "Etkinliğin adı": "Bahar konseri",
    Başlangıç: "2100-03-14T19:00",
    Bitiş: "2100-03-14T21:00",
    Yer: "Açık hava sahnesi",
    Kontenjan: "50",
    ...degisen,
  };
  for (const [ad, deger] of Object.entries(degerler)) await kutu(page, ad).fill(deger);
}
