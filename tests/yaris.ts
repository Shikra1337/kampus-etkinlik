// Aynı anda gelen istekleri deneyen testlerin araçları. Her istek ayrı bir sunucudan ve ayrı bir bağlantıdan gelir.
// Kullanan dosya DATABASE_URL'i havuzdan geçmeyen adresle değiştirmelidir, yoksa bağlantılar ayrı sayılamaz.
import type { Pool } from "@neondatabase/serverless";
import { eq, sql } from "drizzle-orm";
import { expect, vi } from "vitest";
import { event, ticket } from "../db/schema.ts";
import type { testGirisi } from "./test-girisi.ts";

export type Sunucu = Awaited<ReturnType<typeof sunucuYukle>>;
export type Istek<S> = (sunucu: Sunucu) => Promise<S>;
export const havuzu = (db: unknown) => (db as { $client: Pool }).$client;

/** Uygulama kodunun ayrı yüklenmiş kopyası: Vercel'deki ayrı bir sunucu gibi kendi veritabanı bağlantısı vardır. */
async function sunucuYukle() {
  vi.resetModules();
  const islemler = await import("../etkinlik/islemler.ts");
  const { kaydiIptalEt, koduYenile } = await import("../bilet/islemler.ts");
  const { okut } = await import("../kapi/islemler.ts");
  const { getDb } = await import("../db/index.ts");
  return { ...islemler, kaydiIptalEt, koduYenile, okut, db: getDb() };
}

/** `db`: testin kendi bağlantısı. */
export function yarisAraclari(db: () => Awaited<ReturnType<typeof testGirisi>>["db"]) {
  let sonYukleme: Promise<unknown> = Promise.resolve();
  /** Kopyaları sırayla yükler (yoksa parçaları karışır), birlikte bağlar. `pidler` PostgreSQL'deki numaralarıdır. */
  async function sunucularla<S>(sayi: number, yap: (sunucular: Sunucu[], pidler: number[]) => Promise<S>): Promise<S> {
    const sunucular = await Promise.all(
      Array.from({ length: sayi }, () => {
        const yukleme = sonYukleme.then(sunucuYukle);
        sonYukleme = yukleme;
        return yukleme;
      }),
    );
    try {
      const yanitlar = await Promise.all(sunucular.map(({ db }) => db.execute(sql`select pg_backend_pid() as pid`)));
      const pidler = yanitlar.map(({ rows }) => Number(rows[0].pid));
      expect(new Set(pidler).size, "bağlantılar gerçekten ayrı olmalı").toBe(sayi);
      return await yap(sunucular, pidler);
    } finally {
      await Promise.all(sunucular.map(({ db }) => havuzu(db).end()));
    }
  }

  /** Her isteği ayrı sunucudan aynı anda gönderir. */
  const bekletmeden = <S>(_etkinlikId: string, istekler: Istek<S>[]) =>
    sunucularla(istekler.length, (sunucular) => Promise.all(istekler.map((istek, i) => istek(sunucular[i]))));

  /**
   * Bundan başka, bir sunucu da etkinlik satırını tutar. İsteklerin hepsi veritabanına ulaşıp o satırı beklemeye
   * başlayınca satırı bırakır. `sirayla`: istekler sıraya verildikleri gibi girer. `degisen` etkinliğe, `biletDegisen`
   * biletlerine bırakmadan hemen önce yazılır, `arada` da o sırada yapılır.
   */
  const birlikte = <S>(
    etkinlikId: string,
    istekler: Istek<S>[],
    {
      sirayla = false,
      degisen,
      biletDegisen,
      arada,
    }: {
      sirayla?: boolean;
      degisen?: Partial<typeof event.$inferInsert>;
      biletDegisen?: Partial<typeof ticket.$inferInsert>;
      arada?: () => Promise<unknown>;
    } = {},
  ) =>
    sunucularla(istekler.length + 1, async ([tutan, ...sunucular], [, ...pidler]) => {
      const isler: Promise<S>[] = [];
      const hepsiBekliyor = () =>
        vi.waitFor(
          async () => {
            const { rows } = await db().execute(
              sql`select count(*)::int as sayi from pg_stat_activity where pid in ${pidler} and wait_event_type = 'Lock'`,
            );
            expect(rows[0].sayi).toBe(isler.length);
          },
          { timeout: 20_000, interval: 100 },
        );
      await tutan.db.transaction(async (tx) => {
        await tx.select().from(event).where(eq(event.id, etkinlikId)).for("update");
        for (const [i, istek] of istekler.entries()) {
          isler.push(istek(sunucular[i]));
          if (sirayla) await hepsiBekliyor();
        }
        await hepsiBekliyor();
        if (degisen) await tx.update(event).set(degisen).where(eq(event.id, etkinlikId));
        if (biletDegisen) await tx.update(ticket).set(biletDegisen).where(eq(ticket.eventId, etkinlikId));
        await arada?.();
      });
      return Promise.all(isler);
    });

  return { sunucularla, bekletmeden, birlikte };
}
