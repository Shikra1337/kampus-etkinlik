import { defineConfig } from "drizzle-kit";

// Yalnızca migration dosyası üretmek için. Çalıştırma: npm run db:migrate
export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
});
