import { randomBytes } from "node:crypto";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { expect, test, vi } from "vitest";
import { dogrudanAdres } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";
import { derlemeOncesi, migrationCalistir, migrationKlasoru } from "../db/migration.ts";

const DEV = "postgresql://u:p@ep-a.eu-central-1.aws.neon.tech/kampus_dev";
const PROD = "postgresql://u:p@ep-c.eu-central-1.aws.neon.tech/kampus_prod";

/** Boş bir veritabanı açar, işi yaptırır, sonunda siler. */
async function geciciVeritabaninda(is: (adres: string, havuz: ReturnType<typeof havuzAc>) => Promise<void>) {
  const ad = `gecici_${randomBytes(6).toString("hex")}_test`;
  const url = new URL(dogrudanAdres(process.env.TEST_DATABASE_URL!));
  const ana = havuzAc(url.toString(), { max: 1 });
  try {
    await ana.query(`create database ${ad}`);
    url.pathname = `/${ad}`;
    const gecici = havuzAc(url.toString(), { max: 1 });
    try {
      await is(url.toString(), gecici);
    } finally {
      await gecici.end();
    }
  } finally {
    await ana.query(`drop database if exists ${ad} with (force)`);
    await ana.end();
  }
}

const dosyalar = readMigrationFiles({ migrationsFolder: migrationKlasoru });

test("migration boş veritabanında çalışır, ikinci kez çalışınca bir şey değişmez", () =>
  geciciVeritabaninda(async (adres, havuz) => {
    await migrationCalistir(adres);
    await migrationCalistir(adres);
    const { rows } = await havuz.query("select hash from drizzle.__drizzle_migrations order by id");
    expect(dosyalar.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.hash)).toEqual(dosyalar.map((d) => d.hash));
  }));

test("ad onayından önce açılmış hesap, migration'dan sonra onaysız sayılır", () =>
  geciciVeritabaninda(async (_adres, havuz) => {
    const calistir = async (parca: typeof dosyalar) => {
      for (const sorgu of parca.flatMap((d) => d.sql)) await havuz.query(sorgu);
    };
    await calistir(dosyalar.slice(0, 2)); // 1.3'ün sonundaki veritabanı
    await havuz.query(`insert into "user" (id, name, email) values ('eski', 'Eski Hesap', 'a@test.invalid')`);
    await calistir(dosyalar.slice(2));
    const { rows } = await havuz.query('select name, confirmed_name from "user"');
    expect(rows).toEqual([{ name: "Eski Hesap", confirmed_name: null }]);
  }));

test("eski biletlere kod verilir; migration sürerken eski sürümün kaydı bekler, hata almaz ve kod alır", () =>
  geciciVeritabaninda(async (adres, havuz) => {
    for (const sorgu of dosyalar.slice(0, 8).flatMap((d) => d.sql)) await havuz.query(sorgu); // 3.1'in sonundaki veritabanı
    await havuz.query(`insert into club (id, name, name_key) values ('k', 'Kulüp', 'kulup')`);
    await havuz.query(`insert into event (id, club_id, title, description, place, starts_at, ends_at, capacity, poster_shape, poster_color)
      values ('e', 'k', 'Etkinlik', '', 'Amfi', '2100-01-01', '2100-01-02', 1000, 'duz', 'mavi')`);
    await havuz.query(`insert into ticket (id, event_id, status, place, starts_at, ends_at)
      select 'eski' || i, 'e', case when i % 5 = 0 then 'iptal' else 'gecerli' end, 'Amfi', '2100-01-01', '2100-01-02' from generate_series(1, 300) i`);
    // Eski sürümün gönderdiği sorgu: yeni alanları bilmez.
    const eskiKayit = (id: string) => ({
      text: `insert into "ticket" ("id", "event_id", "user_id", "holder_name", "status", "place", "starts_at", "ends_at")
        values ($1, 'e', default, default, default, 'Amfi', '2100-01-01', '2100-01-02')`,
      values: [id],
    });
    const eskiSurum = havuzAc(adres, { max: 1 });
    try {
      const { rows: [{ pid }] } = await eskiSurum.query("select pg_backend_pid() as pid");
      await havuz.query("begin");
      for (const sorgu of dosyalar.slice(8).flatMap((d) => d.sql)) await havuz.query(sorgu);
      const kayit = eskiSurum.query(eskiKayit("sirada"));
      await vi.waitFor(
        async () => {
          const { rows } = await havuz.query("select 1 from pg_locks where pid = $1 and not granted", [pid]);
          expect(rows).toHaveLength(1);
        },
        { timeout: 10_000, interval: 100 },
      );
      await havuz.query("commit");
      await kayit;
      await eskiSurum.query(eskiKayit("sonra"));
    } finally {
      await eskiSurum.end();
    }
    const { rows } = await havuz.query("select qr_token, short_code from ticket");
    expect(rows).toHaveLength(302);
    for (const { qr_token, short_code } of rows) {
      expect(qr_token).toMatch(/^[\da-f]{40}$/);
      expect(short_code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    }
    expect(new Set(rows.map((r) => r.qr_token)).size).toBe(302);
    expect(new Set(rows.map((r) => r.short_code)).size).toBe(302);
  }), 60_000);

test.each(["preview", "development", undefined])(
  "VERCEL_ENV=%s derlemesi migration çalıştırmaz",
  async (VERCEL_ENV) => {
    const calistir = vi.fn();
    await derlemeOncesi({ VERCEL_ENV, DATABASE_URL: DEV }, calistir);
    expect(calistir).not.toHaveBeenCalled();
  },
);

test("Production derlemesi migration çalıştırır, hata olursa durur", async () => {
  const calistir = vi.fn();
  await derlemeOncesi({ VERCEL_ENV: "production", DATABASE_URL: PROD }, calistir);
  expect(calistir).toHaveBeenCalledExactlyOnceWith(PROD);

  calistir.mockRejectedValue(new Error("bozuk migration"));
  await expect(
    derlemeOncesi({ VERCEL_ENV: "production", DATABASE_URL: PROD }, calistir),
  ).rejects.toThrow("bozuk migration");
});

test.each([
  ["production", DEV],
  ["preview", PROD],
  ["production", undefined],
])("%s ortamına yanlış adres girilirse derleme durur", async (VERCEL_ENV, DATABASE_URL) => {
  const calistir = vi.fn();
  await expect(derlemeOncesi({ VERCEL_ENV, DATABASE_URL }, calistir)).rejects.toThrow();
  expect(calistir).not.toHaveBeenCalled();
});
