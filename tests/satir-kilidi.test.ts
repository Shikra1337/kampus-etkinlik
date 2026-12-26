import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { getDb } from "../db/index.ts";

test("FOR UPDATE ile kilitlenen satırı ikinci transaction bekler", async () => {
  const db = getDb();
  const tablo = sql.identifier(`kilit_${randomBytes(6).toString("hex")}`);
  await db.execute(sql`create table ${tablo} (id int primary key, sayi int not null)`);
  try {
    await db.execute(sql`insert into ${tablo} values (1, 0)`);

    let ikinciPid = 0;
    let ikinci: Promise<unknown> | undefined;

    await db.transaction(async (tx1) => {
      await tx1.execute(sql`select * from ${tablo} where id = 1 for update`);
      const birinciPid = (await tx1.execute(sql`select pg_backend_pid() as pid`)).rows[0].pid;

      ikinci = db.transaction(async (tx2) => {
        ikinciPid = Number((await tx2.execute(sql`select pg_backend_pid() as pid`)).rows[0].pid);
        const { rows } = await tx2.execute(sql`select sayi from ${tablo} where id = 1 for update`);
        return rows[0].sayi;
      });

      // PostgreSQL'in kendisi, ikincinin birinciyi beklediğini söyleyene kadar bak.
      await vi.waitFor(
        async () => {
          const { rows } = await db.execute(sql`select pg_blocking_pids(${ikinciPid}::int) as bekledigi`);
          expect(rows[0].bekledigi).toEqual([birinciPid]);
        },
        { timeout: 10_000, interval: 100 },
      );
      await tx1.execute(sql`update ${tablo} set sayi = 1 where id = 1`);
    });

    // Kilit bırakılınca ikinci devam eder ve birincinin yazdığı güncel değeri görür.
    expect(await ikinci).toBe(1);
  } finally {
    await db.execute(sql`drop table if exists ${tablo}`);
  }
});
