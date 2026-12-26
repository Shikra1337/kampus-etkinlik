import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { havuzAc } from "./havuz.ts";
import * as schema from "./schema.ts";

let db: NeonDatabase<typeof schema> | undefined;

/** İlk çağrıda bağlanır; böylece derleme sırasında veritabanı gerekmez. */
export function getDb() {
  if (!db) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL tanımlı değil.");
    const havuz = havuzAc(process.env.DATABASE_URL);
    attachDatabasePool(havuz);
    db = drizzle({ client: havuz, schema });
  }
  return db;
}
