import { randomBytes } from "node:crypto";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { expect, test, vi } from "vitest";
import { dogrudanAdres } from "../db/adres.ts";
import { havuzAc } from "../db/havuz.ts";
import { derlemeOncesi, migrationCalistir, migrationKlasoru } from "../db/migration.ts";

const DEV = "postgresql://u:p@ep-a.eu-central-1.aws.neon.tech/kampus_dev";
const PROD = "postgresql://u:p@ep-c.eu-central-1.aws.neon.tech/kampus_prod";

test("migration boş veritabanında çalışır, ikinci kez çalışınca bir şey değişmez", async () => {
  const ad = `gecici_${randomBytes(6).toString("hex")}_test`;
  const url = new URL(dogrudanAdres(process.env.TEST_DATABASE_URL!));
  const ana = havuzAc(url.toString(), { max: 1 });
  try {
    await ana.query(`create database ${ad}`);
    url.pathname = `/${ad}`;
    await migrationCalistir(url.toString());
    await migrationCalistir(url.toString());

    const bos = havuzAc(url.toString(), { max: 1 });
    try {
      const { rows } = await bos.query("select hash from drizzle.__drizzle_migrations order by id");
      const dosyalar = readMigrationFiles({ migrationsFolder: migrationKlasoru });
      expect(dosyalar.length).toBeGreaterThan(0);
      expect(rows.map((r) => r.hash)).toEqual(dosyalar.map((d) => d.hash));
    } finally {
      await bos.end();
    }
  } finally {
    await ana.query(`drop database if exists ${ad} with (force)`);
    await ana.end();
  }
});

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
