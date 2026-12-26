import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "../db/index.ts";

// Geçici: 1.3'te kaldırılır.
export async function VeritabaniDurumu() {
  await connection(); // Derlemede değil, sayfa istendiğinde bağlanır.
  let bagli = false;
  try {
    await getDb().execute(sql`select 1`);
    bagli = true;
  } catch {
    // Hatanın kendisi adresin parçalarını taşıyabilir, bu yüzden yazılmaz.
    console.error("Veritabanına bağlanılamadı.");
  }
  return <p>{bagli ? "Veritabanı bağlı" : "Veritabanına bağlanılamadı"}</p>;
}
