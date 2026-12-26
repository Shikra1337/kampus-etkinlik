import { derlemeOncesi } from "../db/migration.ts";

try {
  console.log(await derlemeOncesi(process.env));
} catch (hata) {
  console.error((hata as Error).message);
  process.exit(1);
}
