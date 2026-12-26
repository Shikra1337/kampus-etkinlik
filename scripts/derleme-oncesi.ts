import { derlemeOncesi } from "../db/migration.ts";
import { girisDerlemeDenetimi } from "../giris/ayar.ts";

try {
  console.log(await girisDerlemeDenetimi(process.env));
  console.log(await derlemeOncesi(process.env));
} catch (hata) {
  console.error((hata as Error).message);
  process.exit(1);
}
